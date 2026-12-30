// App shell: state, routing, theme, rendering, optional sync.

import { load, save, migrate, defaultState } from './store.js';
import { buildPlan } from './planner.js';
import { localTodayISO, addDays } from './dates.js';
import { buildICS } from './ics.js';
import { toast } from './ui.js';
import { demoState } from './demo.js';
import * as sync from './sync.js';
import { reportSync } from './sync-alert.js';
import { safeSave } from './safe-save.js';
import { baseStore, mergeStates, syncPlan } from './merge.js';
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
// An encrypted TV link carries the passphrase after the # (never sent to any
// server). Remember it on this device, then drop it from the address bar.
const TV_KEY_STORE = READ_ONLY_GIST ? `shift-rhythm:tvkey:${READ_ONLY_GIST}` : null;
if (READ_ONLY_GIST) {
  const [path, query = ''] = location.hash.split('?');
  const key = new URLSearchParams(query).get('key');
  if (key) {
    localStorage.setItem(TV_KEY_STORE, key);
    history.replaceState(null, '', `${location.pathname}${location.search}${path}`);
  }
}
const EPHEMERAL = DEMO || Boolean(READ_ONLY_GIST);
const state = DEMO ? demoState(localTodayISO()) : READ_ONLY_GIST ? defaultState() : load();
const persist = (s) => { if (!EPHEMERAL) safeSave(() => save(s)); };
if (DEMO) document.body.classList.add('demo');
if (READ_ONLY_GIST) document.body.classList.add('readonly');
const main = document.getElementById('app');

const currentRoute = () => {
  const route = location.hash.replace(/^#\/?/, '').split('?')[0];
  return views[route] ? route : 'today';
};

// ---- Sync ------------------------------------------------------------------
const syncStatus = { busy: false, lastOk: null, error: null, locked: false };

/** Error text that says what to do, for the cases a passphrase causes. */
const syncMessage = (err) => ({
  locked: 'The synced data is locked with a passphrase. Enter it under Settings → Sync.',
  'wrong-passphrase': 'Wrong passphrase for the synced data. Enter the current one under Settings → Sync.',
}[err.code] || err.message);
let pushTimer = null;
const syncBase = EPHEMERAL ? null : baseStore(sync.GIST_FILE);

function schedulePush() {
  if (EPHEMERAL || !sync.loadConfig()) return;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => syncNow({ quiet: true }), 3000);
}

/**
 * The calendar feed file to write with a push: the shifts from a week ago to a
 * year ahead, or a delete if the feed was turned off but the file is still there.
 */
function feedFiles(s, existing = []) {
  if (s.settings.calendarFeed) {
    const from = addDays(localTodayISO(), -7);
    const to = addDays(localTodayISO(), 400);
    const plan = buildPlan({ roster: s.roster, templates: s.templates, sleep: s.settings }, from, to);
    return { [sync.FEED_FILE]: { content: buildICS(plan, from, to, new Date(), { sleep: s.settings.calendarFeedSleep, name: 'Shifts (Shift Rhythm)' }) } };
  }
  return existing.includes(sync.FEED_FILE) ? { [sync.FEED_FILE]: null } : {};
}

