// Habit targets and streaks. Pure functions, no DOM.
//
// A habit has a minimum target per shift code ("E", "L", ...) plus "off".
// A target of 0 is a rest day: it neither counts nor breaks a streak.

import { addDays, daysBetween } from './dates.js';

export const OFF = 'off';

export function targetFor(habit, shiftCode) {
  const key = shiftCode || OFF;
  return Number(habit.targets?.[key] ?? habit.targets?.[OFF] ?? 0);
}

export function amountOn(log, iso, habitId) {
  return Number(log?.[iso]?.[habitId] ?? 0);
}

/** { target, amount, done } where done is null on a rest day. */
export function statusOn(habit, log, roster, iso) {
  const target = targetFor(habit, roster[iso]);
  const amount = amountOn(log, iso, habit.id);
  return { target, amount, done: target > 0 ? amount >= target : null };
}

/**
 * Consecutive required days met, counting back from today.
 * An unfinished today doesn't break the streak (the day isn't over yet).
 */
export function streak(habit, log, roster, todayIso, maxDays = 366) {
  let count = 0;
  for (let k = 0; k < maxDays; k++) {
    const iso = addDays(todayIso, -k);
    if (habit.createdAt && daysBetween(habit.createdAt, iso) < 0) break;
    const s = statusOn(habit, log, roster, iso);
    if (s.done === null) continue;
    if (s.done) count++;
    else if (k > 0) break;
  }
  return count;
}

/** Required days met over the `days` days ending on endIso. */
export function completion(habit, log, roster, endIso, days) {
  let done = 0;
  let required = 0;
  for (let k = 0; k < days; k++) {
    const iso = addDays(endIso, -k);
    if (habit.createdAt && daysBetween(habit.createdAt, iso) < 0) break;
    const s = statusOn(habit, log, roster, iso);
    if (s.done === null) continue;
    required++;
    if (s.done) done++;
  }
  return { done, required, rate: required ? done / required : null };
}

/**
 * One-tap habits. Targets per shift: `work` on normal shifts, `hard` on nights
 * and 12-hour shifts (0 = rest day there), `off` on days off.
 */
export const HABIT_PRESETS = [
  { id: 'spanish', name: 'Spanish (Duolingo)', unit: 'min', work: 5, hard: 5, off: 15, why: 'One lesson on work days, a bit more on days off.' },
  { id: 'guitar', name: 'Guitar', unit: 'min', work: 15, hard: 0, off: 30, why: 'Practice on normal shift days and days off; nights and long shifts are rest days.' },
];

const minsOf = (hm) => (hm ? Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5)) : null);

/** A habit's targets for your shift templates: nights and shifts of 11h+ get `hard`. */
export function presetTargets(preset, templates) {
  const targets = {};
  for (const t of templates) {
    const s = minsOf(t.start);
    const e = minsOf(t.end);
    if (s == null || e == null) { targets[t.code] = preset.off; continue; }
    const length = (e - s + 1440) % 1440;
    targets[t.code] = e < s || length >= 11 * 60 ? preset.hard : preset.work;
  }
  targets[OFF] = preset.off;
  return targets;
}

/** Presets you don't have yet (matched by the first word of the name). */
export const missingPresets = (habits) => HABIT_PRESETS.filter((p) => !habits.some((h) => h.name.toLowerCase().includes(p.name.split(' ')[0].toLowerCase())));
