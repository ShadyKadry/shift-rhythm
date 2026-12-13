// Goals: 12-month goals, this quarter's focus, and a weekly review.

import { addDays, daysBetween, fmtDate } from '../dates.js';
import { completion } from '../habits.js';
import { summarize } from '../checkins.js';
import { uid } from '../store.js';
import { esc, onAction, onForm } from '../ui.js';

const AREAS = ['Health', 'Social', 'Learning', 'Career', 'Fun', 'Other'];

// Starting points drawn from what you said you care about. Edit or ignore them.
const SUGGESTIONS = [
  { area: 'Health', title: 'Sleep on a plan', outcome: '7h+ sleep on 5 of 7 days, even in night weeks', quarterFocus: 'Follow the wind-down time on every non-night day' },
  { area: 'Health', title: 'Stretch regularly', outcome: 'Stretch on most days without thinking about it', quarterFocus: 'Hit the per-shift stretching minimum 80% of the time' },
  { area: 'Social', title: 'See friends more', outcome: 'See someone I care about every week', quarterFocus: 'Use free windows: one plan per off-block' },
  { area: 'Learning', title: 'Read more', outcome: '12 books this year', quarterFocus: '3 books; read on night-shift breaks' },
  { area: 'Learning', title: 'Guitar', outcome: 'Play 5 full songs from memory', quarterFocus: 'Learn 2 songs; practise on days off' },
  { area: 'Learning', title: 'Spanish', outcome: 'Hold a 10-minute conversation', quarterFocus: 'Duolingo daily + one tandem session a month' },
  { area: 'Career', title: 'GCP', outcome: 'Pass a GCP certification', quarterFocus: 'Pick the cert and book the exam date' },
];

function weekSummary(state, today) {
  const from = addDays(today, -6);
  const habits = state.habits.map((h) => {
    const c = completion(h, state.habitLog, state.roster, today, 7);
    return `${h.name}: ${c.required ? `${c.done}/${c.required} days` : 'rest week'}`;
  });
  const seen = state.people.filter((p) => (p.contacts || []).some((d) => daysBetween(from, d) >= 0 && daysBetween(d, today) >= 0)).map((p) => p.name);
  const shifts = Array.from({ length: 7 }, (_, k) => state.roster[addDays(from, k)]).filter(Boolean).length;
  const s = summarize(state.checkins || {}, state.roster, state.templates, today, 7);
  const sleep = s.count ? `${s.quality.toFixed(1)}/5 over ${s.count} check-in${s.count === 1 ? "" : "s"}${s.byShift.length > 1 ? `, worst after ${s.byShift[0].name}` : ''}` : 'no check-ins';
  return { habits, seen, shifts, sleep };
}

