// App shell: state, routing, theme, rendering, optional sync.

import { load, save, migrate, defaultState } from './store.js';
import { buildPlan } from './planner.js';
import { localTodayISO } from './dates.js';
import { toast } from './ui.js';
import { demoState } from './demo.js';
import * as sync from './sync.js';
import * as today from './views/today.js';
import * as roster from './views/roster.js';
import * as habits from './views/habits.js';
import * as people from './views/people.js';
import * as goals from './views/goals.js';
import * as settings from './views/settings.js';
import * as tv from './views/tv.js';

const views = { today, roster, habits, people, goals, settings, tv };
const params = new URLSearchParams(location.search);
// ?demo shows sample data; ?gist=<id> shows synced data read-only (for a TV).
// Neither ever saves, so this device's own data is untouched.
const DEMO = params.has('demo');
const READ_ONLY_GIST = sync.validGistId(params.get('gist')) ? params.get('gist').trim() : null;
const EPHEMERAL = DEMO || Boolean(READ_ONLY_GIST);
const state = DEMO ? demoState(localTodayISO()) : READ_ONLY_GIST ? defaultState() : load();
const persist = (s) => { if (!EPHEMERAL) save(s); };
if (DEMO) document.body.classList.add('demo');
if (READ_ONLY_GIST) document.body.classList.add('readonly');
const main = document.getElementById('app');

const currentRoute = () => {
  const route = location.hash.replace(/^#\/?/, '').split('?')[0];
  return views[route] ? route : 'today';
};

// ---- Sync ------------------------------------------------------------------
const syncStatus = { busy: false, lastOk: null, error: null };
let pushTimer = null;

function schedulePush() {
  if (EPHEMERAL || !sync.loadConfig()) return;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => syncNow({ quiet: true }), 3000);
}

/** Pulls if the gist is newer, pushes if this device is newer. */
async function syncNow({ quiet = false } = {}) {
  const config = sync.loadConfig();
  if (EPHEMERAL || !config || syncStatus.busy) return;
  syncStatus.busy = true;
  try {
    const remote = await sync.pullGist(config.gistId, config.token);
    const action = sync.decide(state, remote);
    if (action === 'pull') {
      replaceState(migrate(remote));
      if (!quiet) toast('Synced: loaded newer data from your other device');
    } else if (action === 'push') {
      await sync.pushGist(config.token, config.gistId, state);
      if (!quiet) toast('Synced: uploaded this device’s changes');
    } else if (!quiet) {
      toast('Already in sync');
    }
    syncStatus.lastOk = Date.now();
    syncStatus.error = null;
  } catch (err) {
    syncStatus.error = err.message;
    if (!quiet) toast(`Sync failed: ${err.message}`);
    console.warn('Sync failed', err);
  } finally {
    syncStatus.busy = false;
    if (currentRoute() === 'settings') render();
  }
}

/** Swaps in a state without marking it as a local change. */
function replaceState(next) {
  for (const key of Object.keys(state)) delete state[key];
  Object.assign(state, next);
  persist(state);
  applyTheme();
  render();
}

// Everything a view needs. Views never touch localStorage directly.
const ctx = {
  state,
  readOnly: EPHEMERAL,
  today: () => localTodayISO(),
  plan: (fromIso, toIso) =>
    buildPlan({ roster: state.roster, templates: state.templates, sleep: state.settings }, fromIso, toIso),
  /** Mutate state, persist, re-render, and (if sync is on) upload soon after. */
  update(mutator, message) {
    mutator(state);
    state.updatedAt = Date.now();
    persist(state);
    applyTheme();
    render();
    if (message) toast(message);
    schedulePush();
  },
  /** Swap in a whole new state (import / reset). Counts as a local change. */
  replace(next, message) {
    for (const key of Object.keys(state)) delete state[key];
    Object.assign(state, next);
    ctx.update(() => {}, message);
  },
  render: () => render(),
  sync: {
    status: syncStatus,
    config: () => sync.loadConfig(),
    now: () => syncNow(),
    /** Connects with a token; creates a gist unless an existing id is given. */
    async connect(token, existingId) {
      let gistId = existingId?.trim();
      if (gistId) {
        // Joining an existing gist: always take the synced copy, so a device
        // with stale or test data can never overwrite the real one.
        if (!sync.validGistId(gistId)) throw new Error('That doesn’t look like a gist id.');
        const remote = migrate(await sync.pullGist(gistId, token));
        sync.saveConfig({ token, gistId });
        replaceState(remote);
        syncStatus.lastOk = Date.now();
        syncStatus.error = null;
      } else {
        state.updatedAt ||= Date.now();
        persist(state);
        gistId = await sync.createGist(token, state);
        sync.saveConfig({ token, gistId });
        syncStatus.lastOk = Date.now();
        syncStatus.error = null;
      }
      return gistId;
    },
    disconnect() {
      sync.saveConfig(null);
      syncStatus.lastOk = null;
      syncStatus.error = null;
    },
  },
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

// Coming back to the app (e.g. switching from the phone's home screen) re-syncs.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') syncNow({ quiet: true });
});

applyTheme();
render();
syncNow({ quiet: true });

// Read-only TV link: load the synced data now and every 5 minutes.
if (READ_ONLY_GIST) {
  const refresh = async () => {
    try {
      replaceState(migrate(await sync.pullGist(READ_ONLY_GIST)));
    } catch (err) {
      toast(`Couldn’t load synced data: ${err.message}`);
    }
  };
  refresh();
  setInterval(refresh, 5 * 60_000);
}

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('./sw.js').catch((err) => console.warn('Service worker not registered', err));
}
