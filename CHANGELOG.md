# Changelog

## 1.11.1 (2026-12-23)
- Joining sync on another device now also makes Home, Workout Log, Reading Log and Exam Study take their synced copy the first time, and keeps a copy of what the device had.

## 1.11.0 (2026-12-20)
- **Suggested habits** on Habits: Spanish (Duolingo) and Guitar in one tap, with targets per shift type (nights and 12-hour shifts are rest days for guitar).

## 1.10.2 (2026-12-20)
- Import backup and Choose .ics file: the file picker no longer greys out files on Android phones, which often save them without a file type. Files the app can't read are still rejected with a message.

## 1.10.1 (2026-12-20)

- Phone fixes: the sleep check-in stars no longer make Today scroll sideways; the delete button stays on its row in the work ledger.
- Demo (`?demo`) shows logged hours, a call-in, overtime and Urlaub.
- README covers the work ledger and Urlaub balance.

## 1.10.0 (2026-12-20)

- Work ledger on Roster → Hours: log what you really worked (start, end, called in on a Springer day, where you were sent). Hours and night, Sunday and holiday surcharge hours use the actual times. Set your contract hours per week to see overtime this month and a running balance. Export the month as CSV.

## 1.9.0 (2026-12-20)

- Urlaub balance on Roster: days left this year (allowance + carried over − used − planned U days), with a warning when planned leave is more than you have.
- Tips and caffeine can be turned off: "Show light and sleep tips" in Settings, and caffeine hours 0 hides the "Last caffeine" time.

