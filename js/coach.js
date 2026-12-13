// "Ask a chatbot about my sleep": builds a question you copy into any chatbot
// you already use. No API, no key, and nothing is sent by the app. The text
// holds only sleep numbers, shift times and sleep settings: no names, no
// people, no goals, no dates beyond weekdays.
//
// Pure function, no DOM.

import { addDays, fmtDuration, weekdayMon0 } from './dates.js';
import { fellAsleepLabel } from './checkins.js';
import { POST_NIGHT_UNWIND, shiftWindow } from './planner.js';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const one = (x) => (x === null || x === undefined ? 'n/a' : x.toFixed(1));

export function coachPrompt({ summary, templates, settings, roster, today, days = 30 }) {
  const lines = [];
  lines.push(
    'I work rotating shifts and track my sleep. Please look at the data below and suggest 3 specific, practical changes',
    'to my sleep routine, ranked by likely impact. Explain each in a sentence or two. Be honest if the data is too thin',
    'to say much. Keep it to general sleep-hygiene advice; I know you are not a doctor.',
    '',
    '## Shift types',
  );
  for (const t of templates.filter((x) => x.start && x.end)) {
    const night = shiftWindow(t, today).kind === 'night';
    const unwind = t.unwind ?? (night ? POST_NIGHT_UNWIND : settings.unwind);
    lines.push(`- ${t.name} (${t.code}): ${t.start}–${t.end}, unwind before sleep ${unwind} min`);
  }

  lines.push(
    '',
    '## My sleep rules (what my planner uses)',
    `- Sleep need: ${fmtDuration(settings.sleepNeed)}; preferred bedtime on days off: ${settings.preferredBedtime}`,
    `- Commute: ${settings.commute} min; getting ready: ${settings.getReady} min; wind-down (screens off): ${settings.windDown} min`,
    `- No caffeine within ${settings.caffeineHours} h of sleep; nap before the first night: ${settings.preNightNap} min;`
      + ` short recovery sleep after the last night: ${fmtDuration(settings.recoverySleep)}`,
  );

  lines.push('', `## Sleep over the last ${days} days (${summary.count} morning check-ins)`);
  if (!summary.count) {
    lines.push('No check-ins yet.');
  } else {
    lines.push(
      `Overall: quality ${one(summary.quality)}/5, ${one(summary.hours)} h, falling asleep ${summary.fellAsleep === null ? 'n/a' : fellAsleepLabel(Math.round(summary.fellAsleep))},`
        + ` snoozed ${Math.round((summary.snoozeRate ?? 0) * 100)}% of mornings.`,
      '',
      'By what I worked the day before (worst first):',
      '| Slept after | Nights | Quality /5 | Hours | Minutes to fall asleep | Snoozed |',
      '|---|---|---|---|---|---|',
      ...summary.byShift.map((g) => `| ${g.name} | ${g.count} | ${one(g.quality)} | ${one(g.hours)} | ${g.fellAsleep === null ? 'n/a' : Math.round(g.fellAsleep)} | ${Math.round(g.snoozeRate * 100)}% |`),
    );
  }

  const next = Array.from({ length: 14 }, (_, k) => addDays(today, k));
  lines.push(
    '',
    '## My next 14 days',
    next.map((iso) => {
      const code = roster[iso];
      const label = templates.some((t) => t.code === code) ? code : code === 'U' ? 'vacation' : 'off';
      return `${WEEKDAYS[weekdayMon0(iso)]} ${label}`;
    }).join(', '),
    '',
    'Codes are the shift types above; "off" is a day off.',
  );
  return lines.join('\n');
}
