// Settings: sleep rules, shift templates, theme, backup.

import { addDays, fmtDuration } from '../dates.js';
import { buildICS } from '../ics.js';
import { defaultState, exportJSON, importJSON } from '../store.js';
import { esc, onAction, onForm, download, toast } from '../ui.js';

const num = (name, label, value, attrs = '') =>
  `<label>${label} <input type="number" name="${name}" value="${value}" ${attrs} required></label>`;

export function render(root, ctx) {
  const { state } = ctx;
  const s = state.settings;
  const today = ctx.today();

  const templateForms = state.templates.map((t, i) => `
    <form class="form template" data-form="template" data-index="${i}">
      <div class="form-row form-row-5">
        <label>Code <input name="code" value="${esc(t.code)}" maxlength="3" required></label>
        <label>Name <input name="name" value="${esc(t.name)}" required></label>
        <label>Start <input type="time" name="start" value="${esc(t.start)}" required></label>
        <label>End <input type="time" name="end" value="${esc(t.end)}" required></label>
        <label>Colour <input type="color" name="color" value="${esc(t.color)}"></label>
      </div>
      <div class="row-end">
        <button type="button" class="btn btn-small btn-ghost btn-danger" data-action="delete-template" data-index="${i}">Delete</button>
        <button class="btn btn-small">Save</button>
      </div>
    </form>`).join('');

  root.innerHTML = `
    <h1>Settings</h1>

    <section class="card">
      <h2>Sleep rules</h2>
      <p class="muted small">The planner uses these to place sleep around your shifts. See <a href="https://github.com/" data-docs>how the rules work</a>.</p>
      <form class="form" data-form="sleep">
        <div class="form-row">
          ${num('sleepNeedHours', 'Sleep you need (hours)', s.sleepNeed / 60, 'min="5" max="10" step="0.25"')}
          <label>Usual bedtime on days off <input type="time" name="preferredBedtime" value="${esc(s.preferredBedtime)}" required></label>
        </div>
        <div class="form-row">
          ${num('commute', 'Commute (min)', s.commute, 'min="0" max="180"')}
          ${num('getReady', 'Wake → leave (min)', s.getReady, 'min="10" max="180"')}
        </div>
        <div class="form-row">
          ${num('unwind', 'Home → earliest bed (min)', s.unwind, 'min="0" max="240"')}
          ${num('windDown', 'Wind-down before bed (min)', s.windDown, 'min="0" max="180"')}
        </div>
        <div class="form-row">
          ${num('caffeineHours', 'No caffeine before bed (hours)', s.caffeineHours, 'min="0" max="12" step="0.5"')}
          ${num('recoverySleep', 'Recovery sleep after nights (min)', s.recoverySleep, 'min="0" max="480" step="15"')}
        </div>
        ${num('preNightNap', 'Nap before first night (min)', s.preNightNap, 'min="0" max="180" step="10"')}
        <button class="btn btn-primary">Save sleep rules</button>
      </form>
    </section>

    <section class="card">
      <h2>Shift types</h2>
      <p class="muted small">Shifts that run past 04:00 the next morning count as night shifts.</p>
      ${templateForms}
      <details><summary>Add a shift type</summary>
        <form class="form" data-form="add-template">
          <div class="form-row form-row-5">
            <label>Code <input name="code" maxlength="3" required placeholder="M"></label>
            <label>Name <input name="name" required placeholder="Middle"></label>
            <label>Start <input type="time" name="start" value="10:00" required></label>
            <label>End <input type="time" name="end" value="18:00" required></label>
            <label>Colour <input type="color" name="color" value="#4cc9a0"></label>
          </div>
          <button class="btn btn-primary">Add</button>
        </form>
      </details>
    </section>

    <section class="card">
      <h2>Appearance</h2>
      <form class="form" data-form="theme">
        <label>Theme <select name="theme">
          ${['auto', 'dark', 'light'].map((t) => `<option value="${t}"${s.theme === t ? ' selected' : ''}>${t === 'auto' ? 'Match device' : t[0].toUpperCase() + t.slice(1)}</option>`).join('')}
        </select></label>
        <button class="btn">Apply</button>
      </form>
      <p class="small"><a href="#/tv">Open TV view</a> <span class="muted">for a tablet or Fire TV. Data lives per device, so import a backup there first.</span></p>
    </section>

    <section class="card">
      <h2>Your data</h2>
      <p class="muted small">Everything stays in this browser. Nothing is sent anywhere. Export regularly.</p>
      <div class="buttons">
        <button class="btn btn-primary" data-action="export">Export backup (.json)</button>
        <label class="btn">Import backup<input type="file" accept="application/json,.json" data-import hidden></label>
        <button class="btn" data-action="ics">Export to calendar (.ics, 60 days)</button>
      </div>
      <p class="muted small">The calendar file adds your shifts and sleep blocks, with a wind-down reminder, to Google or Samsung Calendar. Re-import after roster changes.</p>
      <div class="row-end"><button class="btn btn-ghost btn-danger" data-action="reset">Reset everything</button></div>
    </section>

    <p class="muted small center">Shift Rhythm v1.1 · offline-first · MIT</p>`;

  // The docs link points at the repo's rules file when hosted on GitHub Pages.
  const docs = root.querySelector('[data-docs]');
  const m = location.hostname.match(/^([^.]+)\.github\.io$/);
  if (m) docs.href = `https://github.com/${m[1]}/shift-rhythm/blob/main/docs/SLEEP-RULES.md`;
  else docs.href = 'docs/SLEEP-RULES.md';

  onForm(root, {
    sleep: (v) => ctx.update((st) => {
      const { sleepNeedHours, ...rest } = v;
      Object.assign(st.settings, rest, { sleepNeed: Math.round(sleepNeedHours * 60) });
    }, `Saved · sleep need ${fmtDuration(Math.round(v.sleepNeedHours * 60))}`),
    theme: (v) => ctx.update((st) => { st.settings.theme = v.theme; }),
    template: (v, form) => {
      const i = Number(form.dataset.index);
      const code = v.code.toUpperCase();
      const old = state.templates[i];
      if (code === 'OFF' || state.templates.some((t, j) => j !== i && t.code === code)) return toast('That code is already used');
      ctx.update((st) => {
        st.templates[i] = { ...old, ...v, code };
        if (code !== old.code) {
          // Keep the roster and habit targets pointing at the renamed code.
          for (const [d, c] of Object.entries(st.roster)) if (c === old.code) st.roster[d] = code;
          for (const h of st.habits) {
            if (old.code in h.targets) { h.targets[code] = h.targets[old.code]; delete h.targets[old.code]; }
          }
        }
      }, 'Shift type saved');
    },
    'add-template': (v) => {
      const code = v.code.toUpperCase();
      if (code === 'OFF' || state.templates.some((t) => t.code === code)) return toast('That code is already used');
      ctx.update((st) => { st.templates.push({ ...v, code }); }, 'Shift type added');
    },
  });

  onAction(root, {
    'delete-template': (el) => {
      const t = state.templates[Number(el.dataset.index)];
      const used = Object.values(state.roster).filter((c) => c === t.code).length;
      if (!confirm(`Delete "${t.name}"?${used ? ` It's on ${used} roster days, which will become days off.` : ''}`)) return;
      ctx.update((st) => {
        st.templates = st.templates.filter((x) => x.code !== t.code);
        for (const [d, c] of Object.entries(st.roster)) if (c === t.code) delete st.roster[d];
      }, 'Deleted');
    },
    export: () => download(`shift-rhythm-backup-${today}.json`, exportJSON(state)),
    ics: () => {
      const plan = ctx.plan(today, addDays(today, 59));
      download(`shift-rhythm-${today}.ics`, buildICS(plan, today, addDays(today, 59)), 'text/calendar');
    },
    reset: () => {
      if (!confirm('Delete all shifts, habits, people, goals and reviews on this device? Export a backup first if unsure.')) return;
      ctx.replace(defaultState(), 'Reset done');
    },
  });

  root.querySelector('[data-import]').addEventListener('change', async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    try {
      const next = importJSON(await file.text());
      if (!confirm('Replace everything on this device with the backup?')) return;
      ctx.replace(next, 'Backup imported');
    } catch (err) {
      toast(`Import failed: ${err.message}`);
    }
  });
}
