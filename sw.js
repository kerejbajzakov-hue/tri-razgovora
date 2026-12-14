// После первого открытия продукт работает без интернета.
// Сначала пробуем сеть (3 секунды), иначе берём сохранённую копию.
const CACHE = 'three-talks-v2';
const FILES = ['./', 'index.html', 'style.css', 'icon.svg', 'js/app.js', 'js/logic.js', 'js/texts.js', 'js/pictures.js'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((key) => key.startsWith('three-talks') && key !== CACHE).map((key) => caches.delete(key))))
    .then(() => self.clients.claim()));
});

async function answer(request) {
  const cache = await caches.open(CACHE);
  const saved = await cache.match(request, { ignoreSearch: true });
  const network = fetch(request).then((response) => {
    if (response.ok) cache.put(request, response.clone());
    return response;
  });
  if (!saved) return network;
  const slow = new Promise((resolve) => { setTimeout(() => resolve(saved), 3000); });
  return Promise.race([network.catch(() => saved), slow]);
}

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET' || !event.request.url.startsWith(self.location.origin)) return;
  event.respondWith(answer(event.request));
});
