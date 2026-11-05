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
const url = (key: string) => `/clip/${key}.mp3`;

/** Download any missing or changed clips for these keys. Returns how many are ready. */
export async function prefetch(keys: string[]): Promise<{ ready: number; total: number }> {
  if (!("caches" in window) || !dbx.isConnected()) return { ready: 0, total: keys.length };
  const cache = await caches.open(CACHE);
  const have = hashes();
  let man: Record<string, string> = {};
  try { man = JSON.parse((await dbx.readText("/audio/manifest.json")) ?? "{}"); localStorage.setItem("practice.audio.manifest", JSON.stringify(man)); }
  catch { try { man = JSON.parse(localStorage.getItem("practice.audio.manifest") ?? "{}"); } catch { /* ignore */ } }
  let ready = 0;
  for (const k of keys) {
    const want = man[k];
    if (!want) continue;
    if (have[k] !== want || !(await cache.match(url(k)))) {
      try {
        const b = await dbx.readBlob(`/audio/${k}.mp3`);
        if (!b) continue;
        await cache.put(url(k), new Response(b, { headers: { "Content-Type": "audio/mpeg" } }));
        have[k] = want; localStorage.setItem(HASHES, JSON.stringify(have));
      } catch { continue; }
    }
    ready++;
  }
  return { ready, total: keys.length };
}

/** Remove every cached clip and its bookkeeping. */
export async function clearAudio() {
  try { await caches.delete(CACHE); } catch { /* ignore */ }
  localStorage.removeItem(HASHES); localStorage.removeItem("practice.audio.manifest");
}

export function stopClip() { el.pause(); }

/** Plays a cached clip; resolves false if there is none (caller falls back to device speech). */
export async function playClip(key: string): Promise<boolean> {
  stopClip();
  if (!("caches" in window)) return false;
  const r = await (await caches.open(CACHE)).match(url(key));
  if (!r) return false;
  const next = URL.createObjectURL(await r.blob());
  if (blobUrl) URL.revokeObjectURL(blobUrl);
  blobUrl = next; el.src = next;
  try { await el.play(); return true; } catch { return false; }
}
