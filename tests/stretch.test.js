import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ROUTINES, totalSeconds, stepAt } from '../js/stretch.js';

test('routines are 5, 10 and 15 minutes', () => {
  assert.deepEqual(ROUTINES.map((r) => totalSeconds(r) / 60), [5, 10, 15]);
});

test('stepAt walks through the steps', () => {
  const r = ROUTINES[0];
  assert.deepEqual(stepAt(r, 0), { index: 0, remaining: 30, done: false });
  assert.deepEqual(stepAt(r, 29), { index: 0, remaining: 1, done: false });
  assert.deepEqual(stepAt(r, 30), { index: 1, remaining: 30, done: false });
  assert.equal(stepAt(r, totalSeconds(r)).done, true);
});

test('every step has a cue and a sane duration', () => {
  for (const r of ROUTINES) {
    for (const st of r.steps) {
      assert.ok(st.cue.length > 5, st.name);
      assert.ok(st.seconds >= 20 && st.seconds <= 180, st.name);
    }
  }
});
