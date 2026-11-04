# Practice (private)

Couples wellness practice app (private). No analytics. App code only is public; all session content stays in the owner's private Dropbox. See DESIGN.md.

- `npm run dev` / `npm run preview` serves on the LAN (`--host`) for the phone.
- Private content (full scripts, video list) is read at runtime from `~/Dropbox/Apps/CouplesPractice/` (override with `COUPLES_CONTENT_DIR`) and served at `/private/`. It is not in git.
- Data (progress, notes) is in the phone's localStorage only.
- `npm run check` before every commit.
