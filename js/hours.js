// Monthly hours from the roster, split into the categories German shift pay
// usually cares about: night (20:00–06:00), Sunday, public holiday (Berlin).
// Pure functions, no DOM. These are *scheduled* hours: breaks, overtime and
// swaps aren't known to the app. Check the rules in your contract.

import { addDays, dayIndex, isoFromIndex, parseHM, weekdayMon0, MIN_PER_DAY } from './dates.js';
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

const pad = (n) => String(n).padStart(2, '0');
const HM = /^\d{2}:\d{2}$/;

/**
 * When a shift really ran: the logged times in `worked[iso]` if any, else the plan.
 * A logged end at or before the start runs into the next day.
 */
export function actualWindow(template, iso, entry) {
  if (entry && HM.test(entry.start || '') && HM.test(entry.end || '')) {
    const day = dayIndex(iso) * MIN_PER_DAY;
    const s = parseHM(entry.start);
    const e = parseHM(entry.end);
    return { start: day + s, end: day + e + (e <= s ? MIN_PER_DAY : 0) };
  }
  return template ? shiftWindow(template, iso) : null;
}

/**
 * Hours for shifts that *start* in the given month (month is 1-12).
 * Returns minutes: { shifts, total, night, sunday, holiday, byCode, holidaysWorked: [{date, name}], logged, calledIn }.
 * `worked` ({ iso: { start, end, calledIn, where } }) replaces the planned times with
 * what really happened, and adds days you were called in without a shift.
 * Dec 24 and Dec 31 count as holiday from 14:00, as is common in pay rules.
 */
export function monthHours(roster, templates, year, month, worked = {}) {
  const byCode = new Map(templates.map((t) => [t.code, t]));
  const holidays = new Map([...berlinHolidays(year), ...berlinHolidays(year + 1)]);
  const prefix = `${year}-${pad(month)}-`;
  const out = { shifts: 0, total: 0, night: 0, sunday: 0, holiday: 0, byCode: {}, holidaysWorked: [], logged: 0, calledIn: 0 };
  const dates = new Set([...Object.keys(roster), ...Object.keys(worked || {})].filter((d) => d.startsWith(prefix)));

  for (const iso of [...dates].sort()) {
    const code = roster[iso];
    const entry = worked?.[iso];
    const sh = actualWindow(byCode.get(code), iso, entry);
    if (!sh) continue;
    out.shifts++;
    if (entry) out.logged++;
    if (entry?.calledIn) out.calledIn++;
    const key = byCode.has(code) ? code : 'extra';
    out.byCode[key] = (out.byCode[key] || 0) + 1;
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

/** Contract minutes in a month: weekly hours spread over Mon–Fri that aren't Berlin holidays. */
export function monthTarget(year, month, weeklyHours) {
  if (!(weeklyHours > 0)) return 0;
  const holidays = berlinHolidays(year);
  let workdays = 0;
  for (let d = 1; d <= 31; d++) {
    const iso = `${year}-${pad(month)}-${pad(d)}`;
    if (Number(iso.slice(5, 7)) !== month || isoFromIndex(dayIndex(iso)) !== iso) break;
    if (weekdayMon0(iso) < 5 && !holidays.has(iso)) workdays++;
  }
  return Math.round((weeklyHours * 60 * workdays) / 5);
}

/**
 * Overtime in minutes: actual minus contract hours, for each month from the
 * first month you logged times up to (and including) year/month. Urlaub on a
 * weekday counts as a normal day worked (weeklyHours / 5).
 */
export function overtime(roster, templates, worked, weeklyHours, year, month) {
  const loggedMonths = Object.keys(worked || {}).map((d) => d.slice(0, 7)).sort();
  if (!loggedMonths.length || !(weeklyHours > 0)) return { month: null, balance: null, since: null };
  const since = loggedMonths[0];
  const until = `${year}-${pad(month)}`;
  const perMonth = (ym) => {
    const [y, m] = ym.split('-').map(Number);
    const h = monthHours(roster, templates, y, m, worked);
    const leave = Object.entries(roster).filter(([d, c]) => c === 'U' && d.startsWith(`${ym}-`) && weekdayMon0(d) < 5).length;
    return h.total + Math.round((leave * weeklyHours * 60) / 5) - monthTarget(y, m, weeklyHours);
  };
  let balance = 0;
  let ym = since;
  while (ym <= until) {
    balance += perMonth(ym);
    const [y, m] = ym.split('-').map(Number);
    ym = m === 12 ? `${y + 1}-01` : `${y}-${pad(m + 1)}`;
  }
  return { month: until >= since ? perMonth(until) : null, balance: until >= since ? balance : null, since };
}

const csvCell = (v) => (/[",\n;]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
const toHM = (abs) => `${pad(Math.floor((abs % MIN_PER_DAY) / 60))}:${pad(abs % 60)}`;

/** The month as CSV: one line per shift, planned and actual times, surcharge hours. */
export function ledgerCsv(roster, templates, worked, year, month) {
  const byCode = new Map(templates.map((t) => [t.code, t]));
  const prefix = `${year}-${pad(month)}-`;
  const dates = [...new Set([...Object.keys(roster), ...Object.keys(worked || {})])].filter((d) => d.startsWith(prefix)).sort();
  const h = (m) => (m / 60).toFixed(2);
  const lines = [['date', 'shift', 'planned start', 'planned end', 'actual start', 'actual end', 'hours', 'night 20-06', 'sunday', 'holiday', 'called in', 'where'].join(',')];
  for (const iso of dates) {
    const t = byCode.get(roster[iso]);
    const entry = worked?.[iso];
    if (!t && !entry) continue;
    const plan = t ? shiftWindow(t, iso) : null;
    const act = actualWindow(t, iso, entry);
    const one = monthHours(t ? { [iso]: roster[iso] } : {}, templates, year, month, entry ? { [iso]: entry } : {});
    lines.push([iso, roster[iso] || '', plan ? toHM(plan.start) : '', plan ? toHM(plan.end) : '', toHM(act.start), toHM(act.end),
      h(one.total), h(one.night), h(one.sunday), h(one.holiday), entry?.calledIn ? 'yes' : '', entry?.where || ''].map(csvCell).join(','));
  }
  return `${lines.join('\n')}\n`;
}
