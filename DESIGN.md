# Couples Practice: design

Status: built. Private, adult, consensual couples use only. Sections 1-6 are the original massage design; where they differ, the revisions at the end win.

**Privacy rules (fixed):** local or on the owner's own device only. No public GitHub Pages, no GitHub remote, no analytics. Not in Bench's mirror snapshot, projects book, Asana, automations descriptions or any shared doc; the only registry text allowed is the one line "Couples wellness practice app (private)". No names of family members in code or files: the other person is always "partner". Progress and notes stay on the device (localStorage or a local file). Hosting is not chosen; the owner decides (see Decisions).

## 1. Curriculum: 12 weeks

**Cadence:** two practice sessions a week (about 45-60 min each) plus one 10-minute solo drill (hand and body mechanics, no partner needed). One session is "technique" (new material), one is "flow" (run the whole sequence so far, with timing). Every fourth week is a lighter consolidation week. Each session ends with a 3-question debrief logged on-device: what felt good, what to change, what to try next.

| Weeks | Theme | Content |
|---|---|---|
| 1 | Foundations | Consent and comfort check-in ritual, setting (warmth, light, privacy, oil, towels), your own body mechanics, hand warm-up. Stroke vocabulary: effleurage (long gliding), kneading, gentle compression. |
| 2 | Back, part 1 | Prone positioning, draping, lower and mid back with effleurage and kneading; pressure scale 1-10 and how to ask for it. |
| 3 | Back, part 2 | Upper back, shoulders, neck base; transitions between strokes; pacing and breathing in sync. |
| 4 | Consolidation | Full back sequence, 20 min, timed. First "guided" run using app cues. |
| 5 | Legs and feet | Calves, hamstrings, feet; safe pressure around joints; areas to avoid (varicose veins, bruises, injuries). |
| 6 | Arms, hands, scalp, face | Slow, low-pressure work; the "restorative" end of the range. |
| 7 | Front body, restorative | Supine draping; chest wall, abdomen (light, clockwise), thighs; comfort boundaries. |
| 8 | Consolidation | Full-body restorative run, 60 min, timed, partner gives feedback. |
| 9 | Touch quality | Slow touch, intention, varying speed and pressure, using stillness and breath; the sensual register of the same strokes. Partner communicates preferences, you record them. |
| 10 | Sequencing and rhythm | Designing a session: theme (calming, energizing, sensual), arc (arrive, deepen, linger, close). |
| 11 | Guided dry run | Fully voice-guided session, you following the app; one change per run. |
| 12 | Graduation | Two full guided sessions at different themes; review of notes. |

**"Ready to give guided sessions" means all of these:**
1. Can run the consent/comfort check-in and the stop/adjust protocol without looking at notes.
2. Has completed two full 60-minute sessions in the last three weeks with the partner rating comfort 8/10 or higher and no unaddressed stops.
3. Can adapt a session live: change pressure, skip a region, shorten to 30 minutes, with no awkward gaps.
4. Has a personal "preferences card" for the partner (pressure, areas to favor, areas to avoid, music, temperature) that the partner has reviewed and agreed is accurate.
5. Uses good body mechanics for 60 minutes without his own pain.

**Safety content in curriculum (every week):** when not to massage (fever, acute injury, skin conditions, pregnancy-specific cautions, blood clots or varicose veins, recent surgery, anything a doctor has restricted). The app states it is not medical advice and is not a substitute for a licensed massage therapist or clinician.

## 2. Session format for voice-guided massages

A session is a JSON/TS data file: an ordered list of **steps**, each with `id`, `region`, `durationSec`, `pressure` (1-10 suggested), `stroke`, `script` (what is spoken), and optional `cue` (breath/check-in). The runner shows a large timer, current step text, next step preview, and Pause / Stop / Adjust buttons.

