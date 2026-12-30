// Optional sync between devices through a secret GitHub Gist.
//
// - Off by default. Turned on in Settings with a classic GitHub token that has
//   only the "gist" scope. The token stays on this device (localStorage key
//   below) and is never part of backups or the synced data.
// - Last write wins, using state.updatedAt.
// - A read-only TV link (?gist=<id>#/tv) loads the same gist without a token.
//   Secret gists are unlisted, not private: anyone with the id can read them.
//
// - Optional passphrase: the gist then holds only an AES-GCM envelope (see
//   crypto.js). The passphrase, like the token, stays on the device.
//
// The network functions take `fetchImpl` so tests can run without GitHub.

import { encryptJSON, decryptJSON, isEncrypted } from './crypto.js';

export const GIST_FILE = 'shift-rhythm.json';
/** Optional, unencrypted calendar feed in the same gist, for Google Calendar to subscribe to. */
export const FEED_FILE = 'shift-rhythm.ics';
const API = 'https://api.github.com';
const DESCRIPTION = 'Shift Rhythm sync data (secret gist, created by the app)';
const CONFIG_KEY = 'shift-rhythm:sync';

export function loadConfig(storage = globalThis.localStorage) {
  try {
    return JSON.parse(storage.getItem(CONFIG_KEY)) || null;
  } catch {
    return null;
  }
}

export function saveConfig(config, storage = globalThis.localStorage) {
  if (config) storage.setItem(CONFIG_KEY, JSON.stringify(config));
  else storage.removeItem(CONFIG_KEY);
}

const headers = (token) => ({
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
  ...(token ? { Authorization: `Bearer ${token}` } : {}),
});

async function call(fetchImpl, url, init) {
  const res = await fetchImpl(url, init);
  if (!res.ok) {
    const hint = {
      401: 'GitHub rejected the token. Check it hasn’t expired and has the "gist" scope.',
      403: 'GitHub refused the request (rate limit or missing "gist" scope).',
      404: 'Gist not found. Check the id, or that the token belongs to its owner.',
    }[res.status];
    throw Object.assign(new Error(hint || `GitHub error ${res.status}`), { status: res.status });
  }
  return res.json();
}

/** What gets uploaded: the whole state (never the token), encrypted if a passphrase is set. */
const payload = async (state, passphrase) => JSON.stringify(passphrase ? await encryptJSON(state, passphrase) : state);

