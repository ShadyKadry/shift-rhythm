// Sleep planner: turns a roster into sleep blocks, events and tips.
// Pure functions, no DOM. The rules are explained in docs/SLEEP-RULES.md.

import { dayIndex, isoFromIndex, addDays, parseHM, fmtDuration, fmtDate, MIN_PER_DAY } from './dates.js';

const weekdayName = (iso) => fmtDate(iso, { weekday: 'long' });

export const DEFAULT_TEMPLATES = [
  { code: 'E', name: 'Early', start: '06:00', end: '14:00', color: '#f2b84b' },
  { code: 'L', name: 'Late', start: '14:00', end: '22:00', color: '#5fb3f9' },
  { code: 'N', name: 'Night', start: '22:00', end: '06:00', color: '#4fd1c5' },
  { code: 'WD', name: 'Weekend day 12h', start: '07:00', end: '19:00', color: '#f08a5d' },
  { code: 'WN', name: 'Weekend night 12h', start: '19:00', end: '07:00', color: '#2bb0a2' },
];

// All durations in minutes.
export const DEFAULT_SLEEP = {
  sleepNeed: 450,          // 7h 30m: five 90-minute cycles
  commute: 30,
  getReady: 45,            // wake -> leave the house
  unwind: 60,              // home from a day shift -> earliest bedtime
  windDown: 60,            // screens off, lights dim before bed
  caffeineHours: 6,        // no caffeine this many hours before sleep
  preferredBedtime: '23:30',
  recoverySleep: 210,      // short sleep after the last night shift
  preNightNap: 90,         // one full cycle before the first night
};

/** Minutes between getting home from a night shift and day sleep, unless the shift type sets its own. */
export const POST_NIGHT_UNWIND = 20;

/** Places a shift template on a date. Night-kind shifts run through the small hours. */
export function shiftWindow(template, iso) {
  const day = dayIndex(iso) * MIN_PER_DAY;
  const s = parseHM(template.start);
  const e = parseHM(template.end);
  const crossesMidnight = e <= s;
  const start = day + s;
  const end = day + e + (crossesMidnight ? MIN_PER_DAY : 0);
  // A late shift that ends at 00:30 is still a "day" shift for sleep purposes.
  const kind = crossesMidnight && e >= 4 * 60 ? 'night' : 'day';
  // template.unwind and template.commute (optional) override the global settings for this shift type.
  return { code: template.code, name: template.name, color: template.color, date: iso, start, end, kind, unwind: template.unwind, commute: template.commute };
}

/**
 * Builds the plan for every date from fromIso to toIso (inclusive).
 * Returns { days: Map<iso, {date, shift, warnings, tips}>, sleeps, shifts, events, cfg }.
 */
