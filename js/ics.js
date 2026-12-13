// Calendar export (.ics). Times are written as floating local time, so the
// calendar app shows them in whatever timezone the device uses (Berlin).

import { dayIndex, isoFromIndex, fmtTime, fmtDuration, MIN_PER_DAY } from './dates.js';

function stamp(abs) {
  const iso = isoFromIndex(Math.floor(abs / MIN_PER_DAY)).replaceAll('-', '');
  return `${iso}T${fmtTime(abs).replace(':', '')}00`;
}

const escapeText = (s) => String(s).replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, '\\n');

export function buildICS(plan, fromIso, toIso, now = new Date(), { sleep = true, name = 'Shift Rhythm' } = {}) {
  const from = dayIndex(fromIso);
  const to = dayIndex(toIso);
  const inRange = (iso) => dayIndex(iso) >= from && dayIndex(iso) <= to;
  const dtstamp = now.toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//shift-rhythm//EN',
    'CALSCALE:GREGORIAN',
    `X-WR-CALNAME:${escapeText(name)}`,
    'REFRESH-INTERVAL;VALUE=DURATION:PT4H',
    'X-PUBLISHED-TTL:PT4H',
  ];
  const event = (uid, start, end, summary, alarmMinutes) => {
    lines.push('BEGIN:VEVENT', `UID:${uid}@shift-rhythm`, `DTSTAMP:${dtstamp}`,
      `DTSTART:${stamp(start)}`, `DTEND:${stamp(end)}`, `SUMMARY:${escapeText(summary)}`);
    if (alarmMinutes) {
      lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Start winding down',
        `TRIGGER:-PT${alarmMinutes}M`, 'END:VALARM');
    }
    lines.push('END:VEVENT');
  };

  for (const s of plan.shifts.filter((s) => inRange(s.date))) {
    event(`shift-${s.date}-${s.code}`, s.start, s.end, `${s.name} shift`);
  }
  const names = { main: 'Sleep', day: 'Day sleep', recovery: 'Recovery sleep', nap: 'Nap' };
  for (const s of sleep ? plan.sleeps.filter((s) => inRange(s.date)) : []) {
    const alarm = s.type === 'main' || s.type === 'day' ? plan.cfg.windDown : 0;
    event(`sleep-${s.date}-${s.type}`, s.start, s.end, `${names[s.type]} (${fmtDuration(s.end - s.start)})`, alarm);
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}
