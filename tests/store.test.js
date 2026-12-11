import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultState, exportJSON, importJSON, migrate } from '../js/store.js';
import { demoState } from '../js/demo.js';

test('export -> import round-trips the whole state', () => {
  const s = demoState('2027-01-10');
  const back = importJSON(exportJSON(s));
  assert.deepEqual(back, s);
});

test('import rejects files that are not backups', () => {
  assert.throws(() => importJSON('{"hello":1}'), /unknown version/);
  assert.throws(() => importJSON('not json'));
  assert.throws(() => migrate({ version: 1, habits: 'nope' }), /habits/);
});

test('missing settings are filled from defaults', () => {
  const s = migrate({ version: 1, settings: { commute: 10 } });
  assert.equal(s.settings.commute, 10);
  assert.equal(s.settings.sleepNeed, defaultState().settings.sleepNeed);
});
