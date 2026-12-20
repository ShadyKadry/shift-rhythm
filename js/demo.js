// Sample data for ?demo: lets anyone try the app (and makes README screenshots)
// without touching real data. Nothing is saved in demo mode.

import { defaultState, uid } from './store.js';
import { addDays } from './dates.js';

export function demoState(today) {
  const s = defaultState();
  const pattern = ['E', 'E', 'L', 'L', null, null, 'N', 'N', null, null, 'WD', 'WN', null, null];
  for (let k = -28; k < 42; k++) {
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
  // Check-ins: sleep after Late shifts is worse, so the Sleep table has a story to tell.
  for (let k = 0; k <= 28; k++) {
    const iso = addDays(today, -k);
    const after = s.roster[addDays(iso, -1)];
    const bad = after === 'L' || after === 'N';
    s.checkins[iso] = { quality: bad ? 2 + (k % 2) : 4 + (k % 2), hours: bad ? 6.25 : 7.5, fellAsleep: bad ? 45 : 10, snoozed: bad };
  }
  delete s.checkins[today]; // leave today open so the "How did you sleep?" card shows
  // Work ledger: one early shift that ran long, one late that finished early, a call-in on a day off.
  const past = (code) => Array.from({ length: 14 }, (_, k) => addDays(today, -k - 1)).find((d) => s.roster[d] === code);
  const free = Array.from({ length: 14 }, (_, k) => addDays(today, -k - 1)).find((d) => !s.roster[d]);
  s.settings.weeklyHours = 40;
  if (past('E')) s.worked[past('E')] = { start: '06:00', end: '16:15' };
  if (past('L')) s.worked[past('L')] = { start: '14:00', end: '21:30' };
  if (free) s.worked[free] = { start: '09:00', end: '15:00', calledIn: true, where: 'Second site' };
  // Urlaub: one taken a few weeks ago, two planned, so the leave card has something to count.
  for (let k = -27; k < -14; k++) if (!s.roster[addDays(today, k)]) { s.roster[addDays(today, k)] = 'U'; break; }
  for (let k = 15, n = 0; k < 42 && n < 2; k++) if (!s.roster[addDays(today, k)]) { s.roster[addDays(today, k)] = 'U'; n++; }
  s.repertoire = [
    { id: uid(), title: 'Wonderwall', artist: 'Oasis', bpm: 87, status: 'polished', notes: '' },
    { id: uid(), title: 'Hotel California', artist: 'Eagles', bpm: 75, status: 'playable', notes: '' },
    { id: uid(), title: 'Blackbird', artist: 'The Beatles', bpm: 94, status: 'learning', notes: '' },
  ];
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
