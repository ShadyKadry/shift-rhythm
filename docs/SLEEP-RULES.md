# How the sleep plan works

All logic lives in [`js/planner.js`](../js/planner.js) and is covered by [`tests/planner.test.js`](../tests/planner.test.js). Every number below is a setting you can change.

> General guidance for shift workers, not medical advice. If sleep stays poor for weeks, talk to a doctor.

## Shift kinds

A shift that ends at 04:00 or later the next morning is a **night** shift: you're awake through the small hours, so the main sleep moves into the day. Everything else is a **day** shift, including a late shift that ends at 00:30.

## Rules, in order, for each date

### 1. Coming off a night shift
Sleep starts **commute + 20 min** after the shift ends (06:00 → 06:50). A night shift type can set its own unwind time instead of the 20 min (Settings → Shift types).
- Another night tonight → full **day sleep** (7h 30m: 06:50–14:20).
- No night tonight → short **recovery sleep** (3h 30m: 06:50–10:20). Then daylight, so you can sleep normally tonight. A long morning sleep after the last night is the main reason the first night "back" goes badly.
- A day shift later the same day → sleep is cut off at your wake-up time, with a warning if that leaves less than 3h.

### 2. First night shift of a run
A **pre-shift nap** of 90 minutes (one sleep cycle), ending 3 hours before the shift (17:30–19:00 for a 22:00 start).

### 3. Main sleep tonight (when you're not working a night)
- **Earliest bedtime:** shift end + commute + unwind (late shift 22:00 → 23:30). You can't fall asleep straight off a shift. Each shift type can override the unwind time, e.g. 90 min only after Lates; the sleep suggestions on Habits do this for the shift type that's hurting your sleep.
- **Wake-up deadline** if you work tomorrow: shift start − commute − get-ready (early shift 06:00 → 04:45).
- **Night shift tomorrow:** go to bed an hour later than usual and sleep in.
- **Early shift tomorrow:** bedtime = wake-up − sleep need (04:45 − 7h 30m = 21:15).
- **Free tomorrow, early shift the day after:** ease in. Tonight's bedtime moves halfway towards tomorrow night's, at most 1h (23:30 → 22:30 before a 21:15 night). One big jump is harder to fall asleep with than two smaller ones.
- **Otherwise:** your usual bedtime (23:30).

If the earliest bedtime and the wake-up deadline leave less than your sleep need minus 30 minutes, the app warns about a **quick turnaround** (late → early gives 5h 15m).

### 4. Events around each sleep
- **Last caffeine:** 6 hours before sleep (caffeine's half-life is around 5 hours).
- **Wind down:** 60 minutes before: dim lights, screens away.
- **Alarm** at the end of each block.

## Defaults

| Setting | Default |
|---------|---------|
| Sleep need | 7h 30m |
| Usual bedtime | 23:30 |
| Commute | 30 min |
| Wake → leave | 45 min |
| Home → earliest bed | 60 min |
| Wind-down | 60 min |
| No caffeine before bed | 6 h |
| Recovery sleep after nights | 3h 30m |
| Pre-night nap | 90 min |

## Known simplifications

- Times are wall-clock. On the two DST nights a year, sleep spanning the switch is off by an hour.
- Easing in only looks two days ahead and moves bedtime at most 1h. A long run of early shifts after a night week still needs a few days to settle.
- One sleep need for everyone and every day. A morning check-in to tune it is on the roadmap.
