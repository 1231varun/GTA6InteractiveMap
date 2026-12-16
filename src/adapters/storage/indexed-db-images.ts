import type { ImageRepository } from '../../application/ports';

const DATABASE = 'saltline';
const STORE = 'files';

const open = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>) {
  const database = await open();
  return new Promise<T>((resolve, reject) => {
    const transaction = database.transaction(STORE, mode);
    const request = work(transaction.objectStore(STORE));
    const finish = (settle: () => void) => () => {
      database.close();
      settle();
    };
    transaction.oncomplete = finish(() => resolve(request.result));
    transaction.onerror = transaction.onabort = finish(() => reject(transaction.error));
  });
}

/** Map images are too big for localStorage. Nothing leaves this browser. */
export class IndexedDbImages implements ImageRepository {
  async save(id: string, file: Blob) {
    await run('readwrite', (store) => store.put(file, id));
  }
  load(id: string) {
    return run<Blob | undefined>('readonly', (store) => store.get(id));
  }
  async remove(id: string) {
    await run('readwrite', (store) => store.delete(id));
  }
}
