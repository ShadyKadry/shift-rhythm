import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseICS, matchShifts } from '../js/ics-import.js';
import { buildICS } from '../js/ics.js';
import { buildPlan, DEFAULT_TEMPLATES } from '../js/planner.js';

const ics = [
  'BEGIN:VCALENDAR',
  'BEGIN:VEVENT', 'DTSTART:20270104T055500', 'DTEND:20270104T141000', 'SUMMARY:Dienst', 'END:VEVENT',
  'BEGIN:VEVENT', 'DTSTART;TZID=Europe/Berlin:20270105T220000', 'DTEND;TZID=Europe/Berlin:20270106T060000', 'SUMMARY:Nacht', 'END:VEVENT',
  'BEGIN:VEVENT', 'DTSTART;VALUE=DATE:20270108', 'DTEND;VALUE=DATE:20270109', 'SUMMARY:Spätdienst', 'END:VEVENT',
  'BEGIN:VEVENT', 'DTSTART;VALUE=DATE:20270109', 'SUMMARY:Zahnarzt', 'END:VEVENT',
  'BEGIN:VEVENT', 'DTSTART:20270110T070000', 'DTEND:20270110T190000', 'SUMMARY:Wochenende', ' Tag', 'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n');

test('matches by times, by title (German), and reports the rest', () => {
  const r = matchShifts(parseICS(ics), DEFAULT_TEMPLATES);
  assert.deepEqual(r.roster, { '2027-01-04': 'E', '2027-01-05': 'N', '2027-01-08': 'L', '2027-01-10': 'WD' });
  assert.deepEqual(r.unmatched, ['Zahnarzt']);
  assert.equal(r.counts.E, 1);
});

test('folded lines are unfolded', () => {
  const ev = parseICS(ics).find((e) => e.summary?.startsWith('Wochenende'));
  assert.equal(ev.summary, 'WochenendeTag');
});

test("round-trips the app's own calendar export", () => {
  const roster = { '2027-01-04': 'E', '2027-01-05': 'L', '2027-01-06': 'N' };
  const plan = buildPlan({ roster, templates: DEFAULT_TEMPLATES }, '2027-01-04', '2027-01-06');
  const events = parseICS(buildICS(plan, '2027-01-04', '2027-01-06')).filter((e) => /shift/.test(e.summary));
  assert.deepEqual(matchShifts(events, DEFAULT_TEMPLATES).roster, roster);
});

test('names with commas and semicolons survive export and import', () => {
  const templates = [{ code: 'X', name: 'Early, short; ops', start: '06:00', end: '12:00', color: '#fff' }];
  const plan = buildPlan({ roster: { '2027-01-04': 'X' }, templates }, '2027-01-04', '2027-01-04');
  const text = buildICS(plan, '2027-01-04', '2027-01-04');
  assert.ok(text.includes('SUMMARY:Early\\, short\\; ops shift'));
  const ev = parseICS(text).find((e) => e.summary.endsWith('shift'));
  assert.equal(ev.summary, 'Early, short; ops shift');
});
