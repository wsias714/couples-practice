/* Data shape and pure logic. No browser APIs here: the laptop coach job imports this too. */

export type Debrief = { id: string; ts: number; sessionId: string; good: string; change: string; next: string; comfort: number };
export type Appt = { id: string; whenISO: string; sessionId: string; note: string };

export type NoteKind = "asked" | "mentioned" | "guess" | "like" | "dislike";
export type Note = { id: string; ts: number; text: string; kind: NoteKind; confirmed?: number };
export type Cat = "say" | "do" | "date" | "touch" | "private";
export type Idea = { id: string; cat: Cat; text: string; tag?: string };
export type Plan = { id: string; week: string; text: string; done?: number; note?: string };
export type Todo = { id: string; text: string; done: boolean };
export type DateNight = { id: string; day: string; title: string; surprise: boolean; steps: Todo[]; after?: string };
export type CheckIn = { week: string; ts: number; landed: string; theirWeek: string; repair: string };
export type Question = { id: string; q: string; ts: number };

export type Data = {
  weeksDone: Record<number, boolean>;
  guidesRead: Record<string, boolean>;
  debriefs: Debrief[];
  appts: Appt[];
  prefs: { pressure: number; favor: string; avoid: string; music: string; temp: string };
  voice: { name: string; rate: number; clip: string };
  voiceCmds: boolean;
  startedAt: number;
  updatedAt: number;
  notes: Note[];
  ideas: Idea[];
  hidden: string[];
  plans: Plan[];
  dates: DateNight[];
  checkins: CheckIn[];
  week: { heavy: string; good: string };
  rituals: { goodbye: string; hello: string };
  questions: Question[];
  dismissed: string[];
  coachPrivate: boolean;
  askedMonth: string;
  reviewSeen: boolean;
  gone: string[];
};

export const empty = (): Data => ({
  weeksDone: {}, guidesRead: {}, debriefs: [], appts: [],
  prefs: { pressure: 5, favor: "", avoid: "", music: "", temp: "" },
  voice: { name: "", rate: 0.9, clip: "nicole" },
  voiceCmds: false,
  startedAt: 0, updatedAt: 0,
  notes: [], ideas: [], hidden: [], plans: [], dates: [], checkins: [],
  week: { heavy: "", good: "" },
  rituals: { goodbye: "Learn one thing about their day", hello: "Greet them before any chores" },
  questions: [], dismissed: [], coachPrivate: false, askedMonth: "", reviewSeen: false, gone: [],
});

/** Fill anything missing from older saves. */
export const upgrade = (raw: unknown): Data => {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<Data>;
  const base = empty();
  const out = { ...base, ...r } as Data;
  for (const k of Object.keys(base) as (keyof Data)[]) {
    if (Array.isArray(base[k]) && !Array.isArray(out[k])) (out as Record<string, unknown>)[k] = [];
  }
  out.prefs = { ...base.prefs, ...r.prefs };
  out.voice = { ...base.voice, ...r.voice };
  out.week = { ...base.week, ...r.week };
  out.rituals = { ...base.rituals, ...r.rituals };
  return out;
};

export const uid = () => Math.random().toString(36).slice(2, 10);

const pad = (n: number) => String(n).padStart(2, "0");
export const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** A planning week runs Sunday to Saturday; its key is that Sunday. */
export const weekKey = (d: Date) => dayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() - d.getDay()));
export const weeksBetween = (a: string, b: string) =>
  Math.round((Date.parse(`${b}T12:00:00`) - Date.parse(`${a}T12:00:00`)) / (7 * 864e5));

export const plansFor = (d: Data, now: Date) => d.plans.filter((p) => p.week === weekKey(now));
export const checkedIn = (d: Data, now: Date) => d.checkins.some((c) => c.week === weekKey(now));