**Phases**
1. **Pre-session check-in (3-5 min, required, cannot be skipped).** Spoken and on-screen: "Is now a good time? Anything hurting today? Anything off-limits tonight? Preferred pressure? Temperature and music OK?" Both people agree; partner's answers are saved on the device as the session's `preferences`. Agreement is explicit (a "we're both ready" tap).
2. **Settling (2 min).** Three slow breaths, hands resting, no strokes yet.
3. **Body steps (typically 8-14 steps of 3-8 min).** Each step: announce region and stroke, then mostly silence.
4. **Pacing.** The voice speaks at the start of a step and then at most once or twice in it. Silence is the default; no continuous talking. A "tempo" setting scales step lengths (quick 30 min / standard 60 min).
5. **Breathing cues.** Every 8-10 minutes: "Match your hands to your partner's breathing for a few breaths."
6. **Check-in cues.** Every ~10 minutes and at each region change: "Check in: pressure good, lighter, or deeper?" The partner answers in words or a thumbs signal; the app pauses its timer for 10 seconds.
7. **Stop/adjust protocol.** Always visible: **Stop** (ends touch immediately, session pauses, no questions asked), **Adjust** (lighter, deeper, slower, skip this area, change position), **Slow down**. Spoken once at the start: "You can say stop or adjust at any time, for any reason, and the answer is always yes." A stop is never logged as a failure.
8. **Closing (3-5 min).** Slow, light, stationary hands, then lift off gradually.
9. **Aftercare (5-10 min).** Water, warmth, a few quiet minutes. Debrief: 3 questions (felt good / change / next time). No problem-solving in the first 10 minutes. Notes stay on-device.

**Tone and content rules for scripts:** instructional, calm, tasteful, and non-graphic. Scripts name techniques, regions of the body that are standard in massage training, pressure, pace and breath. The "sensual" theme (weeks 9+) is expressed through pace, intention, stillness and attentiveness, not explicit description. No pornographic language anywhere. **Update:** the target is 10 core 20-minute sessions (7 rejuvenation, 3 sensual). Step scripts, session content and the video list live in the owner's private Dropbox app folder, not in this repo. Steps with a consent prompt hold until the partner says yes or the step is skipped. Feedback opens from Settings, on-device with email only.

## 3. Voice approach

- **First choice: the browser's Web Speech API (`speechSynthesis`)** on the phone. Free, offline-capable on iOS/Android system voices, no data leaves the device. Quality varies; let the owner pick a voice and rate in Settings.
- **Fallback if the phone voices are too robotic:** pre-rendered audio files from a free offline TTS (Piper or similar) generated on this machine and stored with the app (local only, sizes are small for short scripts). Same step-runner, just plays files instead.
- **Not used without the owner's yes and a cost estimate:** any paid cloud TTS (ElevenLabs, OpenAI, Google, etc.). If wanted later, the estimate is character count of scripts times the vendor's per-character price; for ~10 sessions of ~1,500 words each it is typically a few dollars one-time with pre-rendering.
- Screen stays awake during a session (Wake Lock API); audio ducks when a check-in is asked; background-tab speech reliability on iOS must be tested on a real phone.

## 4. YouTube: link and embed only

Rules: never download, rip or copy videos or captions. Link out or use the standard YouTube embed (`youtube-nocookie.com/embed/<id>`) inside the "Learn" tab. Videos are suggestions that **the owner must vet before they go in the app**. Search snippets show titles but I have **not watched any of these and could not confirm presenter credentials** from the snippets; the credential notes below are only what the search descriptions said. Confirm on the channel's About page. Only the app UI; no video data stored.

**Topic A: Full-body basics for couples**
1. A Couples Massage Tutorial For Beginners: https://www.youtube.com/watch?v=7wC127JjoNI
2. Neroli How-To: At-Home Couples Massage (described as a spa massage therapist demo): https://www.youtube.com/watch?v=H19mL3Tqa9I
3. How to Give your Partner a Relaxing Full Body Massage, Body Sanctum Day Spa (therapist-led per description): https://www.youtube.com/watch?v=pTWR_5FHQk0
4. The Making Of A 15-minute Couples Massage Routine (MELT): https://www.youtube.com/watch?v=YTGm2oBu-fk
5. How To Massage Basics (described as a licensed massage therapist, full-body series): https://www.youtube.com/watch?v=DAhGer-qUDM

