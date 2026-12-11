import { test } from 'node:test';
import assert from 'node:assert/strict';
import { targetFor, statusOn, streak, completion } from '../js/habits.js';

const habit = { id: 'read', targets: { E: 10, N: 0, off: 20 }, createdAt: '2027-01-01' };
const roster = { '2027-01-04': 'E', '2027-01-05': 'N' };

test('targets fall back to the off-day target for unknown codes', () => {
  assert.equal(targetFor(habit, 'E'), 10);
  assert.equal(targetFor(habit, undefined), 20);
  assert.equal(targetFor(habit, 'L'), 20);
});

test('target 0 is a rest day', () => {
  assert.equal(statusOn(habit, {}, roster, '2027-01-05').done, null);
});

test('streak skips rest days and ignores an unfinished today', () => {
  const log = { '2027-01-04': { read: 10 }, '2027-01-06': { read: 25 } };
  assert.equal(streak(habit, log, roster, '2027-01-07'), 2);
  log['2027-01-07'] = { read: 20 };
  assert.equal(streak(habit, log, roster, '2027-01-07'), 3);
});

test('a missed required day breaks the streak', () => {
  const log = { '2027-01-06': { read: 5 } };
  assert.equal(streak(habit, log, roster, '2027-01-06'), 0);
  assert.equal(streak(habit, log, roster, '2027-01-07'), 0);
});

test('completion ignores days before the habit existed', () => {
  const log = { '2027-01-04': { read: 10 } };
  const c = completion(habit, log, roster, '2027-01-05', 30);
  assert.deepEqual([c.done, c.required], [1, 4]);
});
