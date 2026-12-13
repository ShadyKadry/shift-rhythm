import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRosterRow, applyRosterDays, adoptShiftSet, missingShiftTypes, SHIFT_SET } from '../js/roster-paste.js';
import { defaultState } from '../js/store.js';
import { summarize } from '../js/checkins.js';

const CODES = SHIFT_SET.map((p) => p.code);

test('reads an Excel row: skips name, totals and leading empty columns, keeps gaps', () => {
  const row = ['Max Muster', '35', '35,0', '0,0', ' ', ' ', '/', 'F', 'na', ' ', 'U', 'LT', ' ', ' ', '27', '30', 'Max Muster', '214 Arbeitstage'].join('\t');
  const { days, unknown } = parseRosterRow(row, CODES);
  assert.deepEqual(days, ['off', 'F', 'Na', null, 'U', 'LT']);
  assert.deepEqual(unknown, []);
});

test('reads typed rows with commas or spaces, and reports unknown cells', () => {
  assert.deepEqual(parseRosterRow('F,F,,/,Ts', CODES).days, ['F', 'F', null, 'off', 'Ts']);
  const r = parseRosterRow('F K S', CODES);
  assert.deepEqual(r.days, ['F', null, 'S']);
  assert.deepEqual(r.unknown, ['K']);
  assert.deepEqual(parseRosterRow('nothing here', CODES).days, []);
});

test('applies days: shifts and Urlaub overwrite, / clears, empty leaves the day alone', () => {
  const roster = { '2027-01-01': 'F', '2027-01-02': 'S', '2027-01-03': 'Na' };
  const r = applyRosterDays(roster, '2027-01-01', ['off', null, 'U', 'LT']);
  assert.deepEqual(roster, { '2027-01-02': 'S', '2027-01-03': 'U', '2027-01-04': 'LT' });
  assert.deepEqual(r, { counts: { U: 1, LT: 1 }, off: 1, unplanned: 1, until: '2027-01-04' });
});

test('adopting the shift set renames the examples in place and adds T and Ts', () => {
  const s = defaultState();
  s.roster = { '2027-01-04': 'E', '2027-01-09': 'WD' };
  s.templates.find((t) => t.code === 'E').unwind = 45;
  s.templates.find((t) => t.code === 'L').start = '13:30'; // edited: keep its times
  const missing = missingShiftTypes(s, ['F', 'S', 'Na', 'LT', 'NL', 'T', 'Ts']);
  assert.equal(missing.length, 7);
  const changes = adoptShiftSet(s, missing);
  assert.deepEqual(changes, ['E → F', 'L → S', 'N → Na', 'WD → LT', 'WN → NL', '+ T', '+ Ts']);
  const by = Object.fromEntries(s.templates.map((t) => [t.code, t]));
  assert.deepEqual(Object.keys(by), ['F', 'S', 'Na', 'LT', 'NL', 'T', 'Ts']);
  assert.equal(by.F.unwind, 45);
  assert.equal(by.S.start, '13:30');
  assert.deepEqual([by.LT.start, by.LT.end, by.NL.start, by.NL.end], ['06:00', '18:00', '18:00', '06:00']);
  assert.deepEqual(s.roster, { '2027-01-04': 'F', '2027-01-09': 'LT' });
  const reading = s.habits.find((h) => h.name === 'Reading').targets;
  assert.equal(reading.F, 10);
  assert.equal(reading.T, 10);
  assert.equal(reading.E, undefined);
  assert.deepEqual(adoptShiftSet(s), []);
});

test('sleep stats count a night after Urlaub as a day off', () => {
  const s = defaultState();
  const sum = summarize({ '2027-01-05': { quality: 4 } }, { '2027-01-04': 'U' }, s.templates, '2027-01-05', 7);
  assert.deepEqual(sum.byShift.map((g) => g.code), ['off']);
});

test('a shift type can have its own commute: 0 for home office', async () => {
  const { buildPlan } = await import('../js/planner.js');
  const templates = SHIFT_SET.map(({ from, habitsLike, ...t }) => t);
  const sleep = { commute: 45 };
  const office = buildPlan({ roster: { '2027-01-05': 'F' }, templates, sleep }, '2027-01-04', '2027-01-05');
  const home = buildPlan({ roster: { '2027-01-05': 'T' }, templates, sleep }, '2027-01-04', '2027-01-05');
  assert.ok(office.events.some((e) => e.kind === 'leave'));
  assert.ok(!home.events.some((e) => e.kind === 'leave'));
  // F 06:00, commute 45 + get ready 45 -> wake 04:30. T 09:00 at home only needs
  // up by 08:15, so the normal 23:30 -> 07:00 night is untouched.
  const wake = (p) => p.sleeps.find((s) => s.date === '2027-01-04').end % 1440;
  assert.equal(wake(office), 4 * 60 + 30);
  assert.equal(wake(home), 7 * 60);
});

test('a Springer type from v1.6 gets commute 0 on load, unless you set one', async () => {
  const { migrate } = await import('../js/store.js');
  const s = defaultState();
  s.templates.push({ code: 'Ts', name: 'Springer (on call, else day shift)', start: '09:00', end: '17:00', color: '#e879a6' });
  assert.equal(migrate(JSON.parse(JSON.stringify(s))).templates.at(-1).commute, 0);
  s.templates.at(-1).commute = 20;
  assert.equal(migrate(JSON.parse(JSON.stringify(s))).templates.at(-1).commute, 20);
});

test('the calendar feed can leave out sleep times', async () => {
  const { buildPlan } = await import('../js/planner.js');
  const { buildICS } = await import('../js/ics.js');
  const templates = SHIFT_SET.map(({ from, habitsLike, ...t }) => t);
  const plan = buildPlan({ roster: { '2027-01-05': 'F' } , templates, sleep: {} }, '2027-01-04', '2027-01-06');
  const shiftsOnly = buildICS(plan, '2027-01-04', '2027-01-06', new Date(0), { sleep: false, name: 'Shifts (Shift Rhythm)' });
  assert.match(shiftsOnly, /SUMMARY:Frühschicht shift/);
  assert.doesNotMatch(shiftsOnly, /SUMMARY:Sleep/);
  assert.match(shiftsOnly, /X-WR-CALNAME:Shifts \(Shift Rhythm\)/);
  assert.match(buildICS(plan, '2027-01-04', '2027-01-06', new Date(0)), /SUMMARY:Sleep/);
});
