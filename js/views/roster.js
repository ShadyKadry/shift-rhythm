// Roster: paint shifts onto a month calendar, or fill a repeating pattern.

import { addDays, daysBetween, fmtDate, weekdayMon0 } from '../dates.js';
import { esc, onAction, onForm, toast } from '../ui.js';
import { timeline } from '../components.js';
import { parseICS, matchShifts } from '../ics-import.js';
import { monthHours } from '../hours.js';

const hrs = (min) => (min / 60).toFixed(min % 60 ? 1 : 0).replace('.0', '');

// Screen state that doesn't need saving.
let monthIso = null; // first day of the month being shown
let brush = null;    // shift code being painted, or 'off'

const firstOfMonth = (iso) => `${iso.slice(0, 7)}-01`;
function shiftMonth(iso, n) {
  const [y, m] = iso.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 10);
}

export function render(root, ctx) {
  const { state } = ctx;
  const today = ctx.today();
  monthIso ??= firstOfMonth(today);
  brush ??= state.templates[0]?.code ?? 'off';
  const byCode = new Map(state.templates.map((t) => [t.code, t]));

  const nextMonth = shiftMonth(monthIso, 1);
  const daysInMonth = daysBetween(monthIso, nextMonth);
  const lead = weekdayMon0(monthIso);
  const cells = [];
  for (let k = 0; k < lead; k++) cells.push('<span class="cal-cell cal-empty"></span>');
  for (let k = 0; k < daysInMonth; k++) {
    const iso = addDays(monthIso, k);
    const t = byCode.get(state.roster[iso]);
    const cls = ['cal-cell', iso === today ? 'cal-today' : '', weekdayMon0(iso) >= 5 ? 'cal-weekend' : '', t ? 'cal-set' : ''].join(' ');
    cells.push(`<button class="${cls}" data-action="paint" data-date="${iso}" ${t ? `style="--c:${esc(t.color)}"` : ''} aria-label="${esc(fmtDate(iso))}: ${t ? esc(t.name) : 'off'}">
      <span class="cal-day">${k + 1}</span><span class="cal-code">${t ? esc(t.code) : ''}</span></button>`);
  }

  const brushes = [...state.templates.map((t) => ({ code: t.code, name: t.name, color: t.color })), { code: 'off', name: 'Off / clear', color: 'transparent' }]
    .map((b) => `<button class="brush${b.code === brush ? ' brush-active' : ''}" data-action="brush" data-code="${esc(b.code)}" style="--c:${esc(b.color)}">
      <span class="chip ${b.code === 'off' ? 'chip-off' : ''}" style="--c:${esc(b.color)}">${b.code === 'off' ? '–' : esc(b.code)}</span> ${esc(b.name)}</button>`).join('');

  const plan = ctx.plan(addDays(today, -1), addDays(today, 14));
  const codes = state.templates.map((t) => t.code).join(' ');

  root.innerHTML = `
    <h1>Roster</h1>
    <section class="card">
      <p class="muted small">Pick a shift, then tap days to paint them.</p>
      <div class="brushes">${brushes}</div>
      <div class="cal-head">
        <button class="btn btn-small" data-action="month" data-step="-1" aria-label="Previous month">←</button>
        <h2>${esc(fmtDate(monthIso, { month: 'long', year: 'numeric' }))}</h2>
        <button class="btn btn-small" data-action="month" data-step="1" aria-label="Next month">→</button>
      </div>
      <div class="cal">
        ${['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => `<span class="cal-dow">${d}</span>`).join('')}
        ${cells.join('')}
      </div>
      <div class="row-end"><button class="btn btn-small btn-ghost" data-action="clear-month">Clear this month</button></div>
    </section>

    ${hoursCard(state, monthIso)}

    <section class="card">
      <h2>Fill a repeating pattern</h2>
      <p class="muted small">Shift codes separated by spaces, <code>-</code> for a day off. Your codes: <code>${esc(codes)}</code></p>
      <form data-form="pattern" class="form">
        <label>Pattern <input name="pattern" required placeholder="E E L L N N - - - -" autocomplete="off"></label>
        <div class="form-row">
          <label>From <input type="date" name="from" value="${today}" required></label>
          <label>Until <input type="date" name="until" value="${addDays(today, 55)}" required></label>
        </div>
        <label class="check"><input type="checkbox" name="overwrite"> Overwrite days that already have a shift</label>
        <button class="btn btn-primary">Fill</button>
      </form>
    </section>

    <section class="card">
      <h2>Import from a calendar</h2>
      <p class="muted small">If your roster lives in a calendar (Google, Outlook, the work system), export it as an <code>.ics</code> file and load it here. Events are matched to your shift types by start and end time, or by title for all-day entries (Früh / Spät / Nacht, or your codes).</p>
      <label class="btn">Choose .ics file<input type="file" accept=".ics,text/calendar" data-ics hidden></label>
    </section>

    <section class="card">
      <h2>Next two weeks</h2>
      ${timeline(plan, Array.from({ length: 14 }, (_, k) => addDays(today, k)), today)}
    </section>`;

  onAction(root, {
    brush: (el) => { brush = el.dataset.code; ctx.render(); },
    month: (el) => { monthIso = shiftMonth(monthIso, Number(el.dataset.step)); ctx.render(); },
    paint: (el) => ctx.update((s) => {
      if (brush === 'off') delete s.roster[el.dataset.date];
      else s.roster[el.dataset.date] = brush;
    }),
    'copy-hours': async () => {
      const text = root.querySelector('[data-hours-text]').textContent;
      try { await navigator.clipboard.writeText(text); toast('Copied'); } catch { toast('Couldn’t copy'); }
    },
    'clear-month': () => {
      if (!confirm('Remove every shift in this month?')) return;
      ctx.update((s) => {
        for (let k = 0; k < daysInMonth; k++) delete s.roster[addDays(monthIso, k)];
      }, 'Month cleared');
    },
  });

  root.querySelector('[data-ics]').addEventListener('change', async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    const { roster, counts, unmatched } = matchShifts(parseICS(await file.text()), state.templates);
    const found = Object.keys(roster).length;
    if (!found) return toast('No shifts found in that file');
    const clashes = Object.keys(roster).filter((d) => state.roster[d] && state.roster[d] !== roster[d]).length;
    const summary = Object.entries(counts).map(([c, n]) => `${c} ×${n}`).join(', ');
    const skipped = unmatched.length ? `\n${unmatched.length} other event${unmatched.length === 1 ? ' was' : 's were'} skipped (e.g. ${[...new Set(unmatched)].slice(0, 3).join(', ')}).` : '';
    const msg = `Found ${found} shifts: ${summary}.${skipped}${clashes ? `\n${clashes} days already have a different shift and will be overwritten.` : ''}\n\nImport them?`;
    if (!confirm(msg)) return;
    ctx.update((s) => Object.assign(s.roster, roster), `Imported ${found} shifts`);
  });

  onForm(root, {
    pattern: (v) => {
      const steps = v.pattern.split(/[\s,]+/).filter(Boolean);
      const unknown = steps.filter((c) => c !== '-' && !byCode.has(c));
      if (unknown.length) return toast(`Unknown code: ${unknown.join(', ')}`);
      const span = daysBetween(v.from, v.until);
      if (span < 0) return toast('"Until" is before "From"');
      if (span > 730) return toast('Pick a range under two years');
      let changed = 0;
      ctx.update((s) => {
        for (let k = 0; k <= span; k++) {
          const iso = addDays(v.from, k);
          if (s.roster[iso] && !v.overwrite) continue;
          const code = steps[k % steps.length];
          if (code === '-') delete s.roster[iso];
          else s.roster[iso] = code;
          changed++;
        }
      });
      toast(`Filled ${changed} days`);
    },
  });
}

