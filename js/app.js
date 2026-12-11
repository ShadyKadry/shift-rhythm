// App shell: state, routing, theme, rendering.

import { load, save } from './store.js';
import { buildPlan } from './planner.js';
import { localTodayISO } from './dates.js';
import { toast } from './ui.js';
import { demoState } from './demo.js';
import * as today from './views/today.js';
import * as roster from './views/roster.js';
import * as habits from './views/habits.js';
import * as people from './views/people.js';
import * as goals from './views/goals.js';
import * as settings from './views/settings.js';
import * as tv from './views/tv.js';

const views = { today, roster, habits, people, goals, settings, tv };
// ?demo shows sample data and never saves, so real data is untouched.
const DEMO = new URLSearchParams(location.search).has('demo');
const state = DEMO ? demoState(localTodayISO()) : load();
const persist = (s) => { if (!DEMO) save(s); };
if (DEMO) document.body.classList.add('demo');
const main = document.getElementById('app');

const currentRoute = () => {
  const route = location.hash.replace(/^#\/?/, '').split('?')[0];
  return views[route] ? route : 'today';
};

// Everything a view needs. Views never touch localStorage directly.
const ctx = {
  state,
  today: () => localTodayISO(),
  plan: (fromIso, toIso) =>
    buildPlan({ roster: state.roster, templates: state.templates, sleep: state.settings }, fromIso, toIso),
  /** Mutate state, persist, re-render. */
  update(mutator, message) {
    mutator(state);
    persist(state);
    applyTheme();
    render();
    if (message) toast(message);
  },
  /** Swap in a whole new state (import / reset). */
  replace(next, message) {
    for (const key of Object.keys(state)) delete state[key];
    Object.assign(state, next);
    ctx.update(() => {}, message);
  },
  render: () => render(),
};

function applyTheme() {
  document.documentElement.dataset.theme = state.settings.theme || 'auto';
}

function render() {
  const route = currentRoute();
  document.body.dataset.route = route;
  for (const link of document.querySelectorAll('.nav a')) {
    link.toggleAttribute('aria-current', link.getAttribute('href') === `#/${route}`);
  }
  // A fresh element per render, so event listeners never pile up.
  const section = document.createElement('section');
  section.className = `view view-${route}`;
  views[route].render(section, ctx);
  main.replaceChildren(section);
}

window.addEventListener('hashchange', () => {
  render();
  window.scrollTo(0, 0);
});

// Time-based screens refresh every minute, unless you're typing.
setInterval(() => {
  const typing = document.activeElement?.matches('input, textarea, select');
  if (['today', 'tv'].includes(currentRoute()) && !typing) render();
}, 60_000);

applyTheme();
render();

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('./sw.js').catch((err) => console.warn('Service worker not registered', err));
}
