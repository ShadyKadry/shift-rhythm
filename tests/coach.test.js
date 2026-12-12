import { test } from 'node:test';
import assert from 'node:assert/strict';
import { coachPrompt } from '../js/coach.js';
import { DEFAULT_SLEEP, DEFAULT_TEMPLATES } from '../js/planner.js';
import { summarize } from '../js/checkins.js';

const roster = { '2027-01-04': 'E', '2027-01-05': 'L', '2027-01-06': 'N' };
const checkins = {
  '2027-01-05': { quality: 4, hours: 7, fellAsleep: 10, snoozed: false },
  '2027-01-06': { quality: 2, hours: 5.5, fellAsleep: 45, snoozed: true },
};

test('the chatbot question has the sleep data and shift times', () => {
  const summary = summarize(checkins, roster, DEFAULT_TEMPLATES, '2027-01-06', 30);
  const text = coachPrompt({ summary, templates: DEFAULT_TEMPLATES, settings: DEFAULT_SLEEP, roster, today: '2027-01-04' });
  assert.match(text, /Night \(N\): 22:00–06:00, unwind before sleep 20 min/);
  assert.match(text, /Late \(L\): 14:00–22:00, unwind before sleep 60 min/);
  assert.match(text, /2 morning check-ins/);
  assert.match(text, /\| Late \| 1 \| 2\.0 \| 5\.5 \| 45 \| 100% \|/);
  assert.match(text, /Mon E, Tue L, Wed N, Thu off/);
});

test('it never includes people, goals or notes', () => {
  const summary = summarize({}, {}, DEFAULT_TEMPLATES, '2027-01-04', 30);
  const text = coachPrompt({ summary, templates: DEFAULT_TEMPLATES, settings: { ...DEFAULT_SLEEP, secretNote: 'Anna' }, roster: {}, today: '2027-01-04' });
  assert.doesNotMatch(text, /Anna/);
  assert.match(text, /No check-ins yet/);
});
