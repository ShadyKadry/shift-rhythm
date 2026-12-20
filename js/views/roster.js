// Roster: paint shifts onto a month calendar, or fill a repeating pattern.

import { addDays, daysBetween, fmtDate, weekdayMon0 } from '../dates.js';
import { download, esc, onAction, onForm, toast } from '../ui.js';
import { timeline } from '../components.js';
import { parseICS, matchShifts } from '../ics-import.js';
import { monthHours, overtime, ledgerCsv } from '../hours.js';
import { leaveBalance } from '../leave.js';
import { VACATION, SHIFT_SET, parseRosterRow, applyRosterDays, missingShiftTypes, adoptShiftSet } from '../roster-paste.js';

const longDate = { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' };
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

function leaveCard(state, today) {
  const b = leaveBalance(state.roster, state.settings, today);
  const carried = state.settings.leaveCarriedYear === b.year ? state.settings.leaveCarried || 0 : 0;
  return `<section class="card${b.over ? ' card-warn' : ''}" id="leave">
      <h2>Urlaub ${b.year}</h2>
      <p><strong>${b.left}</strong> day${Math.abs(b.left) === 1 ? '' : 's'} left of ${b.allowance} · ${b.used} used · ${b.planned} planned</p>
      ${b.over ? `<p class="small">⚠️ Your planned Urlaub is ${-b.left} day${b.left === -1 ? '' : 's'} more than your allowance.</p>` : ''}
      <details><summary>Change allowance</summary>
        <form class="form" data-form="leave">
          <div class="form-row">
            <label>Urlaub days per year <input type="number" name="leaveDays" min="0" max="60" value="${state.settings.leaveDays ?? 30}" required></label>
            <label>Carried over into ${b.year} <input type="number" name="leaveCarried" min="0" max="60" value="${carried}" required></label>
          </div>
          <button class="btn btn-primary">Save</button>
        </form>
      </details>
      <p class="muted small">Counts the U days on your roster this year. Paint them with the Urlaub brush or paste them.</p>
    </section>`;
}

export function render(root, ctx) {
  const { state } = ctx;
  const today = ctx.today();
  monthIso ??= firstOfMonth(today);
  brush ??= state.templates[0]?.code ?? 'off';
  const byCode = new Map(state.templates.map((t) => [t.code, t]));
  const vacation = { code: VACATION, name: 'Urlaub', color: '#8a8fa8' };
  const cellType = (code) => byCode.get(code) ?? (code === VACATION ? vacation : null);
  // A roster link (#/roster?from=…&row=…) pre-fills the paste form; nothing changes until you tap Import.
  const linkQuery = new URLSearchParams(location.hash.split('?')[1] || '');
  const linkRow = linkQuery.get('row');
  const linkFrom = /^\d{4}-\d{2}-\d{2}$/.test(linkQuery.get('from') || '') ? linkQuery.get('from') : null;
  // Optional: the link can also carry the commute in minutes, applied with the import.
  const linkCommute = /^\d{1,3}$/.test(linkQuery.get('commute') || '') && Number(linkQuery.get('commute')) <= 180
    ? Number(linkQuery.get('commute')) : null;
  const setCommute = linkRow && linkCommute !== null && linkCommute !== state.settings.commute ? linkCommute : null;

  const nextMonth = shiftMonth(monthIso, 1);
  const daysInMonth = daysBetween(monthIso, nextMonth);
  const lead = weekdayMon0(monthIso);
  const cells = [];
  for (let k = 0; k < lead; k++) cells.push('<span class="cal-cell cal-empty"></span>');
  for (let k = 0; k < daysInMonth; k++) {
    const iso = addDays(monthIso, k);
    const t = cellType(state.roster[iso]);
    const cls = ['cal-cell', iso === today ? 'cal-today' : '', weekdayMon0(iso) >= 5 ? 'cal-weekend' : '', t ? 'cal-set' : ''].join(' ');
    cells.push(`<button class="${cls}" data-action="paint" data-date="${iso}" ${t ? `style="--c:${esc(t.color)}"` : ''} aria-label="${esc(fmtDate(iso))}: ${t ? esc(t.name) : 'off'}">
      <span class="cal-day">${k + 1}</span><span class="cal-code">${t ? esc(t.code) : ''}</span></button>`);
  }

  const brushes = [...state.templates.map((t) => ({ code: t.code, name: t.name, color: t.color })), vacation, { code: 'off', name: 'Off / clear', color: 'transparent' }]
    .map((b) => `<button class="brush${b.code === brush ? ' brush-active' : ''}" data-action="brush" data-code="${esc(b.code)}" style="--c:${esc(b.color)}">
      <span class="chip ${b.code === 'off' ? 'chip-off' : ''}" style="--c:${esc(b.color)}">${b.code === 'off' ? '–' : esc(b.code)}</span> ${esc(b.name)}</button>`).join('');

  const plan = ctx.plan(addDays(today, -1), addDays(today, 14));
  const codes = [...state.templates.map((t) => t.code), VACATION].join(' ');
  const pasteCodes = [...new Set([...state.templates.map((t) => t.code), ...SHIFT_SET.map((p) => p.code)])];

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

    ${leaveCard(state, today)}

    <section class="card${linkRow ? ' card-accent' : ''}" id="paste">
      <h2>Paste from the roster spreadsheet</h2>
      <p class="muted small">${linkRow ? '<strong>Your roster is filled in below.</strong> Check the first day, then tap Import. ' : ''}Copy your whole row from the Excel roster (one cell per day) and paste it here. <code>/</code> is a day off, <code>U</code> is Urlaub, empty cells stay unplanned. Your name and the totals at the end are ignored. Codes: <code>F S Na T Ts LT NL U</code> or your own.</p>
      <form data-form="paste" class="form">
        <label>Row <textarea name="row" rows="3" required autocomplete="off" spellcheck="false">${esc(linkRow || '')}</textarea></label>
        <label>First day (the first <code>/</code> or shift in the row) <input type="date" name="from" value="${linkFrom || `${Number(today.slice(0, 4)) + 1}-01-01`}" required></label>
        <button class="btn btn-primary">Import</button>
      </form>
    </section>

    ${hoursCard(state, monthIso, today)}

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
    'hours-csv': () => {
      const [y, m] = monthIso.split('-').map(Number);
      download(`shift-hours-${monthIso.slice(0, 7)}.csv`, ledgerCsv(state.roster, state.templates, state.worked || {}, y, m), 'text/csv');
    },
    unlog: (el) => ctx.update((s) => { delete s.worked?.[el.dataset.date]; }, 'Removed'),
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

  if (linkRow) root.querySelector('#paste').scrollIntoView({ block: 'start' });

  onForm(root, {
    worked: (v) => {
      if (!v.start || !v.end) return toast('Fill in start and end');
      ctx.update((s) => {
        s.worked ||= {};
        s.worked[v.date] = { start: v.start, end: v.end, ...(v.calledIn ? { calledIn: true } : {}), ...(v.where?.trim() ? { where: v.where.trim() } : {}) };
      }, `Saved ${v.start}–${v.end}`);
    },
    contract: (v) => ctx.update((s) => { s.settings.weeklyHours = Number(v.weeklyHours) || 0; }, 'Saved'),
    leave: (v) => ctx.update((st) => {
      st.settings.leaveDays = v.leaveDays ?? 30;
      st.settings.leaveCarried = v.leaveCarried ?? 0;
      st.settings.leaveCarriedYear = today.slice(0, 4);
    }, 'Saved'),
    paste: (v) => {
      const { days, unknown } = parseRosterRow(v.row, pasteCodes);
      if (!days.length) return toast('No shift codes found in that row');
      const used = [...new Set(days.filter((d) => d && d !== 'off'))];
      const adding = missingShiftTypes(state, used);
      const { counts, off, unplanned, until } = applyRosterDays({}, v.from, days);
      const names = new Map([...state.templates, ...SHIFT_SET, vacation].map((t) => [t.code, t.name]));
      const summary = Object.entries(counts).map(([c, n]) => `${n}× ${names.get(c) || c}`).join(', ');
      const msg = [
        `${days.length} days, ${fmtDate(v.from, longDate)} to ${fmtDate(until, longDate)}:`,
        `${summary}, ${off} off${unplanned ? `, ${unplanned} not planned yet (left as they are)` : ''}.`,
        unknown.length ? `Unknown cells skipped: ${unknown.join(', ')}.` : '',
        adding.length ? `Adds your shift types: ${adding.map((p) => `${p.code} ${p.name}${p.from && byCode.has(p.from) ? ` (replaces ${p.from})` : ''}`).join(', ')}.` : '',
        setCommute !== null ? `Sets your commute to ${setCommute} min (was ${state.settings.commute}).` : '',
      ].filter(Boolean).join('\n') + '\n\nDays in this range get the spreadsheet\'s shift. Import?';
      if (!confirm(msg)) return;
      ctx.update((s) => {
        adoptShiftSet(s, adding);
        if (setCommute !== null) s.settings.commute = setCommute;
        applyRosterDays(s.roster, v.from, days);
      }, `Imported ${days.length} days`);
      if (linkRow) history.replaceState(null, '', `${location.pathname}${location.search}#/roster`);
      monthIso = firstOfMonth(v.from < today && until >= today ? today : v.from);
      ctx.render();
    },
    pattern: (v) => {
      const steps = v.pattern.split(/[\s,]+/).filter(Boolean);
      const unknown = steps.filter((c) => c !== '-' && c !== '/' && c !== VACATION && !byCode.has(c));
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
          if (code === '-' || code === '/') delete s.roster[iso];
          else s.roster[iso] = code;
          changed++;
        }
      });
      toast(`Filled ${changed} days`);
    },
  });
}

