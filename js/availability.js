// "When am I free?" as a message you can paste into WhatsApp/Signal.
// Pure functions, no DOM.

import { addDays, fmtDate, fmtTime, weekdayMon0 } from './dates.js';
import { freeWindows } from './planner.js';

/** Rounds a free window inward to the half hour, so "14:47" becomes "15:00". */
function tidy({ start, end }) {
  return { start: Math.ceil(start / 30) * 30, end: Math.floor(end / 30) * 30 };
}

/**
 * Free windows for the next `days` days (from fromIso), as lines like
 * "Sat 19 Dec: 09:00–23:00". Options: weekendsOnly, eveningsOnly (from 17:00).
 */
export function availabilityLines(plan, fromIso, days, { weekendsOnly = false, eveningsOnly = false, minMinutes = 180, notBefore = -Infinity } = {}) {
  const lines = [];
  for (let k = 0; k < days; k++) {
    const iso = addDays(fromIso, k);
    if (weekendsOnly && weekdayMon0(iso) < 5) continue;
    const windows = freeWindows(plan, iso, { from: eveningsOnly ? '17:00' : '09:00', to: '23:00', minMinutes })
      .map((w) => ({ start: Math.max(w.start, notBefore), end: w.end })) // never offer time that has passed
      .map(tidy)
      .filter((w) => w.end - w.start >= minMinutes);
    if (!windows.length) continue;
    const times = windows
      .map((w) => (w.end - w.start >= 13 * 60 ? 'all day' : `${fmtTime(w.start)}–${fmtTime(w.end)}`))
      .join(', ');
    lines.push(`${fmtDate(iso, { weekday: 'short', day: 'numeric', month: 'short' })}: ${times}`);
  }
  return lines;
}

export function availabilityMessage(lines, name = '') {
  if (!lines.length) return 'My shifts are packed for the next couple of weeks. I’ll get back to you!';
  const hi = name ? `Hey ${name}! ` : '';
  return `${hi}Here's when I'm free over the next weeks (shift work \u{1F605}):\n${lines.map((l) => `• ${l}`).join('\n')}\nAny of these work for you?`;
}
