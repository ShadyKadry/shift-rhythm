// People: who you want to see more often, and when you're actually free.

import { addDays, fmtDate, fmtTime, fmtDuration, weekdayMon0, nowAbs } from '../dates.js';
import { freeWindows } from '../planner.js';
import { dueInfo, sortByDue, logContact } from '../people.js';
import { uid } from '../store.js';
import { esc, onAction, onForm, toast } from '../ui.js';
import { availabilityLines, availabilityMessage } from '../availability.js';

// Share-box options survive re-renders.
const share = { weekendsOnly: false, eveningsOnly: false, to: '' };
import { shiftChip } from '../components.js';

const days = (n) => `${n} day${n === 1 ? '' : 's'}`;

function dueLabel(d) {
  if (d.status === 'never') return '<span class="pill">not logged yet</span>';
  if (d.dueIn < 0) return `<span class="pill pill-warn">${days(-d.dueIn)} overdue</span>`;
  if (d.dueIn === 0) return '<span class="pill pill-warn">due today</span>';
  if (d.status === 'soon') return `<span class="pill">due in ${days(d.dueIn)}</span>`;
  return `<span class="pill pill-ok">due in ${days(d.dueIn)}</span>`;
}

export function render(root, ctx) {
  const { state } = ctx;
  const today = ctx.today();
  const plan = ctx.plan(addDays(today, -1), addDays(today, 14));

  const list = sortByDue(state.people, today).map((p) => {
    const d = dueInfo(p, today);
    return `<li class="person">
      <div class="row">
        <span><strong>${esc(p.name)}</strong> ${dueLabel(d)}</span>
        <button class="btn btn-small btn-primary" data-action="seen" data-id="${esc(p.id)}">Seen today</button>
      </div>
      <p class="muted small">Every ${p.everyDays} days${p.lastContact ? ` · last ${esc(fmtDate(p.lastContact))}` : ''}${p.notes ? ` · ${esc(p.notes)}` : ''}</p>
      <details>
        <summary>Edit</summary>
        <form class="form" data-form="edit" data-id="${esc(p.id)}">
          <div class="form-row">
            <label>Name <input name="name" value="${esc(p.name)}" required></label>
            <label>Every (days) <input type="number" name="everyDays" min="1" value="${p.everyDays}" required></label>
          </div>
          <div class="form-row">
            <label>Last contact <input type="date" name="lastContact" value="${esc(p.lastContact || '')}"></label>
            <label>Notes <input name="notes" value="${esc(p.notes || '')}" placeholder="Climbing, likes Sunday brunch"></label>
          </div>
          <div class="row-end">
            <button type="button" class="btn btn-ghost btn-danger" data-action="delete" data-id="${esc(p.id)}">Remove</button>
            <button class="btn btn-primary">Save</button>
          </div>
        </form>
      </details>
    </li>`;
  }).join('');

  const slots = Array.from({ length: 14 }, (_, k) => addDays(today, k)).map((iso) => {
    const windows = freeWindows(plan, iso);
    if (!windows.length) return '';
    const day = plan.days.get(iso);
    const weekend = weekdayMon0(iso) >= 5;
    return `<li class="row${weekend ? ' slot-weekend' : ''}">
      <span>${shiftChip(day.shift)} ${esc(fmtDate(iso))}</span>
      <span class="slot-times">${windows.map((w) => `${fmtTime(w.start)}–${fmtTime(w.end)} <span class="muted small">${fmtDuration(w.end - w.start)}</span>`).join('<br>')}</span>
    </li>`;
  }).join('');

  root.innerHTML = `
    <h1>People</h1>
    <p class="muted">Pick how often you want to see someone. The app tells you who's overdue and when your shifts leave room to meet.</p>
    <section class="card">
      ${list ? `<ul class="list">${list}</ul>` : '<p class="muted">No one yet. Add a few friends or family below.</p>'}
    </section>
    <section class="card">
      <h2>Add someone</h2>
      <form class="form" data-form="add">
        <div class="form-row">
          <label>Name <input name="name" required></label>
          <label>See every (days) <input type="number" name="everyDays" min="1" value="14" required></label>
        </div>
        <label>Notes <input name="notes" placeholder="Optional"></label>
        <button class="btn btn-primary">Add</button>
      </form>
    </section>
    <section class="card">
      <h2>Good times to meet</h2>
      <p class="muted small">Free blocks of 3h+ between 09:00 and 23:00 over the next 14 days, after shifts, commute and sleep.</p>
      ${slots ? `<ul class="list">${slots}</ul>` : '<p class="muted">No free blocks of 3h+ in the next two weeks.</p>'}
    </section>
    <section class="card">
      <h2>Share when you're free</h2>
      <p class="muted small">A ready-to-send message with your free times for the next 14 days. Paste it into WhatsApp or the group chat.</p>
      <div class="form-row">
        <label class="check"><input type="checkbox" data-share="weekendsOnly"${share.weekendsOnly ? ' checked' : ''}> Weekends only</label>
        <label class="check"><input type="checkbox" data-share="eveningsOnly"${share.eveningsOnly ? ' checked' : ''}> Evenings only (from 17:00)</label>
      </div>
      <label class="small muted">For <select data-share="to"><option value="">a group / anyone</option>${sortByDue(state.people, today).map((p) => `<option${p.name === share.to ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
      <textarea class="share-text" aria-label="Your free times, ready to send" rows="8" readonly data-share-text>${esc(availabilityMessage(availabilityLines(plan, today, 14, { ...share, notBefore: nowAbs() }), share.to))}</textarea>
      <div class="buttons">
        <button class="btn btn-primary" data-action="share-copy">Copy</button>
        ${navigator.share ? '<button class="btn" data-action="share-send">Share…</button>' : ''}
      </div>
    </section>`;

  onForm(root, {
    add: (v) => ctx.update((s) => {
      s.people.push({ id: uid(), name: v.name, everyDays: v.everyDays, notes: v.notes, lastContact: null, contacts: [] });
    }, `Added ${v.name}`),
    edit: (v, form) => ctx.update((s) => {
      s.people = s.people.map((p) => {
        if (p.id !== form.dataset.id) return p;
        // Editing the date corrects it directly (it may move earlier).
        return { ...p, name: v.name, everyDays: v.everyDays, notes: v.notes, lastContact: v.lastContact || null };
      });
    }, 'Saved'),
  });

  root.querySelectorAll('[data-share]').forEach((el) => el.addEventListener('change', () => {
    share[el.dataset.share] = el.type === 'checkbox' ? el.checked : el.value;
    ctx.render();
  }));

  onAction(root, {
    'share-copy': async () => {
      const text = root.querySelector('[data-share-text]').value;
      try {
        await navigator.clipboard.writeText(text);
        toast('Copied. Paste it into your chat.');
      } catch {
        root.querySelector('[data-share-text]').select();
        toast('Select the text and copy it');
      }
    },
    'share-send': () => navigator.share({ text: root.querySelector('[data-share-text]').value }).catch(() => {}),
    seen: (el) => ctx.update((s) => {
      s.people = s.people.map((p) => (p.id === el.dataset.id ? logContact(p, today) : p));
    }, 'Logged'),
    delete: (el) => {
      if (!confirm('Remove this person?')) return;
      ctx.update((s) => { s.people = s.people.filter((p) => p.id !== el.dataset.id); }, 'Removed');
    },
  });
}
