export type Step = {
  id: string;
  region: string;
  stroke: string;
  durationSec: number;
  pressure: number; // suggested 1-10
  script: string; // spoken at step start
  checkIn?: boolean; // ask a pressure check-in before this step
  gate?: boolean; // needs an explicit yes from the partner before this step starts
};

export type Session = {
  id: string;
  title: string;
  theme: "restorative" | "calming" | "energizing" | "sensual";
  steps: Step[];
};

export type Checkin = { goodTime: boolean; offLimits: string; pressure: number; bothReady: boolean };

export type TimelineItem = { kind: "step"; step: Step; startSec: number; endSec: number };

/** tempo scales step lengths (0.5 = half length). Minimum step is 20 s. */
export function buildTimeline(session: Session, tempo: number): TimelineItem[] {
  let t = 0;
  return session.steps.map((step) => {
    const d = Math.max(20, Math.round(step.durationSec * tempo));
    const item: TimelineItem = { kind: "step", step, startSec: t, endSec: t + d };
    t += d;
    return item;
  });
}

export function totalSec(tl: TimelineItem[]): number {
  return tl.length ? tl[tl.length - 1].endSec : 0;
}

/** Index of the step active at elapsed seconds, or -1 when finished. */
export function stepAt(tl: TimelineItem[], elapsed: number): number {
  return tl.findIndex((i) => elapsed >= i.startSec && elapsed < i.endSec);
}

/** Merge private sessions over built-in ones by id; ignore malformed entries. */
export function mergeSessions(base: Session[], extra: unknown): Session[] {
  const out = new Map(base.map((s) => [s.id, s]));
  if (Array.isArray(extra)) {
    for (const s of extra) {
      if (s && typeof s.id === "string" && typeof s.title === "string" && Array.isArray(s.steps) && s.steps.length)
        out.set(s.id, s as Session);
    }
  }
  return [...out.values()];
}
