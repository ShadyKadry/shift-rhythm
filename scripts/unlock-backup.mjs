// Turns a locked (encrypted) copy of an app's synced data into a backup file
// the app can import. For when a device is lost or something went wrong.
//
//   node scripts/unlock-backup.mjs path/to/home.json
//
// Works for every app's file: shift-rhythm.json, home.json, workout-log.json,
// reading-log.json, exam-study.json (from the home server's daily copies, or
// saved from the gist). It asks for the sync passphrase, which isn't shown,
// saved or sent anywhere, and writes "<name>-unlocked.json" next to the file.
// That file is readable by anyone: delete it after importing.

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { decryptJSON, isEncrypted } from '../js/crypto.js';

function askHidden(question) {
  return new Promise((resolve) => {
    const { stdin, stdout } = process;
    stdout.write(question);
    let text = '';
    if (stdin.isTTY) stdin.setRawMode(true);
    stdin.setEncoding('utf8');
    const finish = () => {
      if (stdin.isTTY) stdin.setRawMode(false);
      stdin.off('data', onData);
      stdin.pause();
      stdout.write('\n');
      resolve(text);
    };
    const onData = (chunk) => {
      for (const ch of chunk) {
        if (ch === '\r' || ch === '\n') { finish(); return; }
        if (ch === '\u0003') { stdout.write('\nStopped.\n'); process.exit(1); }
        if (ch === '\b' || ch === '\u007f') text = [...text].slice(0, -1).join('');
        else if (ch >= ' ') text += ch;
      }
    };
    stdin.on('data', onData);
    stdin.on('end', finish);
    stdin.resume();
  });
}

function stop(message) {
  console.error(message);
  process.exit(1);
}

const file = process.argv[2];
if (!file) stop('Usage: node scripts/unlock-backup.mjs path/to/home.json');
if (!existsSync(file)) stop(`Not found: ${file}`);
const out = `${file.replace(/\.json$/i, '')}-unlocked.json`;
if (existsSync(out)) stop(`${out} already exists. Move or delete it first.`);

let locked;
try { locked = JSON.parse(readFileSync(file, 'utf8')); } catch { stop('That file is not JSON.'); }
if (!isEncrypted(locked)) stop('That file isn’t locked: import it in the app as it is.');

try {
  const data = await decryptJSON(locked, await askHidden('Sync passphrase (stays hidden), then Enter: '));
  writeFileSync(out, JSON.stringify(data, null, 2), { flag: 'wx' });
  const when = data.updatedAt ? new Date(data.updatedAt).toLocaleString() : 'unknown';
  console.log(`Unlocked. Last changed: ${when}\nSaved as ${out}\nImport it in the app under Settings, then delete it.`);
  process.exit(0);
} catch (err) {
  stop(err.code ? 'Wrong passphrase. Nothing was written.' : err.message);
}
