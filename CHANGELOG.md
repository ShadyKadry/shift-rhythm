# Changelog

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
