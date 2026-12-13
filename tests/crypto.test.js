import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encryptJSON, decryptJSON, isEncrypted } from '../js/crypto.js';

test('round trip, fresh IV each time', async () => {
  const a = await encryptJSON({ x: 1 }, 'pw');
  const b = await encryptJSON({ x: 1 }, 'pw');
  assert.ok(isEncrypted(a));
  assert.notEqual(a.iv, b.iv);
  assert.notEqual(a.data, b.data);
  assert.deepEqual(await decryptJSON(b, 'pw'), { x: 1 });
});

test('tampering is detected', async () => {
  const env = await encryptJSON({ x: 1 }, 'pw');
  const bytes = Uint8Array.from(atob(env.data), (c) => c.charCodeAt(0));
  bytes[0] ^= 1;
  const tampered = { ...env, data: btoa(String.fromCharCode(...bytes)) };
  await assert.rejects(decryptJSON(tampered, 'pw'), (e) => e.code === 'wrong-passphrase');
});

test('plain state is not mistaken for an envelope', () => {
  assert.equal(isEncrypted({ version: 1, roster: {} }), false);
});
