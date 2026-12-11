// Reusable HTML snippets.

import { esc } from './ui.js';
import { segmentsForDay } from './planner.js';
import { fmtDate, fmtTime, fmtDuration, weekdayMon0 } from './dates.js';

export function shiftChip(shift) {
  if (!shift) return '<span class="chip chip-off">Off</span>';
  return `<span class="chip" style="--c:${esc(shift.color)}" title="${esc(shift.name)}">${esc(shift.code)}</span>`;
}

export function shiftLine(shift) {
  if (!shift) return 'Day off';
  return `${esc(shift.name)} · ${fmtTime(shift.start)}–${fmtTime(shift.end)}`;
}

export function sleepLine(block) {
  const names = { main: 'Sleep', day: 'Day sleep', recovery: 'Recovery sleep', nap: 'Nap' };
  return `${names[block.type]} ${fmtTime(block.start)} → ${fmtTime(block.end)} <span class="muted">(${fmtDuration(block.end - block.start)})</span>`;
}

/** 24-hour bars, one row per date: shifts in their colour, sleep in purple. */
export function timeline(plan, dates, todayIso) {
  const pct = (m) => `${(m / 1440) * 100}%`;
  const rows = dates.map((iso) => {
    const segs = segmentsForDay(plan, iso).map((s) => {
      const color = s.kind === 'shift' ? `background:${esc(s.item.color)}` : '';
      const title = s.kind === 'shift'
        ? `${s.item.name} ${fmtTime(s.item.start)}–${fmtTime(s.item.end)}`
        : `Sleep ${fmtTime(s.item.start)}–${fmtTime(s.item.end)}`;
      return `<span class="seg seg-${s.kind}" style="left:${pct(s.start)};width:${pct(s.end - s.start)};${color}" title="${esc(title)}"></span>`;
    }).join('');
    const weekend = weekdayMon0(iso) >= 5 ? ' tl-weekend' : '';
    const today = iso === todayIso ? ' tl-today' : '';
    return `<div class="tl-row${weekend}${today}"><span class="tl-label">${esc(fmtDate(iso, { weekday: 'short', day: 'numeric' }))}</span><span class="tl-bar">${segs}</span></div>`;
  }).join('');
  const axis = [0, 6, 12, 18, 24].map((h) => `<span style="left:${pct(h * 60)}">${String(h).padStart(2, '0')}</span>`).join('');
  return `<div class="timeline">${rows}<div class="tl-row tl-axis-row"><span class="tl-label"></span><span class="tl-axis">${axis}</span></div>
    <p class="legend"><span class="seg-swatch seg-sleep"></span>Sleep <span class="seg-swatch seg-nap"></span>Nap / recovery <span class="seg-swatch seg-shift"></span>Shift</p></div>`;
}
