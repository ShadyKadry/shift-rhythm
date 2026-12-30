// Settings: sleep rules, shift templates, theme, backup.

import { addDays, fmtDuration } from '../dates.js';
import { buildICS } from '../ics.js';
import { shiftWindow, POST_NIGHT_UNWIND } from '../planner.js';
import { defaultState, exportJSON, importJSON } from '../store.js';
import { esc, onAction, onForm, download, toast } from '../ui.js';
import { feedUrl } from '../sync.js';

const num = (name, label, value, attrs = '') =>
  `<label>${label} <input type="number" name="${name}" value="${value}" ${attrs} required></label>`;

export function render(root, ctx) {
  const { state } = ctx;
  const s = state.settings;
  const today = ctx.today();

  const defaultUnwind = (t) => (shiftWindow(t, '2027-01-04').kind === 'night' ? POST_NIGHT_UNWIND : state.settings.unwind ?? 60);
  const templateForms = state.templates.map((t, i) => `
    <form class="form template" data-form="template" data-index="${i}">
      <div class="form-row form-row-5">
        <label>Code <input name="code" value="${esc(t.code)}" maxlength="3" required></label>
        <label>Name <input name="name" value="${esc(t.name)}" required></label>
        <label>Start <input type="time" name="start" value="${esc(t.start)}" required></label>
        <label>End <input type="time" name="end" value="${esc(t.end)}" required></label>
        <label>Colour <input type="color" name="color" value="${esc(t.color)}"></label>
      </div>
      <label class="small">Unwind after this shift, min <span class="muted">(empty = the default ${defaultUnwind(t)} min${shiftWindow(t, '2027-01-04').kind === 'night' ? ', then day sleep' : ''})</span> <input type="number" name="unwind" min="0" max="240" step="5" value="${t.unwind ?? ''}" placeholder="${defaultUnwind(t)}"></label>
      <label class="small">Commute for this shift, min <span class="muted">(empty = the default ${state.settings.commute} min, 0 = home office)</span> <input type="number" name="commute" min="0" max="180" step="5" value="${t.commute ?? ''}" placeholder="${state.settings.commute}"></label>
      <div class="row-end">
        <button type="button" class="btn btn-small btn-ghost btn-danger" data-action="delete-template" data-index="${i}">Delete</button>
        <button class="btn btn-small">Save</button>
      </div>
    </form>`).join('');

  root.innerHTML = `
    <h1>Settings</h1>

    <section class="card">
      <h2>Sleep rules</h2>
      <p class="muted small">The planner uses these to place sleep around your shifts. See <a href="https://github.com/" data-docs>how the rules work</a>.</p>
      <form class="form" data-form="sleep">
        <div class="form-row">
          ${num('sleepNeedHours', 'Sleep you need (hours)', s.sleepNeed / 60, 'min="5" max="10" step="0.25"')}
          <label>Usual bedtime on days off <input type="time" name="preferredBedtime" value="${esc(s.preferredBedtime)}" required></label>
        </div>
        <div class="form-row">
          ${num('commute', 'Commute (min)', s.commute, 'min="0" max="180"')}
          ${num('getReady', 'Wake → leave (min)', s.getReady, 'min="10" max="180"')}
        </div>
        <div class="form-row">
          ${num('unwind', 'Home → earliest bed (min)', s.unwind, 'min="0" max="240"')}
          ${num('windDown', 'Wind-down before bed (min)', s.windDown, 'min="0" max="180"')}
        </div>
        <div class="form-row">
          ${num('caffeineHours', 'No caffeine before bed (hours, 0 = off)', s.caffeineHours, 'min="0" max="12" step="0.5"')}
          ${num('recoverySleep', 'Recovery sleep after nights (min)', s.recoverySleep, 'min="0" max="480" step="15"')}
        </div>
        ${num('preNightNap', 'Nap before first night (min)', s.preNightNap, 'min="0" max="180" step="10"')}
        <label class="check"><input type="checkbox" name="showTips" ${s.showTips !== false ? 'checked' : ''}> Show light and sleep tips on Today</label>
        <button class="btn btn-primary">Save sleep rules</button>
      </form>
    </section>

    <section class="card">
      <h2>Shift types</h2>
      <p class="muted small">Shifts that run past 04:00 the next morning count as night shifts.</p>
      ${templateForms}
      <details><summary>Add a shift type</summary>
        <form class="form" data-form="add-template">
          <div class="form-row form-row-5">
            <label>Code <input name="code" maxlength="3" required placeholder="M"></label>
            <label>Name <input name="name" required placeholder="Middle"></label>
            <label>Start <input type="time" name="start" value="10:00" required></label>
            <label>End <input type="time" name="end" value="18:00" required></label>
            <label>Colour <input type="color" name="color" value="#4cc9a0"></label>
          </div>
          <button class="btn btn-primary">Add</button>
        </form>
      </details>
    </section>

    <section class="card">
      <h2>Appearance</h2>
      <form class="form" data-form="theme">
        <label>Theme <select name="theme">
          ${['auto', 'dark', 'light'].map((t) => `<option value="${t}"${s.theme === t ? ' selected' : ''}>${t === 'auto' ? 'Match device' : t[0].toUpperCase() + t.slice(1)}</option>`).join('')}
        </select></label>
        <button class="btn">Apply</button>
      </form>
      <p class="small"><a href="#/tv">Open TV view</a> <span class="muted">for a tablet or Fire TV. With sync on, use the TV link below instead.</span></p>
    </section>

    ${syncCard(ctx)}

    <section class="card">
      <h2>Your data</h2>
      <p class="muted small">Everything stays in this browser unless you turn on sync. ${s.lastBackupAt ? `Last backup: ${esc(new Date(s.lastBackupAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }))}.` : 'No backup yet.'}</p>
      <div class="buttons">
        <button class="btn btn-primary" data-action="export">Export backup (.json)</button>
        <label class="btn">Import backup<input type="file" data-import hidden></label>
        <button class="btn" data-action="ics">Export to calendar (.ics, 60 days)</button>
      </div>
      <p class="muted small">The calendar file adds your shifts and sleep blocks, with a wind-down reminder, to Google or Samsung Calendar. Re-import after roster changes.</p>
      <div class="row-end"><button class="btn btn-ghost btn-danger" data-action="reset">Reset everything</button></div>
    </section>

    <p class="muted small center">Shift Rhythm v1.12 · offline-first · MIT</p>`;

  // The docs link points at the repo's rules file when hosted on GitHub Pages.
  const docs = root.querySelector('[data-docs]');
  const m = location.hostname.match(/^([^.]+)\.github\.io$/);
  if (m) docs.href = `https://github.com/${m[1]}/shift-rhythm/blob/main/docs/SLEEP-RULES.md`;
  else docs.href = 'docs/SLEEP-RULES.md';

  onForm(root, {
    'pass-set': async (v, form) => {
      if (v.passphrase !== v.repeat) return toast('The two passphrases don’t match');
      const button = form.querySelector('button');
      button.disabled = true;
      button.textContent = 'Encrypting…';
      try {
        await ctx.sync.setPassphrase(v.passphrase, { reencrypt: true });
        ctx.render();
        toast('Synced data is now encrypted. Enter the passphrase on your other devices.');
      } catch (err) {
        button.disabled = false;
        button.textContent = 'Try again';
        toast(`Couldn’t encrypt: ${err.message}`);
      }
    },
    'new-token': async (v, form) => {
      const button = form.querySelector('button');
      button.disabled = true;
      try {
        await ctx.sync.setToken(v.token);
        ctx.render();
        toast('New token saved. Sync works again.');
      } catch (err) {
        button.disabled = false;
        toast(`Couldn’t use that token: ${err.message}`);
      }
    },
    'pass-unlock': async (v) => {
      await ctx.sync.setPassphrase(v.passphrase);
      ctx.render();
      if (!ctx.sync.status.locked) toast('Unlocked and synced');
    },
    sleep: (v) => ctx.update((st) => {
      const { sleepNeedHours, ...rest } = v;
      Object.assign(st.settings, rest, { sleepNeed: Math.round(sleepNeedHours * 60) });
    }, `Saved · sleep need ${fmtDuration(Math.round(v.sleepNeedHours * 60))}`),
    theme: (v) => ctx.update((st) => { st.settings.theme = v.theme; }),
    template: (v, form) => {
      const i = Number(form.dataset.index);
      const code = v.code.trim();
      const old = state.templates[i];
      if (!code || code.toLowerCase() === 'off' || code === 'U' || state.templates.some((t, j) => j !== i && t.code.toLowerCase() === code.toLowerCase())) return toast('That code is already used');
      ctx.update((st) => {
        const { unwind, commute, ...rest } = v;
        st.templates[i] = { ...old, ...rest, code };
        // Number inputs come back as null when empty: that means "use the default", not 0.
        if (unwind === '' || unwind === undefined || unwind === null) delete st.templates[i].unwind;
        else st.templates[i].unwind = Number(unwind);
        if (commute === '' || commute === undefined || commute === null) delete st.templates[i].commute;
        else st.templates[i].commute = Number(commute);
        if (code !== old.code) {
          // Keep the roster and habit targets pointing at the renamed code.
          for (const [d, c] of Object.entries(st.roster)) if (c === old.code) st.roster[d] = code;
          for (const h of st.habits) {
            if (old.code in h.targets) { h.targets[code] = h.targets[old.code]; delete h.targets[old.code]; }
          }
        }
      }, 'Shift type saved');
    },
    'sync-connect': async (v, form) => {
      if (v.gistId && !confirm('Joining replaces everything on this device with the synced data. Continue?')) return;
      const button = form.querySelector('button');
      button.disabled = true;
      button.textContent = 'Connecting…';
      try {
        await ctx.sync.connect(v.token, v.gistId, v.passphrase || '');
        ctx.render();
        toast('Sync is on');
      } catch (err) {
        button.disabled = false;
        button.textContent = 'Connect';
        toast(`Couldn’t connect: ${err.message}`);
      }
    },
    'add-template': (v) => {
      const code = v.code.trim();
      if (!code || code.toLowerCase() === 'off' || code === 'U' || state.templates.some((t) => t.code.toLowerCase() === code.toLowerCase())) return toast('That code is already used');
      ctx.update((st) => { st.templates.push({ ...v, code }); }, 'Shift type added');
    },
  });

  onAction(root, {
    'delete-template': (el) => {
      const t = state.templates[Number(el.dataset.index)];
      const used = Object.values(state.roster).filter((c) => c === t.code).length;
      if (!confirm(`Delete "${t.name}"?${used ? ` It's on ${used} roster days, which will become days off.` : ''}`)) return;
      ctx.update((st) => {
        st.templates = st.templates.filter((x) => x.code !== t.code);
        for (const [d, c] of Object.entries(st.roster)) if (c === t.code) delete st.roster[d];
      }, 'Deleted');
    },
    export: () => {
      ctx.update((st) => { st.settings.lastBackupAt = Date.now(); });
      download(`shift-rhythm-backup-${today}.json`, exportJSON(state));
    },
    'sync-now': () => ctx.sync.now(),
    // The passphrase is only put on the page while it's shown.
    'pass-show': (el) => {
      const box = root.querySelector('[data-pass-shown]');
      const show = box.hidden;
      box.firstElementChild.textContent = show ? ctx.sync.config()?.passphrase ?? '' : '';
      box.hidden = !show;
      el.textContent = show ? 'Hide my passphrase' : 'Show my passphrase';
      el.setAttribute('aria-expanded', String(show));
    },
    'pass-copy': async () => {
      try {
        await navigator.clipboard.writeText(ctx.sync.config()?.passphrase ?? '');
        toast('Passphrase copied. Paste it into your password manager.');
      } catch {
        toast('Couldn’t copy. Use Show instead.');
      }
    },
    'pass-remove': async () => {
      if (!confirm('Remove the passphrase? The synced data will be stored unencrypted again, and other devices need the passphrase removed too.')) return;
      try {
        await ctx.sync.setPassphrase('', { reencrypt: true });
        ctx.render();
        toast('Passphrase removed. Remove it on your other devices too.');
      } catch (err) {
        toast(`Couldn’t remove it: ${err.message}`);
      }
    },
    'sync-off': () => {
      if (!confirm('Stop syncing on this device? Your data stays here and in the gist.\n\nIf you turn it on again later, the synced copy replaces what this device has. For an expired token, use “Replace the GitHub token” instead.')) return;
      ctx.sync.disconnect();
      ctx.render();
      toast('Sync turned off on this device');
    },
    'feed-on': () => ctx.update((st) => { st.settings.calendarFeed = true; }, 'Calendar feed on: uploading…'),
    'feed-off': () => ctx.update((st) => { st.settings.calendarFeed = false; }, 'Calendar feed off. Remove the calendar in Google too.'),
    'feed-sleep': () => ctx.update((st) => { st.settings.calendarFeedSleep = !st.settings.calendarFeedSleep; }),
    'copy-feed': async () => {
      const link = root.querySelector('[data-feed-link]').value;
      try {
        await navigator.clipboard.writeText(link);
        toast('Calendar link copied');
      } catch {
        root.querySelector('[data-feed-link]').select();
        toast('Select and copy the link');
      }
    },
    'copy-tv': async () => {
      const link = root.querySelector('[data-tv-link]').value;
      try {
        await navigator.clipboard.writeText(link);
        toast('TV link copied');
      } catch {
        root.querySelector('[data-tv-link]').select();
        toast('Select and copy the link');
      }
    },
    ics: () => {
      const plan = ctx.plan(today, addDays(today, 59));
      download(`shift-rhythm-${today}.ics`, buildICS(plan, today, addDays(today, 59)), 'text/calendar');
    },
    reset: () => {
      if (!confirm('Delete all shifts, habits, people, goals and reviews on this device? Export a backup first if unsure.')) return;
      ctx.replace(defaultState(), 'Reset done');
    },
  });

  root.querySelector('[data-import]').addEventListener('change', async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    try {
      const next = importJSON(await file.text());
      if (!confirm('Replace everything on this device with the backup?')) return;
      ctx.replace(next, 'Backup imported');
    } catch (err) {
      toast(`Import failed: ${err.message}`);
    }
  });
}

