// Guided stretching player, shown on the Habits screen.
// Counts down each step, beeps on changes, keeps the screen awake, and adds
// the minutes to the Stretching habit (any habit whose name contains "stretch").

import { ROUTINES, totalSeconds, stepAt } from '../stretch.js';
import { esc, onAction } from '../ui.js';

// Player state lives outside the view so it survives re-renders.
const player = { routine: null, startedAt: 0, pausedAt: 0, pausedTotal: 0, timer: null, lastIndex: -1, wakeLock: null, audio: null };
let currentCtx = null;

const mmss = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

function elapsed() {
  const now = Date.now();
  const pausing = player.pausedAt ? now - player.pausedAt : 0;
  return (now - player.startedAt - player.pausedTotal - pausing) / 1000;
}

function beep(freq = 880) {
  try {
    player.audio ??= new AudioContext();
    const t = player.audio.currentTime;
    const osc = player.audio.createOscillator();
    const gain = player.audio.createGain();
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.4, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
    osc.connect(gain).connect(player.audio.destination);
    osc.start(t);
    osc.stop(t + 0.3);
  } catch { /* sound is a nice-to-have */ }
}

async function keepAwake(on) {
  try {
    if (on && 'wakeLock' in navigator) player.wakeLock = await navigator.wakeLock.request('screen');
    else if (!on && player.wakeLock) { await player.wakeLock.release(); player.wakeLock = null; }
  } catch { /* not supported or denied: fine */ }
}

/** Updates the visible player in place, without a full re-render. */
function tick() {
  const r = player.routine;
  if (!r) return;
  const pos = stepAt(r, elapsed());
  if (pos.done) return finish(true);
  if (pos.index !== player.lastIndex) {
    if (player.lastIndex !== -1) beep();
    player.lastIndex = pos.index;
  }
  const step = r.steps[pos.index];
  const next = r.steps[pos.index + 1];
  const set = (sel, text) => { const el = document.querySelector(sel); if (el) el.textContent = text; };
  set('[data-st-name]', step.name);
  set('[data-st-cue]', step.cue);
  set('[data-st-time]', mmss(Math.ceil(pos.remaining)));
  set('[data-st-next]', next ? `Next: ${next.name}` : 'Last one');
  set('[data-st-count]', `${pos.index + 1} / ${r.steps.length}`);
  const bar = document.querySelector('[data-st-bar]');
  if (bar) bar.style.width = `${Math.min(100, (elapsed() / totalSeconds(r)) * 100)}%`;
}

function start(routine) {
  Object.assign(player, { routine, startedAt: Date.now(), pausedAt: 0, pausedTotal: 0, lastIndex: -1 });
  player.timer = setInterval(tick, 250);
  keepAwake(true);
  beep(660);
}

function finish(completed) {
  const minutes = completed ? Math.round(totalSeconds(player.routine) / 60) : Math.floor(elapsed() / 60);
  clearInterval(player.timer);
  player.timer = null;
  player.routine = null;
  keepAwake(false);
  if (completed) beep(1040);
  const ctx = currentCtx;
  const habit = ctx?.state.habits.find((h) => /stretch/i.test(h.name));
  if (ctx && habit && minutes >= 1) {
    const today = ctx.today();
    ctx.update((s) => {
      s.habitLog[today] ??= {};
      s.habitLog[today][habit.id] = (s.habitLog[today][habit.id] || 0) + minutes;
    }, completed ? `Nice. ${minutes} min added to ${habit.name}.` : `${minutes} min added to ${habit.name}.`);
  } else {
    ctx?.render();
  }
}

export function html() {
  if (player.routine) {
    const paused = Boolean(player.pausedAt);
    return `<section class="card stretch-live">
      <div class="row"><h2>${esc(player.routine.name)}</h2><span class="pill" data-st-count></span></div>
      <div class="stretch-bar"><span data-st-bar></span></div>
      <p class="stretch-name" data-st-name></p>
      <p class="stretch-time" data-st-time></p>
      <p class="stretch-cue" data-st-cue></p>
      <p class="muted small" data-st-next></p>
      <div class="buttons">
        <button class="btn btn-primary" data-action="st-pause">${paused ? 'Resume' : 'Pause'}</button>
        <button class="btn" data-action="st-skip">Skip</button>
        <button class="btn btn-ghost btn-danger" data-action="st-stop">Stop</button>
      </div>
    </section>`;
  }
  return `<section class="card">
    <h2>Stretching routine</h2>
    <p class="muted small">Pick one. Each step has a cue and a countdown; the screen stays on and the minutes are logged when you finish.</p>
    <div class="routines">${ROUTINES.map((r) => `
      <button class="routine" data-action="st-start" data-id="${r.id}">
        <strong>${esc(r.name)}</strong><span class="pill">${totalSeconds(r) / 60} min</span>
        <span class="muted small">${esc(r.note)}</span>
      </button>`).join('')}</div>
    <p class="muted small">Gentle stretches only: ease in and stop if anything hurts.</p>
  </section>`;
}

export function wire(root, ctx) {
  currentCtx = ctx;
  if (player.routine) tick();
  onAction(root, {
    'st-start': (el) => { start(ROUTINES.find((r) => r.id === el.dataset.id)); ctx.render(); },
    'st-pause': () => {
      if (player.pausedAt) {
        player.pausedTotal += Date.now() - player.pausedAt;
        player.pausedAt = 0;
        keepAwake(true);
      } else {
        player.pausedAt = Date.now();
        keepAwake(false);
      }
      ctx.render();
    },
    'st-skip': () => {
      const pos = stepAt(player.routine, elapsed());
      player.startedAt -= pos.remaining * 1000; // jump to the next step
      tick();
    },
    'st-stop': () => finish(false),
  });
}
