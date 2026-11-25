/** Demo uploads stay in this browser: file bytes in IndexedDB, metadata with the rest of the demo state. */
const DB_NAME = 'minutes-demo-files';
const STORE = 'files';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
async function transact<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>
) {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const request = run(db.transaction(STORE, mode).objectStore(STORE));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}
export async function saveDemoFile(id: string, file: Blob) {
  await transact('readwrite', (store) => store.put(file, id));
}
export async function loadDemoFile(id: string): Promise<Blob | undefined> {
  return transact<Blob | undefined>(
    'readonly',
    (store) => store.get(id) as IDBRequest<Blob | undefined>
  );
}
export async function clearDemoFiles() {
  await transact('readwrite', (store) => store.clear());
}
const urls = new Map<string, string>();
/** Object URL for a stored demo file, created once per page load. */
export async function demoFileUrl(id: string) {
  if (urls.has(id)) return urls.get(id)!;
  const blob = await loadDemoFile(id);
  if (!blob) return undefined;
  const url = URL.createObjectURL(blob);
  urls.set(id, url);
  return url;
}
