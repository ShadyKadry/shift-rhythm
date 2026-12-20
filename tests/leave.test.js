import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leaveBalance } from '../js/leave.js';

test('leave: used, planned, left, carried over only for its year', () => {
  const roster = { '2026-03-02': 'U', '2026-03-03': 'U', '2026-12-28': 'U', '2026-12-29': 'F', '2025-12-30': 'U', '2027-01-02': 'U' };
  const b = leaveBalance(roster, { leaveDays: 30, leaveCarried: 2, leaveCarriedYear: '2026' }, '2026-12-20');
  assert.deepEqual(b, { year: '2026', allowance: 32, used: 2, planned: 1, left: 29, over: false });
  assert.equal(leaveBalance(roster, { leaveDays: 30, leaveCarried: 2, leaveCarriedYear: '2025' }, '2026-12-20').allowance, 30);
  assert.equal(leaveBalance(roster, { leaveDays: 2 }, '2026-12-20').over, true);
});
