import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarize, fellAsleepLabel } from '../js/checkins.js';
import { DEFAULT_TEMPLATES } from '../js/planner.js';

const roster = { '2027-01-04': 'L', '2027-01-05': 'L' };
const checkins = {
  '2027-01-05': { quality: 2, hours: 6.5, fellAsleep: 45, snoozed: true },  // after Late
  '2027-01-06': { quality: 3, hours: 7, fellAsleep: 75, snoozed: true },    // after Late
  '2027-01-07': { quality: 5, hours: 8, fellAsleep: 10, snoozed: false },   // after off
  '2026-11-01': { quality: 1, hours: 4, fellAsleep: 75, snoozed: true },    // outside window
};

test('summarize averages the window and groups by the shift slept after', () => {
  const s = summarize(checkins, roster, DEFAULT_TEMPLATES, '2027-01-07', 14);
  assert.equal(s.count, 3);
  assert.equal(s.quality, 10 / 3);
  assert.equal(s.snoozeRate, 2 / 3);
  assert.deepEqual(s.byShift.map((g) => [g.name, g.count, g.quality, g.fellAsleep]), [
    ['Late', 2, 2.5, 60],
    ['Day off', 1, 5, 10],
  ]);
});

test('empty window gives nulls, not NaN', () => {
  const s = summarize({}, {}, DEFAULT_TEMPLATES, '2027-01-07', 7);
  assert.deepEqual([s.count, s.quality, s.snoozeRate, s.byShift.length], [0, null, null, 0]);
});

test('fell-asleep labels', () => {
  assert.equal(fellAsleepLabel(10), 'under 15 min');
  assert.equal(fellAsleepLabel(33), '33 min');
});
