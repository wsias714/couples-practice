/* Locked backup to the app's private Dropbox folder, and the laptop job's feeds coming back.
   The app is the only writer of state.enc; the job is the only writer of daily.enc and coach.enc. */
import * as dbx from "./dropbox.ts";
import { seal, unseal } from "./crypto.ts";
import { hasContent, merge, upgrade, type Data } from "./model.ts";
import type { Daily, Weekly } from "./feeds.ts";

const PASS = "practice.bk.pass";
const REV = "practice.bk.rev";
const FEEDS = "practice.feeds";

export const passphrase = () => localStorage.getItem(PASS) ?? "";
export const setPassphrase = (v: string) => {
  v.trim() ? localStorage.setItem(PASS, v.trim()) : localStorage.removeItem(PASS);
  localStorage.removeItem(REV);
};
export const ready = () => dbx.isConnected() && !!passphrase();

export class WrongPassphrase extends Error {
  constructor() { super("That passphrase does not open the backup on Dropbox."); }
}

/** False when the laptop job has written a file that this passphrase cannot open (a typo). */
export async function matchesLaptop(pass: string): Promise<boolean> {
  const t = await dbx.readText("/daily.enc");
  if (!t) return true;
  try { await unseal(t, pass); return true; } catch { return false; }
}

async function remote(): Promise<{ data: Data; rev: string } | null> {
  const f = await dbx.readWithRev("/state.enc");
  if (!f) return null;
  try { return { data: upgrade(await unseal(f.text, passphrase())), rev: f.rev }; }
  catch { throw new WrongPassphrase(); }
}

/**
 * Save the locked copy. Never overwrites a copy this device has not seen: if Dropbox holds
 * something else (new phone, reinstall), the two are merged and the merge is returned.
 */
export async function push(data: Data): Promise<Data | null> {
  if (!ready()) return null;
  let rev = localStorage.getItem(REV);
  let out = data;
  for (let attempt = 0; attempt < 3; attempt++) {
    if (!rev) {
      const r = await remote();
      if (r) { out = merge(data, r.data); rev = r.rev; }
    }
    if (!hasContent(out)) return null;
    const sealed = await seal(out, passphrase());
    const next = await dbx.write("/state.enc", sealed, rev);
    if (next) {
      localStorage.setItem(REV, next);
      await dbx.write(`/backups/state-${new Date().getDay()}.enc`, sealed, "overwrite").catch(() => {});
      return out === data ? null : out;
    }
    rev = null; // someone else wrote it: read, merge, try again
  }
  throw new Error("Backup kept changing; try again.");
}

export async function restore(local: Data): Promise<Data | null> {
  const r = await remote();
  if (!r) return null;
  localStorage.setItem(REV, r.rev);
  return merge(local, r.data);
}

export type Feeds = { daily: Daily | null; weekly: Weekly | null };

export function cachedFeeds(): Feeds {
  try { return { daily: null, weekly: null, ...JSON.parse(localStorage.getItem(FEEDS) ?? "{}") }; }
  catch { return { daily: null, weekly: null }; }
}

export async function pullFeeds(): Promise<Feeds> {
  const have = cachedFeeds();
  if (!ready()) return have;
  const get = async <T>(path: string, old: T | null) => {
    try { const t = await dbx.readText(path); return t ? await unseal<T>(t, passphrase()) : old; }
    catch { return old; }
  };
  const out = { daily: await get("/daily.enc", have.daily), weekly: await get("/coach.enc", have.weekly) };
  localStorage.setItem(FEEDS, JSON.stringify(out));
  return out;
}
