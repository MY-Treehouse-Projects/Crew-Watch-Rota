// Lets the rota open with no internet. When there is a connection the newest
// published version always wins; the kept copy is used only when the network
// fails, answers with an error, or takes longer than WAIT_MS.
// The rota itself lives in localStorage, which this file cannot touch.
const CACHE = 'crewWatchRota.offline.v1';
const WAIT_MS = 8000;
const PAGE = new URL('./', self.location).href;
const FILES = ['./', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png']
  .map(f => new URL(f, self.location).href);

// 'no-cache' makes the browser check with the server rather than trust its own
// ten-minute copy, so a new version shows on the next load.
async function fetchFresh(url) {
  const res = await fetch(url, { cache: 'no-cache' });
  // A redirect means something else answered, such as a Wi-Fi sign-in page.
  if (!res.ok || res.redirected) throw new Error('Unusable response for ' + url);
  const cache = await caches.open(CACHE);
  await cache.put(url, res.clone());
  return res;
}

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(Promise.all(FILES.map(fetchFresh)));
});

self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const asked = new URL(e.request.url);
  asked.search = '';
  asked.hash = '';
  let url = asked.href;
  if (url === PAGE + 'index.html') url = PAGE;
  if (!FILES.includes(url)) return;

  const fresh = fetchFresh(url);
  // Keeps a slow download going after the fallback has been shown, so the copy
  // is up to date for next time.
  e.waitUntil(fresh.catch(() => {}));
  e.respondWith((async () => {
    const kept = await (await caches.open(CACHE)).match(url);
    if (!kept) return fresh.catch(() => fetch(e.request));
    const late = new Promise(r => setTimeout(r, WAIT_MS, kept));
    return Promise.race([fresh.catch(() => kept), late]);
  })());
});
