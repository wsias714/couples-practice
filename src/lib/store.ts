// Everything the owner types lives here, on the device. The only copy that leaves is the
// passphrase-locked backup (backup.ts).
import { empty, upgrade, type Data } from "./model.ts";

const KEY = "practice.v1";
export * from "./model.ts";

export function load(): Data {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...empty(), startedAt: Date.now() };
    const parsed = JSON.parse(raw);
    // Keep the untouched original once, from before the app grew.
    if (parsed.updatedAt === undefined && !localStorage.getItem(`${KEY}.old`)) localStorage.setItem(`${KEY}.old`, raw);
    const d = upgrade(parsed);
    return d.startedAt ? d : { ...d, startedAt: Date.now() };
  } catch { return empty(); }
}
export function save(d: Data) { localStorage.setItem(KEY, JSON.stringify(d)); }
export function erase() { localStorage.removeItem(KEY); }