const signed = (min) => `${min < 0 ? '−' : '+'}${hrs(Math.abs(min))}`;

function ledgerForm(state, monthIso, today) {
  const [y, m] = monthIso.split('-').map(Number);
  const worked = state.worked || {};
  const inMonth = Object.entries(worked).filter(([d]) => d.startsWith(monthIso.slice(0, 8))).sort(([a], [b]) => a.localeCompare(b));
  const day = today.startsWith(monthIso.slice(0, 8)) ? today : addDays(firstOfNext(monthIso), -1);
  const t = state.templates.find((x) => x.code === state.roster[day]);
  const ot = overtime(state.roster, state.templates, worked, state.settings.weeklyHours, y, m);
  return `
    ${ot.balance !== null ? `<p><strong>Overtime:</strong> ${signed(ot.month)} h this month · balance ${signed(ot.balance)} h since ${esc(fmtDate(`${ot.since}-01`, { month: 'short', year: 'numeric' }))}</p>` : ''}
    <details><summary>Log what you really worked${inMonth.length ? ` (${inMonth.length} logged)` : ''}</summary>
      <form class="form" data-form="worked">
        <div class="form-row">
          <label>Day <input type="date" name="date" value="${day}" required></label>
          <label>Start <input type="time" name="start" value="${esc(worked[day]?.start || t?.start || '09:00')}" required></label>
          <label>End <input type="time" name="end" value="${esc(worked[day]?.end || t?.end || '17:00')}" required></label>
        </div>
        <div class="form-row">
          <label class="check"><input type="checkbox" name="calledIn" ${worked[day]?.calledIn ? 'checked' : ''}> Called in (Springer)</label>
          <label>Sent where <input name="where" value="${esc(worked[day]?.where || '')}" autocomplete="off" placeholder="optional"></label>
        </div>
        <button class="btn btn-primary">Save actual times</button>
      </form>
      ${inMonth.length ? `<ul class="list compact">${inMonth.map(([d, e]) => `<li class="row ledger-row"><span>${esc(fmtDate(d, { weekday: 'short', day: 'numeric', month: 'short' }))} · ${esc(state.roster[d] || 'extra')} · ${esc(e.start)}–${esc(e.end)}${e.calledIn ? ' · called in' : ''}${e.where ? ` · ${esc(e.where)}` : ''}</span>
        <button class="btn btn-small btn-ghost" data-action="unlog" data-date="${d}" aria-label="Remove logged times for ${d}">✕</button></li>`).join('')}</ul>` : ''}
      <form class="form" data-form="contract">
        <div class="inline-form"><label>Contract hours per week (0 = no overtime) <input type="number" name="weeklyHours" min="0" max="60" step="0.5" value="${state.settings.weeklyHours || 0}" required></label>
        <button class="btn btn-small">Save</button></div>
      </form>
    </details>`;
}

