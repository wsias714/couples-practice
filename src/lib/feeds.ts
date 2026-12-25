/* The two files the laptop job writes for the app, and the checks on what a model returns.
   The app only reads these; the job only writes them. */
import type { Cat } from "./model.ts";

export type Suggestion = { id: string; cat: Cat; text: string; why: string };
export type Answer = { id: string; q: string; a: string; at: string };
export type Daily = { v: 1; day: string; ideas: Suggestion[]; askAbout: string[]; answers: Answer[] };
export type Weekly = { v: 1; week: string; headline: string; points: string[]; plans: string[]; date: { title: string; why: string } | null };

const str = (x: unknown, max: number) => (typeof x === "string" ? x.trim().slice(0, max) : "");
const list = (x: unknown) => (Array.isArray(x) ? x : []);
const obj = (x: unknown) => (x && typeof x === "object" ? (x as Record<string, unknown>) : {});

/** Pull the JSON object out of a model reply; null if there isn't one. */
export function parseReply(text: string): Record<string, unknown> | null {
  const m = /\{[\s\S]*\}/.exec(text);
  if (!m) return null;
  try { return obj(JSON.parse(m[0])); } catch { return null; }
}

export function cleanDaily(
  r: Record<string, unknown>, day: string, asked: { id: string; q: string }[], previous: Answer[], now: string,
): Daily | null {
  const ideas = list(r.ideas).map(obj).map((x, i) => ({
    id: `${day}-${i}`,
    cat: (["say", "do", "date", "touch"] as const).find((c) => c === x.cat) ?? "do",
    text: str(x.text, 160),
    why: str(x.why, 160),
  })).filter((x) => x.text).slice(0, 4);
  const askAbout = list(r.askAbout).map((x) => str(x, 160)).filter(Boolean).slice(0, 2);
  const replies = new Map(list(r.answers).map(obj).map((x) => [str(x.id, 64), str(x.a, 1200)]));
  const fresh = asked.filter((q) => replies.get(q.id)).map((q) => ({ id: q.id, q: q.q, a: replies.get(q.id) as string, at: now }));
  if (!ideas.length && !askAbout.length && !fresh.length) return null;
  return { v: 1, day, ideas, askAbout, answers: [...fresh, ...previous].slice(0, 8) };
}

export function cleanWeekly(r: Record<string, unknown>, week: string): Weekly | null {
  const headline = str(r.headline, 200);
  const plans = list(r.plans).map((x) => str(x, 160)).filter(Boolean).slice(0, 4);
  if (!headline || !plans.length) return null;
  const d = obj(r.date);
  return {
    v: 1, week, headline, plans,
    points: list(r.points).map((x) => str(x, 300)).filter(Boolean).slice(0, 3),
    date: str(d.title, 100) ? { title: str(d.title, 100), why: str(d.why, 200) } : null,
  };
}
