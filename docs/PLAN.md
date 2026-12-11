# Plan: shift-rhythm

**Problem:** rotating Leitstand shifts (early / late / night / 12h weekends) break every routine that assumes fixed hours. Falling asleep and waking take too long, reading and stretching don't stick, and seeing friends is hard to plan.

**Success looks like:** after week one I check the app each evening for "when do I wind down / when's my alarm", I hit my per-shift habit minimums most days, and I've met at least one person I'd been meaning to see.

## Why one app, not six
Ideas #1–#6 from the round-1 list all need the same roster. Separate apps would each need it entered again (browser storage is per site). One app with modules shares the roster for free.

| Idea | Becomes |
|------|---------|
| shift-rhythm | **Today** + **Roster**: sleep plan from the roster |
| shift-habits | **Habits**: minimum targets per shift type |
| fret-log | A default "Guitar" habit (repertoire + metronome on the roadmap) |
| friend-radar | **People**: who's overdue + free windows from the roster |
| goal-compass | **Goals**: 12-month goals, quarter focus, weekly review |
| firestick-board | **TV** view: big-screen layout of today |

## MVP
- [x] Shift templates (editable). Defaults: Early 06–14, Late 14–22, Night 22–06, Weekend day 07–19, Weekend night 19–07.
- [x] Roster: paint days on a month calendar, or fill a repeating pattern.
- [x] Sleep planner: main sleep, day sleep after nights, recovery sleep, pre-night nap, wind-down, caffeine cutoff, alarm, warnings on quick turnarounds.
- [x] Today dashboard: next events, tips, habits, people due, review nudge, 7-day timeline.
- [x] Habits with per-shift minimums and streaks that don't break on rest days.
- [x] People with contact frequency and free windows in the next 14 days.
- [x] Goals + weekly review with an automatic summary of the week.
- [x] TV view.
- [x] JSON export/import, calendar (.ics) export.
- [x] Offline PWA, dark/light theme, mobile-first.

## Stretch
- Device sync (e.g. via a private GitHub Gist) so phone, tablet and TV share data.
- Import the roster from a work calendar / .ics.
- Notifications for wind-down (needs a push setup or a periodic background sync).
- Guitar repertoire list and metronome.
- Sleep-quality check-in each morning to tune the plan.

## Stack
Plain HTML, CSS and JavaScript (ES modules). No build step, no dependencies. Tests use Node's built-in `node:test`.

## Data storage
- `localStorage`, one versioned JSON document (`shift-rhythm:v1`).
- Export/import the whole document as JSON. Export the plan as `.ics` for any calendar.

## File structure
```
index.html              app shell
manifest.webmanifest    PWA manifest
sw.js                   offline cache
css/styles.css
js/app.js               router, rendering, theme
js/store.js             state, persistence, import/export
js/dates.js             date/time helpers (pure)
js/planner.js           sleep planning rules (pure)
js/habits.js            habit targets and streaks (pure)
js/people.js            contact due dates (pure)
js/ics.js               calendar export (pure)
js/ui.js                DOM helpers
js/demo.js              ?demo sample data
js/views/*.js           one file per screen
tests/*.test.js         node --test
scripts/serve.mjs       local dev server
scripts/make-icons.mjs  generates PNG icons
```

## Out of scope
Accounts, a backend, any paid API.