const firstOfNext = (monthIso) => {
  const [y, m] = monthIso.split('-').map(Number);
  return m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`;
};

function hoursCard(state, monthIso, today) {
  const [y, m] = monthIso.split('-').map(Number);
  const h = monthHours(state.roster, state.templates, y, m, state.worked || {});
  const title = fmtDate(monthIso, { month: 'long', year: 'numeric' });
  if (!h.shifts) {
    return `<section class="card" id="hours"><h2>Hours in ${esc(title)}</h2><p class="muted small">No shifts this month yet.</p>${ledgerForm(state, monthIso, today)}</section>`;
  }
  const names = new Map(state.templates.map((t) => [t.code, t.name]));
  const counts = Object.entries(h.byCode).map(([c, n]) => `${n}× ${c === 'extra' ? 'extra (called in)' : names.get(c) || c}`).join(', ');
  const text = [
    `${title}: ${h.shifts} shifts, ${hrs(h.total)} h${h.logged ? ` (${h.logged} with actual times)` : ' scheduled'}`,
    `Night (20–06): ${hrs(h.night)} h`,
    `Sunday: ${hrs(h.sunday)} h`,
    `Public holiday: ${hrs(h.holiday)} h${h.holidaysWorked.length ? ` (${h.holidaysWorked.map((x) => `${fmtDate(x.date, { day: 'numeric', month: 'short' })} ${x.name}`).join('; ')})` : ''}`,
  ].join('\n');
  return `<section class="card" id="hours">
    <h2>Hours in ${esc(title)}</h2>
    <div class="stats">
      <div><span class="stat">${hrs(h.total)}</span><span class="muted small">hours · ${h.shifts} shifts</span></div>
      <div><span class="stat">${hrs(h.night)}</span><span class="muted small">night 20–06</span></div>
      <div><span class="stat">${hrs(h.sunday)}</span><span class="muted small">Sunday</span></div>
      <div><span class="stat">${hrs(h.holiday)}</span><span class="muted small">holiday</span></div>
    </div>
    <p class="muted small">${esc(counts)}${h.holidaysWorked.length ? ` · holidays: ${esc(h.holidaysWorked.map((x) => x.name).join(', '))}` : ''}</p>
    <pre class="sr-only" data-hours-text>${esc(text)}</pre>
    <div class="row"><p class="muted small">From the roster, with your actual times where you logged them, before breaks. Compare with your payslip; the exact surcharge rules depend on your contract.</p>
      <span class="buttons"><button class="btn btn-small" data-action="copy-hours">Copy summary</button><button class="btn btn-small" data-action="hours-csv">CSV</button></span></div>
    ${ledgerForm(state, monthIso, today)}
  </section>`;
}
