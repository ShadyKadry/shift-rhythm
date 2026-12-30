# Architecture

## Principles
- **No build step, no dependencies.** Plain ES modules served as-is. Anything that runs on GitHub Pages runs locally with `npm start`.
- **Pure logic, thin views.** `planner.js`, `habits.js`, `people.js`, `checkins.js`, `ics.js`, `ics-import.js` and `dates.js` never touch the DOM and are unit-tested with `node --test`. Views turn state into HTML and wire up events.
- **One state object.** `store.js` loads one versioned JSON document from `localStorage`. Views change it only through `ctx.update(mutator)`, which saves and re-renders.

## Data flow

```
roster + templates + settings ──► buildPlan() ──► { days, sleeps, shifts, events }
                                                         │
          Today / Roster / People / TV  ◄────────────────┘
habits + habitLog + roster ──► statusOn / streak / completion ──► Today, Habits, Goals review
people ──► dueInfo / sortByDue ──► Today, People, TV
```

## Time model
Dates are `YYYY-MM-DD` strings. Times are **absolute minutes**: `dayIndex * 1440 + minutes since midnight`, wall-clock. Overnight arithmetic is plain addition, and nothing depends on the machine's timezone, so tests behave the same everywhere.

## State shape (`shift-rhythm:v1`)

```js
{
  version: 1,
  settings:  { sleepNeed, commute, getReady, unwind, windDown, caffeineHours,
               preferredBedtime, recoverySleep, preNightNap, theme },
  templates: [{ code, name, start, end, color }],
  roster:    { '2027-01-04': 'E' },
  habits:    [{ id, name, unit, createdAt, targets: { E: 10, ..., off: 25 } }],
  habitLog:  { '2027-01-04': { [habitId]: amount } },
  people:    [{ id, name, everyDays, lastContact, contacts: [], notes }],
  goals:     [{ id, area, title, outcome, quarterFocus, done, createdAt }],
  reviews:   [{ id, date, wins, slipped, focus, reachOut, energy, summary }],
  checkins:  { '2027-01-05': { quality: 1-5, hours, fellAsleep: minutes, snoozed } },  // v1.1
  repertoire:[{ id, title, artist, bpm, status: 'learning'|'playable'|'polished', notes }],  // v1.1
  updatedAt: 1765500000000   // v1.2, last local change, for sync
}
```

Fields added in v1.1 are filled in from defaults by `migrate()`, so v1.0 backups import fine. A breaking schema change means bumping `version` and adding a step in `migrate()` in `store.js`.

## Rendering
`app.js` keeps a hash router (`#/today`, `#/roster`, …). Each render builds a fresh `<section>`, so listeners attached by `onAction` / `onForm` never pile up. Today and TV re-render every minute unless an input has focus.

## Metronome
`views/practice.js` uses a look-ahead scheduler: a 25 ms timer queues clicks on the Web Audio clock about 120 ms ahead. Timers jitter, but the audio clock doesn't, so the beat stays steady. Its state lives at module level, so it keeps playing while the screen re-renders.

## Sync (optional)
`sync.js` talks to the GitHub REST API (`/gists`) directly from the browser; GitHub allows this via CORS. One file, `shift-rhythm.json`, holds the whole state.

- **Two devices:** `merge.js` keeps the last copy this device had in common with the gist and compares both sides with it. Changes from both devices are kept; if both changed the same field, the newer one wins. `ctx.update()` stamps `state.updatedAt` on every local change, which shows who changed something. A merge is saved on the device first and uploaded by the next round.
- **When:** on app start, when the app becomes visible again, and 3 s after any change (debounced).
- **Joining:** connecting with an existing gist id always takes the remote copy, never pushes.
- **Secrets:** the token (and passphrase, if set) live under their own localStorage key (`shift-rhythm:sync`), outside the state, so they are never exported or uploaded.
- **Encryption (optional):** `crypto.js` derives an AES-256-GCM key from the passphrase with PBKDF2-SHA256 (600,000 iterations, random 16-byte salt) and encrypts the whole state with a fresh 12-byte IV per upload. The gist then holds a JSON envelope (`shiftRhythmEncrypted`, `kdf`, `iterations`, `cipher`, `salt`, `iv`, `data`). GCM is authenticated, so a wrong passphrase or tampering fails instead of producing garbage. A sync always reads before it writes, so a device without the right passphrase stops at the read and never overwrites the encrypted copy. If a device finds unencrypted data while it has a passphrase, the passphrase was removed elsewhere and it follows. The encrypted TV link carries the passphrase in the URL fragment (`#/tv?key=…`), which browsers don't send to servers; the TV stores it and strips it from the address bar.
- **TV link:** `?gist=<id>` loads the gist without a token (secret gists are readable by id), in memory only, refreshing every 5 minutes.
- **Tests:** `tests/sync.test.js` runs against a fake of the gist API. The real API was checked only for an unauthenticated read (a 404 for a made-up id, which also confirms CORS). Creating and updating a real gist needs your token, so that path is still untested against real GitHub.

## Offline
`sw.js` answers from the files stored at install, all from one version, so the app opens at once with a weak signal or none. Bump `VERSION` in `sw.js` (and `package.json`) with every change: browsers then download the new version in the background, and `js/updates.js` reloads a page nobody has touched yet or shows a Reload button. While developing, use the browser's "Update on reload" for service workers. `tests/offline.test.js` checks that every file is listed.

## Deploy
`.github/workflows/pages.yml` runs the tests, copies only the app files into `_site/`, and publishes to GitHub Pages.
