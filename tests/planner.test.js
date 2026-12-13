import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPlan, shiftWindow, freeWindows, segmentsForDay, DEFAULT_TEMPLATES } from '../js/planner.js';
import { fmtTime, isoOfAbs } from '../js/dates.js';

const plan = (roster, from, to, sleep = {}) => buildPlan({ roster, templates: DEFAULT_TEMPLATES, sleep }, from, to);
const mains = (p, type = 'main') => p.sleeps.filter((s) => s.type === type);
const at = (abs) => `${isoOfAbs(abs)} ${fmtTime(abs)}`;
const tpl = (code) => DEFAULT_TEMPLATES.find((t) => t.code === code);

test('shift kinds: night shifts cross the small hours, late shifts do not', () => {
  assert.equal(shiftWindow(tpl('N'), '2027-01-04').kind, 'night');
  assert.equal(shiftWindow(tpl('WN'), '2027-01-04').kind, 'night');
  assert.equal(shiftWindow(tpl('L'), '2027-01-04').kind, 'day');
  const lateLate = shiftWindow({ code: 'X', name: 'X', start: '16:00', end: '00:30' }, '2027-01-04');
  assert.equal(lateLate.kind, 'day');
  assert.equal(at(lateLate.end), '2027-01-05 00:30');
});

test('early shift: bedtime is pulled earlier so the alarm leaves time to get ready', () => {
  const p = plan({ '2027-01-05': 'E' }, '2027-01-04', '2027-01-05');
  const s = mains(p).find((b) => b.date === '2027-01-04');
  assert.equal(at(s.start), '2027-01-04 21:15');
  assert.equal(at(s.end), '2027-01-05 04:45');
  const ev = p.events.filter((e) => isoOfAbs(e.at) === '2027-01-04').map((e) => `${e.kind} ${fmtTime(e.at)}`);
  assert.ok(ev.includes('caffeine 15:15'));
  assert.ok(ev.includes('winddown 20:15'));
});

test('late after late: bed after unwinding, normal wake', () => {
  const p = plan({ '2027-01-04': 'L', '2027-01-05': 'L' }, '2027-01-04', '2027-01-05');
  const s = mains(p).find((b) => b.date === '2027-01-04');
  assert.equal(at(s.start), '2027-01-04 23:30');
  assert.equal(at(s.end), '2027-01-05 07:00');
  assert.deepEqual(p.days.get('2027-01-04').warnings, []);
});

test('late then early: warns about the quick turnaround', () => {
  const p = plan({ '2027-01-04': 'L', '2027-01-05': 'E' }, '2027-01-04', '2027-01-05');
  const s = mains(p).find((b) => b.date === '2027-01-04');
  assert.equal(at(s.end), '2027-01-05 04:45');
  assert.match(p.days.get('2027-01-04').warnings[0], /5h 15m/);
});

test('night run: sleep-in, pre-night nap, day sleep, short recovery, normal night', () => {
  const p = plan({ '2027-01-04': 'N', '2027-01-05': 'N' }, '2027-01-03', '2027-01-06');
  const before = mains(p).find((b) => b.date === '2027-01-03');
  assert.equal(at(before.start), '2027-01-04 00:30');
  assert.equal(at(before.end), '2027-01-04 08:00');

  const nap = mains(p, 'nap');
  assert.equal(nap.length, 1);
  assert.equal(`${at(nap[0].start)}-${fmtTime(nap[0].end)}`, '2027-01-04 17:30-19:00');

  const daySleep = mains(p, 'day');
  assert.equal(daySleep.length, 1);
  assert.equal(`${at(daySleep[0].start)}-${fmtTime(daySleep[0].end)}`, '2027-01-05 06:50-14:20');

  const recovery = mains(p, 'recovery');
  assert.equal(`${at(recovery[0].start)}-${fmtTime(recovery[0].end)}`, '2027-01-06 06:50-10:20');

  const after = mains(p).find((b) => b.date === '2027-01-06');
  assert.equal(at(after.start), '2027-01-06 23:30');
  assert.equal(mains(p).some((b) => b.date === '2027-01-04' || b.date === '2027-01-05'), false);
});

