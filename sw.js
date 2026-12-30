// Offline support: network first (always fresh when online), cache as fallback.
// Bump VERSION whenever any file below changes so phones pick up the update.
const VERSION = 'v1.13.1';
const CACHE = `shift-rhythm-${VERSION}`;
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'css/styles.css',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png',
  'js/app.js', 'js/store.js', 'js/dates.js', 'js/planner.js', 'js/habits.js', 'js/people.js',
  'js/ics.js', 'js/ics-import.js', 'js/checkins.js', 'js/sync.js', 'js/merge.js', 'js/safe-save.js', 'js/sync-alert.js', 'js/crypto.js', 'js/advice.js', 'js/coach.js', 'js/availability.js', 'js/stretch.js', 'js/hours.js', 'js/roster-paste.js', 'js/leave.js', 'js/ui.js', 'js/components.js', 'js/demo.js',
  'js/views/today.js', 'js/views/roster.js', 'js/views/habits.js', 'js/views/people.js',
  'js/views/goals.js', 'js/views/settings.js', 'js/views/tv.js', 'js/views/practice.js', 'js/views/stretch-player.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('shift-rhythm-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== location.origin) return;
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(event.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(event.request, { ignoreSearch: true }).then((hit) => hit || caches.match('index.html'))),
  );
});