export function buildPlan({ roster = {}, templates = DEFAULT_TEMPLATES, sleep = {} }, fromIso, toIso) {
  const cfg = { ...DEFAULT_SLEEP, ...sleep };
  const byCode = new Map(templates.map((t) => [t.code, t]));
  const shiftOn = (iso) => {
    const t = byCode.get(roster[iso]);
    return t ? shiftWindow(t, iso) : null;
  };
  const commuteFor = (shift) => shift.commute ?? cfg.commute;
  const wakeBy = (shift) => shift.start - commuteFor(shift) - cfg.getReady;

  const days = new Map();
  const sleeps = [];
  const shifts = [];
  const events = [];

  const addSleep = (block, day) => {
    block.date = day.date;
    sleeps.push(block);
    const { start, end, type } = block;
    if (type === 'main' || type === 'day') {
      if (cfg.caffeineHours > 0) events.push({ at: start - cfg.caffeineHours * 60, kind: 'caffeine', label: 'Last caffeine' });
      events.push({ at: start - cfg.windDown, kind: 'winddown', label: 'Start winding down' });
    }
    const bedLabel = { main: 'Lights out', day: 'Day sleep', recovery: 'Recovery sleep', nap: 'Pre-shift nap' }[type];
    events.push({ at: start, kind: type === 'nap' ? 'nap' : 'bed', label: bedLabel, detail: fmtDuration(end - start) });
    events.push({ at: end, kind: 'wake', label: type === 'nap' ? 'Nap alarm' : 'Alarm' });
  };

  const first = dayIndex(fromIso);
  const last = dayIndex(toIso);

  // Start one day early so sleep that crosses into the first day is included.
  for (let i = first - 1; i <= last; i++) {
    const iso = isoFromIndex(i);
    const prev = shiftOn(addDays(iso, -1));
    const cur = shiftOn(iso);
    const next = shiftOn(addDays(iso, 1));
    const day = { date: iso, shift: cur, warnings: [], tips: [] };

    if (cur) {
      shifts.push(cur);
      if (commuteFor(cur) > 0) events.push({ at: cur.start - commuteFor(cur), kind: 'leave', label: 'Leave for work' });
      events.push({ at: cur.start, kind: 'shift', label: `${cur.name} shift starts` });
      events.push({ at: cur.end, kind: 'shift-end', label: `${cur.name} shift ends` });
    }

    // 1) Coming off a night shift: sleep straight after getting home.
    if (prev?.kind === 'night') {
      const start = prev.end + commuteFor(prev) + (prev.unwind ?? POST_NIGHT_UNWIND);
      let end;
      let type;
      if (cur?.kind === 'night') {
        type = 'day';
        end = start + cfg.sleepNeed;
      } else {
        type = 'recovery';
        end = start + Math.min(cfg.recoverySleep, cfg.sleepNeed);
      }
      if (cur?.kind === 'day') {
        end = Math.min(end, wakeBy(cur));
        if (end - start < 180) day.warnings.push(`${cur.name} shift starts too soon after a night shift to sleep properly.`);
      }
      if (end > start) addSleep({ start, end, type }, day);
      day.tips.push('Coming off a night: sunglasses on the way home, blackout curtains, phone on Do Not Disturb.');
      if (type === 'recovery') {
        day.tips.push('Keep the recovery sleep short, then get outside in daylight. That makes tonight’s sleep easier.');
      }
    }

    // 2) First night shift in a run: nap in the afternoon.
    if (cur?.kind === 'night' && prev?.kind !== 'night') {
      const end = cur.start - 180;
      addSleep({ start: end - cfg.preNightNap, end, type: 'nap' }, day);
      day.tips.push('First night shift: bright light for the first half of the shift, dim it in the last two hours.');
    }
    if (cur?.kind === 'night' && prev?.kind === 'night') {
      day.tips.push('Mid-run night: keep the same day-sleep time as yesterday. A short 20-minute nap before the shift is fine.');
    }

    // 3) Main sleep starting this evening (not on a night shift: then you're at work).
    if (cur?.kind !== 'night') {
      const earliest = cur ? cur.end + commuteFor(cur) + (cur.unwind ?? cfg.unwind) : -Infinity;
      const prefMin = parseHM(cfg.preferredBedtime);
      // A bedtime like 00:30 means after midnight.
      const pref = i * MIN_PER_DAY + prefMin + (prefMin < 12 * 60 ? MIN_PER_DAY : 0);
      let start;
      let end;

      if (next?.kind === 'night') {
        // Stay up later and sleep in before the first night.
        start = Math.max(pref + 60, earliest);
        end = start + cfg.sleepNeed;
        day.tips.push('Night shift tomorrow: go to bed an hour later and sleep in.');
      } else if (next) {
        const wake = wakeBy(next);
        start = Math.max(Math.min(pref, wake - cfg.sleepNeed), earliest);
        end = Math.min(start + cfg.sleepNeed, wake);
        if (wake - cfg.sleepNeed < pref - 60) {
          day.tips.push(`Early start tomorrow: the plan has you in bed ${fmtDuration(pref - start)} before your usual time. Dim lights early.`);
        }
      } else {
        // Free tomorrow. If the day after starts early, ease in: move tonight's
        // bedtime halfway towards tomorrow night's (at most 1h) instead of a big jump.
        let target = pref;
        const after = shiftOn(addDays(iso, 2));
        if (after?.kind === 'day') {
          const tomorrowBed = wakeBy(after) - cfg.sleepNeed - MIN_PER_DAY; // as a time tonight
          const gap = pref - tomorrowBed;
          if (gap > 60) {
            const step = Math.min(60, Math.round(gap / 2 / 15) * 15);
            target = pref - step;
            day.tips.push(`Easing in: bedtime ${fmtDuration(step)} earlier tonight, so the ${after.name.toLowerCase()} shift on ${weekdayName(after.date)} isn’t a shock.`);
          }
        }
        start = Math.max(target, earliest);
        end = start + cfg.sleepNeed;
      }

      if (end > start) {
        addSleep({ start, end, type: 'main' }, day);
        if (end - start < cfg.sleepNeed - 30) {
          day.warnings.push(`Quick turnaround: only ${fmtDuration(end - start)} of sleep possible tonight.`);
        }
      }
    }

    if (cur?.kind === 'day' && cur.start % MIN_PER_DAY < 9 * 60) {
      day.tips.push('Early shift: get bright light right after waking.');
    }

    if (i >= first) days.set(iso, day);
  }

  events.sort((a, b) => a.at - b.at);
  sleeps.sort((a, b) => a.start - b.start);
  return { days, sleeps, shifts, events, cfg };
}

/** Events whose time falls in [from, to). */
export function eventsBetween(plan, from, to) {
  return plan.events.filter((e) => e.at >= from && e.at < to);
}

/** Shift and sleep segments clipped to one calendar day, for the timeline. */
export function segmentsForDay(plan, iso) {
  const dayStart = dayIndex(iso) * MIN_PER_DAY;
  const dayEnd = dayStart + MIN_PER_DAY;
  const clip = (item, kind) => {
    const start = Math.max(item.start, dayStart);
    const end = Math.min(item.end, dayEnd);
    return end > start ? { kind, start: start - dayStart, end: end - dayStart, item } : null;
  };
  return [
    ...plan.shifts.map((s) => clip(s, 'shift')),
    ...plan.sleeps.map((s) => clip(s, s.type === 'nap' || s.type === 'recovery' ? 'nap' : 'sleep')),
  ].filter(Boolean);
}

/**
 * Free windows on a day between `from` and `to` (local "HH:MM"),
 * outside shifts (+ commute) and sleep. Returns [{start, end}] in absolute minutes.
 */
export function freeWindows(plan, iso, { from = '09:00', to = '23:00', minMinutes = 180 } = {}) {
  const base = dayIndex(iso) * MIN_PER_DAY;
  const winStart = base + parseHM(from);
  const winEnd = base + parseHM(to);
  const c = plan.cfg.commute;
  const busy = [
    ...plan.shifts.map((s) => [s.start - (s.commute ?? c), s.end + (s.commute ?? c)]),
    ...plan.sleeps.map((s) => [s.start, s.end]),
  ]
    .filter(([s, e]) => e > winStart && s < winEnd)
    .sort((a, b) => a[0] - b[0]);

  const free = [];
  let cursor = winStart;
  for (const [s, e] of busy) {
    if (s > cursor) free.push({ start: cursor, end: Math.min(s, winEnd) });
    cursor = Math.max(cursor, e);
  }
  if (cursor < winEnd) free.push({ start: cursor, end: winEnd });
  return free.filter((w) => w.end - w.start >= minMinutes);
}
