import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adviseSleep } from '../js/advice.js';
import { DEFAULT_SLEEP } from '../js/planner.js';

const base = { count: 0, quality: null, hours: null, fellAsleep: null, snoozeRate: null, byShift: [] };

test('no advice without enough data', () => {
  assert.deepEqual(adviseSleep(base, DEFAULT_SLEEP), []);
  const few = { ...base, count: 2, snoozeRate: 1, hours: 5, byShift: [{ name: 'Late', count: 2, fellAsleep: 75 }] };
  assert.deepEqual(adviseSleep(few, DEFAULT_SLEEP), []);
});

test('slow to fall asleep after one shift type -> more unwind time', () => {
  const s = { ...base, count: 4, snoozeRate: 0, hours: 7.5, byShift: [{ name: 'Late', count: 3, fellAsleep: 50 }] };
  const [a] = adviseSleep(s, DEFAULT_SLEEP);
  assert.equal(a.id, 'unwind');
  assert.deepEqual(a.patch, { unwind: 90 });
  assert.match(a.text, /Late shifts.*50 min/);
});

test('frequent snoozing -> more sleep; short sleep -> earlier wind-down', () => {
  const s = { ...base, count: 6, snoozeRate: 0.67, hours: 6.2, quality: 2.5, byShift: [] };
  const ids = adviseSleep(s, DEFAULT_SLEEP).map((a) => [a.id, a.patch]);
  assert.deepEqual(ids, [['sleepNeed', { sleepNeed: 480 }], ['windDown', { windDown: 90 }]]);
});

test('caps stop runaway suggestions', () => {
  const s = { ...base, count: 6, snoozeRate: 1, hours: 4, byShift: [{ name: 'Night', count: 5, fellAsleep: 75 }] };
  assert.deepEqual(adviseSleep(s, { ...DEFAULT_SLEEP, unwind: 150, sleepNeed: 540, windDown: 120 }), []);
});

test('praise when things are working', () => {
  const s = { ...base, count: 8, quality: 4.3, fellAsleep: 12, snoozeRate: 0.1, hours: 7.4, byShift: [{ name: 'Early', count: 8, fellAsleep: 12 }] };
  assert.deepEqual(adviseSleep(s, DEFAULT_SLEEP).map((a) => a.id), ['good']);
});

test('no praise while one shift type is clearly bad', () => {
  const s = { ...base, count: 10, quality: 4.2, fellAsleep: 15, snoozeRate: 0.1, hours: 7.3,
    byShift: [{ name: 'Late', count: 2, quality: 2.5, fellAsleep: 45 }, { name: 'Day off', count: 8, quality: 4.6, fellAsleep: 10 }] };
  assert.deepEqual(adviseSleep(s, DEFAULT_SLEEP), []);
});

test('an applied suggestion rests for a week', () => {
  const s = { ...base, count: 4, snoozeRate: 0, hours: 7.5, byShift: [{ name: 'Late', count: 3, fellAsleep: 50 }] };
  const now = Date.UTC(2027, 0, 10);
  const day = 86_400_000;
  assert.deepEqual(adviseSleep(s, { ...DEFAULT_SLEEP, adviceApplied: { unwind: now - 2 * day } }, now), []);
  assert.equal(adviseSleep(s, { ...DEFAULT_SLEEP, adviceApplied: { unwind: now - 8 * day } }, now).length, 1);
});
