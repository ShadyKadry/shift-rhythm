import { test } from 'node:test';
import assert from 'node:assert/strict';
import { easterSunday, berlinHolidays, monthHours } from '../js/hours.js';
import { DEFAULT_TEMPLATES } from '../js/planner.js';

test('Easter dates', () => {
  assert.equal(easterSunday(2026), '2026-04-05');
  assert.equal(easterSunday(2027), '2027-03-28');
  assert.equal(easterSunday(2028), '2028-04-16');
});

test('Berlin holidays 2027', () => {
  const h = berlinHolidays(2027);
  assert.equal(h.get('2027-03-26'), 'Good Friday');
  assert.equal(h.get('2027-03-29'), 'Easter Monday');
  assert.equal(h.get('2027-05-06'), 'Ascension Day');
  assert.equal(h.get('2027-05-17'), 'Whit Monday');
  assert.equal(h.get('2027-03-08'), 'International Women’s Day');
});

test('a Saturday night shift splits into night and Sunday minutes', () => {
  // Sat 2 Jan 2027, 22:00-06:00 (into Sunday).
  const r = monthHours({ '2027-01-02': 'N' }, DEFAULT_TEMPLATES, 2027, 1);
  assert.equal(r.total, 480);
  assert.equal(r.night, 480);
  assert.equal(r.sunday, 360);
  assert.equal(r.holiday, 0);
});

test('holidays, Christmas Eve from 14:00, and month attribution by start date', () => {
  const roster = { '2026-12-24': 'L', '2026-12-25': 'E', '2026-12-31': 'N', '2027-01-01': 'E' };
  const dec = monthHours(roster, DEFAULT_TEMPLATES, 2026, 12);
  assert.equal(dec.shifts, 3); // Jan 1 belongs to January
  // Dec 24 L 14-22 = 480 eve minutes; Dec 25 E 06-14 = 480; Dec 31 N 22-24 eve + Jan 1 00-06 holiday = 480.
  assert.equal(dec.holiday, 1440);
  assert.deepEqual(dec.holidaysWorked.map((h) => h.date), ['2026-12-24', '2026-12-25', '2026-12-31', '2027-01-01']);
  assert.equal(dec.byCode.N, 1);
  // Late shift 14-22: 20-22 is night.
  assert.equal(monthHours({ '2027-01-05': 'L' }, DEFAULT_TEMPLATES, 2027, 1).night, 120);
});
