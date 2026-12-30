import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGist, pushGist, pullGist, pullGistInfo, gistIsEncrypted, decide, loadConfig, saveConfig, validGistId, findGist, feedUrl, feedNeedsUpdate, GIST_FILE, FEED_FILE, reencryptApps } from '../js/sync.js';
import { encryptJSON, decryptJSON } from '../js/crypto.js';

// A tiny fake of the GitHub gist API: enough to check what the app sends.
function fakeGitHub({ status = 200, truncated = false } = {}) {
  const calls = [];
  const gists = new Map();
  const fetchImpl = async (url, init = {}) => {
    calls.push({ url, method: init.method || 'GET', headers: init.headers || {}, body: init.body && JSON.parse(init.body) });
    const json = (data, s = status) => ({ ok: s < 400, status: s, json: async () => data, text: async () => JSON.stringify(data) });
    if (status >= 400) return json({ message: 'nope' });
    if (url.startsWith('https://raw.example/')) {
      const id = url.split('/').pop();
      return { ok: true, status: 200, text: async () => gists.get(id) };
    }
    const m = url.match(/\/gists(?:\/([^/]+))?$/);
    if (init.method === 'POST') {
      const id = 'abc123abc123abc123ab';
      gists.set(id, init.body && JSON.parse(init.body).files[GIST_FILE].content);
      return json({ id });
    }
    if (init.method === 'PATCH') {
      gists.set(m[1], JSON.parse(init.body).files[GIST_FILE].content);
      return json({ id: m[1] });
    }
    const content = gists.get(m[1]);
    return json({ files: { [GIST_FILE]: truncated ? { truncated: true, raw_url: `https://raw.example/${m[1]}` } : { content } } });
  };
  return { fetchImpl, calls, gists };
}

test('create, push and pull round-trip through a secret gist', async () => {
  const gh = fakeGitHub();
  const id = await createGist('tok', { version: 1, updatedAt: 1 }, gh.fetchImpl);
  assert.equal(gh.calls[0].body.public, false);
  assert.equal(gh.calls[0].headers.Authorization, 'Bearer tok');
  await pushGist('tok', id, { version: 1, updatedAt: 2 }, gh.fetchImpl);
  assert.deepEqual(await pullGist(id, null, gh.fetchImpl), { version: 1, updatedAt: 2 });
  // Reading without a token sends no Authorization header (TV link).
  assert.equal(gh.calls.at(-1).headers.Authorization, undefined);
});

test('truncated gist files are fetched from raw_url', async () => {
  const gh = fakeGitHub({ truncated: true });
  const id = await createGist('tok', { version: 1, big: true }, gh.fetchImpl);
  assert.deepEqual(await pullGist(id, 'tok', gh.fetchImpl), { version: 1, big: true });
});

test('errors carry a helpful message', async () => {
  const gh = fakeGitHub({ status: 401 });
  await assert.rejects(() => pullGist('abc', 'bad', gh.fetchImpl), /token/);
});

test('last write wins', () => {
  assert.equal(decide({ updatedAt: 5 }, { updatedAt: 9 }), 'pull');
  assert.equal(decide({ updatedAt: 9 }, { updatedAt: 5 }), 'push');
  assert.equal(decide({ updatedAt: 5 }, { updatedAt: 5 }), 'same');
  assert.equal(decide({}, { updatedAt: 1 }), 'pull');
});

test('config lives in its own key and can be cleared', () => {
  const mem = new Map();
  const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: (k) => mem.delete(k) };
  assert.equal(loadConfig(storage), null);
  saveConfig({ token: 't', gistId: 'g' }, storage);
  assert.deepEqual(loadConfig(storage), { token: 't', gistId: 'g' });
  saveConfig(null, storage);
  assert.equal(loadConfig(storage), null);
});

test('gist id validation', () => {
  assert.ok(validGistId('aa5a315d61ae9438b18d'));
  assert.ok(validGistId(' 0123456789abcdef0123456789abcdef '));
  assert.ok(!validGistId('not-a-gist'));
  assert.ok(!validGistId(''));
});

test('with a passphrase, the gist holds only ciphertext', async () => {
  const gh = fakeGitHub();
  const secret = { version: 1, updatedAt: 5, people: [{ name: 'Lena' }] };
  const id = await createGist('tok', secret, gh.fetchImpl, 'correct horse');
  const stored = gh.gists.get(id);
  assert.ok(!stored.includes('Lena'));
  assert.equal(JSON.parse(stored).cipher, 'AES-256-GCM');
  assert.equal(await gistIsEncrypted(id, null, gh.fetchImpl), true);
  assert.deepEqual(await pullGist(id, null, gh.fetchImpl, 'correct horse'), secret);
  await assert.rejects(pullGist(id, null, gh.fetchImpl), (e) => e.code === 'locked');
  await assert.rejects(pullGist(id, null, gh.fetchImpl, 'wrong'), (e) => e.code === 'wrong-passphrase');
  await pushGist('tok', id, { ...secret, updatedAt: 6 }, gh.fetchImpl, 'correct horse');
  assert.equal((await pullGist(id, null, gh.fetchImpl, 'correct horse')).updatedAt, 6);
});

