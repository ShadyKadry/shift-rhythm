import { test } from 'node:test';
import assert from 'node:assert/strict';
import { easterSunday, berlinHolidays, monthHours, monthTarget, overtime, ledgerCsv } from '../js/hours.js';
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

test('work ledger: a call-in and a late finish', () => {
  const t = [{ code: 'F', start: '06:00', end: '14:00' }, { code: 'Ts', start: '09:00', end: '17:00' }];
  // Fri 8 Jan 2027 early shift ran to 16:30; Sun 10 Jan called in off-plan 18:00-23:00.
  const roster = { '2027-01-08': 'F', '2027-01-11': 'Ts' };
  const worked = { '2027-01-08': { start: '06:00', end: '16:30' }, '2027-01-10': { start: '18:00', end: '23:00', calledIn: true, where: 'Leitstelle Nord' } };
  const h = monthHours(roster, t, 2027, 1, worked);
  assert.equal(h.total, 630 + 300 + 480);
  assert.equal(h.sunday, 300);
  assert.equal(h.night, 180);
  assert.equal(h.calledIn, 1);
  assert.equal(h.logged, 2);
  assert.equal(h.byCode.extra, 1);
  // A logged night that ends the next morning.
  assert.equal(monthHours({}, t, 2027, 1, { '2027-01-12': { start: '22:00', end: '07:00' } }).total, 540);
});

test('contract target and overtime balance', () => {
  // Jan 2027: 21 weekdays, New Year (Fri) is a holiday -> 20 workdays.
  assert.equal(monthTarget(2027, 1, 40), 20 * 8 * 60);
  const t = [{ code: 'F', start: '06:00', end: '14:00' }];
  const roster = {};
  for (let d = 4; d <= 29; d++) {
    const iso = `2027-01-${String(d).padStart(2, '0')}`;
    if (![5, 6].includes(new Date(`${iso}T12:00:00Z`).getUTCDay() === 0 ? 6 : new Date(`${iso}T12:00:00Z`).getUTCDay() - 1)) roster[iso] = 'F';
  }
  // 20 weekdays 4–29 Jan: 19 early shifts, Urlaub on Fri 29 counts as 8 h.
  roster['2027-01-29'] = 'U';
  const worked = { '2027-01-04': { start: '06:00', end: '15:00' } };
  const o = overtime(roster, t, worked, 40, 2027, 1);
  // 19 shifts + 1 Urlaub day + 1 h late = 20 days + 1 h; target 20 days -> +1 h.
  assert.equal(o.month, 60);
  assert.equal(o.balance, 60);
  assert.equal(overtime(roster, t, {}, 40, 2027, 1).balance, null);
});

test('ledger CSV', () => {
  const t = [{ code: 'F', start: '06:00', end: '14:00' }];
  const csv = ledgerCsv({ '2027-01-08': 'F' }, t, { '2027-01-08': { start: '06:00', end: '16:30', where: 'A, B' } }, 2027, 1);
  const [head, row] = csv.trim().split('\n');
  assert.match(head, /^date,shift,planned start/);
  assert.equal(row, '2027-01-08,F,06:00,14:00,06:00,16:30,10.50,0.00,0.00,0.00,,"A, B"');
});
