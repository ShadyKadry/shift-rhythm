// Offline support: the app opens from the files stored on this device, so it
// starts at once with a weak signal or none. All files come from one version,
// never a mix. Bump VERSION whenever any file below changes: the new version then
// downloads in the background and js/updates.js switches to it.
const VERSION = 'v1.14.0';
const CACHE = `shift-rhythm-${VERSION}`;
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'css/styles.css',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png',
  'js/app.js', 'js/store.js', 'js/dates.js', 'js/planner.js', 'js/habits.js', 'js/people.js',
  'js/ics.js', 'js/ics-import.js', 'js/checkins.js', 'js/sync.js', 'js/merge.js', 'js/safe-save.js', 'js/shell.js', 'js/updates.js', 'js/sync-alert.js', 'js/crypto.js', 'js/advice.js', 'js/coach.js', 'js/availability.js', 'js/stretch.js', 'js/hours.js', 'js/roster-paste.js', 'js/leave.js', 'js/ui.js', 'js/components.js', 'js/demo.js',
  'js/views/today.js', 'js/views/roster.js', 'js/views/habits.js', 'js/views/people.js',
  'js/views/goals.js', 'js/views/settings.js', 'js/views/tv.js', 'js/views/practice.js', 'js/views/stretch-player.js',
];

self.addEventListener('install', (event) => {
  // 'reload' skips the browser's own cache, which may still have the last version.
  event.waitUntil(caches.open(CACHE)
    .then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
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
  event.respondWith(answer(event.request));
});

async function answer(request) {
  // Only this version's files: the other apps on this site have caches too.
  const cache = await caches.open(CACHE);
  const hit = await cache.match(request, { ignoreSearch: true });
  if (hit) return hit;
  try {
    return await fetch(request);
  } catch {
    return (request.mode === 'navigate' && await cache.match('index.html')) || Response.error();
  }
}
