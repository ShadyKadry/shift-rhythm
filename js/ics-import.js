// Roster import from a calendar file (.ics). Pure functions, no DOM.
// Each event is matched to a shift type by its start/end times, or, for
// all-day events, by its title ("Früh", "Late", "N", ...).

import { dayIndex, isoFromIndex, MIN_PER_DAY, localTodayISO } from './dates.js';

// Common German and English words for the default shift codes.
const ALIASES = {
  E: ['early', 'früh', 'frueh', 'frühdienst', 'fruehdienst', 'morning'],
  L: ['late', 'spät', 'spaet', 'spätdienst', 'spaetdienst', 'evening'],
  N: ['night', 'nacht', 'nachtdienst'],
};
// The control-room codes (F, S, Na) match the same words.
Object.assign(ALIASES, { F: ALIASES.E, S: ALIASES.L, Na: ALIASES.N, T: ['tagschicht', 'tagdienst'], Ts: ['springer', 'springerschicht'] });

/** Unfolds lines and reads every VEVENT's DTSTART / DTEND / SUMMARY. */
export function parseICS(text) {
  const lines = text.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '').split(/\r?\n/);
  const events = [];
  let cur = null;
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') cur = {};
    else if (line === 'END:VEVENT') { if (cur?.start) events.push(cur); cur = null; }
    else if (cur) {
      const i = line.indexOf(':');
      if (i < 0) continue;
      const [name, ...params] = line.slice(0, i).split(';');
      const value = line.slice(i + 1);
      if (name === 'DTSTART') Object.assign(cur, { start: parseTime(value, params), allDay: /^\d{8}$/.test(value) });
      else if (name === 'DTEND') cur.end = parseTime(value, params);
      else if (name === 'SUMMARY') cur.summary = value.replace(/\\([,;\\])/g, '$1').replace(/\\n/gi, ' ');
    }
  }
  return events;
}

/** ICS date-time -> absolute minutes (local wall clock). */
function parseTime(value, params) {
  const m = value.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/);
  if (!m) return null;
  const [, y, mo, d, h = '00', mi = '00', , z] = m;
  if (z) {
    // UTC: convert to this device's local time.
    const local = new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi));
    return dayIndex(localTodayISO(local)) * MIN_PER_DAY + local.getHours() * 60 + local.getMinutes();
  }
  // Floating or TZID=...: take as local wall time (fine for a Berlin roster on a Berlin phone).
  void params;
  return dayIndex(`${y}-${mo}-${d}`) * MIN_PER_DAY + +h * 60 + +mi;
}

const hm = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const circDiff = (a, b) => { const d = Math.abs(a - b) % MIN_PER_DAY; return Math.min(d, MIN_PER_DAY - d); };

/**
 * Matches events to templates. Returns { roster: {iso: code}, counts: {code: n}, unmatched: [summary] }.
 * Timed events match when start and end are within `tolerance` minutes of a template.
 */
export function matchShifts(events, templates, tolerance = 30) {
  const roster = {};
  const counts = {};
  const unmatched = [];
  for (const ev of events) {
    const iso = isoFromIndex(Math.floor(ev.start / MIN_PER_DAY));
    let tpl = null;
    if (!ev.allDay && ev.end != null) {
      const s = ev.start % MIN_PER_DAY;
      const e = ev.end % MIN_PER_DAY;
      tpl = templates
        .map((t) => ({ t, score: circDiff(s, hm(t.start)) + circDiff(e, hm(t.end)) }))
        .filter((x) => circDiff(s, hm(x.t.start)) <= tolerance && circDiff(e, hm(x.t.end)) <= tolerance)
        .sort((a, b) => a.score - b.score)[0]?.t ?? null;
    }
    if (!tpl && ev.summary) tpl = byTitle(ev.summary, templates);
    if (tpl) {
      roster[iso] = tpl.code;
      counts[tpl.code] = (counts[tpl.code] || 0) + 1;
    } else {
      unmatched.push(ev.summary || '(untitled)');
    }
  }
  return { roster, counts, unmatched };
}

function byTitle(summary, templates) {
  const words = summary.toLowerCase().split(/[^\p{L}\d]+/u).filter(Boolean);
  return templates.find((t) => words.includes(t.code.toLowerCase()))
    ?? templates.find((t) => words.includes(t.name.toLowerCase()) || summary.toLowerCase() === t.name.toLowerCase())
    ?? templates.find((t) => (ALIASES[t.code] || []).some((a) => words.includes(a)))
    ?? null;
}
