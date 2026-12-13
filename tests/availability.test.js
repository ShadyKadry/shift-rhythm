import { test } from 'node:test';
import assert from 'node:assert/strict';
import { availabilityLines, availabilityMessage } from '../js/availability.js';
import { buildPlan, DEFAULT_TEMPLATES } from '../js/planner.js';

// Mon 4 Jan 2027: Early, Tue: Late, Wed: Night, Thu: off (after night), Sat/Sun off.
const roster = { '2027-01-04': 'E', '2027-01-05': 'L', '2027-01-06': 'N' };
const plan = buildPlan({ roster, templates: DEFAULT_TEMPLATES }, '2027-01-04', '2027-01-10');

test('lists free windows per day, rounded to the half hour', () => {
  const lines = availabilityLines(plan, '2027-01-04', 7);
  assert.equal(lines[0], 'Mon 4 Jan: 14:30–23:00'); // after the early shift; Tuesday is a Late, so normal bedtime
  assert.ok(lines.includes('Sat 9 Jan: all day'));
  assert.ok(lines.includes('Wed 6 Jan: 09:00–17:30')); // night shift day: free until the pre-shift nap
});

test('weekends only / evenings only', () => {
  const weekend = availabilityLines(plan, '2027-01-04', 7, { weekendsOnly: true });
  assert.deepEqual(weekend.map((l) => l.slice(0, 3)), ['Sat', 'Sun']);
  const evenings = availabilityLines(plan, '2027-01-04', 7, { eveningsOnly: true });
  assert.ok(evenings.every((l) => !l.includes('09:00')));
});

test('message wording', () => {
  assert.match(availabilityMessage(['Sat 9 Jan: all day'], 'Lena'), /^Hey Lena!.*\n• Sat 9 Jan: all day\nAny of these/s);
  assert.match(availabilityMessage([]), /packed/);
});

test('time that has already passed is never offered', () => {
  // Saturday 9 Jan at 16:10: the morning is gone, and the window starts at 16:30.
  const now = Date.UTC(2027, 0, 9) / 60000 + 16 * 60 + 10;
  const lines = availabilityLines(plan, '2027-01-09', 1, { notBefore: now });
  assert.deepEqual(lines, ['Sat 9 Jan: 16:30–23:00']);
});
