import { initFeedback } from "./lib/feedback.js";

/** Shared Feedback widget, no transport: items stay on this device and the panel offers email.
    Not registered in the central ledger (privacy). Opened from the top bar, the lock screen and Settings. Never put session notes in feedback. */
let opener: (() => void) | null = null;
export const openFeedback = () => opener?.();
export function startFeedback() {
  opener = initFeedback({ app: "couples", fab: false }).open;
}
