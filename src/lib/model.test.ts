import { test } from "node:test";
import assert from "node:assert/strict";
import { empty, entries, hasContent, nextOccurrence, upcoming, merge, moments, quietWeeks, remove, upgrade, weekKey, type Data } from "./model.ts";

const note = (id: string, text = id) => ({ id, ts: 1, text, kind: "like" as const });
const d = (p: Partial<Data>): Data => ({ ...empty(), ...p });

test("week starts on Sunday", () => {
  assert.equal(weekKey(new Date(2026, 11, 27)), "2026-12-27");
  assert.equal(weekKey(new Date(2027, 0, 2)), "2026-12-27");
});

test("merge keeps both sides, is symmetric and stable", () => {
  const a = d({ updatedAt: 2, notes: [note("a"), note("c", "new")] });
  const b = d({ updatedAt: 1, notes: [note("b"), note("c", "old")] });
  const m = merge(a, b);
  assert.deepEqual(m.notes.map((n) => n.text), ["a", "b", "new"]);
  assert.deepEqual(merge(b, a), m);
  assert.deepEqual(merge(m, m), m);
});

test("a removed item stays removed after a restore", () => {
  const before = d({ updatedAt: 1, notes: [note("a")] });
  const after = { ...remove(before, "notes", "a"), updatedAt: 2 };
  assert.deepEqual(merge(after, before).notes, []);
});

test("older saves upgrade without losing anything", () => {
  const u = upgrade({ debriefs: [{ id: "x" }], prefs: { pressure: 7 } });
  assert.equal(u.debriefs.length, 1);
  assert.equal(u.prefs.pressure, 7);
  assert.equal(u.prefs.favor, "");
  assert.deepEqual(u.notes, []);
});

test("an untouched app has nothing to back up", () => {
  assert.equal(hasContent(empty()), false);
  assert.equal(hasContent(d({ notes: [note("a")] })), true);
});

test("quiet weeks count only whole weeks before this one", () => {
  const now = new Date(2027, 0, 20);
  const ci = (week: string) => ({ week, ts: 1, landed: "", theirWeek: "", repair: "" });
  assert.equal(quietWeeks(empty(), now), 0);
  assert.equal(quietWeeks(d({ checkins: [ci("2027-01-10")] }), now), 0);
  assert.equal(quietWeeks(d({ checkins: [ci("2026-12-20")] }), now), 3);
});

test("moments are words, newest first, last month only", () => {
  const now = new Date(2027, 0, 31);
  const ts = (day: number) => new Date(2027, 0, day).getTime();
  const m = moments(d({
    checkins: [{ week: "w", ts: ts(3), landed: "tea", theirWeek: "", repair: "" }],
    plans: [{ id: "p", week: "w", text: "walk", done: ts(20) }, { id: "q", week: "w", text: "skipped" }],
  }), now);
  assert.deepEqual(m.map((x) => x.text), ["walk", "tea"]);
});

test("yearly occasions roll over, one-off ones expire", () => {
  const o = { id: "o", day: "2020-03-05", title: "t", yearly: true };
  assert.equal(nextOccurrence(o, "2027-03-05"), "2027-03-05");
  assert.equal(nextOccurrence(o, "2027-03-06"), "2028-03-05");
  assert.equal(nextOccurrence({ ...o, yearly: false }, "2027-01-01"), null);
  const u = upcoming(d({ dates: [{ id: "x", day: "2027-03-02", title: "", surprise: true, steps: [] }] }), [o], "2027-03-01", 30);
  assert.deepEqual(u.map((e) => [e.title, e.inDays]), [["Date night", 1], ["t", 4]]);
  const prep = d({ dates: [{ id: "y", day: "2027-03-05", title: "t", surprise: true, steps: [] }] });
  assert.equal(upcoming(prep, [o], "2027-03-01", 30).length, 1);
});

test("calendar entries stop at today and private plans get no mark", () => {
  const ts = new Date(2027, 0, 5, 12).getTime();
  const e = entries(d({
    logs: [{ id: "l", day: "2027-01-04", kind: "say", ts }],
    plans: [{ id: "p", week: "w", text: "a", cat: "private", done: ts }, { id: "q", week: "w", text: "b", done: ts }],
    dates: [{ id: "x", day: "2027-02-01", title: "later", surprise: true, steps: [] }],
  }), "2027-01-06");
  assert.deepEqual(e.map((x) => [x.id, x.lane]), [["p", null], ["q", "do"], ["l", "say"]]);
});
