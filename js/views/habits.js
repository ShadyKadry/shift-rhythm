// Habits: minimum targets per shift type, streaks, history.

import { addDays, daysBetween, fmtDate } from '../dates.js';
import { statusOn, streak, completion, OFF, HABIT_PRESETS, presetTargets, missingPresets } from '../habits.js';
import { uid } from '../store.js';
import { esc, onAction, onForm, toast } from '../ui.js';
import { summarize } from '../checkins.js';
import { adviseSleep } from '../advice.js';
import { coachPrompt } from '../coach.js';
import * as practice from './practice.js';
import * as stretchPlayer from './stretch-player.js';

const pct = (c) => (c.rate === null ? '–' : `${Math.round(c.rate * 100)}%`);

export function render(root, ctx) {
  const { state } = ctx;
  const today = ctx.today();
  const keys = [...state.templates.map((t) => ({ key: t.code, label: t.name })), { key: OFF, label: 'Day off' }];

  const cards = state.habits.map((h) => {
    const st = streak(h, state.habitLog, state.roster, today);
    const c7 = completion(h, state.habitLog, state.roster, today, 7);
    const c30 = completion(h, state.habitLog, state.roster, today, 30);
    const dots = Array.from({ length: 14 }, (_, k) => addDays(today, k - 13)).map((iso) => {
      if (h.createdAt && daysBetween(h.createdAt, iso) < 0) return '<span class="dot dot-none" aria-hidden="true"></span>';
      const s = statusOn(h, state.habitLog, state.roster, iso);
      // Today isn't over yet, so an unmet target is "pending", not "missed".
      const cls = s.done === null ? 'dot-rest' : s.done ? 'dot-done' : s.amount > 0 ? 'dot-part' : iso === today ? 'dot-pending' : 'dot-miss';
      const title = `${fmtDate(iso)}: ${s.amount} / ${s.target} ${h.unit}`;
      return `<button class="dot ${cls}${iso === today ? ' dot-today' : ''}" data-action="edit-day" data-id="${esc(h.id)}" data-date="${iso}" title="${esc(title)}" aria-label="${esc(title)}"></button>`;
    }).join('');

    return `<section class="card">
      <div class="row"><h2>${esc(h.name)}</h2><span class="pill${st ? ' pill-ok' : ''}">${st ? `${st}-day streak` : 'no streak yet'}</span></div>
      <p class="muted small">Last 7 days: ${pct(c7)} · last 30 days: ${pct(c30)}</p>
      <div class="dots" role="group" aria-label="Last 14 days">${dots}</div>
      <p class="legend small"><span class="key"><span class="dot dot-done"></span>met</span> <span class="key"><span class="dot dot-part"></span>some</span> <span class="key"><span class="dot dot-miss"></span>missed</span> <span class="key"><span class="dot dot-rest"></span>rest day</span> <span>Tap a day to fix it.</span></p>
      <details>
        <summary>Edit targets</summary>
        <form class="form" data-form="edit" data-id="${esc(h.id)}">
          <div class="form-row">
            <label>Name <input name="name" value="${esc(h.name)}" required></label>
            <label>Unit <input name="unit" value="${esc(h.unit)}" required></label>
          </div>
          <p class="muted small">Minimum per day for each shift type. 0 = rest day (doesn't break the streak).</p>
          <div class="targets">
            ${keys.map((k) => `<label>${esc(k.label)} <input type="number" min="0" step="1" name="t:${esc(k.key)}" value="${Number(h.targets?.[k.key] ?? 0)}"></label>`).join('')}
          </div>
          <div class="row-end">
            <button type="button" class="btn btn-ghost btn-danger" data-action="delete" data-id="${esc(h.id)}">Delete habit</button>
            <button class="btn btn-primary">Save</button>
          </div>
        </form>
      </details>
    </section>`;
  }).join('');

  const sleep = summarize(state.checkins || {}, state.roster, state.templates, today, 30);
  const one = (x, digits = 1) => (x === null ? '–' : x.toFixed(digits));
  const mins = (x) => (x === null ? '–' : `${Math.round(x)}m`);
  const sleepHtml = sleep.count
    ? `<p class="muted small">Last 30 days · ${sleep.count} check-in${sleep.count === 1 ? "" : "s"} · quality ${one(sleep.quality)}/5 · ${one(sleep.hours)}h · falling asleep ~${mins(sleep.fellAsleep)} · snoozed ${Math.round(sleep.snoozeRate * 100)}%</p>
      <table class="table"><thead><tr><th>Slept after</th><th class="num">Nights</th><th class="num">Quality</th><th class="num">Hours</th><th class="num">Fall asleep</th><th class="num">Snooze</th></tr></thead>
      <tbody>${sleep.byShift.map((g) => `<tr><td>${esc(g.name)}</td><td class="num">${g.count}</td><td class="num">${one(g.quality)}</td><td class="num">${one(g.hours)}</td><td class="num">${mins(g.fellAsleep)}</td><td class="num">${Math.round(g.snoozeRate * 100)}%</td></tr>`).join('')}</tbody></table>
      <p class="muted small">Worst first.</p>
      ${adviseSleep(sleep, state.settings, Date.now(), state.templates).map((a) => `<div class="advice"><p class="small">${esc(a.text)}</p>${a.patch ? `<button class="btn btn-small btn-primary" data-action="apply-advice" data-id="${a.id}" data-template="${esc(a.template || '')}" data-patch="${esc(JSON.stringify(a.patch))}">Apply</button>` : ''}</div>`).join('')}`
    : '<p class="muted small">Answer “How did you sleep?” on the Today screen each morning. After a week or two this shows which shifts wreck your sleep.</p>';

  root.innerHTML = `
    <h1>Habits</h1>
    <section class="card">
      <h2>Sleep</h2>
      ${sleepHtml}
      <details class="coach">
        <summary>Ask a chatbot about my sleep</summary>
        <p class="small">Copies a question with your sleep numbers, shift times and sleep settings. Paste it into any chatbot you already use (ChatGPT, Claude, Gemini…). The app doesn’t send anything itself. No names, people or goals are included; read it before you paste.</p>
        <textarea class="coach-text" rows="8" readonly aria-label="Question for a chatbot">${esc(coachPrompt({ summary: sleep, templates: state.templates, settings: state.settings, roster: state.roster, today }))}</textarea>
        <div class="row-end"><button class="btn btn-primary" data-action="coach-copy">Copy question</button></div>
      </details>
    </section>
    <p class="muted">Small minimums that change with the shift. Night shift: 5 pages on a break. Day off: 25. Rest days don't break a streak.</p>
    ${stretchPlayer.html()}
    ${cards || '<p class="muted">No habits yet.</p>'}
    ${missingPresets(state.habits).length ? `<section class="card">
      <h2>Suggested</h2>
      <ul class="list">${missingPresets(state.habits).map((p) => `<li class="row"><span><strong>${esc(p.name)}</strong> <span class="muted small">${p.work} ${esc(p.unit)} on shift days, ${p.off} on days off. ${esc(p.why)}</span></span>
        <button class="btn btn-small" data-action="preset" data-id="${p.id}">Add</button></li>`).join('')}</ul>
    </section>` : ''}
    <section class="card">
      <h2>Add a habit</h2>
      <form class="form" data-form="add">
        <div class="form-row">
          <label>Name <input name="name" required placeholder="Spanish speaking practice"></label>
          <label>Unit <input name="unit" required value="min"></label>
        </div>
        <div class="form-row">
          <label>Target on work days <input type="number" min="0" name="work" value="10"></label>
          <label>Target on days off <input type="number" min="0" name="off" value="20"></label>
        </div>
        <button class="btn btn-primary">Add</button>
      </form>
    </section>
    ${practice.html(state)}`;
  practice.wire(root, ctx);
  stretchPlayer.wire(root, ctx);

  onForm(root, {
    edit: (v, form) => ctx.update((s) => {
      const h = s.habits.find((x) => x.id === form.dataset.id);
      h.name = v.name;
      h.unit = v.unit;
      h.targets = Object.fromEntries(keys.map((k) => [k.key, Math.max(0, v[`t:${k.key}`] ?? 0)]));
    }, 'Habit saved'),
    add: (v) => ctx.update((s) => {
      const targets = Object.fromEntries(state.templates.map((t) => [t.code, v.work ?? 0]));
      targets[OFF] = v.off ?? 0;
      s.habits.push({ id: uid(), name: v.name, unit: v.unit, createdAt: today, targets });
    }, 'Habit added'),
  });

  onAction(root, {
    'coach-copy': async () => {
      const box = root.querySelector('.coach-text');
      try {
        await navigator.clipboard.writeText(box.value);
        toast('Copied. Paste it into your chatbot.');
      } catch {
        box.select();
        toast('Select the text and copy it');
      }
    },
    'apply-advice': (el) => ctx.update((s) => {
      const patch = JSON.parse(el.dataset.patch);
      const tpl = el.dataset.template && s.templates.find((t) => t.code === el.dataset.template);
      Object.assign(tpl || s.settings, patch);
      s.settings.adviceApplied = { ...s.settings.adviceApplied, [el.dataset.id]: Date.now() };
    }, 'Sleep rules updated. Tonight’s plan uses them.'),
    preset: (el) => {
      const p = HABIT_PRESETS.find((x) => x.id === el.dataset.id);
      if (!p) return;
      ctx.update((s) => { s.habits.push({ id: uid(), name: p.name, unit: p.unit, createdAt: today, targets: presetTargets(p, s.templates) }); }, `${p.name} added. It counts on Home’s goals too.`);
    },
    delete: (el) => {
      if (!confirm('Delete this habit and its history?')) return;
      ctx.update((s) => {
        s.habits = s.habits.filter((h) => h.id !== el.dataset.id);
        for (const day of Object.values(s.habitLog)) delete day[el.dataset.id];
      }, 'Habit deleted');
    },
    'edit-day': (el) => {
      const h = state.habits.find((x) => x.id === el.dataset.id);
      const iso = el.dataset.date;
      const current = state.habitLog[iso]?.[h.id] ?? 0;
      const input = prompt(`${h.name} on ${fmtDate(iso)} (${h.unit}):`, String(current));
      if (input === null) return;
      const amount = Number(input);
      if (!Number.isFinite(amount) || amount < 0) return toast('Enter a number');
      ctx.update((s) => {
        s.habitLog[iso] ??= {};
        if (amount > 0) s.habitLog[iso][h.id] = amount;
        else delete s.habitLog[iso][h.id];
      }, 'Saved');
    },
  });
}
