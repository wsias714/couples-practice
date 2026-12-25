# Practice (private)

Couples wellness practice app (private). No analytics. App code only is public; all content stays in the owner's private Dropbox. See DESIGN.md.

- `npm run dev` / `npm run preview` serves on the LAN (`--host`) for the phone.
- Private content is read at runtime from `~/Dropbox/Apps/Practice-wsias/` (override with `COUPLES_CONTENT_DIR`) and served at `/private/`. It is not in git.
- Data is on the phone, with a passphrase-locked backup in Dropbox. See `docs/capture-and-sync.md`.
- Laptop job: `node desktop/coach.ts` (`--dry-run` shows which sources it can read). Timer units in `systemd/`.
- `npm run check` before every commit.
