// Practice tools, shown on the Habits screen: song repertoire + metronome.
// The metronome doubles as a practice timer: stopping it adds the minutes
// to today's Guitar habit (any habit whose name contains "guitar").

import { uid } from '../store.js';
import { esc, onAction, onForm, toast } from '../ui.js';

const STATUSES = [
  { key: 'learning', label: 'Learning' },
  { key: 'playable', label: 'Can play' },
  { key: 'polished', label: 'Polished' },
];

// Metronome state lives outside the view so it survives re-renders.
const metro = { audio: null, timer: null, nextTime: 0, beat: 0, bpm: 80, beats: 4, startedAt: 0, lastTaps: [] };
let currentCtx = null; // latest ctx, so a stop after re-renders logs into fresh state

function click(time, accent) {
  const { audio } = metro;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.frequency.value = accent ? 1600 : 1000;
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(0.5, time + 0.002);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.05);
  osc.connect(gain).connect(audio.destination);
  osc.start(time);
  osc.stop(time + 0.06);
  // Flash the beat light roughly in sync with the sound.
  const beatIndex = metro.beat % metro.beats;
  setTimeout(() => {
    const light = document.querySelector('[data-beat]');
    if (!light) return;
    light.textContent = String(beatIndex + 1);
    light.classList.toggle('beat-accent', accent);
    light.classList.remove('beat-on');
    void light.offsetWidth; // restart the CSS animation
    light.classList.add('beat-on');
  }, Math.max(0, (time - audio.currentTime) * 1000));
}

// Look-ahead scheduler: timers are jittery, audio clock is not.
function schedule() {
  while (metro.nextTime < metro.audio.currentTime + 0.12) {
    click(metro.nextTime, metro.beat % metro.beats === 0);
    metro.nextTime += 60 / metro.bpm;
    metro.beat++;
  }
}

function start() {
  metro.audio ??= new AudioContext();
  metro.audio.resume();
  metro.nextTime = metro.audio.currentTime + 0.05;
  metro.beat = 0;
  metro.startedAt = Date.now();
  metro.timer = setInterval(schedule, 25);
}

function stop() {
  clearInterval(metro.timer);
  metro.timer = null;
  const minutes = Math.round((Date.now() - metro.startedAt) / 60000);
  const ctx = currentCtx;
  const habit = ctx?.state.habits.find((h) => /guitar/i.test(h.name));
  if (habit && minutes >= 1) {
    const today = ctx.today();
    ctx.update((s) => {
      s.habitLog[today] ??= {};
      s.habitLog[today][habit.id] = (s.habitLog[today][habit.id] || 0) + minutes;
    }, `Added ${minutes} min to ${habit.name}`);
  } else {
    ctx?.render();
  }
}

