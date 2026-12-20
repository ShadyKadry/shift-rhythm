// Today: the daily dashboard that pulls every module together.

import { eventsBetween } from '../planner.js';
import { addDays, fmtDate, fmtTime, fmtDuration, nowAbs, isoOfAbs, daysBetween } from '../dates.js';
import { statusOn, streak } from '../habits.js';
import { dueInfo, sortByDue, logContact } from '../people.js';
import { esc, onAction, onForm } from '../ui.js';
import { shiftChip, shiftLine, sleepLine, timeline } from '../components.js';
import { FELL_ASLEEP, fellAsleepLabel } from '../checkins.js';

const days = (n) => `${n} day${n === 1 ? '' : 's'}`;

const EVENT_ICONS = {
  caffeine: '☕', winddown: '\u{1F319}', bed: '\u{1F6CF}️', nap: '\u{1F4A4}',
  wake: '⏰', leave: '\u{1F6B6}', shift: '\u{1F5A5}️',
};

export function render(root, ctx) {
  const { state } = ctx;
  const today = ctx.today();
  const plan = ctx.plan(addDays(today, -1), addDays(today, 7));
  const day = plan.days.get(today);
  const now = nowAbs();

  const upcoming = eventsBetween(plan, now, now + 24 * 60).filter((e) => e.kind !== 'shift-end').slice(0, 7);
  const sleepsToday = plan.sleeps.filter((s) => s.date === today);
  const hasRoster = Array.from({ length: 14 }, (_, k) => addDays(today, k)).some((d) => state.roster[d]);
  const lastReview = state.reviews[0]?.date;
  const reviewDue = !lastReview || daysBetween(lastReview, today) >= 7;
  // Data lives only in this browser: nudge for a backup every 2 weeks, unless sync covers it.
  const lastBackup = state.settings.lastBackupAt;
  const backupDue = !ctx.readOnly && !ctx.sync.config() && Object.keys(state.roster).length > 0
    && (!lastBackup || Date.now() - lastBackup > 14 * 86_400_000);
  // Morning check-in: offered once the sleep that ends today is over.
  const wokeFrom = plan.sleeps.filter((s) => (s.type === 'main' || s.type === 'day') && isoOfAbs(s.end) === today && s.end <= now).pop();
  const checkin = state.checkins?.[today];
  const plannedHours = wokeFrom ? Math.round(((wokeFrom.end - wokeFrom.start) / 60) * 4) / 4 : 7.5;
  const checkinHtml = checkin
    ? `<section class="card"><div class="row"><h2>Last night</h2><button class="btn btn-small btn-ghost" data-action="redo-checkin">Edit</button></div>
        <p>${'★'.repeat(checkin.quality)}<span class="muted">${'★'.repeat(5 - checkin.quality)}</span> · ${checkin.hours}h · fell asleep ${esc(fellAsleepLabel(checkin.fellAsleep))}${checkin.snoozed ? ' · snoozed' : ''}</p>
        <p class="muted small">Patterns build up under <a href="#/habits">Habits → Sleep</a>.</p></section>`
    : wokeFrom
      ? `<section class="card card-accent"><h2>How did you sleep?</h2>
        <form class="form" data-form="checkin">
          <div class="stars" role="radiogroup" aria-label="Sleep quality">
            ${[1, 2, 3, 4, 5].map((q) => `<label class="star"><input type="radio" name="quality" value="${q}" required><span>${q}</span></label>`).join('')}
          </div>
          <div class="form-row">
            <label>Hours slept <input type="number" name="hours" min="0" max="16" step="0.25" value="${plannedHours}" required></label>
            <label>Took to fall asleep <select name="fellAsleep">${FELL_ASLEEP.map((b) => `<option value="${b.value}">${b.label}</option>`).join('')}</select></label>
          </div>
          <label class="check"><input type="checkbox" name="snoozed"> Hit snooze / hard to get up</label>
          <button class="btn btn-primary">Save</button>
        </form></section>`
      : '';

  const due = sortByDue(state.people, today).filter((p) => ['never', 'overdue', 'soon'].includes(dueInfo(p, today).status)).slice(0, 3);

  const eventsHtml = upcoming.length
    ? upcoming.map((e, i) => {
        const dayLabel = isoOfAbs(e.at) === today ? '' : `<span class="muted"> tomorrow</span>`;
        const rel = i === 0 ? `<span class="pill">in ${fmtDuration(e.at - now)}</span>` : '';
        return `<li class="event${i === 0 ? ' event-next' : ''}">
          <span class="event-icon" aria-hidden="true">${EVENT_ICONS[e.kind] || '•'}</span>
          <span class="event-time">${fmtTime(e.at)}</span>
          <span class="event-label">${esc(e.label)}${e.detail ? ` <span class="muted">${esc(e.detail)}</span>` : ''}${dayLabel}</span>${rel}</li>`;
      }).join('')
    : '<li class="muted">Nothing planned in the next 24 hours.</li>';

  const habitsHtml = state.habits.map((h) => {
    const s = statusOn(h, state.habitLog, state.roster, today);
    const st = streak(h, state.habitLog, state.roster, today);
    const badge = s.done === null ? '<span class="pill">rest day</span>'
      : s.done ? '<span class="pill pill-ok">done</span>' : `<span class="pill">goal ${s.target} ${esc(h.unit)}</span>`;
    return `<form class="habit-row" data-form="log" data-id="${esc(h.id)}">
      <div class="habit-name"><strong>${esc(h.name)}</strong> ${badge}<span class="muted small">${st ? `${st}-day streak` : ''}</span></div>
      <div class="habit-input">
        <input type="number" name="amount" min="0" step="1" inputmode="numeric" value="${s.amount || ''}" placeholder="0" aria-label="${esc(h.name)} amount">
        <span class="muted small">${esc(h.unit)}</span>
        <button class="btn btn-small">Save</button>
        ${s.target > 0 && !s.done ? `<button type="button" class="btn btn-small btn-primary" data-action="done" data-id="${esc(h.id)}" data-target="${s.target}">Done</button>` : ''}
      </div></form>`;
  }).join('') || '<p class="muted">No habits yet. <a href="#/habits">Add one</a>.</p>';

  const peopleHtml = due.length ? `<ul class="list">${due.map((p) => {
    const d = dueInfo(p, today);
    const label = d.status === 'never' ? 'not logged yet' : d.dueIn < 0 ? `${days(-d.dueIn)} overdue` : d.dueIn === 0 ? 'due today' : `due in ${days(d.dueIn)}`;
    return `<li class="row"><span><strong>${esc(p.name)}</strong> <span class="muted small">${label}</span></span>
      <button class="btn btn-small" data-action="seen" data-id="${esc(p.id)}">Seen today</button></li>`;
  }).join('')}</ul>` : `<p class="muted">${state.people.length ? 'Everyone is up to date.' : 'Add the people you want to see more often in <a href="#/people">People</a>.'}</p>`;

  root.innerHTML = `
    <header class="hero">
      <p class="eyebrow">${esc(fmtDate(today, { weekday: 'long', day: 'numeric', month: 'long' }))}</p>
      <h1>${shiftChip(day.shift)} ${shiftLine(day.shift)}</h1>
      ${sleepsToday.map((s) => `<p class="hero-sleep">${sleepLine(s)}</p>`).join('')}
    </header>

    ${!hasRoster ? `<div class="card card-accent"><strong>Start here:</strong> add your shifts in <a href="#/roster">Roster</a>. The sleep plan, free time and habit targets all come from it.</div>` : ''}
    ${day.warnings.map((w) => `<div class="card card-warn">⚠️ ${esc(w)}</div>`).join('')}

    <div class="grid">
      ${checkinHtml}
      <section class="card">
        <h2>Next 24 hours</h2>
        <ul class="events">${eventsHtml}</ul>
        ${day.tips.length && state.settings.showTips !== false ? `<ul class="tips">${day.tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
      </section>

      <section class="card">
        <h2>Habits today <span class="muted small">${day.shift ? esc(day.shift.name) : 'day off'} targets</span></h2>
        ${habitsHtml}
      </section>

      <section class="card">
        <h2>People</h2>
        ${peopleHtml}
      </section>

      ${backupDue ? `<section class="card">
        <h2>Back up your data</h2>
        <p class="small">${lastBackup ? 'Your last backup is over two weeks old.' : 'You haven’t made a backup yet.'} Everything lives only in this browser; clearing site data or losing the phone would wipe it.</p>
        <div class="buttons"><a class="btn btn-primary" href="#/settings">Back up or turn on sync</a></div>
      </section>` : ''}

      ${reviewDue ? `<section class="card card-accent">
        <h2>Weekly review</h2>
        <p>${lastReview ? `Last review was ${days(daysBetween(lastReview, today))} ago.` : 'You haven’t done a weekly review yet.'} It takes 15 minutes.</p>
        <a class="btn btn-primary" href="#/goals">Start review</a>
      </section>` : ''}
    </div>

    <section class="card">
      <h2>This week</h2>
      ${timeline(plan, Array.from({ length: 7 }, (_, k) => addDays(today, k)), today)}
    </section>`;

  const setAmount = (id, amount) => ctx.update((s) => {
    s.habitLog[today] ??= {};
    if (amount > 0) s.habitLog[today][id] = amount;
    else delete s.habitLog[today][id];
  }, 'Saved');

  onForm(root, {
    log: (v, form) => setAmount(form.dataset.id, v.amount || 0),
    checkin: (v, form) => ctx.update((s) => {
      s.checkins ??= {};
      s.checkins[today] = {
        quality: Number(form.querySelector('[name=quality]:checked').value),
        hours: v.hours,
        fellAsleep: Number(v.fellAsleep),
        snoozed: v.snoozed,
      };
    }, 'Thanks. Logged.'),
  });
  onAction(root, {
    done: (el) => setAmount(el.dataset.id, Number(el.dataset.target)),
    'redo-checkin': () => ctx.update((s) => { delete s.checkins[today]; }),
    seen: (el) => ctx.update((s) => {
      s.people = s.people.map((p) => (p.id === el.dataset.id ? logContact(p, today) : p));
    }, 'Logged'),
  });
}