function ago(ms) {
  const min = Math.round((Date.now() - ms) / 60000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  return h < 24 ? `${h} h ago` : `${Math.round(h / 24)} days ago`;
}

function syncCard(ctx) {
  if (ctx.readOnly) return '';
  const cfg = ctx.sync.config();
  const st = ctx.sync.status;
  const privacy = cfg?.passphrase
    ? `<p class="muted small">The gist holds only encrypted data (AES-256-GCM). Without the passphrase, the gist link shows nothing readable. The token and passphrase stay on this device and are not part of backups. <strong>If you forget the passphrase, the synced copy can't be recovered</strong> (each device's own copy is still there).</p>`
    : `<p class="muted small">Your data (shifts, sleep log, friends' names, goals) is stored in a <strong>secret gist</strong> on your GitHub account. Secret gists aren't listed or searchable, but anyone with the link can read them unless you set a passphrase. The token never leaves this device and is not part of backups.</p>`;

  if (cfg) {
    const base = `${location.origin}${location.pathname}`;
    const tvLink = `${base}?gist=${cfg.gistId}#/tv${cfg.passphrase ? `?key=${encodeURIComponent(cfg.passphrase)}` : ''}`;
    const status = st.busy ? 'Syncing…'
      : st.error ? `<span class="warn-text">Last attempt failed: ${esc(st.error)}</span>`
      : st.lastOk ? `Last synced ${ago(st.lastOk)}.` : 'Connected.';
    return `<section class="card" id="sync">
      <h2>Sync between devices <span class="pill pill-ok">on</span></h2>
      <p class="small">${status} Changes upload a few seconds after you make them; opening the app pulls newer data from your other devices.</p>
      <p class="muted small">Gist id (enter it on your other devices with the same token): <code>${esc(cfg.gistId)}</code></p>
      <div class="buttons">
        <button class="btn btn-primary" data-action="sync-now">Sync now</button>
        <button class="btn btn-ghost btn-danger" data-action="sync-off">Turn off on this device</button>
      </div>
      ${tokenSection(st)}
      ${passphraseSection(cfg, st)}
      <h3>TV link (read-only, no token)</h3>
      <p class="muted small">Open this once in the Fire TV's Silk browser and bookmark it. It shows the TV view with your synced data and refreshes every 5 minutes.${cfg.passphrase ? ' The link contains your passphrase after the <code>#</code> (browsers never send that part to a server); the TV remembers it, so only share it with your own devices.' : ''}</p>
      <div class="copy-row"><input readonly data-tv-link value="${esc(tvLink)}" aria-label="TV link"><button class="btn btn-small" data-action="copy-tv">Copy</button></div>
      ${calendarFeedSection(ctx.state, cfg)}
      ${privacy}
    </section>`;
  }

  return `<section class="card" id="sync">
    <h2>Sync between devices <span class="pill">off</span></h2>
    <p class="small">Keep phone, tablet and TV in step through your own GitHub account. No other server involved.</p>
    <ol class="small steps">
      <li><a href="https://github.com/settings/tokens/new?scopes=gist&description=Shift%20Rhythm%20sync" target="_blank" rel="noopener">Create a classic token</a> with only the <code>gist</code> scope (fine-grained tokens can't access gists).</li>
      <li>Start on the device that has your data (your phone, after the roster import). Paste the token, pick a passphrase, Connect. A secret gist is created.</li>
      <li>On each <strong>other</strong> device, do the same: the same token (or a new one from the link above) and the same passphrase. It finds your synced data by itself.</li>
    </ol>
    <form class="form" data-form="sync-connect" autocomplete="off">
      <label>GitHub token <input type="password" name="token" required autocomplete="off" spellcheck="false" placeholder="ghp_…"></label>
      <label>Gist id <span class="muted">(optional: found automatically)</span> <input name="gistId" spellcheck="false" placeholder="leave empty"></label>
      <label>Passphrase <span class="muted">(recommended: encrypts the synced data; use the same one on every device)</span> <input type="password" name="passphrase" autocomplete="new-password" spellcheck="false" placeholder="optional"></label>
      <button class="btn btn-primary">Connect</button>
    </form>
    ${privacy}
  </section>`;
}

function calendarFeedSection(state, cfg) {
  const on = state.settings.calendarFeed;
  if (!on) {
    return `<h3>Google Calendar</h3>
      <p class="muted small">Put your shifts in Google Calendar and keep them up to date: the app publishes them as a calendar feed next to your sync data, and Google subscribes to it.</p>
      <button class="btn" data-action="feed-on">Turn on calendar feed</button>`;
  }
  const url = cfg.owner ? feedUrl(cfg.owner, cfg.gistId) : '';
  return `<h3>Google Calendar <span class="pill pill-ok">on</span></h3>
    ${url ? `<div class="copy-row"><input readonly data-feed-link value="${esc(url)}" aria-label="Calendar feed link"><button class="btn btn-small" data-action="copy-feed">Copy</button></div>
    <ol class="small steps">
      <li>On a computer, open <a href="https://calendar.google.com/calendar/u/0/r/settings/addbyurl" target="_blank" rel="noopener">Google Calendar → Add calendar → From URL</a>. (The phone app can't add one; it shows up there by itself afterwards.)</li>
      <li>Paste the link above and click <strong>Add calendar</strong>. It's called “Shifts (Shift Rhythm)”.</li>
      <li>On your phone, in Google Calendar → Settings, tap the new calendar and turn on <strong>Sync</strong> if it's off.</li>
    </ol>
    <p class="muted small">Changes you make here reach Google Calendar on its own schedule, usually within a few hours (Google decides, not the app).</p>`
    : '<p class="muted small">Getting the link… tap <strong>Sync now</strong> if it doesn’t appear.</p>'}
    <label class="check"><input type="checkbox" data-action="feed-sleep" ${state.settings.calendarFeedSleep ? 'checked' : ''}> Also show sleep times</label>
    <p class="muted small">The feed isn't encrypted (Google has to read it): anyone with this link sees your shift times${state.settings.calendarFeedSleep ? ' and sleep times' : ''}. No names, notes or goals are in it.</p>
    <button class="btn btn-small btn-ghost btn-danger" data-action="feed-off">Turn off calendar feed</button>`;
}

/** A new GitHub token for the same sync: open by itself when the old one stopped working. */
function tokenSection(st) {
  return `<details${st.badToken ? ' open' : ''}><summary class="small">${st.badToken ? '<strong>Enter a new GitHub token</strong>' : 'Replace the GitHub token'}</summary>
      <p class="small">When a token expires, <a href="https://github.com/settings/tokens/new?scopes=gist&description=Shift%20Rhythm%20sync" target="_blank" rel="noopener">create a new one</a> (only the "gist" box) and paste it here. Nothing on this device is replaced, and all your apps carry on syncing. Don't turn sync off for this.</p>
      <form class="form" data-form="new-token" autocomplete="off">
        <label>New token <input type="password" name="token" required autocomplete="off" spellcheck="false"></label>
        <button class="btn">Save token and sync</button>
      </form>
    </details>`;
}

function passphraseSection(cfg, st) {
  if (st.locked) {
    return `<h3>Unlock synced data</h3>
      <p class="small warn-text">The synced data is locked with a passphrase this device doesn't have (or it changed on another device).</p>
      <form class="form" data-form="pass-unlock" autocomplete="off">
        <label>Passphrase <input type="password" name="passphrase" required autocomplete="current-password" spellcheck="false"></label>
        <button class="btn btn-primary">Unlock and sync</button>
      </form>`;
  }
  const form = (label, button) => `<form class="form" data-form="pass-set" autocomplete="off">
      <label>${label} <input type="password" name="passphrase" required minlength="8" autocomplete="new-password" spellcheck="false"></label>
      <label>Same again <input type="password" name="repeat" required autocomplete="new-password" spellcheck="false"></label>
      <button class="btn">${button}</button>
    </form>`;
  if (cfg.passphrase) {
    return `<h3>Passphrase <span class="pill pill-ok">encrypted</span></h3>
      <p class="small">Keep a copy in your password manager. If you lose this phone and the passphrase, your backups can't be opened.</p>
      <div class="buttons">
        <button class="btn btn-small" data-action="pass-show" aria-expanded="false">Show my passphrase</button>
        <button class="btn btn-small" data-action="pass-copy">Copy it</button>
      </div>
      <p data-pass-shown hidden><code style="font-size:1.1rem;overflow-wrap:anywhere;white-space:pre-wrap;user-select:all"></code></p>
      <details><summary class="small">Change or remove the passphrase</summary>
        ${form('New passphrase', 'Change passphrase')}
        <p class="muted small">After a change, enter the new one on your other devices (they'll ask) and re-copy the TV link.</p>
        <button class="btn btn-small btn-ghost btn-danger" data-action="pass-remove">Remove passphrase</button>
      </details>`;
  }
  return `<h3>Passphrase <span class="pill">not set</span></h3>
    <p class="muted small">Encrypt the synced data so the gist link alone shows nothing readable. Your other devices will ask for the passphrase once.</p>
    ${form('Passphrase (8+ characters)', 'Encrypt synced data')}`;
}
