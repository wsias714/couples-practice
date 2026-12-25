/* Passcode screen. It stops a casual look; it does not encrypt what is on the device. */
import { b64, derive, random, unb64 } from "./crypto.ts";

const KEY = "practice.lock";
export const hasPasscode = () => !!localStorage.getItem(KEY);
export const clearPasscode = () => localStorage.removeItem(KEY);

export async function setPasscode(code: string) {
  const salt = random(16);
  localStorage.setItem(KEY, JSON.stringify({ salt: b64(salt), hash: b64(await derive(code, salt, 100_000)) }));
}

export async function checkPasscode(code: string): Promise<boolean> {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "") as { salt: string; hash: string };
    return b64(await derive(code, unb64(s.salt), 100_000)) === s.hash;
  } catch { return false; }
}
