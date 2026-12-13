// Morning sleep check-ins: how the sleep that ended this morning went.
// Pure functions, no DOM. The check-in for date D describes the sleep that
// started after day D-1, so results are grouped by D-1's shift ("after a Late").

import { addDays, daysBetween } from './dates.js';

// Stored as minutes; shown as buckets.
export const FELL_ASLEEP = [
  { value: 10, label: 'under 15 min' },
  { value: 22, label: '15–30 min' },
  { value: 45, label: '30–60 min' },
  { value: 75, label: 'over an hour' },
];
export const fellAsleepLabel = (m) => FELL_ASLEEP.find((b) => b.value === m)?.label ?? `${m} min`;

const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

function stats(entries) {
  return {
    count: entries.length,
    quality: avg(entries.map((e) => e.quality).filter(Number.isFinite)),
    hours: avg(entries.map((e) => e.hours).filter(Number.isFinite)),
    fellAsleep: avg(entries.map((e) => e.fellAsleep).filter(Number.isFinite)),
    snoozeRate: entries.length ? entries.filter((e) => e.snoozed).length / entries.length : null,
  };
}

/** Overall stats over the `days` days ending on endIso, plus stats per previous-day shift. */
export function summarize(checkins, roster, templates, endIso, days) {
  const names = new Map(templates.map((t) => [t.code, t.name]));
  const entries = Object.entries(checkins)
    .filter(([iso]) => daysBetween(iso, endIso) >= 0 && daysBetween(iso, endIso) < days)
    // Urlaub, or any code without a shift type, counts as a day off.
    .map(([iso, c]) => ({ ...c, after: names.has(roster[addDays(iso, -1)]) ? roster[addDays(iso, -1)] : 'off' }));

  const groups = new Map();
  for (const e of entries) groups.set(e.after, [...(groups.get(e.after) || []), e]);
  const byShift = [...groups.entries()]
    .map(([code, list]) => ({ code, name: code === 'off' ? 'Day off' : names.get(code) || code, ...stats(list) }))
    .sort((a, b) => (a.quality ?? 9) - (b.quality ?? 9));

  return { ...stats(entries), byShift };
}