export function html(state) {
  const running = Boolean(metro.timer);
  const songs = state.repertoire || [];
  const groups = STATUSES.map((st) => {
    const list = songs.filter((s) => s.status === st.key);
    if (!list.length) return '';
    return `<h3 class="small muted">${st.label} (${list.length})</h3><ul class="list">${list.map((s) => `
      <li class="row">
        <span><strong>${esc(s.title)}</strong>${s.artist ? ` <span class="muted small">${esc(s.artist)}</span>` : ''}${s.bpm ? ` <span class="pill">${s.bpm} bpm</span>` : ''}</span>
        <span class="buttons">
          ${s.bpm ? `<button class="btn btn-small" data-action="song-bpm" data-bpm="${s.bpm}" title="Set metronome">⏱</button>` : ''}
          ${st.key !== 'polished' ? `<button class="btn btn-small" data-action="song-up" data-id="${esc(s.id)}">→ ${STATUSES[STATUSES.indexOf(st) + 1].label}</button>` : ''}
          <button class="btn btn-small btn-ghost btn-danger" data-action="song-delete" data-id="${esc(s.id)}" aria-label="Remove ${esc(s.title)}">✕</button>
        </span>
      </li>`).join('')}</ul>`;
  }).join('');

  return `
    <section class="card">
      <h2>Metronome</h2>
      <div class="metro">
        <span class="beat" data-beat aria-hidden="true">${running ? '•' : '–'}</span>
        <label class="metro-bpm"><span class="metro-value" data-bpm-value>${metro.bpm}</span> bpm
          <input type="range" min="40" max="220" value="${metro.bpm}" data-bpm-range aria-label="Tempo"></label>
      </div>
      <div class="buttons">
        <button class="btn btn-small" data-action="bpm" data-step="-5">−5</button>
        <button class="btn btn-small" data-action="bpm" data-step="5">+5</button>
        <button class="btn btn-small" data-action="tap">Tap tempo</button>
        <label class="btn btn-small">Beats <select data-beats>${[2, 3, 4, 6].map((b) => `<option${b === metro.beats ? ' selected' : ''}>${b}</option>`).join('')}</select></label>
        <button class="btn ${running ? '' : 'btn-primary'}" data-action="metro">${running ? 'Stop' : 'Start'}</button>
      </div>
      <p class="muted small">Stopping adds the minutes you played to today's Guitar habit.</p>
    </section>

    <section class="card">
      <h2>Repertoire</h2>
      ${groups || '<p class="muted small">Songs you’re learning, can play, or have polished. Move them along as you go.</p>'}
      <details${songs.length ? '' : ' open'}><summary>Add a song</summary>
        <form class="form" data-form="song">
          <div class="form-row">
            <label>Title <input name="title" required></label>
            <label>Artist <input name="artist"></label>
          </div>
          <div class="form-row">
            <label>Target tempo (bpm) <input type="number" name="bpm" min="30" max="260"></label>
            <label>Status <select name="status">${STATUSES.map((s) => `<option value="${s.key}">${s.label}</option>`).join('')}</select></label>
          </div>
          <button class="btn btn-primary">Add song</button>
        </form>
      </details>
    </section>`;
}

export function wire(root, ctx) {
  currentCtx = ctx;
  const setBpm = (bpm) => {
    metro.bpm = Math.min(220, Math.max(40, Math.round(bpm)));
    root.querySelector('[data-bpm-value]').textContent = metro.bpm;
    root.querySelector('[data-bpm-range]').value = metro.bpm;
  };
  root.querySelector('[data-bpm-range]').addEventListener('input', (e) => setBpm(Number(e.target.value)));
  root.querySelector('[data-beats]').addEventListener('change', (e) => { metro.beats = Number(e.target.value); });

  onAction(root, {
    metro: () => {
      if (metro.timer) stop();
      else { start(); ctx.render(); }
    },
    bpm: (el) => setBpm(metro.bpm + Number(el.dataset.step)),
    tap: () => {
      const now = performance.now();
      metro.lastTaps = [...metro.lastTaps.filter((t) => now - t < 3000), now].slice(-6);
      if (metro.lastTaps.length >= 2) {
        const gaps = metro.lastTaps.slice(1).map((t, i) => t - metro.lastTaps[i]);
        setBpm(60000 / (gaps.reduce((a, b) => a + b, 0) / gaps.length));
      }
    },
    'song-bpm': (el) => { setBpm(Number(el.dataset.bpm)); toast(`Metronome set to ${metro.bpm} bpm`); },
    'song-up': (el) => ctx.update((s) => {
      const song = s.repertoire.find((x) => x.id === el.dataset.id);
      const i = STATUSES.findIndex((x) => x.key === song.status);
      song.status = STATUSES[Math.min(i + 1, STATUSES.length - 1)].key;
    }, 'Moved up'),
    'song-delete': (el) => {
      if (!confirm('Remove this song?')) return;
      ctx.update((s) => { s.repertoire = s.repertoire.filter((x) => x.id !== el.dataset.id); });
    },
  });

  onForm(root, {
    song: (v) => ctx.update((s) => {
      s.repertoire ??= [];
      s.repertoire.push({ id: uid(), title: v.title, artist: v.artist, bpm: v.bpm || null, status: v.status, notes: '' });
    }, 'Song added'),
  });
}