## 1.8.2 (2026-12-13)
- **Home button** in the top bar: one tap back to [Home](https://shadykadry.github.io/), the page with all your apps.

## 1.8.1 (2026-12-13)

### Fixed
- **Google Calendar showed every shift an hour late** (Frühschicht 07–15 instead of 06–14). Calendar times are now marked as Berlin time (TZID=Europe/Berlin with summer-time rules); before, Google read them as UTC.
- The calendar feed now refreshes itself whenever the app syncs and the feed would change (a new day, or a fixed format after an update), not only when your data changes.

## 1.8.0 (2026-12-13)

### Added
- **Google Calendar feed** (Settings → Sync, needs sync on): publishes your shifts (a week back, a year ahead) as a calendar file next to your sync data and gives you a link to subscribe to in Google Calendar (Add calendar → From URL). It updates whenever you sync; Google re-reads it on its own schedule, usually within a few hours. Shifts only by default, sleep times optional. The feed is not encrypted (Google has to read it): it holds shift and sleep times only, no names, notes or goals. Turning it off deletes the file.

## 1.7.0 (2026-12-13)

### Changed
- **Easier sync on a second device**: paste a token and your passphrase and the app finds your synced data on GitHub by itself. No gist id to copy any more (the field is still there, optional). It asks before replacing this device's data with the synced copy.

## 1.6.1 (2026-12-13)

### Changed
- Springer (Ts) days are worked from home: commute 0, so no early alarm or "Leave for work". A Ts shift type added by 1.6.0 is updated automatically unless you set its commute yourself.

## 1.6.0 (2026-12-13)

### Added
- **Paste from the roster spreadsheet** (Roster): copy your whole row from the Excel roster and paste it. One cell per day; `/` is a day off, `U` is Urlaub, empty cells stay unplanned, and the name and totals columns are ignored. A confirmation shows what will change before anything is saved. A roster link (`#/roster?from=…&row=…`) fills the form in for you.
- **Control-room shift types**, added on first import: F Frühschicht 06–14, S Spätschicht 14–22, Na Nachtschicht 22–06, LT Langer Tag 06–18, NL Lange Nacht 18–06, T Tagschicht (home office, flexible hours: 09–17 by default, no commute), Ts Springer (on call; otherwise a normal 09–17 day from home). The example types become these in place (E → F, L → S, N → Na, WD → LT, WN → NL), keeping their colours, unwind times, habit targets and painted days.
- **Commute per shift type** (Settings → Shift types), like unwind time. T (home office) has 0 min: no "Leave for work" and no early alarm for a commute. A roster link can also set your default commute (`&commute=45`).
- **Urlaub** (`U`) as a brush on the calendar. It shows on the roster and counts as a day off everywhere else (sleep plan, habits, hours, sleep stats, Cloud Study).

### Fixed
- Saving a shift type turned its code into capitals (Na → NA, Ts → TS), so it no longer matched the roster spreadsheet. Codes are now kept as typed; duplicates are still caught regardless of case.
- Saving a shift type with the unwind box empty stored 0 minutes instead of using the default.

## 1.5.0 (2026-12-12)

### Added
- **Ask a chatbot about my sleep** (Habits → Sleep): copies a question with your sleep check-in stats, shift times, sleep settings and next 14 days, to paste into any chatbot you already use. No API or key, and the app sends nothing itself. No names, people, goals or notes are included.

## 1.4.0 (2026-12-12)

### Added
- **Passphrase encryption for sync** (Settings → Sync). With a passphrase, the gist holds only AES-256-GCM-encrypted data (key from PBKDF2-SHA256, 600k iterations), so the gist link alone reveals nothing. Set it when connecting or later; change or remove it any time. A device without the right passphrase asks for it and never uploads in the meantime. The TV link carries the passphrase after the `#`, which browsers never send to a server.
- **Unwind time per shift type** (Settings → Shift types), e.g. 90 min only after Lates. Sleep suggestions now change only the shift type that's causing trouble.

### Fixed
- "More unwind time" suggestions for night shifts didn't change the plan: day sleep after a night always started 20 min after getting home. Night shift types now use their own unwind time, and suggestions start from the 20 min.
- No more unwind suggestions for days off, where there's no shift to unwind from.

## 1.3.0 (2026-12-12)

### Added
- **Share when you're free** (People): a ready-to-paste message listing your free times for the next 14 days, optionally weekends or evenings only and addressed to one person. Copy, or Share on phones. Times already past are never offered.
- **Guided stretching** (Habits): three routines (5 min at the desk, 10 min wind-down, 15 min full body) with a countdown, cues, a beep between steps and the screen kept awake. Finished minutes are added to the Stretching habit.
- **Hours this month** (Roster): scheduled hours from the roster, split into night (20–06), Sunday and Berlin public-holiday hours (Dec 24/31 from 14:00), with a copyable summary. Shifts count toward the month they start in.

## 1.2.0 (2026-12-12)

### Added
- **Sync between devices** (Settings → Sync, off by default). Uses a secret gist on your own GitHub account and a classic token with only the `gist` scope. Changes upload a few seconds after you make them; opening or returning to the app pulls newer data. A device joining an existing gist always takes the synced copy, so stale data can't overwrite it. The token stays on the device and is never in backups or the gist.
- **Read-only TV link** (`?gist=<id>#/tv`): shows the synced data on a Fire TV or tablet without a token and refreshes every 5 minutes. Nothing is saved on that device.
- **Sleep suggestions** on Habits → Sleep: after a few check-ins the app proposes one concrete settings change at a time (more unwind time, more sleep, earlier wind-down) with an Apply button. An applied suggestion rests for a week so new nights can show whether it helped.
- **Backup reminder** on Today when there's no sync and no backup in the last 2 weeks.

## 1.1.0 (2026-12-12)

### Added
- **Morning sleep check-in** on Today: quality, hours, time to fall asleep, snoozed. Habits → Sleep shows the results grouped by the shift you slept after, worst first, so you can see which shifts hurt your sleep. The weekly review includes the week's average.
- **Calendar roster import** (Roster → Import from a calendar): reads an `.ics` file and matches events to your shift types by time, or by title for all-day entries (also German: Früh, Spät, Nacht).
- **Metronome** with tap tempo and beats per bar. Stopping it logs the minutes to the Guitar habit.
- **Guitar repertoire**: songs move from Learning → Can play → Polished; one tap sets the metronome to a song's tempo.
- **Easing in before early shifts**: on a free day before the day before an early shift, bedtime moves up to 1h earlier instead of jumping 2h+ in one night.

### Fixed
- Calendar export didn't escape commas or semicolons in shift names.
- Pluralisation in a few messages ("1 day overdue").

### Changed
- GitHub Actions updated to Node 24 versions (no more deprecation warnings).

## 1.0.0 (2026-12-12)
First release: Today, Roster, Habits, People, Goals, Settings, TV view, offline PWA, JSON backup, calendar export.
