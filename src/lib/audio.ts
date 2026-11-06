// Pre-rendered voice clips (made on the owner's machine, stored in the private Dropbox folder).
// Downloaded once, cached on the device, played from cache; the phone's own voice is the fallback.
import * as dbx from "./dropbox.ts";

const CACHE = "practice-audio-v1";
const HASHES = "practice.audio.hashes";
// One shared element: iOS only lets an element play after it was started from a tap, so we unlock it on Begin and reuse it.
const el = new Audio();
let blobUrl = "";
const SILENCE = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";
export function unlockAudio() { try { el.src = SILENCE; void el.play().catch(() => {}); } catch { /* ignore */ } }

const hashes = (): Record<string, string> => { try { return JSON.parse(localStorage.getItem(HASHES) ?? "{}"); } catch { return {}; } };
const url = (voice: string, key: string) => `/clip/${voice}/${key}.mp3`;

/** Download any missing or changed clips for these keys. Returns how many are ready. */
export async function prefetch(voice: string, keys: string[]): Promise<{ ready: number; total: number }> {
  if (!voice || !("caches" in window) || !dbx.isConnected()) return { ready: 0, total: keys.length };
  const cache = await caches.open(CACHE);
  const have = hashes();
  let man: Record<string, string> = {};
  const mk = `practice.audio.manifest.${voice}`;
  try { man = JSON.parse((await dbx.readText(`/audio/${voice}/manifest.json`)) ?? "{}"); localStorage.setItem(mk, JSON.stringify(man)); }
  catch { try { man = JSON.parse(localStorage.getItem(mk) ?? "{}"); } catch { /* ignore */ } }
  let ready = 0;
  for (const k of keys) {
    const want = man[k];
    if (!want) continue;
    const hk = `${voice}/${k}`;
    if (have[hk] !== want || !(await cache.match(url(voice, k)))) {
      try {
        const b = await dbx.readBlob(`/audio/${voice}/${k}.mp3`);
        if (!b) continue;
        await cache.put(url(voice, k), new Response(b, { headers: { "Content-Type": "audio/mpeg" } }));
        have[hk] = want; localStorage.setItem(HASHES, JSON.stringify(have));
      } catch { continue; }
    }
    ready++;
  }
  return { ready, total: keys.length };
}

/** Remove every cached clip and its bookkeeping. */
export async function clearAudio() {
  try { await caches.delete(CACHE); } catch { /* ignore */ }
  localStorage.removeItem(HASHES); Object.keys(localStorage).filter((k) => k.startsWith("practice.audio.manifest")).forEach((k) => localStorage.removeItem(k));
}

export function stopClip() { el.pause(); }

/** Plays a cached clip; resolves false if there is none (caller falls back to device speech). */
export async function playClip(voice: string, key: string): Promise<boolean> {
  stopClip();
  if (!voice || !("caches" in window)) return false;
  const r = await (await caches.open(CACHE)).match(url(voice, key));
  if (!r) return false;
  const next = URL.createObjectURL(await r.blob());
  if (blobUrl) URL.revokeObjectURL(blobUrl);
  blobUrl = next; el.src = next;
  try { await el.play(); return true; } catch { return false; }
}