export function render(root, ctx) {
  const { state } = ctx;
  const today = ctx.today();
  const active = state.goals.filter((g) => !g.done);
  const done = state.goals.filter((g) => g.done);
  const last = state.reviews[0];
  const summary = weekSummary(state, today);

  const goalCard = (g) => `<li class="goal${g.done ? ' goal-done' : ''}">
    <div class="row"><span><span class="pill">${esc(g.area)}</span> <strong>${esc(g.title)}</strong></span>
      <button class="btn btn-small" data-action="toggle" data-id="${esc(g.id)}">${g.done ? 'Reopen' : 'Mark done'}</button></div>
    ${g.outcome ? `<p class="small"><span class="muted">12 months:</span> ${esc(g.outcome)}</p>` : ''}
    ${g.quarterFocus ? `<p class="small"><span class="muted">This quarter:</span> ${esc(g.quarterFocus)}</p>` : ''}
    <details><summary>Edit</summary>
      <form class="form" data-form="edit" data-id="${esc(g.id)}">
        ${fields(g)}
        <div class="row-end">
          <button type="button" class="btn btn-ghost btn-danger" data-action="delete" data-id="${esc(g.id)}">Delete</button>
          <button class="btn btn-primary">Save</button>
        </div>
      </form>
    </details>
  </li>`;

  const unused = SUGGESTIONS.filter((s) => !state.goals.some((g) => g.title === s.title));

  root.innerHTML = `
    <h1>Goals</h1>

    <section class="card">
      <h2>Weekly review</h2>
      <p class="muted small">${last ? `Last review: ${esc(fmtDate(last.date))} (${daysBetween(last.date, today)} days ago).` : 'No reviews yet.'} About 15 minutes, once a week, ideally on your first day off.</p>
      <div class="summary">
        <p><strong>Past 7 days</strong> · ${summary.shifts} shifts</p>
        <ul>${summary.habits.map((h) => `<li>${esc(h)}</li>`).join('')}
          <li>Saw: ${summary.seen.length ? esc(summary.seen.join(', ')) : 'nobody logged'}</li>
          <li>Sleep: ${esc(summary.sleep)}</li></ul>
      </div>
      <form class="form" data-form="review">
        <label>What went well? <textarea name="wins" rows="2"></textarea></label>
        <label>What slipped, and why? <textarea name="slipped" rows="2"></textarea></label>
        <label>One focus for next week <input name="focus" placeholder="${esc(active[0]?.quarterFocus || 'e.g. lights out on time 4 nights')}"></label>
        <div class="form-row">
          <label>Who will you reach out to? <input name="reachOut" list="people-names"></label>
          <label>Energy this week (1–5) <input type="number" name="energy" min="1" max="5"></label>
        </div>
        <datalist id="people-names">${state.people.map((p) => `<option value="${esc(p.name)}">`).join('')}</datalist>
        <button class="btn btn-primary">Save review</button>
      </form>
      ${state.reviews.length ? `<details><summary>Past reviews (${state.reviews.length})</summary><ul class="list">
        ${state.reviews.map((r) => `<li><strong>${esc(fmtDate(r.date))}</strong>${r.energy ? ` · energy ${r.energy}/5` : ''}
          ${r.wins ? `<p class="small"><span class="muted">Went well:</span> ${esc(r.wins)}</p>` : ''}
          ${r.slipped ? `<p class="small"><span class="muted">Slipped:</span> ${esc(r.slipped)}</p>` : ''}
          ${r.focus ? `<p class="small"><span class="muted">Focus:</span> ${esc(r.focus)}</p>` : ''}
          ${r.reachOut ? `<p class="small"><span class="muted">Reach out:</span> ${esc(r.reachOut)}</p>` : ''}</li>`).join('')}
      </ul></details>` : ''}
    </section>

    <section class="card">
      <h2>Goals</h2>
      ${active.length ? `<ul class="list">${active.map(goalCard).join('')}</ul>` : '<p class="muted">No goals yet. Start with 3–4; more than that won’t get attention.</p>'}
      ${done.length ? `<details><summary>Done (${done.length})</summary><ul class="list">${done.map(goalCard).join('')}</ul></details>` : ''}
    </section>

    ${unused.length ? `<section class="card">
      <h2>Suggestions</h2>
      <p class="muted small">Based on what you said matters to you. Add one, then edit it to fit.</p>
      <ul class="list">${unused.map((s) => `<li class="row"><span><span class="pill">${esc(s.area)}</span> ${esc(s.title)} <span class="muted small">${esc(s.outcome)}</span></span>
        <button class="btn btn-small" data-action="suggest" data-title="${esc(s.title)}">Add</button></li>`).join('')}</ul>
    </section>` : ''}

    <section class="card">
      <h2>New goal</h2>
      <form class="form" data-form="add">${fields({ area: 'Health' })}<button class="btn btn-primary">Add goal</button></form>
    </section>`;

  onForm(root, {
    add: (v) => ctx.update((s) => { s.goals.push({ id: uid(), ...v, done: false, createdAt: today }); }, 'Goal added'),
    edit: (v, form) => ctx.update((s) => {
      s.goals = s.goals.map((g) => (g.id === form.dataset.id ? { ...g, ...v } : g));
    }, 'Saved'),
    review: (v) => ctx.update((s) => {
      s.reviews.unshift({ id: uid(), date: today, ...v, summary });
    }, 'Review saved. See you next week.'),
  });

  onAction(root, {
    toggle: (el) => ctx.update((s) => {
      const g = s.goals.find((x) => x.id === el.dataset.id);
      g.done = !g.done;
    }),
    delete: (el) => {
      if (!confirm('Delete this goal?')) return;
      ctx.update((s) => { s.goals = s.goals.filter((g) => g.id !== el.dataset.id); }, 'Deleted');
    },
    suggest: (el) => ctx.update((s) => {
      const sug = SUGGESTIONS.find((x) => x.title === el.dataset.title);
      s.goals.push({ id: uid(), ...sug, done: false, createdAt: today });
    }, 'Goal added'),
  });
}

function fields(g) {
  return `<div class="form-row">
      <label>Area <select name="area">${AREAS.map((a) => `<option${a === g.area ? ' selected' : ''}>${a}</option>`).join('')}</select></label>
      <label>Goal <input name="title" value="${esc(g.title || '')}" required placeholder="See friends more"></label>
    </div>
    <label>Where do you want to be in 12 months? <input name="outcome" value="${esc(g.outcome || '')}"></label>
    <label>Focus this quarter <input name="quarterFocus" value="${esc(g.quarterFocus || '')}"></label>`;
}
