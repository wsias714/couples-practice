import { test } from "node:test";
import assert from "node:assert/strict";
import { buildTimeline, totalSec, stepAt, mergeSessions, type Session } from "./session.ts";

const s: Session = {
  id: "a", title: "A", theme: "calming",
  steps: [
    { id: "1", region: "x", stroke: "s", durationSec: 100, pressure: 3, script: "hi" },
    { id: "2", region: "y", stroke: "s", durationSec: 60, pressure: 3, script: "yo" },
  ],
};

test("tempo scales steps with a floor", () => {
  assert.equal(totalSec(buildTimeline(s, 1)), 160);
  assert.equal(totalSec(buildTimeline(s, 0.5)), 50 + 30);
  assert.equal(totalSec(buildTimeline(s, 0.1)), 40);
});

test("stepAt finds the active step", () => {
  const tl = buildTimeline(s, 1);
  assert.equal(stepAt(tl, 0), 0);
  assert.equal(stepAt(tl, 100), 1);
  assert.equal(stepAt(tl, 160), -1);
});

test("mergeSessions overrides by id and drops junk", () => {
  const out = mergeSessions([s], [{ ...s, title: "B" }, { id: 5 }, null]);
  assert.equal(out.length, 1);
  assert.equal(out[0].title, "B");
});

test("gate flag survives merge", () => {
  const g: Session = { ...s, id: "g", steps: [{ ...s.steps[0], gate: true }] };
  assert.equal(mergeSessions([], [g])[0].steps[0].gate, true);
});
