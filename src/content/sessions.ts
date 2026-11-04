import type { Session } from "../lib/session.ts";

// Starter session only. Fuller scripts live in Dropbox (Apps/CouplesPractice/sessions.json), not git.
export const BUILTIN: Session[] = [
  {
    id: "back-20",
    title: "Back, 20 min (starter)",
    theme: "restorative",
    steps: [
      { id: "settle", region: "Whole body", stroke: "Rest hands", durationSec: 90, pressure: 1,
        script: "Rest your hands on the back. Take three slow breaths together." },
      { id: "glide", region: "Back", stroke: "Long gliding strokes", durationSec: 240, pressure: 3,
        script: "Begin long, slow gliding strokes along the back, light pressure." },
      { id: "lower", region: "Lower back", stroke: "Kneading", durationSec: 240, pressure: 4, checkIn: true,
        script: "Move to the lower back. Slow, gentle kneading. Check in: pressure good, lighter, or deeper?" },
      { id: "mid", region: "Mid and upper back", stroke: "Gliding and gentle circles", durationSec: 240, pressure: 4,
        script: "Work up the back with slow circles beside the spine, never on it." },
      { id: "shoulders", region: "Shoulders", stroke: "Kneading", durationSec: 210, pressure: 4, checkIn: true,
        script: "Shoulders now. Slow kneading. Match your hands to your partner's breathing." },
      { id: "close", region: "Whole back", stroke: "Light long strokes", durationSec: 120, pressure: 2,
        script: "Slow, light strokes. Then rest your hands, and lift them off gradually." },
    ],
  },
];