export async function createGist(token, state, fetchImpl = fetch, passphrase = '') {
  const body = {
    description: DESCRIPTION,
    public: false,
    files: { [GIST_FILE]: { content: await payload(state, passphrase) } },
  };
  const gist = await call(fetchImpl, `${API}/gists`, {
    method: 'POST', headers: { ...headers(token), 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  return gist.id;
}

/** extraFiles: more gist files to write ({ name: { content } }) or delete ({ name: null }). */
export async function pushGist(token, gistId, state, fetchImpl = fetch, passphrase = '', extraFiles = {}) {
  await call(fetchImpl, `${API}/gists/${encodeURIComponent(gistId)}`, {
    method: 'PATCH',
    headers: { ...headers(token), 'Content-Type': 'application/json' },
    body: JSON.stringify({ files: { ...extraFiles, [GIST_FILE]: { content: await payload(state, passphrase) } } }),
  });
}

/** The other apps' files in the same gist, encrypted with the same passphrase. */
export const APP_FILES = { 'home.json': 'Home', 'workout-log.json': 'Workout Log', 'reading-log.json': 'Reading Log', 'exam-study.json': 'Exam Study' };

/**
 * The other apps' synced files under a new passphrase ('' = unencrypted), ready
 * to go into pushGist's extraFiles, so everything changes in one request. If
 * one can't be opened with the old passphrase this throws and nothing changes.
 * (reminders.json and the calendar feed stay readable for the server.)
 */
export async function reencryptApps(token, gistId, oldPass, newPass, fetchImpl = fetch) {
  const gist = await call(fetchImpl, `${API}/gists/${encodeURIComponent(gistId)}`, { headers: headers(token) });
  const out = {};
  for (const [name, app] of Object.entries(APP_FILES)) {
    const file = gist.files?.[name];
    if (!file) continue;
    let data = JSON.parse(file.truncated ? await (await fetchImpl(file.raw_url)).text() : file.content);
    if (isEncrypted(data)) {
      try {
        data = await decryptJSON(data, oldPass);
      } catch {
        throw new Error(`${app}’s synced data has a different passphrase, so nothing was changed.`);
      }
    }
    out[name] = { content: await payload(data, newPass) };
  }
  return out;
}

/**
 * True if the feed files about to be written differ from the feed in the gist:
 * a delete, or new content. DTSTAMP (the build time) doesn't count as a change.
 */
export function feedNeedsUpdate(extraFiles, remoteFeed) {
  if (!(FEED_FILE in extraFiles)) return false;
  const next = extraFiles[FEED_FILE];
  if (next === null) return true;
  const strip = (t) => String(t ?? '').replace(/\r?\nDTSTAMP:[^\r\n]*/g, '');
  return strip(next.content) !== strip(remoteFeed);
}

/** The calendar feed's permanent address (always the latest version). */
export const feedUrl = (owner, gistId) => `https://gist.githubusercontent.com/${owner}/${gistId}/raw/${FEED_FILE}`;

/**
 * Returns the state stored in the gist (token optional for reading).
 * Encrypted gists need the passphrase; without it this throws an error with code 'locked'.
 */
export async function pullGist(gistId, token, fetchImpl = fetch, passphrase = '') {
  return (await pullGistInfo(gistId, token, fetchImpl, passphrase)).data;
}

/** Like pullGist, but also returns { data, encrypted, files: [names], owner: login }. */
export async function pullGistInfo(gistId, token, fetchImpl = fetch, passphrase = '') {
  const gist = await call(fetchImpl, `${API}/gists/${encodeURIComponent(gistId)}`, { headers: headers(token) });
  const file = gist.files?.[GIST_FILE];
  if (!file) throw new Error(`That gist has no ${GIST_FILE} file.`);
  // Large files are truncated in the API response; fetch the raw copy then.
  const text = file.truncated ? await (await fetchImpl(file.raw_url)).text() : file.content;
  const data = JSON.parse(text);
  const meta = { files: Object.keys(gist.files || {}), owner: gist.owner?.login || null, feed: gist.files?.[FEED_FILE]?.content ?? null };
  if (!isEncrypted(data)) return { data, encrypted: false, ...meta };
  return { data: await decryptJSON(data, passphrase), encrypted: true, ...meta };
}

/** True if the gist's data is passphrase-encrypted (reads the gist). */
export async function gistIsEncrypted(gistId, token, fetchImpl = fetch) {
  try {
    await pullGist(gistId, token, fetchImpl);
    return false;
  } catch (err) {
    if (err.code === 'locked') return true;
    throw err;
  }
}

/** 'pull' if the remote copy is newer, 'push' if the local one is, else 'same'. */
export function decide(local, remote) {
  const l = local?.updatedAt || 0;
  const r = remote?.updatedAt || 0;
  if (r > l) return 'pull';
  if (l > r) return 'push';
  return 'same';
}

/**
 * Finds this app's sync gist on the token owner's account (the one holding
 * GIST_FILE), so another device only needs a token, not the gist id.
 * Returns the id of the most recently updated match, or null.
 */
export async function findGist(token, fetchImpl = fetch) {
  const list = await call(fetchImpl, `${API}/gists?per_page=100`, { headers: headers(token) });
  const mine = (Array.isArray(list) ? list : []).filter((g) => g.files?.[GIST_FILE]);
  mine.sort((a, b) => String(b.updated_at || '').localeCompare(String(a.updated_at || '')));
  return mine[0]?.id ?? null;
}

/** Throws unless this token may write to the gist (sets its description again, changes no data). */
export async function checkToken(token, gistId, fetchImpl = fetch) {
  await call(fetchImpl, `${API}/gists/${encodeURIComponent(gistId)}`, {
    method: 'PATCH',
    headers: { ...headers(token), 'Content-Type': 'application/json' },
    body: JSON.stringify({ description: DESCRIPTION }),
  });
}

export const validGistId =(id) => /^[0-9a-f]{20,40}$/i.test(String(id || '').trim());
