// Paste a roster row from the work spreadsheet: one cell per day, in date order.
// Pure functions, no DOM.

import { addDays } from './dates.js';
import { DEFAULT_TEMPLATES } from './planner.js';

/** Urlaub: stored in the roster so it shows on the calendar, but it's a day off everywhere else. */
export const VACATION = 'U';
const OFF_MARKS = new Set(['/', '-']);

/**
 * The control-room shift set. `from` is the example shift type it replaces,
 * so a phone that started with the examples keeps its colours, unwind times,
 * habit targets and painted days.
 */
export const SHIFT_SET = [
  { code: 'F', name: 'Frühschicht', start: '06:00', end: '14:00', color: '#f2b84b', from: 'E' },
  { code: 'S', name: 'Spätschicht', start: '14:00', end: '22:00', color: '#5fb3f9', from: 'L' },
  { code: 'Na', name: 'Nachtschicht', start: '22:00', end: '06:00', color: '#4fd1c5', from: 'N' },
  { code: 'LT', name: 'Langer Tag', start: '06:00', end: '18:00', color: '#f08a5d', from: 'WD' },
  { code: 'NL', name: 'Lange Nacht', start: '18:00', end: '06:00', color: '#2bb0a2', from: 'WN' },
  { code: 'T', name: 'Tagschicht (home office, flexible)', start: '09:00', end: '17:00', color: '#a78bfa', commute: 0, habitsLike: 'F' },
  { code: 'Ts', name: 'Springer (on call, else day shift)', start: '09:00', end: '17:00', color: '#e879a6', commute: 0, habitsLike: 'F' },
];

/**
 * Brings shift types added by an older version up to date: Springer days are
 * worked from home (v1.6.1), so a Ts added before that gets commute 0 unless
 * you've set one yourself. Returns true if anything changed.
 */
export function updateShiftSet(state) {
  const ts = state.templates?.find((t) => t.code === 'Ts' && /^Springer/.test(t.name || ''));
  if (!ts || ts.commute !== undefined) return false;
  ts.commute = 0;
  return true;
}

/**
 * Reads one spreadsheet row. Cells are tab-separated when copied from Excel;
 * a typed row can use commas or spaces. Leading cells that aren't a day
 * (name, totals, empty columns) are skipped; the first number after the days
 * (the totals) ends the row.
 *
 * Returns { days: [code | 'off' | null], unknown: [cell] } where null is an
 * empty or unreadable cell: a day nobody has planned yet.
 */
export function parseRosterRow(text, codes) {
  const canon = new Map([...codes, VACATION].map((c) => [c.toLowerCase(), c]));
  const raw = String(text).replace(/\r?\n+$/, '');
  const cells = (raw.includes('\t') ? raw.split('\t') : raw.includes(',') ? raw.split(',') : raw.trim().split(/\s+/))
    .map((c) => c.trim());
  const dayValue = (c) => (OFF_MARKS.has(c) ? 'off' : canon.get(c.toLowerCase()) ?? null);

  const start = cells.findIndex((c) => dayValue(c));
  if (start < 0) return { days: [], unknown: [] };
  const days = [];
  const unknown = new Set();
  for (const c of cells.slice(start)) {
    if (/^\d[\d.,]*$/.test(c)) break;
    const v = dayValue(c);
    if (!v && c) unknown.add(c);
    days.push(v);
  }
  while (days.length && days.at(-1) === null) days.pop();
  return { days, unknown: [...unknown] };
}

/**
 * Writes parsed days onto the roster from fromIso. Shifts and Urlaub
 * overwrite, days off clear, empty cells leave the day as it is.
 * Returns { counts: {code: n}, off, unplanned, until }.
 */
export function applyRosterDays(roster, fromIso, days) {
  const counts = {};
  let off = 0;
  let unplanned = 0;
  days.forEach((v, k) => {
    const iso = addDays(fromIso, k);
    if (v === null) unplanned++;
    else if (v === 'off') { delete roster[iso]; off++; }
    else { roster[iso] = v; counts[v] = (counts[v] || 0) + 1; }
  });
  return { counts, off, unplanned, until: days.length ? addDays(fromIso, days.length - 1) : fromIso };
}

/** Shift-set codes the roster uses that this state has no shift type for yet. */
export function missingShiftTypes(state, codes) {
  const have = new Set(state.templates.map((t) => t.code));
  return SHIFT_SET.filter((p) => codes.includes(p.code) && !have.has(p.code));
}

/**
 * Adds the control-room shift types the state is missing. An example type
 * (E, L, N, WD, WN) becomes its replacement in place, along with its roster
 * days and habit targets; its times change only if they were never edited.
 * Returns ["E → F", "+ T", ...] for the confirmation.
 */
export function adoptShiftSet(state, only = SHIFT_SET) {
  const changes = [];
  const defaults = new Map(DEFAULT_TEMPLATES.map((t) => [t.code, t]));
  for (const p of only) {
    if (state.templates.some((t) => t.code === p.code)) continue;
    const old = p.from && state.templates.find((t) => t.code === p.from);
    if (old) {
      const d = defaults.get(old.code);
      const untouched = d && old.start === d.start && old.end === d.end;
      Object.assign(old, { code: p.code, name: p.name }, untouched ? { start: p.start, end: p.end } : {});
      for (const [iso, c] of Object.entries(state.roster)) if (c === p.from) state.roster[iso] = p.code;
      for (const h of state.habits) {
        if (h.targets && p.from in h.targets) {
          h.targets[p.code] = h.targets[p.from];
          delete h.targets[p.from];
        }
      }
      changes.push(`${p.from} → ${p.code}`);
    } else {
      const t = { code: p.code, name: p.name, start: p.start, end: p.end, color: p.color };
      if (p.commute != null) t.commute = p.commute;
      state.templates.push(t);
      for (const h of state.habits) {
        const like = h.targets?.[p.habitsLike];
        if (h.targets && like != null && !(p.code in h.targets)) h.targets[p.code] = like;
      }
      changes.push(`+ ${p.code}`);
    }
  }
  return changes;
}