test('bedtime after midnight is treated as the same night', () => {
  const p = plan({}, '2027-01-04', '2027-01-04', { preferredBedtime: '00:30' });
  const s = mains(p).find((b) => b.date === '2027-01-04');
  assert.equal(at(s.start), '2027-01-05 00:30');
});

test('free windows avoid shifts, commute and sleep', () => {
  const off = plan({}, '2027-01-04', '2027-01-04');
  assert.deepEqual(freeWindows(off, '2027-01-04').map((w) => `${fmtTime(w.start)}-${fmtTime(w.end)}`), ['09:00-23:00']);
  const early = plan({ '2027-01-04': 'E' }, '2027-01-04', '2027-01-04');
  assert.deepEqual(freeWindows(early, '2027-01-04').map((w) => `${fmtTime(w.start)}-${fmtTime(w.end)}`), ['14:30-23:00']);
  const night = plan({ '2027-01-04': 'N' }, '2027-01-04', '2027-01-04');
  assert.deepEqual(freeWindows(night, '2027-01-04').map((w) => `${fmtTime(w.start)}-${fmtTime(w.end)}`), ['09:00-17:30']);
});

test('timeline segments are clipped to the day', () => {
  const p = plan({ '2027-01-04': 'N' }, '2027-01-04', '2027-01-05');
  const segs = segmentsForDay(p, '2027-01-05');
  const shift = segs.find((s) => s.kind === 'shift');
  assert.equal(shift.start, 0);
  assert.equal(shift.end, 360);
});

test('eases bedtime earlier the night before the night before an early shift', () => {
  const p = plan({ '2027-01-06': 'E' }, '2027-01-04', '2027-01-06');
  const mon = mains(p).find((b) => b.date === '2027-01-04');
  const tue = mains(p).find((b) => b.date === '2027-01-05');
  assert.equal(at(mon.start), '2027-01-04 22:30');
  assert.equal(at(tue.start), '2027-01-05 21:15');
  assert.match(p.days.get('2027-01-04').tips.join(' '), /1h earlier.*Wednesday/);
});

test('no easing when the gap is small', () => {
  const p = plan({ '2027-01-06': 'WD' }, '2027-01-04', '2027-01-06');
  // WD 07:00 -> wake 05:45 -> bed 22:15: 75 min gap -> half is 37.5, rounded to 45 min
  assert.equal(at(mains(p).find((b) => b.date === '2027-01-04').start), '2027-01-04 22:45');
  const late = plan({ '2027-01-06': 'L' }, '2027-01-04', '2027-01-06');
  assert.equal(at(mains(late).find((b) => b.date === '2027-01-04').start), '2027-01-04 23:30');
});

test('a shift type can have its own unwind time', () => {
  const templates = DEFAULT_TEMPLATES.map((t) => (t.code === 'L' ? { ...t, unwind: 120 } : t));
  // Late ends 22:00, +30 commute +120 unwind = bed no earlier than 00:30.
  const plan = buildPlan({ roster: { '2027-01-05': 'L', '2027-01-06': 'L' }, templates }, '2027-01-05', '2027-01-06');
  const lateEnd = plan.shifts[0].end;
  const night = plan.sleeps.find((b) => b.type === 'main' && b.start > lateEnd);
  assert.equal(night.start - lateEnd, 150);
  // Without the override, the general 60 min applies: bed at the preferred 23:30.
  const plain = buildPlan({ roster: { '2027-01-05': 'L', '2027-01-06': 'L' } }, '2027-01-05', '2027-01-06');
  assert.equal(plain.sleeps.find((b) => b.type === 'main' && b.start > lateEnd).start % 1440, 1410);
});

test('a night shift type with its own unwind delays day sleep', () => {
  const templates = DEFAULT_TEMPLATES.map((t) => (t.code === 'N' ? { ...t, unwind: 50 } : t));
  const plan = buildPlan({ roster: { '2027-01-05': 'N', '2027-01-06': 'N' }, templates }, '2027-01-05', '2027-01-07');
  const end = plan.shifts[0].end;
  const day = plan.sleeps.find((b) => b.start > end);
  assert.equal(day.start - end, 30 + 50);
});
