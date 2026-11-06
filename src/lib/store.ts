// All data stays on this device (localStorage). No network, no analytics.
const KEY = "practice.v1";

export type Debrief = { id: string; ts: number; sessionId: string; good: string; change: string; next: string; comfort: number };
export type Appt = { id: string; whenISO: string; sessionId: string; note: string };
export type Data = {
  weeksDone: Record<number, boolean>;
  guidesRead: Record<string, boolean>;
  debriefs: Debrief[];
  appts: Appt[];
  prefs: { pressure: number; favor: string; avoid: string; music: string; temp: string };
  voice: { name: string; rate: number; clip: string };
  voiceCmds: boolean;
};

export const empty = (): Data => ({
  weeksDone: {}, guidesRead: {}, debriefs: [], appts: [],
  prefs: { pressure: 5, favor: "", avoid: "", music: "", temp: "" },
  voice: { name: "", rate: 0.9, clip: "river" },
  voiceCmds: false,
});

export function load(): Data {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...empty(), ...JSON.parse(raw) } : empty();
  } catch { return empty(); }
}
export function save(d: Data) { localStorage.setItem(KEY, JSON.stringify(d)); }
export function erase() { localStorage.removeItem(KEY); }
