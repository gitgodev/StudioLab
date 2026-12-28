import type { Project } from '../types';

const DB_NAME = 'studiolab';
const DB_VERSION = 1;
const PROJECT_STORE = 'projects';
const BLOB_STORE = 'blobs';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available in this browser.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(PROJECT_STORE)) {
        db.createObjectStore(PROJECT_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(BLOB_STORE)) {
        db.createObjectStore(BLOB_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Unable to open local database.'));
  });
  return dbPromise;
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Local database request failed.'));
  });
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Local database transaction failed.'));
    tx.onabort = () => reject(tx.error ?? new Error('Local database transaction aborted.'));
  });
}

export async function listProjects(): Promise<Project[]> {
  const db = await openDb();
  const tx = db.transaction(PROJECT_STORE, 'readonly');
  return requestToPromise(tx.objectStore(PROJECT_STORE).getAll() as IDBRequest<Project[]>);
}

export async function getProjectFromDb(id: string): Promise<Project | undefined> {
  const db = await openDb();
  const tx = db.transaction(PROJECT_STORE, 'readonly');
  return requestToPromise(
    tx.objectStore(PROJECT_STORE).get(id) as IDBRequest<Project | undefined>,
  );
}

export async function putProject(project: Project): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(PROJECT_STORE, 'readwrite');
  tx.objectStore(PROJECT_STORE).put(project);
  await transactionDone(tx);
}

export async function deleteProjectFromDb(id: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(PROJECT_STORE, 'readwrite');
  tx.objectStore(PROJECT_STORE).delete(id);
  await transactionDone(tx);
}

export async function putBlob(id: string, blob: Blob): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(BLOB_STORE, 'readwrite');
  tx.objectStore(BLOB_STORE).put(blob, id);
  await transactionDone(tx);
}

export async function getBlob(id: string): Promise<Blob | undefined> {
  const db = await openDb();
  const tx = db.transaction(BLOB_STORE, 'readonly');
  return requestToPromise(
    tx.objectStore(BLOB_STORE).get(id) as IDBRequest<Blob | undefined>,
  );
}

export async function deleteBlob(id: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(BLOB_STORE, 'readwrite');
  tx.objectStore(BLOB_STORE).delete(id);
  await transactionDone(tx);
}
