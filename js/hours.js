// Monthly hours from the roster, split into the categories German shift pay
// usually cares about: night (20:00–06:00), Sunday, public holiday (Berlin).
// Pure functions, no DOM. These are *scheduled* hours: breaks, overtime and
// swaps aren't known to the app. Check the rules in your contract.

import { addDays, dayIndex, isoFromIndex, weekdayMon0, MIN_PER_DAY } from './dates.js';
import { shiftWindow } from './planner.js';

/** Easter Sunday (Anonymous Gregorian algorithm) as an ISO date. */
export function easterSunday(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Public holidays in Berlin: Map<iso, name>. */
export function berlinHolidays(year) {
  const easter = easterSunday(year);
  return new Map([
    [`${year}-01-01`, 'New Year'],
    [`${year}-03-08`, 'International Women’s Day'],
    [addDays(easter, -2), 'Good Friday'],
    [easter, 'Easter Sunday'],
    [addDays(easter, 1), 'Easter Monday'],
    [`${year}-05-01`, 'Labour Day'],
    [addDays(easter, 39), 'Ascension Day'],
    [addDays(easter, 49), 'Whit Sunday'],
    [addDays(easter, 50), 'Whit Monday'],
    [`${year}-10-03`, 'German Unity Day'],
    [`${year}-12-25`, 'Christmas Day'],
    [`${year}-12-26`, 'Boxing Day'],
  ]);
}

/**
 * Hours for shifts that *start* in the given month (month is 1-12).
 * Returns minutes: { shifts, total, night, sunday, holiday, byCode, holidaysWorked: [{date, name}] }.
 * Dec 24 and Dec 31 count as holiday from 14:00, as is common in pay rules.
 */
export function monthHours(roster, templates, year, month) {
  const byCode = new Map(templates.map((t) => [t.code, t]));
  const holidays = new Map([...berlinHolidays(year), ...berlinHolidays(year + 1)]);
  const prefix = `${year}-${String(month).padStart(2, '0')}-`;
  const out = { shifts: 0, total: 0, night: 0, sunday: 0, holiday: 0, byCode: {}, holidaysWorked: [] };

  for (const [iso, code] of Object.entries(roster)) {
    if (!iso.startsWith(prefix) || !byCode.has(code)) continue;
    const sh = shiftWindow(byCode.get(code), iso);
    out.shifts++;
    out.byCode[code] = (out.byCode[code] || 0) + 1;
    const touched = new Set();
    for (let t = sh.start; t < sh.end; t++) {
      const day = isoFromIndex(Math.floor(t / MIN_PER_DAY));
      const minuteOfDay = t - dayIndex(day) * MIN_PER_DAY;
      out.total++;
      if (minuteOfDay >= 20 * 60 || minuteOfDay < 6 * 60) out.night++;
      if (weekdayMon0(day) === 6) out.sunday++;
      const isEve = /-12-(24|31)$/.test(day) && minuteOfDay >= 14 * 60;
      if (holidays.has(day) || isEve) {
        out.holiday++;
        touched.add(day);
      }
    }
    for (const d of touched) {
      out.holidaysWorked.push({ date: d, name: holidays.get(d) || (d.endsWith('12-24') ? 'Christmas Eve (from 14:00)' : 'New Year’s Eve (from 14:00)') });
    }
  }
  out.holidaysWorked.sort((a, b) => a.date.localeCompare(b.date));
  return out;
}