**Topic B: Back, neck and shoulders**
1. How to massage your partners upper back and neck: A guide by a Professional Massage Therapist: https://www.youtube.com/watch?v=sP5SmDftmQo
2. How To Massage Your Partner's Lower Back, Massage Monday 97: https://www.youtube.com/watch?v=oE6hjgv08jM
3. FULL BACK MASSAGE TUTORIAL: https://www.youtube.com/watch?v=51QhmAzBDFM
4. Neck and Shoulder Massage Technique (Neck Pain): https://www.youtube.com/watch?v=mtGhR8o7mpQ
5. Professional Shoulder and Neck Massage Tutorial (Seated): https://www.youtube.com/watch?v=pbMknJhexiM

**Topic C: Feet and legs**
1. Detailed Foot Massage: Tutorial (massage therapist and author Maureen Abson per description): https://www.youtube.com/watch?v=pIw4xPWYuC8
2. Foot Massage Techniques: https://www.youtube.com/watch?v=2vrezMYKpsk
3. Pro Foot Massage Techniques: https://www.youtube.com/watch?v=PCt_Bcx8WsI
4. How to Give a Foot Massage: Step-by-Step Guide: https://www.youtube.com/watch?v=SFrc1EvQ80k
5. Couples Foot Massage Technique, Dual Reflexology Therapy Demonstration: https://www.youtube.com/watch?v=NZEoQ6pl9-M

**Topic D: Body mechanics (protect your own hands and back)**
1. Proper Body Mechanics for Massage Therapists: https://www.youtube.com/watch?v=3sofPSarS50
2. ESSENTIAL Massage Therapy Body Mechanics for Back/Thumb/Wrist: https://www.youtube.com/watch?v=WzymXKOQaxg
3. Body Mechanics for Massage Therapists, Get 1CE Free: https://www.youtube.com/watch?v=w8567yv8xLk
4. Proper Body Mechanics Demonstration: https://www.youtube.com/watch?v=asP4qZ0bx4w

**Topic E: Touch, intimacy and communication (couples-education; non-explicit only)**
1. Sensate Focus Therapy for Couples [sex therapist explains]: https://www.youtube.com/watch?v=qgowtw2ZLn4
2. Using Sensate Focus to Improve Intimacy: https://www.youtube.com/watch?v=1YK6SSVOF-I
3. Does SENSATE FOCUS Work? Learn From A Sex Therapist!: https://www.youtube.com/watch?v=2IeKn5GB5B0
4. The 7 Best Intimacy Exercises for Couples (described as a licensed psychotherapist): https://www.youtube.com/watch?v=YMUpTaRhuGM
5. The Ultimate Guide to Couples Massage (presented by a sex-education officer at a products company, which is promotional; vet or skip): https://www.youtube.com/watch?v=IB2sJ4_PJu8

Note: several Topic E results are promotional or make a point of recommending a certified sex therapist. None of them clearly covers consent check-ins; the app's own check-in (section 2) covers that. the owner should skip any video with an explicit or sensationalized title. Clickbait and explicit-titled videos are excluded. A certified professional (e.g. AASECT sex therapist or a licensed massage therapist) is the right route for anything beyond relaxation and connection.

In the app, the Learn tab stores only `{topic, title, url, vetted: bool, note}`. the owner's vetting flips `vetted` and only vetted ones show.

## 5. Scheduling

- Sessions are scheduled inside the app (day, time, duration, theme). No server.
- Optional calendar reminder: write an event on the owner's personal calendar (not the work account), **no attendees, `sendUpdates=none`**.
- **Only when the owner approves each batch.** The app does not create calendar events on its own; it generates a proposed list ("Practice: 7pm Tue, 60 min") that the owner confirms in a Claude thread, which then runs the the calendar CLI commands.
- Event titles stay neutral: "Practice session" with no description. No words that reveal the app's purpose, because the personal calendar syncs to other devices and mirrors into Omarchy's calendar JSON (`calendar-events.json`).

