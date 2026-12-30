# Shift Rhythm

Sleep, habits, friends and goals, planned around a rotating shift roster.

Most apps assume your days look the same. On early / late / night / 12-hour weekend rotations, they don't. Shift Rhythm starts from the roster and works out everything else from it: when to sleep, nap and stop caffeine, how much of each habit is realistic today, and when you're actually free to see people.

**Live app:** https://shadykadry.github.io/shift-rhythm/ · **[Try it with sample data](https://shadykadry.github.io/shift-rhythm/?demo)**

![Today screen](docs/screenshot-today.png)

## What it does

| Screen | What you get |
|--------|--------------|
| **Today** | Next 24 hours (alarm, leave for work, last caffeine, wind-down, lights out), warnings on quick turnarounds, a morning "how did you sleep?" check-in, today's habit targets, who you're overdue to see, a 7-day sleep/shift timeline. |
| **Roster** | Paint shifts onto a month calendar, paste a whole row from the work roster spreadsheet (`F S Na T Ts LT NL`, `/` off, `U` Urlaub), fill a repeating pattern like `E E L L N N - - - -`, or import an `.ics` calendar file. Monthly hours split into night (20–06), Sunday and Berlin public-holiday hours, to check your payslip. A **work ledger**: log what you really worked (late finishes, Springer call-ins and where you were sent), set your contract hours to see overtime for the month and a running balance, and export the month as CSV. An **Urlaub balance**: days left this year from your allowance, carried-over days and the `U` days on the roster. |
| **Habits** | Minimum targets per shift type (5 pages on a night, 25 on a day off). Rest days don't break streaks. Sleep stats by shift type with suggested rule changes and a copy-ready question for any chatbot, guided 5/10/15-minute stretching routines (one fits a shift break at the desk), a metronome that logs guitar practice, a song repertoire, and one-tap **suggested habits** (Spanish with Duolingo, Guitar) with targets per shift type. |
| **People** | How often you want to see each person, who's overdue, free 3h+ windows in the next two weeks, and a ready-to-paste "here's when I'm free" message for WhatsApp. |
| **Goals** | 12-month goals, this quarter's focus, and a 15-minute weekly review with an automatic summary of the week. |
| **TV** | A big glanceable view for a tablet or Fire TV (`#/tv`), or a read-only synced TV link. |
| **Settings** | Sleep rules (set caffeine hours to 0 to hide the cut-off, or turn the light and sleep tips off), shift types, theme, backup/restore, calendar export, and optional sync between devices. |

How the sleep plan is worked out: [docs/SLEEP-RULES.md](docs/SLEEP-RULES.md). This is general sleep-hygiene guidance for shift workers, not medical advice.

<p>
  <img src="docs/screenshot-habits.png" width="49%" alt="Habits screen with sleep stats by shift">
  <img src="docs/screenshot-roster.png" width="49%" alt="Roster screen">
  <img src="docs/screenshot-people.png" width="49%" alt="People screen">
</p>

## Install on your phone

Open the live app in Chrome on Android → menu → **Add to Home screen**. It works offline after the first visit.

## Your data

- Stored in your browser (`localStorage`). No account and no server of mine.
- **Settings → Export backup** saves everything as JSON. **Import backup** restores it on any device.
- **Synced copy or server backup?** Those are encrypted. `node scripts/unlock-backup.mjs home.json` asks for your sync passphrase and writes a file any of the apps can import (for that app's own data).
- **Two devices:** changes made on both since the last sync are combined. If both changed the same thing, the newer one wins.
- **Optional sync** (Settings → Sync): keeps phone, tablet and TV in step through a *secret gist* on your own GitHub account, using a classic token with only the `gist` scope. Set a **passphrase** and the gist holds only AES-256-GCM-encrypted data, so the link alone shows nothing readable; without one, secret gists are unlisted but readable by anyone with the link. The token and passphrase never leave the device. A read-only TV link shows the synced data on a Fire TV without a token.
- **Settings → Export to calendar** writes an `.ics` file with shifts and sleep blocks (plus a wind-down reminder) for the next 60 days. Import it into Google or Samsung Calendar so your watch reminds you.

## Run locally

Requires Node 20+. No dependencies to install.

```bash
npm start        # http://localhost:5173
npm test         # unit tests (node --test)
npm run icons    # regenerate PNG icons
```

Add `?demo` to the URL to load sample data that is never saved.

## Project structure

```
index.html  manifest.webmanifest  sw.js
css/styles.css
js/
  app.js          routing, state updates, theme
  store.js        persistence, import/export
  planner.js      sleep rules (pure, tested)
  habits.js       targets and streaks (pure, tested)
  people.js       contact due dates (pure, tested)
  ics.js          calendar export (pure, tested)
  ics-import.js   roster import from .ics (pure, tested)
  roster-paste.js roster import from a pasted spreadsheet row, control-room shift set (pure, tested)
  checkins.js     sleep check-in stats (pure, tested)
  advice.js       settings suggestions from check-ins (pure, tested)
  availability.js free-times message (pure, tested)
  stretch.js      stretching routines and timing (pure, tested)
  hours.js        monthly hours, actual times, overtime, CSV, Berlin holidays (pure, tested)
  leave.js        Urlaub balance (pure, tested)
  sync.js         optional GitHub Gist sync (tested against a fake API)
  crypto.js       passphrase encryption for sync (Web Crypto, tested)
  dates.js        date/time helpers
  components.js   shared HTML (timeline, chips)
  demo.js         ?demo sample data
  views/          one file per screen (practice.js = metronome + repertoire)
tests/            node:test suites
scripts/          dev server, icon generator
docs/             plan, sleep rules, architecture, screenshots
```

More detail: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Roadmap

- [x] Sync between phone, tablet and TV via a secret GitHub Gist (v1.2)
- [x] Import the roster from a calendar `.ics` file (v1.1)
- [x] Paste the roster row from the work spreadsheet, with the control-room shift codes and Urlaub (v1.6)
- [x] Morning check-in with sleep stats per shift type (v1.1)
- [x] Guitar repertoire and metronome (v1.1)
- [x] Ease bedtime earlier before early shifts (v1.1)
- [x] Urlaub balance, off switches for tips and caffeine (v1.9)
- [x] Work ledger: actual hours, call-ins, overtime, CSV (v1.10)
- [x] Suggested habits: Spanish and Guitar in one tap (v1.11)
- [ ] Wind-down notifications (the calendar export's reminders cover this for now)
- [x] Suggest sleep-rule changes from check-in data (v1.2)
- [x] Shareable free-times message, guided stretching, monthly hours summary (v1.3)
- [x] Passphrase encryption for synced data (v1.4)
- [x] Unwind time per shift type, used by the sleep suggestions (v1.4)
- [x] "Ask a chatbot about my sleep": a copy-ready question, no API (v1.5)

## Changelog

See [CHANGELOG.md](CHANGELOG.md).

## License

[MIT](LICENSE)
