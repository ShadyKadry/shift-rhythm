// Sample data for ?demo: lets anyone try the app (and makes README screenshots)
// without touching real data. Nothing is saved in demo mode.

import { defaultState, uid } from './store.js';
import { addDays } from './dates.js';

export function demoState(today) {
  const s = defaultState();
  const pattern = ['E', 'E', 'L', 'L', null, null, 'N', 'N', null, null, 'WD', 'WN', null, null];
  for (let k = -14; k < 42; k++) {
    const code = pattern[((k % 14) + 14) % 14];
    if (code) s.roster[addDays(today, k)] = code;
  }
  for (const h of s.habits) h.createdAt = addDays(today, -20);
  const [reading, stretching, guitar] = s.habits;
  for (let k = 1; k <= 14; k++) {
    const iso = addDays(today, -k);
    s.habitLog[iso] = {};
    if (k % 4 !== 0) s.habitLog[iso][reading.id] = 25;
    if (k % 3 === 0) s.habitLog[iso][stretching.id] = 15;
    if (k % 2 === 0) s.habitLog[iso][guitar.id] = 30;
  }
  s.people = [
    { id: uid(), name: 'Lena', everyDays: 14, lastContact: addDays(today, -19), contacts: [addDays(today, -19)], notes: 'Climbing on Sundays' },
    { id: uid(), name: 'Mo', everyDays: 7, lastContact: addDays(today, -5), contacts: [addDays(today, -5)], notes: '' },
    { id: uid(), name: 'Parents', everyDays: 7, lastContact: addDays(today, -8), contacts: [addDays(today, -8)], notes: 'Call' },
  ];
  s.goals = [
    { id: uid(), area: 'Health', title: 'Sleep on a plan', outcome: '7h+ sleep on 5 of 7 days', quarterFocus: 'Follow the wind-down time', done: false, createdAt: today },
    { id: uid(), area: 'Social', title: 'See friends more', outcome: 'See someone every week', quarterFocus: 'One plan per off-block', done: false, createdAt: today },
  ];
  return s;
}
