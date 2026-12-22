// HerTech service worker: lets the site be installed as an app and open without a connection.
// Pages always come from the network first, so a new version of the site shows up straight away.
// Bump RELEASE in this file and the HTML when the cached files below change.
// Keep the URLs in index.html versioned too. A returning visitor can still be
// controlled by a previous cache-first worker on their first visit after release.
const RELEASE = 'careers-29';
const CACHE = 'hertech-' + RELEASE;
const SHELL = ['/', '/career-engine.js', '/extension/target.js', '/cv-pdf.js', '/apply.js', '/apply.css', '/studio.js', '/studio.css', '/community.js', '/community.css', '/discover.js', '/discover.css', '/resources.css', '/events.css', '/founder.js', '/vault.js', '/vault.css', '/coach.js', '/coach.css', '/pilot.js', '/pilot.css', '/self-checkout.js', '/self-checkout.css', '/transfer-member.js', '/transfer-member.css', '/transfer-admin.js', '/transfer-admin.css', '/path.js', '/path.css', '/proof-engine.js', '/proof.js', '/proof.css', '/agent-engine.js', '/cv-score.js', '/cv-score-ui.js', '/cv-diff.js', '/cv-changes.js', '/cv-changes.css', '/cv-suggestions.js', '/cv-recovery.js', '/cv-recovery.css', '/cv-agent.js', '/cv-agent.css', '/learning-guides.js', '/plan-engine.js', '/opportunity-guides.js', '/plan-community.js', '/evidence-draft.js', '/plan-options.js', '/plan-notes.js', '/roadmap.js', '/roadmap.css', '/cv-workflow.js', '/cv-score.css', '/cv-workflow.css', '/agent-boards.js', '/agent.js', '/agent.css', '/interview-framing.js', '/interview-voice.js', '/interview-room.js', '/interview-live.js', '/interview-review.js', '/interview-review.css', '/interview.js', '/interview.css', '/writing.js', '/writing.css',  '/manifest.webmanifest', '/icon-192.png', '/icon-512.png', '/apple-touch-icon.png', '/coffee-bean.png'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL.map(url => new Request(
    /\.(css|js)$/.test(url) ? url + '?v=' + RELEASE : url, {cache:'reload'}
  )))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key.startsWith('hertech-') && key !== CACHE).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  // Only same-site GET requests. Account data, the database and other sites are never cached.
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then(response => {
          if (response.ok && url.pathname === '/') { const copy = response.clone(); caches.open(CACHE).then(cache => cache.put('/', copy)); }
          return response;
        })
        .catch(() => caches.match('/', {cacheName:CACHE}))
    );
    return;
  }
  event.respondWith(
    caches.match(request, {cacheName:CACHE}).then(hit => hit || fetch(request).then(response => {
      if (response.ok && /\.(png|jpe?g|webp|svg|webmanifest)$/.test(url.pathname)) {
        const copy = response.clone();
        caches.open(CACHE).then(cache => cache.put(request, copy));
      }
      return response;
    }))
  );
});
