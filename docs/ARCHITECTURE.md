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
  repertoire:[{ id, title, artist, bpm, status: 'learning'|'playable'|'polished', notes }]  // v1.1
}
```

Fields added in v1.1 are filled in from defaults by `migrate()`, so v1.0 backups import fine. A breaking schema change means bumping `version` and adding a step in `migrate()` in `store.js`.

## Rendering
`app.js` keeps a hash router (`#/today`, `#/roster`, …). Each render builds a fresh `<section>`, so listeners attached by `onAction` / `onForm` never pile up. Today and TV re-render every minute unless an input has focus.

## Metronome
`views/practice.js` uses a look-ahead scheduler: a 25 ms timer queues clicks on the Web Audio clock about 120 ms ahead. Timers jitter, but the audio clock doesn't, so the beat stays steady. Its state lives at module level, so it keeps playing while the screen re-renders.

## Offline
`sw.js` is network-first with a cache fallback: always fresh online, still works offline. Bump `VERSION` in `sw.js` when adding files.

## Deploy
`.github/workflows/pages.yml` runs the tests, copies only the app files into `_site/`, and publishes to GitHub Pages.