test('pullGistInfo reports whether the gist was encrypted', async () => {
  const gh = fakeGitHub();
  const id = await createGist('tok', { version: 1, updatedAt: 1 }, gh.fetchImpl);
  assert.equal((await pullGistInfo(id, null, gh.fetchImpl, 'pw')).encrypted, false);
  await pushGist('tok', id, { version: 1, updatedAt: 2 }, gh.fetchImpl, 'pw');
  const info = await pullGistInfo(id, null, gh.fetchImpl, 'pw');
  assert.deepEqual({ data: info.data, encrypted: info.encrypted, files: info.files }, { data: { version: 1, updatedAt: 2 }, encrypted: true, files: [GIST_FILE] });
});

test('findGist picks the newest gist holding the sync file, with the token', async () => {
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    calls.push({ url, auth: init.headers?.Authorization });
    return { ok: true, status: 200, json: async () => [
      { id: 'notes', updated_at: '2026-12-13T10:00:00Z', files: { 'notes.md': {} } },
      { id: 'older', updated_at: '2026-12-01T10:00:00Z', files: { [GIST_FILE]: {} } },
      { id: 'newer', updated_at: '2026-12-12T10:00:00Z', files: { [GIST_FILE]: {} } },
    ] };
  };
  assert.equal(await findGist('tok', fetchImpl), 'newer');
  assert.equal(calls[0].auth, 'Bearer tok');
  assert.match(calls[0].url, /\/gists\?per_page=100$/);
  const none = async () => ({ ok: true, status: 200, json: async () => [] });
  assert.equal(await findGist('tok', none), null);
});

test('pushGist can write and delete the calendar feed next to the data', async () => {
  const gh = fakeGitHub();
  const id = await createGist('tok', { version: 1 }, gh.fetchImpl);
  await pushGist('tok', id, { version: 1 }, gh.fetchImpl, 'pw', { [FEED_FILE]: { content: 'BEGIN:VCALENDAR' } });
  assert.deepEqual(Object.keys(gh.calls.at(-1).body.files).sort(), [FEED_FILE, GIST_FILE].sort());
  assert.equal(gh.calls.at(-1).body.files[FEED_FILE].content, 'BEGIN:VCALENDAR');
  await pushGist('tok', id, { version: 1 }, gh.fetchImpl, 'pw', { [FEED_FILE]: null });
  assert.equal(gh.calls.at(-1).body.files[FEED_FILE], null);
  assert.equal(feedUrl('someone', 'abc'), 'https://gist.githubusercontent.com/someone/abc/raw/shift-rhythm.ics');
});

test('feedNeedsUpdate ignores the build time but catches real changes and deletes', () => {
  const a = 'BEGIN:VCALENDAR\r\nDTSTAMP:20261213T100000Z\r\nDTSTART;TZID=Europe/Berlin:20270105T060000\r\nEND:VCALENDAR\r\n';
  const sameButLater = a.replace('20261213T100000Z', '20261214T090000Z');
  assert.equal(feedNeedsUpdate({ [FEED_FILE]: { content: sameButLater } }, a), false);
  assert.equal(feedNeedsUpdate({ [FEED_FILE]: { content: a.replace(';TZID=Europe/Berlin', '') } }, a), true);
  assert.equal(feedNeedsUpdate({ [FEED_FILE]: { content: a } }, null), true);
  assert.equal(feedNeedsUpdate({ [FEED_FILE]: null }, a), true);
  assert.equal(feedNeedsUpdate({}, a), false);
});

test('changing the passphrase re-encrypts every app, or nothing', async () => {
  const home = { updatedAt: 5, note: 'made up' };
  const files = {
    'home.json': { content: JSON.stringify(await encryptJSON(home, 'old pass')) },
    'workout-log.json': { truncated: true, raw_url: 'https://raw.example/w' },
    'reading-log.json': { content: JSON.stringify({ updatedAt: 7 }) },
    'reminders.json': { content: '{"streak":3}' },
  };
  const big = JSON.stringify(await encryptJSON({ updatedAt: 6 }, 'old pass'));
  const fetchImpl = async (url) => ({ ok: true, status: 200, json: async () => ({ files }), text: async () => big });
  const out = await reencryptApps('tok', 'abc', 'old pass', 'new pass', fetchImpl);
  assert.deepEqual(Object.keys(out).sort(), ['home.json', 'reading-log.json', 'workout-log.json'], 'reminders.json stays readable');
  assert.deepEqual(await decryptJSON(JSON.parse(out['home.json'].content), 'new pass'), home);
  assert.deepEqual(await decryptJSON(JSON.parse(out['workout-log.json'].content), 'new pass'), { updatedAt: 6 });
  assert.deepEqual(await decryptJSON(JSON.parse(out['reading-log.json'].content), 'new pass'), { updatedAt: 7 });
  const plain = await reencryptApps('tok', 'abc', 'old pass', '', fetchImpl);
  assert.deepEqual(JSON.parse(plain['home.json'].content), home);
  await assert.rejects(() => reencryptApps('tok', 'abc', 'wrong', 'new pass', fetchImpl), /Home.*nothing was changed/);
});
