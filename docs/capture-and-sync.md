# Data, backup and the laptop job

## Who writes what (one writer per file, in the app's Dropbox folder)

| File | Writer | Reader | Locked |
|---|---|---|---|
| `state.enc`, `backups/state-<weekday>.enc` | phone | laptop job | yes |
| `daily.enc`, `coach.enc` | laptop job | phone | yes |
| `feedback/<id>.json` | phone (Feedback button, new files only) | central feedback collector | no |
| `ideas.json`, `occasions.json`, `lessons.json`, `sessions.json`, `guides.json`, `videos.json`, `audio/` | edited by hand or by a thread | phone, job | no |

- Lock: AES-GCM, key from the passphrase (PBKDF2). `src/lib/crypto.ts`, shared by phone and laptop. Laptop copy of the passphrase: `~/.config/practice/key` (made once by `node desktop/setup-key.ts`).
- The app passcode only guards the screen. It does not encrypt what is on the phone.
- Backup: a few seconds after a change. Writes are revision-checked. If Dropbox holds something this phone has not seen, the two are merged (`merge` in `src/lib/model.ts`), never overwritten. Removed items are remembered so a restore does not bring them back. An empty app never writes.
- Size: text only, a few KB a month. Seven rotating daily backups, so no pruning job is needed.
- The Dropbox app needs `files.content.write`. After adding a scope, reconnect in Settings.

## Laptop job (`desktop/coach.ts`, user timer `practice-coach`, Sundays 05:30)

- Reads: the locked backup, `occasions.json`, titles from the owner's main calendar (3 weeks), a local events feed, task names from the projects listed in its config. No mail.
- Calls Claude with no tools, no settings and no saved session: a small model for ideas and answers, a larger one for the coach note. The private list is left out unless the app's toggle is on.
- A failed run retries hourly, up to four starts.
- Writes `daily.enc` (the ideas; it keeps its first name) and `coach.enc`. Pauses the calendar reminders after four quiet weeks and restores them.
- Settings: `~/.config/practice/config.json`. Log with counts only: `~/.local/state/practice/coach.log`.
