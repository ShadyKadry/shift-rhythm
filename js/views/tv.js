// TV: a big, glanceable view for a tablet on the wall or a Fire TV browser.

import { eventsBetween } from '../planner.js';
import { addDays, fmtDate, fmtTime, nowAbs } from '../dates.js';
import { statusOn } from '../habits.js';
import { dueInfo, sortByDue } from '../people.js';
import { esc } from '../ui.js';
import { shiftChip, shiftLine, sleepLine } from '../components.js';

export function render(root, ctx) {
  const { state } = ctx;
  const today = ctx.today();
  const plan = ctx.plan(addDays(today, -1), addDays(today, 2));
  const day = plan.days.get(today);
  const now = nowAbs();
  const next = eventsBetween(plan, now, now + 18 * 60).filter((e) => e.kind !== 'shift-end').slice(0, 4);
  const sleeps = plan.sleeps.filter((s) => s.date === today);
  const due = sortByDue(state.people, today).filter((p) => ['never', 'overdue'].includes(dueInfo(p, today).status)).slice(0, 3);
  const tomorrow = plan.days.get(addDays(today, 1));

  root.innerHTML = `
    <div class="tv">
      <div class="tv-clock">${fmtTime(now)}</div>
      <div class="tv-date">${esc(fmtDate(today, { weekday: 'long', day: 'numeric', month: 'long' }))}</div>
      <div class="tv-grid">
        <div class="tv-card">
          <h2>Today</h2>
          <p class="tv-big">${shiftChip(day.shift)} ${shiftLine(day.shift)}</p>
          ${sleeps.map((s) => `<p>${sleepLine(s)}</p>`).join('')}
          <p class="muted">Tomorrow: ${shiftLine(tomorrow?.shift)}</p>
        </div>
        <div class="tv-card">
          <h2>Coming up</h2>
          <ul>${next.map((e) => `<li><strong>${fmtTime(e.at)}</strong> ${esc(e.label)}</li>`).join('') || '<li class="muted">Nothing soon</li>'}</ul>
        </div>
        <div class="tv-card">
          <h2>Habits</h2>
          <ul>${state.habits.map((h) => {
            const s = statusOn(h, state.habitLog, state.roster, today);
            const mark = s.done === null ? '–' : s.done ? '✅' : '⬜';
            return `<li>${mark} ${esc(h.name)} <span class="muted">${s.target ? `${s.amount}/${s.target} ${esc(h.unit)}` : 'rest'}</span></li>`;
          }).join('')}</ul>
        </div>
        <div class="tv-card">
          <h2>Get in touch</h2>
          <ul>${due.map((p) => `<li>${esc(p.name)}</li>`).join('') || '<li class="muted">All caught up</li>'}</ul>
        </div>
      </div>
      <a class="tv-exit" href="#/today">Exit TV view</a>
    </div>`;
}
