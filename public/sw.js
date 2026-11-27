const CACHE = 'minutes-shell-v1';
const DB = 'minutes-offline-v1';
const STORE = 'record-saves';
self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(['/site.webmanifest', '/brand/icon-192.png', '/brand/icon-512.png', '/seal-key', '/offline']);
    const html = (await Promise.all(['/offline', '/seal-key'].map(async (path) => (await cache.match(path)).text()))).join('\n');
    const assets = Array.from(new Set(Array.from(html.matchAll(/(?:src|href)="(\/_next\/static\/[^\"]+)"/g), (match) => match[1])));
    await Promise.all(assets.map((url) => cache.add(url).catch(() => undefined)));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', (event) => {
  event.waitUntil(Promise.all([self.clients.claim(), caches.keys().then((names) => Promise.all(names.filter((name) => name.startsWith('minutes-shell-') && name !== CACHE).map((name) => caches.delete(name))))]));
});
self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (url.pathname.startsWith('/_next/static/') || url.pathname === '/site.webmanifest' || url.pathname.startsWith('/brand/icon-')) {
    event.respondWith(fetch(request).then((response) => {
      if (response.ok) { const copy = response.clone(); caches.open(CACHE).then((cache) => cache.put(request, copy)); }
      return response;
    }).catch(async () => (await caches.match(request)) || Response.error()));
    return;
  }
  if (request.mode === 'navigate' && (url.pathname === '/' || url.pathname === '/seal-key' || url.pathname === '/offline')) {
    event.respondWith(fetch(request).then((response) => {
      if (response.ok && url.pathname !== '/') { const copy = response.clone(); caches.open(CACHE).then((cache) => cache.put(request, copy)); }
      return response;
    }).catch(async () => (await caches.match(request)) || (await caches.match(url.pathname)) || (await caches.match('/offline')) || Response.error()));
  }
});
function db() { return new Promise((resolve, reject) => { const request = indexedDB.open(DB, 1); request.onupgradeneeded = () => { if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE, { keyPath: 'id' }); }; request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); }); }
function all(database) { return new Promise((resolve, reject) => { const request = database.transaction(STORE).objectStore(STORE).getAll(); request.onsuccess = () => resolve(request.result || []); request.onerror = () => reject(request.error); }); }
function remove(database, id) { return new Promise((resolve, reject) => { const tx = database.transaction(STORE, 'readwrite'); tx.objectStore(STORE).delete(id); tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); }); }
let replaying = false;
async function replay() {
  if (replaying) return;
  replaying = true;
  let database;
  try {
    database = await db();
    for (const item of await all(database)) {
      let response;
      try { response = await fetch('/api/minutes/records', { method: item.method, headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify(item.body) }); }
      catch { break; }
      if (!response.ok) {
        if (response.status !== 401 && response.status !== 403)
          for (const client of await self.clients.matchAll({ type: 'window' })) client.postMessage({ type: 'RECORD_SAVE_REJECTED', workspaceId: item.body.workspaceId, status: response.status });
        if (response.status === 401 || response.status === 403) break;
        continue; // Keep this save for the writer, but let independent saves replay.
      }
      await remove(database, item.id);
      for (const client of await self.clients.matchAll({ type: 'window' })) client.postMessage({ type: 'RECORD_SAVE_REPLAYED', workspaceId: item.body.workspaceId });
    }
  } finally { database?.close(); replaying = false; }
}
self.addEventListener('message', (event) => { if (event.data?.type === 'REPLAY_SAVES') event.waitUntil(replay()); });
self.addEventListener('sync', (event) => { if (event.tag === 'minutes-record-saves') event.waitUntil(replay()); });
