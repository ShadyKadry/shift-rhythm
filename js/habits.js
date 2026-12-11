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
