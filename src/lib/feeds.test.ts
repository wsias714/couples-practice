import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanDaily, cleanWeekly, parseReply } from "./feeds.ts";

test("junk replies are refused", () => {
  assert.equal(parseReply("sorry, no"), null);
  assert.equal(cleanDaily({}, "2027-01-01", [], [], "now"), null);
  assert.equal(cleanWeekly({ headline: "x" }, "2027-01-01"), null);
});

test("a fenced reply is read, trimmed and capped", () => {
  const r = parseReply('```json\n{"ideas":[{"cat":"weird","text":"a","why":"b"},{"text":""}],"askAbout":["q"],"answers":[{"id":"1","a":"yes"},{"id":"9","a":"no"}]}\n```')!;
  const out = cleanDaily(r, "2027-01-01", [{ id: "1", q: "ok?" }], [], "now")!;
  assert.equal(out.ideas.length, 1);
  assert.equal(out.ideas[0].cat, "do");
  assert.deepEqual(out.answers, [{ id: "1", q: "ok?", a: "yes", at: "now" }]);
});