/** Pulls, pushes, or combines the changes from both sides (see merge.js). */
async function syncNow({ quiet = false } = {}) {
  const config = sync.loadConfig();
  if (EPHEMERAL || !config || syncStatus.busy) return;
  syncStatus.busy = true;
  try {
    await syncBase.ready;
    const { data: remote, encrypted, files, owner, feed } = await sync.pullGistInfo(config.gistId, config.token, fetch, config.passphrase);
    if (owner && config.owner !== owner) { config.owner = owner; sync.saveConfig(config); }
    if (config.passphrase && !encrypted) {
      // The passphrase was removed on another device: follow it instead of
      // silently encrypting again with the old one.
      delete config.passphrase;
      sync.saveConfig(config);
      toast('The passphrase was removed on another device, so this device stopped encrypting too.');
    }
    const action = syncPlan(syncBase.get(), state, remote);
    if (action === 'pull') {
      replaceState(migrate(remote));
      if (!quiet) toast('Synced: loaded newer data from your other device');
      syncBase.set(remote);
    } else if (action === 'merge') {
      replaceState(migrate(mergeStates(syncBase.get(), state, remote)));
      syncBase.set(remote);
      schedulePush();
      if (!quiet) toast('Synced: combined the changes from both devices');
    } else if (action === 'push') {
      // A copy: the state can change again while it uploads.
      const sent = structuredClone(state);
      await sync.pushGist(config.token, config.gistId, sent, fetch, config.passphrase, feedFiles(sent, files));
      syncBase.set(sent);
      if (!quiet) toast('Synced: uploaded this device’s changes');
    } else {
      // 'same' can also mean GitHub sent an old answer: then the base stays.
      if (remote.updatedAt === state.updatedAt) syncBase.set(remote);
      if (!quiet) toast('Already in sync');
    }
    // Keep the calendar feed current even when no data changed (a new day, or a
    // fixed feed format after an app update).
    if (action === 'pull' || action === 'same') {
      const extra = feedFiles(state, files);
      if (sync.feedNeedsUpdate(extra, feed)) await sync.pushGist(config.token, config.gistId, state, fetch, config.passphrase, extra);
    }
    syncStatus.lastOk = Date.now();
    reportSync(sync.GIST_FILE, null);
    syncStatus.error = null;
    syncStatus.badToken = false;
    syncStatus.locked = false;
  } catch (err) {
    // Nothing is uploaded after a failed read, so a device with the wrong (or
    // no) passphrase can never overwrite the encrypted copy.
    syncStatus.error = syncMessage(err);
    syncStatus.badToken = err.status === 401;
    syncStatus.locked = ['locked', 'wrong-passphrase'].includes(err.code);
    if (!quiet || syncStatus.locked) toast(`Sync failed: ${syncStatus.error}`);
    reportSync(sync.GIST_FILE, err);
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
    state.updatedAt = Math.max(Date.now(), (state.updatedAt || 0) + 1);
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
    async connect(token, existingId, passphrase = '') {
      let gistId = existingId?.trim();
      // No id given: join this account's existing sync gist if there is one,
      // so every device after the first only needs a token.
      if (!gistId) {
        gistId = await sync.findGist(token, fetch);
        if (gistId && !confirm('Found your synced Shift Rhythm data on GitHub.\n\nUse it on this device? This device\'s own data is replaced by the synced copy.')) {
          throw new Error('Not connected. Nothing changed.');
        }
      }
      if (gistId) {
        // Joining an existing gist: always take the synced copy, so a device
        // with stale or test data can never overwrite the real one.
        if (!sync.validGistId(gistId)) throw new Error('That doesn’t look like a gist id.');
        let remote;
        try {
          remote = migrate(await sync.pullGist(gistId, token, fetch, passphrase));
        } catch (err) {
          throw new Error(syncMessage(err).replace(' under Settings → Sync', ' in the form'));
        }
        // Keep a copy of what this device had; joinedAt tells the other apps to
        // take their synced copy too (see joinTracker in their sync.js).
        localStorage.setItem('shift-rhythm:before-join', JSON.stringify(state));
        sync.saveConfig({ token, gistId, passphrase, joinedAt: Date.now() });
        replaceState(remote);
        syncBase.set(remote);
        syncStatus.lastOk = Date.now();
        syncStatus.error = null;
      } else {
        state.updatedAt ||= Date.now();
        persist(state);
        gistId = await sync.createGist(token, state, fetch, passphrase);
        syncBase.set(state);
        sync.saveConfig({ token, gistId, passphrase });
        syncStatus.lastOk = Date.now();
        syncStatus.error = null;
      }
      return gistId;
    },
    /**
     * Sets the passphrase on this device. With reencrypt, uploads this device's
     * data and the other apps' files under the new passphrase (or unencrypted if empty); other devices then
     * need the new one. Without it, just unlocks and syncs.
     */
    async setPassphrase(passphrase, { reencrypt = false } = {}) {
      const config = sync.loadConfig();
      if (!config) return;
      if (reencrypt) {
        // Take in any newer data from other devices first, so nothing is lost.
        await syncNow({ quiet: true });
        if (syncStatus.error) throw new Error(syncStatus.error);
        // The other apps' files use the same passphrase: change them all at once.
        const apps = await sync.reencryptApps(config.token, config.gistId, config.passphrase || '', passphrase);
        state.updatedAt = Math.max(Date.now(), (state.updatedAt || 0) + 1);
        persist(state);
        await sync.pushGist(config.token, config.gistId, state, fetch, passphrase, apps);
      }
      sync.saveConfig({ ...config, passphrase });
      syncStatus.locked = false;
      syncStatus.error = null;
      await syncNow({ quiet: reencrypt });
      if (reencrypt) syncStatus.lastOk = Date.now();
    },
    /**
     * Replaces an expired token and keeps everything else, so whatever this
     * device changed meanwhile still gets uploaded (unlike disconnecting and
     * joining again, where the synced copy wins).
     */
    async setToken(token) {
      const config = sync.loadConfig();
      if (!config) return;
      await sync.checkToken(token.trim(), config.gistId);
      sync.saveConfig({ ...sync.loadConfig(), token: token.trim() });
      syncStatus.badToken = false;
      await syncNow({ quiet: true });
      if (syncStatus.error) throw new Error(syncStatus.error);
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
      replaceState(migrate(await sync.pullGist(READ_ONLY_GIST, null, fetch, localStorage.getItem(TV_KEY_STORE) || '')));
    } catch (err) {
      const hint = err.code ? 'This TV link needs the passphrase. Open the TV link copied from Settings → Sync once.' : err.message;
      toast(`Couldn’t load synced data: ${hint}`);
    }
  };
  refresh();
  setInterval(refresh, 5 * 60_000);
}

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('./sw.js').catch((err) => console.warn('Service worker not registered', err));
}
