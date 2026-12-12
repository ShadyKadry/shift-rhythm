# Changelog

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