function hoursCard(state, monthIso) {
  const [y, m] = monthIso.split('-').map(Number);
  const h = monthHours(state.roster, state.templates, y, m);
  const title = fmtDate(monthIso, { month: 'long', year: 'numeric' });
  if (!h.shifts) {
    return `<section class="card"><h2>Hours in ${esc(title)}</h2><p class="muted small">No shifts this month yet.</p></section>`;
  }
  const names = new Map(state.templates.map((t) => [t.code, t.name]));
  const counts = Object.entries(h.byCode).map(([c, n]) => `${n}× ${names.get(c) || c}`).join(', ');
  const text = [
    `${title}: ${h.shifts} shifts, ${hrs(h.total)} h scheduled`,
    `Night (20–06): ${hrs(h.night)} h`,
    `Sunday: ${hrs(h.sunday)} h`,
    `Public holiday: ${hrs(h.holiday)} h${h.holidaysWorked.length ? ` (${h.holidaysWorked.map((x) => `${fmtDate(x.date, { day: 'numeric', month: 'short' })} ${x.name}`).join('; ')})` : ''}`,
  ].join('\n');
  return `<section class="card">
    <h2>Hours in ${esc(title)}</h2>
    <div class="stats">
      <div><span class="stat">${hrs(h.total)}</span><span class="muted small">hours · ${h.shifts} shifts</span></div>
      <div><span class="stat">${hrs(h.night)}</span><span class="muted small">night 20–06</span></div>
      <div><span class="stat">${hrs(h.sunday)}</span><span class="muted small">Sunday</span></div>
      <div><span class="stat">${hrs(h.holiday)}</span><span class="muted small">holiday</span></div>
    </div>
    <p class="muted small">${esc(counts)}${h.holidaysWorked.length ? ` · holidays: ${esc(h.holidaysWorked.map((x) => x.name).join(', '))}` : ''}</p>
    <pre class="sr-only" data-hours-text>${esc(text)}</pre>
    <div class="row"><p class="muted small">Scheduled hours from the roster, before breaks and overtime. Compare with your payslip; the exact surcharge rules depend on your contract.</p>
      <button class="btn btn-small" data-action="copy-hours">Copy summary</button></div>
  </section>`;
}
