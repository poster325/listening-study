# Listening Study — genre-label experiment

A web app for a between-subjects music perception experiment. Participants rate how willing they would be to play four unfamiliar instrumental tracks based only on title, neutral artwork and tags. They then listen to each excerpt in full and rate how much they liked it. Condition A shows three descriptive tags plus “Metal”; condition B shows the same three tags without it.

Built with React, TypeScript, Tailwind CSS and Vite. There is no backend: data is stored in the browser (see [Before running across devices](#before-running-across-participants-devices)).

## Running it

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # unit tests (Vitest)
npm run build      # static site in dist/ (relative paths; host anywhere)
```

| URL | Purpose |
| --- | --- |
| `/?code=XXXXXX` | Participant flow (live), using a personal link from the assignment plan. Shows “not open yet” until the configuration is valid. |
| `#/researcher` | Researcher tools (not linked from participant screens). |
| `#/demo?condition=A` or `B` | Demo mode with placeholder content; normally opened from the researcher screen. |
| `#/demo?code=XXXXXX` | Demo of one specific assignment slot (its condition and orders). |

### Deploying (e.g. Vercel)

Import the repository as a Vite project: the build command is `npm run build` and the output directory is `dist`. All routes are hash routes, so no rewrite rules are needed. Until the real stimuli and wording are in place, the root URL shows “not open yet”. Use `<deployment>/#/demo?condition=A`, `#/demo?condition=B` or `#/researcher` to test.

## Adding audio, tags and wording

**Stimuli:** `src/config/stimuli.ts`

1. Put audio files in `public/audio/` and reference them as `audio/<file>.mp3`. Absolute `https://` URLs also work. Excerpts are expected to be 40–60 s; the researcher screen's **Check file** button reports the duration.
2. Fill in exactly three approved `descriptiveTags` per stimulus. Do not include “Metal”: the app adds it for condition A (position set by `extraTagPosition` in `study.ts`).
3. Optional: put neutral artwork in `public/artwork/` and set `artworkUrl`. If it is left empty, every track uses the same built-in neutral artwork.
4. Set `enabled: true` on exactly four stimuli (`tracksPerParticipant`).

Live sessions cannot start unless every enabled stimulus has three nonempty, distinct tags (none equal to the condition tag) and an audio source that looks like an audio file, and exactly four are enabled. The researcher screen lists the problem for each stimulus. Candidates can also be selected on the researcher screen. That selection applies to that browser only; for deployment, copy it into the config file.

**Wording:** `src/config/study.ts`

All participant-facing text lives here: consent text, debrief, question wording, scale labels, and the background questionnaire items and options. The background measures are drafts for review. Any text containing `[EDIT` is a placeholder, and live sessions stay blocked until all of them are replaced. Do not add institutional approval, compensation or data-retention statements unless they are true. Bump `version` whenever you change anything that affects data. A hash of the effective configuration is also stored with every session.

**Demo content:** `src/config/demo.ts`

Demo mode uses generic tags (“Placeholder 1a”) and synthesized 8-second tone patterns generated in the browser. It is marked with a yellow banner, its sessions are stored with `mode = demo`, and it cannot be used for live sessions: the live validator rejects generated audio, and conditions can only be forced in demo mode.

## Randomization and session rules

- **Assignment plan (default):** `STUDY.assignment = { mode: 'schedule', pairs: 24, seed: 20261202 }` in `study.ts` gives 48 slots, 24 per condition. Each slot has a personal link, `<base>/?code=XXXXXX`, which fixes its condition, pre-listening order and listening order. Slots come in pairs (one A, one B) with identical orders. Across the plan, each of the 24 possible orders is used exactly once per condition in each phase, so each track sits in each position 6 times per condition and pre and listening orders are drawn independently. The plan is generated from the seed, so fix `pairs` and `seed` before sending out any links and don't change them during the study.
- **Using the plan:** On `#/researcher`, **Assignment plan** lists every slot, exports the plan as CSV, and copies all links. Issue links in slot order. Conditions stay matched pair by pair if recruitment stops early, but positions are only fully balanced once every pair is complete. Reissue an abandoned slot's link to the next participant. Without a server, “already used” is only detected on the same device, so you need to track which links have been sent yourself.
- **Simple randomization:** Set `mode: 'random'` to drop links and assign each condition 50/50 with `crypto.getRandomValues`, using independent Fisher–Yates shuffles for the orders.
- **Condition:** Assigned once, when the participant ticks both consent boxes and presses Start. The session is saved immediately, so refreshing resumes the same session and never reassigns it.
- **Orders:** Both orders are stored in the session as stimulus IDs. Responses are keyed by stimulus ID, never by screen position, and each transition checks that the answer belongs to the stimulus currently on screen.
- **Phase locks:** Phases only move forward. All four willingness ratings must be submitted before any study audio loads. After that, willingness can no longer be changed (the state machine rejects it). The liking and recognition questions unlock only after a complete playback.
- **Resuming:** Every answer and playback update is saved as it happens. A refresh returns to the same screen with selections intact, and each resume is timestamped.
- **No duplicate submission:** Submission is idempotent per session ID. A completed session cannot be saved over, and a submitted session reopens on the thank-you screen.

Exports include `assignment_method`, `slot`, `pair` and `assignment_code` for each session.

## Playback measurement

The player (`src/hooks/useExcerptPlayer.ts`) has play/pause, elapsed time, a display-only progress bar and volume, and nothing else. There is no autoplay, scrubbing, skip or speed control.

- **Coverage:** Coverage is built from consecutive media-clock ticks while audio is playing and stored as merged `[start, end]` intervals. Jumps larger than 3 s are logged and not counted.
- **Completion:** A playback counts as complete only if the end of the excerpt is reached and coverage is at least `completionCoverage` (98%) of the duration. If parts were missed, the participant plays it again from the start.
- **Guards:** External seeks (for example from OS media controls) are reverted and logged. Playback-rate changes are reset to 1×.
- **Logged per track:** duration, intervals, covered seconds and ratio, seconds played at zero volume, play/pause/ended/replay/error counts, blocked seeks, and a timestamped event log including volume.
- **Errors:** Loading and playback errors are shown to the participant with a retry button and logged.

The app cannot verify that someone actually listened. It also cannot read the device's system volume, and iOS ignores the in-page volume slider (the app detects this and tells participants to use the hardware buttons). The sound check plays a separate stereo tone (left, right, both) and asks participants to confirm they are wearing headphones; it is not a validated headphone screening test.

## Data and export

Each session record (`src/lib/types.ts`) contains:

- anonymous session ID, study ID, config version and hash, mode, condition and label
- consent timestamp, resume timestamps, user agent
- stimulus snapshot: IDs, titles, descriptive tags and the exact displayed tag text
- both presentation orders
- willingness, liking and recognition, each with time shown, first response, final submit, response times in ms and number of changes
- playback record per track (see above) and sound-check playtime
- background answers, completion status and timestamps

No names or emails are collected.

Export from `#/researcher`:

- **Ratings CSV:** one row per participant × recording, long format. Includes condition, displayed tags, both positions, all ratings, response times and playback coverage.
- **Sessions CSV:** one row per participant, with the background questionnaire.
- **Full JSON:** every session including playback event logs.

Incomplete sessions are included with `session_status = in_progress` and `phase_reached`. A rating that was selected but never submitted is exported as empty. Demo sessions are excluded unless you tick the include box. CSVs are UTF-8 with a BOM for Excel, and free-text cells that start with `=`, `+`, `-` or `@` get a leading `'` to prevent spreadsheet formula injection.

## Before running across participants' devices

**Browser-only storage does not collect data across devices.** Each participant's responses stay in their own browser's `localStorage`, and the researcher screen only sees sessions from the browser it is opened in. As built, the app is suitable for piloting, demos, or lab use on dedicated machines, where you export from each machine and use **Prepare device for a new participant** between people.

To collect data online you still need:

1. **A server-backed store.** Implement the `SessionStore` interface in `src/lib/storage.ts` (`loadActive`, `setActive`, `save`, `submit`, `list`, `deleteSessions`) against an API, then swap it in at `src/lib/runtime.ts`. Keep a session pointer client-side so refresh recovery still works. Make `submit` idempotent on the server (unique session ID, reject writes after completion).
2. **Server-side tracking of used links** if you need to prevent repeat participation across devices.
3. **Real access control for the researcher screen and exports.** The `#/researcher` route is hidden but not secured: anyone who knows the URL can open it, and on a shared device that includes viewing and exporting stored data.
4. **Hosting** over HTTPS for the app and the approved audio files.
5. **Final consent and debrief text and data-handling statements**, as approved for the study, plus a decision on how withdrawal requests are handled (participants see a session code to quote).
6. **A pilot on target devices and browsers**, especially iOS Safari and Android Chrome, with the real 40–60 s excerpts.

## Verification

`npm test` runs 36 tests in `src/lib/*.test.ts` covering:

- the assignment plan: 48 slots, 24 per condition, matched pairs, every order once per condition per phase, each track 6× per position, unique reproducible codes, and slots mapping correctly into sessions and exports
- assignment persists across a simulated reload, and conditions can only be forced in demo
- “Metal” appears only in condition A, and everything else is identical between conditions
- condition split is about 50/50 over 6,000 sessions, and the two orders are independent
- every answer stays mapped to its stimulus across shuffled orders, checked through to the CSV rows
- phase locks: no rating before the sound check, only the current track can be answered, double-click submits are rejected, no willingness changes after listening starts, ratings stay locked until a complete playback, and completion cannot be undone
- duplicate submission and writes after submission are rejected
- coverage merging, gaps, replays and clamping
- config validation (tag count, empty tags, condition tag, audio source, enabled count, `[EDIT]` placeholders)
- CSV escaping and formula-injection guard; incomplete sessions are exported with empty cells

A manual run of the full demo flow in a browser also confirmed: consent, sound check, pre-listening cards, a refresh mid-card (selection kept), a refresh mid-excerpt (ratings stayed locked; coverage kept), full playback unlocking the ratings, replay counting, background questions, submission, a reload after completion, and an export whose values matched the answers entered. It also covered condition B tags, the mobile layout, and the visible error and retry for a missing audio file.

## Project layout

```
src/config/        study.ts (wording, options), stimuli.ts (candidates), demo.ts
src/lib/           session.ts (state machine), storage.ts (adapter), export.ts,
                   validation.ts, coverage.ts, random.ts, schedule.ts, runtime.ts, audioGen.ts
src/hooks/         useExcerptPlayer.ts (playback + coverage)
src/participant/   one component per phase
src/researcher/    researcher tools
```
