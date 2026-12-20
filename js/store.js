// App state: one versioned JSON document in localStorage.

import { DEFAULT_TEMPLATES, DEFAULT_SLEEP } from './planner.js';
import { localTodayISO } from './dates.js';
import { updateShiftSet } from './roster-paste.js';

const KEY = 'shift-rhythm:v1';
export const SCHEMA_VERSION = 1;

export const uid = () =>
  globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

function defaultHabits(today) {
  // Targets per shift code; 0 = rest day. Edit them in the Habits tab.
  return [
    { id: uid(), name: 'Reading', unit: 'pages', createdAt: today, targets: { E: 10, L: 10, N: 5, WD: 5, WN: 5, off: 25 } },
    { id: uid(), name: 'Stretching', unit: 'min', createdAt: today, targets: { E: 5, L: 10, N: 5, WD: 5, WN: 5, off: 15 } },
    { id: uid(), name: 'Guitar', unit: 'min', createdAt: today, targets: { E: 15, L: 15, N: 0, WD: 0, WN: 0, off: 30 } },
  ];
}

export function defaultState() {
  const today = localTodayISO();
  return {
    version: SCHEMA_VERSION,
    updatedAt: 0,      // ms timestamp of the last local change (used by sync)
    settings: { ...DEFAULT_SLEEP, theme: 'auto', calendarFeed: false, calendarFeedSleep: false, showTips: true, leaveDays: 30, leaveCarried: 0, leaveCarriedYear: null, weeklyHours: 0 },
    templates: DEFAULT_TEMPLATES.map((t) => ({ ...t })),
    roster: {},        // { "2027-01-04": "E" }
    habits: defaultHabits(today),
    habitLog: {},      // { "2027-01-04": { habitId: amount } }
    people: [],        // { id, name, everyDays, lastContact, contacts, notes }
    goals: [],         // { id, title, area, outcome, quarterFocus, done, createdAt }
    reviews: [],       // { id, date, wins, slipped, focus, reachOut, energy }
    checkins: {},      // { "2027-01-04": { quality 1-5, hours, fellAsleep (min), snoozed } }
    repertoire: [],    // { id, title, artist, status: learning|playable|polished, bpm, notes }
    worked: {},        // { "2027-01-08": { start, end, calledIn, where } } actual times
  };
}

/** Validates an imported or stored document and fills in missing fields. */
export function migrate(doc) {
  if (!doc || typeof doc !== 'object' || doc.version !== SCHEMA_VERSION) {
    throw new Error('Not a Shift Rhythm backup (unknown version).');
  }
  const base = defaultState();
  const merged = { ...base, ...doc, settings: { ...base.settings, ...doc.settings } };
  for (const key of ['templates', 'habits', 'people', 'goals', 'reviews', 'repertoire']) {
    if (!Array.isArray(merged[key])) throw new Error(`Backup field "${key}" is not a list.`);
  }
  updateShiftSet(merged);
  return merged;
}

export function load() {
  const raw = localStorage.getItem(KEY);
  if (!raw) return defaultState();
  try {
    return migrate(JSON.parse(raw));
  } catch (err) {
    // Keep the unreadable copy instead of silently overwriting it.
    localStorage.setItem(`${KEY}:corrupt-${Date.now()}`, raw);
    console.error('Could not read saved data, starting fresh', err);
    return defaultState();
  }
}

export function save(state) {
  localStorage.setItem(KEY, JSON.stringify(state));
}

export function exportJSON(state) {
  return JSON.stringify({ ...state, exportedAt: new Date().toISOString() }, null, 2);
}

export function importJSON(text) {
  const doc = JSON.parse(text);
  delete doc.exportedAt;
  return migrate(doc);
}
