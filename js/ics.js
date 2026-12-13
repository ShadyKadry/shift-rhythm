// Calendar export (.ics). Times are Berlin wall-clock times, marked with
// TZID=Europe/Berlin. Floating times (no zone) looked fine in a downloaded file,
// but Google Calendar reads a subscribed feed's floating times as UTC, which put
// every shift an hour late in winter (two in summer).

import { dayIndex, isoFromIndex, fmtTime, fmtDuration, MIN_PER_DAY } from './dates.js';

export const TZID = 'Europe/Berlin';

// Germany's rules since 1996: summer time from the last Sunday in March 02:00
// to the last Sunday in October 03:00.
const VTIMEZONE = [
  'BEGIN:VTIMEZONE', `TZID:${TZID}`,
  'BEGIN:DAYLIGHT', 'TZOFFSETFROM:+0100', 'TZOFFSETTO:+0200', 'TZNAME:CEST', 'DTSTART:19700329T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU', 'END:DAYLIGHT',
  'BEGIN:STANDARD', 'TZOFFSETFROM:+0200', 'TZOFFSETTO:+0100', 'TZNAME:CET', 'DTSTART:19701025T030000', 'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU', 'END:STANDARD',
  'END:VTIMEZONE',
];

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
    `X-WR-TIMEZONE:${TZID}`,
    'REFRESH-INTERVAL;VALUE=DURATION:PT4H',
    'X-PUBLISHED-TTL:PT4H',
    ...VTIMEZONE,
  ];
  const event = (uid, start, end, summary, alarmMinutes) => {
    lines.push('BEGIN:VEVENT', `UID:${uid}@shift-rhythm`, `DTSTAMP:${dtstamp}`,
      `DTSTART;TZID=${TZID}:${stamp(start)}`, `DTEND;TZID=${TZID}:${stamp(end)}`, `SUMMARY:${escapeText(summary)}`);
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
