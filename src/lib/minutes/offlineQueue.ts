/** Shared IndexedDB queue. The service worker can replay it after an online event or Background Sync. */
export interface QueuedSave { id: string; ownerId: string; method: 'POST' | 'PATCH'; body: Record<string, unknown>; createdAt: string }
const DB = 'minutes-offline-v1';
const STORE = 'record-saves';

export function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const opening = indexedDB.open(DB, 1);
    opening.onupgradeneeded = () => { if (!opening.result.objectStoreNames.contains(STORE)) opening.result.createObjectStore(STORE, { keyPath: 'id' }); };
    opening.onsuccess = () => resolve(opening.result);
    opening.onerror = () => reject(opening.error);
  });
}
export async function queueRecordSave(item: QueuedSave) {
  const db = await openOfflineDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    const sync = registration as ServiceWorkerRegistration & { sync?: { register(tag: string): Promise<void> } };
    await sync?.sync?.register('minutes-record-saves');
    registration?.active?.postMessage({ type: 'REPLAY_SAVES' });
  } catch { /* The next online event also triggers replay. */ }
}
export async function countQueuedSaves(ownerId: string): Promise<number> {
  const db = await openOfflineDb();
  const items = await new Promise<QueuedSave[]>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const get = tx.objectStore(STORE).getAll();
    get.onsuccess = () => resolve(get.result || []);
    get.onerror = () => reject(get.error);
  });
  db.close();
  return items.filter((item) => item.ownerId === ownerId).length;
}
