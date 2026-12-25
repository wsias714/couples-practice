/* Passphrase lock for every file that leaves the device (AES-GCM, key from PBKDF2).
   WebCrypto only, so the phone and the laptop job share this file. */
export const ITERATIONS = 210_000;

export const b64 = (u: Uint8Array) => { let s = ""; for (const c of u) s += String.fromCharCode(c); return btoa(s); };
export const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export const random = (n: number) => crypto.getRandomValues(new Uint8Array(n));

export async function derive(pass: string, salt: Uint8Array, iterations = ITERATIONS): Promise<Uint8Array> {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pass), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations }, base, 256);
  return new Uint8Array(bits);
}

const aes = (raw: Uint8Array, use: KeyUsage) =>
  crypto.subtle.importKey("raw", raw as BufferSource, "AES-GCM", false, [use]);

/** Passphrases are typed on a phone: ignore case, spaces and dashes. */
export const normalize = (pass: string) => pass.toLowerCase().replace(/[\s-]/g, "");

export async function seal(value: unknown, pass: string): Promise<string> {
  const salt = random(16), iv = random(12);
  const key = await aes(await derive(normalize(pass), salt), "encrypt");
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv: iv as BufferSource }, key, new TextEncoder().encode(JSON.stringify(value)));
  return JSON.stringify({ v: 1, salt: b64(salt), iv: b64(iv), ct: b64(new Uint8Array(ct)) });
}

/** Throws on a wrong passphrase or a damaged file. */
export async function unseal<T>(text: string, pass: string): Promise<T> {
  const f = JSON.parse(text) as { v: number; salt: string; iv: string; ct: string };
  if (f.v !== 1) throw new Error("Unknown file version");
  const key = await aes(await derive(normalize(pass), unb64(f.salt)), "decrypt");
  const out = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(f.iv) as BufferSource }, key, unb64(f.ct) as BufferSource);
  return JSON.parse(new TextDecoder().decode(out)) as T;
}
