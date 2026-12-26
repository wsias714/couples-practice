# CLAUDE.md
Private adult couples wellness practice app: a phone PWA plus a small weekly job on the owner's laptop (`desktop/coach.ts`).

- The repo holds app code only (public is OK) and NEVER session scripts, starter lists, lessons or personal notes. No names (use "partner").
- Content lives in Dropbox `Apps/Practice-wsias/`, not git. Scripts stay instructional, tasteful and non-graphic.
- Privacy: no analytics. Notes stay on the phone; the only copy that leaves is passphrase-locked (`state.enc`). Network use is Dropbox, and the laptop job's Claude call. Claude only: no other model provider. Nothing about the app's content goes in Asana, Bench, email or a shared calendar. App feedback is the exception: it is handled like any app's (central ledger).
- Never read `~/.config/practice/key`, or print decrypted app data, into a chat.
- Who writes which file, and the job: `docs/capture-and-sync.md`. Design: DESIGN.md.
- Run `npm run check` before commits. A push to `main` deploys.