## 6. App shape

- **Phone PWA**, React + Vite, TS, like the other Sias apps. Tabs: **Today** (next session, start), **Plan** (12-week curriculum, checkable), **Session** (runner with voice), **Learn** (vetted video list), **Notes** (debriefs, preferences card), **Settings** (voice, rate, wake lock, data export/erase).
- **Data:** `localStorage` only, plus manual export/import to a local JSON file the owner chooses to save. **No Dropbox sync by default** (APPS.md item 2 does not apply: sensitive; if the owner wants backup, use an encrypted local export). Nothing is synced to Bench or the mirror.
- **Feedback button (APPS.md item 9):** `_shared/feedback/` is meant to send to a central ledger via Dropbox or Bench, which conflicts with the privacy rules. Proposed approach: use the "no Dropbox, no server" mode from the README (`initFeedback({ app })` with no transport): items stay on the device and the panel offers email. The wording of the button is neutral, and I'd suggest that registration in `feedback-apps.json` be skipped or use the neutral one-line label, **the owner's call** (see Decisions). Feedback text must never carry session notes.
- **Registry:** one neutral line only: "Couples wellness practice app (private)". Not in `apps.md`'s detail, not in Bench's `projects/`, not in automations.
- **Repo:** `~/Projects/couples-practice`, `git init` done, local only, no remote. `.gitignore`: `node_modules`, `dist`, `.local/`, `.claude/`, any exports.
- **Hosting (open):** options are (a) run `vite preview` on this machine and open it on the phone over the home LAN or Tailscale, (b) a private, auth-gated Cloudflare Pages site (Access gate, per the `cloudflare` skill), (c) a local-only file/APK-style install. Nothing is chosen.
- **Tests/check:** `npm run check` (test + typecheck + build), including a test that the session runner can never start without the consent check-in and that Stop always works.

## Decisions needed from the owner

1. **Hosting:** LAN/Tailscale from this machine (simplest, most private; phone must be on that network), or a private Cloudflare Access-gated site (works anywhere, more setup)? I recommend the first for now.
2. **YouTube list:** Which of the suggested videos should I treat as vetted? (I haven't watched them; credentials are unconfirmed.) Or should you vet them yourself and send me the keepers?
3. **Feedback button vs. privacy:** keep the Feedback button on-device with email only (no ledger), or register with the central ledger anyway? I recommend on-device only.
4. (Minor) Voice: start with the phone's built-in speech and judge the quality, with Piper pre-rendered audio as the next step. OK?

## Revision (2026-11-04): spouses, not clients
The app is for a married couple. Consent is taken as given, so the app has no check-in screen, consent gates or draping content. Sessions run hands-free after a 15 s lead-in; Stop/Pause/Skip are optional controls. Learn holds guides plus unvetted suggested videos the owner keeps or hides in-app. Voice: Kokoro clips rendered on the owner's machine (`tools/make_audio.py`), cached on the phone from Dropbox.

## Revision (2026-12-25): one app for the whole practice
The massage course is now one section ("Level up") of a wider app, hosted on GitHub Pages with a Dropbox app folder.

- **Tabs:** Today, Noticed, Ideas, Dates, Level up. A Sunday check-in picks at most two plans; unfinished ones expire.
- **No scoring.** No streaks, points or counts of affection, touch or the partner's response. After quiet weeks the app offers less, not more.
- **The app never writes or sends a message** for the owner.
- **Home is a calendar:** 2 weeks (day by day), 3 months and a year (by week), plus what is coming up. A mark means it happened; there are no totals.
- **Lock:** a passcode on open and after a minute away; a massage session can start without it.
- **Coach:** the laptop job suggests; the owner adds or dismisses. Nothing is added to plans on its own.
- **Reminders:** neutral titles on a calendar that is not shared with anyone.
- **Backup and data flow:** `docs/capture-and-sync.md`.