/** Whole weeks, before this one, with neither a check-in nor a finished plan. 0 for a new user. */
export function quietWeeks(d: Data, now: Date): number {
  const active = [...d.checkins.map((c) => c.week), ...d.plans.filter((p) => p.done).map((p) => p.week)];
  const last = active.sort().at(-1) ?? (d.startedAt ? weekKey(new Date(d.startedAt)) : "");
  return last ? Math.max(0, weeksBetween(last, weekKey(now)) - 1) : 0;
}

export const nextDate = (d: Data, now: Date) =>
  [...d.dates].filter((x) => x.day >= dayKey(now)).sort((a, b) => a.day.localeCompare(b.day))[0];

/** The owner's own words from the last `days` days, newest first. Never a count. */
export function moments(d: Data, now: Date, days = 31): { ts: number; text: string }[] {
  const from = now.getTime() - days * 864e5;
  return [
    ...d.checkins.filter((c) => c.landed.trim()).map((c) => ({ ts: c.ts, text: c.landed })),
    ...d.plans.filter((p) => p.done).map((p) => ({ ts: p.done as number, text: p.note?.trim() || p.text })),
    ...d.dates.filter((x) => x.after?.trim()).map((x) => ({ ts: Date.parse(`${x.day}T20:00:00`), text: `${x.title}: ${x.after}` })),
  ].filter((m) => m.ts >= from && m.ts <= now.getTime() + 864e5).sort((a, b) => b.ts - a.ts);
}

export const hasContent = (d: Data) =>
  !!(d.notes.length || d.ideas.length || d.plans.length || d.dates.length || d.checkins.length ||
    d.debriefs.length || d.questions.length || Object.values(d.weeksDone).some(Boolean) ||
    Object.values(d.guidesRead).some(Boolean) || d.week.heavy || d.week.good || d.prefs.favor || d.prefs.avoid);

/** Remove by id and remember it, so a restore never brings it back. */
export function remove(d: Data, key: "notes" | "ideas" | "plans" | "dates" | "appts" | "questions", id: string): Data {
  return { ...d, [key]: (d[key] as { id: string }[]).filter((x) => x.id !== id), gone: [...d.gone, id].slice(-500) };
}

function union<T>(newer: T[], older: T[], key: (t: T) => string, gone: Set<string>): T[] {
  const m = new Map<string, T>();
  for (const x of older) m.set(key(x), x);
  for (const x of newer) m.set(key(x), x);
  return [...m.values()].filter((x) => !gone.has(key(x))).sort((a, b) => key(a).localeCompare(key(b)));
}

/** Non-destructive merge of two copies. Single-value fields come from the more recently changed one. */
export function merge(a: Data, b: Data): Data {
  const aNewer = a.updatedAt > b.updatedAt || (a.updatedAt === b.updatedAt && JSON.stringify(a) >= JSON.stringify(b));
  const [n, o] = aNewer ? [a, b] : [b, a];
  const gone = new Set([...a.gone, ...b.gone]);
  const none = new Set<string>();
  const id = (x: { id: string }) => x.id;
  const starts = [a.startedAt, b.startedAt].filter(Boolean);
  return {
    ...n,
    weeksDone: { ...o.weeksDone, ...n.weeksDone },
    guidesRead: { ...o.guidesRead, ...n.guidesRead },
    startedAt: starts.length ? Math.min(...starts) : 0,
    reviewSeen: a.reviewSeen || b.reviewSeen,
    debriefs: union(n.debriefs, o.debriefs, id, gone),
    appts: union(n.appts, o.appts, id, gone),
    notes: union(n.notes, o.notes, id, gone),
    ideas: union(n.ideas, o.ideas, id, gone),
    plans: union(n.plans, o.plans, id, gone),
    dates: union(n.dates, o.dates, id, gone),
    questions: union(n.questions, o.questions, id, gone),
    checkins: union(n.checkins, o.checkins, (c) => c.week, none),
    hidden: union(n.hidden, o.hidden, String, none),
    dismissed: union(n.dismissed, o.dismissed, String, none),
    gone: [...gone].sort().slice(-500),
  };
}
