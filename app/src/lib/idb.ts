// A tiny IndexedDB key-value store for release bundles: a build can be several megabytes, and its
// upload happens after approvals arrive, possibly days later in the same browser.
const DB = 'frontline'
const STORE = 'bundles'

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open()
  return new Promise((resolve, reject) => {
    const r = fn(db.transaction(STORE, mode).objectStore(STORE))
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })
}

export const idbGet = <T>(key: string) => tx<T | undefined>('readonly', (s) => s.get(key) as IDBRequest<T | undefined>)
export const idbSet = (key: string, value: unknown) => tx('readwrite', (s) => s.put(value, key))
export const idbDelete = (key: string) => tx('readwrite', (s) => s.delete(key))
