import { initFeedback } from "./lib/feedback.js";
import { isConnected, write } from "./lib/dropbox.ts";

/** Shared Feedback widget (see ~/Projects/_shared/feedback). Items go to the app's Dropbox folder, feedback/<id>.json;
    offline or signed out, they wait on the device and are sent later. */
let opener: (() => void) | null = null;
export const openFeedback = () => opener?.();
export function startFeedback() {
  opener = initFeedback({
    app: "couples",
    fab: false, // opened from the top bar, the passcode screen and Settings
    version: __BUILD__,
    upload: async (item) => {
      if (!isConnected()) throw new Error("not connected to Dropbox");
      await write(`/feedback/${item.id}.json`, JSON.stringify(item), null); // a conflict means an earlier try stored it
    },
  }).open;
}
