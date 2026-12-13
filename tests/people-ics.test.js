import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dueInfo, sortByDue, logContact } from '../js/people.js';
import { buildICS } from '../js/ics.js';
import { buildPlan, DEFAULT_TEMPLATES } from '../js/planner.js';

test('due status', () => {
  assert.equal(dueInfo({ everyDays: 14 }, '2027-01-10').status, 'never');
  assert.equal(dueInfo({ everyDays: 14, lastContact: '2027-01-01' }, '2027-01-10').status, 'ok');
  assert.equal(dueInfo({ everyDays: 10, lastContact: '2027-01-01' }, '2027-01-10').status, 'soon');
  assert.equal(dueInfo({ everyDays: 7, lastContact: '2027-01-01' }, '2027-01-10').dueIn, -2);
});

test('sorting puts never-contacted, then most overdue first', () => {
  const people = [
    { name: 'ok', everyDays: 30, lastContact: '2027-01-09' },
    { name: 'late', everyDays: 7, lastContact: '2026-12-01' },
    { name: 'new', everyDays: 14 },
  ];
  assert.deepEqual(sortByDue(people, '2027-01-10').map((p) => p.name), ['new', 'late', 'ok']);
});

test('logContact keeps the latest date', () => {
  const p = logContact(logContact({ name: 'a' }, '2027-01-05'), '2027-01-02');
  assert.equal(p.lastContact, '2027-01-05');
  assert.deepEqual(p.contacts, ['2027-01-05', '2027-01-02']);
});

test('ics export contains shifts and sleep with a wind-down alarm', () => {
  const plan = buildPlan({ roster: { '2027-01-05': 'E' }, templates: DEFAULT_TEMPLATES }, '2027-01-04', '2027-01-05');
  const ics = buildICS(plan, '2027-01-04', '2027-01-05', new Date('2027-01-01T00:00:00Z'));
  // Times are Berlin wall-clock times, marked as such (Google reads unmarked ones as UTC).
  assert.ok(ics.includes('DTSTART;TZID=Europe/Berlin:20270105T060000\r\nDTEND;TZID=Europe/Berlin:20270105T140000\r\nSUMMARY:Early shift'));
  assert.ok(ics.includes('DTSTART;TZID=Europe/Berlin:20270104T211500'));
  assert.ok(ics.includes('X-WR-TIMEZONE:Europe/Berlin'));
  assert.ok(ics.includes('BEGIN:VTIMEZONE\r\nTZID:Europe/Berlin'));
  assert.ok(!/DT(START|END):20\d{6}T/.test(ics), 'no unmarked event times');
  assert.match(ics, /TRIGGER:-PT60M/);
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
});
