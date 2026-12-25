// Minimal Dropbox client (OAuth PKCE, no secret). The Dropbox app is "App folder" scoped,
// so it can only see Apps/<AppName>/. Tokens stay in this device's localStorage.
const K = { appKey: "practice.dbx.key", refresh: "practice.dbx.refresh", verifier: "practice.dbx.verifier" };
export const DEFAULT_APP_KEY: string = import.meta.env?.VITE_DROPBOX_APP_KEY ?? "";

const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const put = (k: string, v: string | null) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* ignore */ } };

export const appKey = () => (get(K.appKey) || DEFAULT_APP_KEY).trim();
export const setAppKey = (v: string) => put(K.appKey, v.trim() || null);
export const isConnected = () => !!get(K.refresh) && !!appKey();
export const disconnect = () => put(K.refresh, null);
export const redirectUri = () => `${location.origin}${location.pathname.replace(/[^/]*$/, "")}`;

const b64url = (buf: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export async function startAuth(): Promise<string> {
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)));
  const challenge = b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  put(K.verifier, verifier);
  const q = new URLSearchParams({
    client_id: appKey(), response_type: "code", code_challenge: challenge, code_challenge_method: "S256",
    token_access_type: "offline", redirect_uri: redirectUri(), state: "practice",
  });
  return `https://www.dropbox.com/oauth2/authorize?${q}`;
}

async function token(body: Record<string, string>): Promise<{ access_token: string; refresh_token?: string }> {
  const r = await fetch("https://api.dropboxapi.com/oauth2/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: appKey(), ...body }),
  });
  if (!r.ok) throw Object.assign(new Error(`Dropbox auth failed (${r.status})`), { status: r.status, error: await r.json().catch(() => ({})) });
  return r.json();
}

/** Call on load: finishes the redirect flow if the URL carries ?code=. */
export async function finishAuthFromUrl(): Promise<boolean> {
  const p = new URLSearchParams(location.search);
  const code = p.get("code");
  if (!code || p.get("state") !== "practice") return false;
  history.replaceState({}, "", redirectUri());
  const t = await token({ grant_type: "authorization_code", code, code_verifier: get(K.verifier) ?? "", redirect_uri: redirectUri() });
  if (!t.refresh_token) throw new Error("No refresh token returned");
  put(K.refresh, t.refresh_token); put(K.verifier, null);
  return true;
}

/** Reads a text file from the app folder; null if missing. */
export async function readText(path: string): Promise<string | null> {
  const t = await token({ grant_type: "refresh_token", refresh_token: get(K.refresh) ?? "" });
  const r = await fetch("https://content.dropboxapi.com/2/files/download", {
    method: "POST",
    headers: { Authorization: `Bearer ${t.access_token}`, "Dropbox-API-Arg": JSON.stringify({ path }) },
  });
  if (r.status === 409) return null;
  if (!r.ok) throw Object.assign(new Error(`Dropbox read failed (${r.status})`), { status: r.status });
  return r.text();
}

/** Reads a binary file from the app folder; null if missing. */
export async function readBlob(path: string): Promise<Blob | null> {
  const t = await token({ grant_type: "refresh_token", refresh_token: get(K.refresh) ?? "" });
  const r = await fetch("https://content.dropboxapi.com/2/files/download", {
    method: "POST",
    headers: { Authorization: `Bearer ${t.access_token}`, "Dropbox-API-Arg": JSON.stringify({ path }) },
  });
  if (r.status === 409) return null;
  if (!r.ok) throw Object.assign(new Error(`Dropbox read failed (${r.status})`), { status: r.status });
  return r.blob();
}

async function access(): Promise<string> {
  return (await token({ grant_type: "refresh_token", refresh_token: get(K.refresh) ?? "" })).access_token;
}

/** A text file and its revision; null if missing. */
export async function readWithRev(path: string): Promise<{ text: string; rev: string } | null> {
  const r = await fetch("https://content.dropboxapi.com/2/files/download", {
    method: "POST",
    headers: { Authorization: `Bearer ${await access()}`, "Dropbox-API-Arg": JSON.stringify({ path }) },
  });
  if (r.status === 409) return null;
  if (!r.ok) throw Object.assign(new Error(`Dropbox read failed (${r.status})`), { status: r.status });
  const meta = JSON.parse(r.headers.get("dropbox-api-result") ?? "{}") as { rev?: string };
  return { text: await r.text(), rev: meta.rev ?? "" };
}

/**
 * Write a file. `rev` null = only if it does not exist; a rev = only if unchanged since;
 * "overwrite" = always. Returns the new rev, or null on a conflict.
 */
export async function write(path: string, body: string, rev: string | null | "overwrite"): Promise<string | null> {
  const mode = rev === "overwrite" ? "overwrite" : rev ? { ".tag": "update", update: rev } : "add";
  const r = await fetch("https://content.dropboxapi.com/2/files/upload", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${await access()}`,
      "Content-Type": "application/octet-stream",
      "Dropbox-API-Arg": JSON.stringify({ path, mode, autorename: false, mute: true, strict_conflict: true }),
    },
    body,
  });
  if (r.status === 409) return null;
  if (!r.ok) {
    const error = await r.json().catch(() => ({}));
    throw Object.assign(new Error(`Dropbox save failed (${r.status})`), { status: r.status, error });
  }
  return ((await r.json()) as { rev: string }).rev;
}
