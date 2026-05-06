/** Tiny IndexedDB wrapper for caching the master GeoJSON between visits. */
const DB_NAME = "school-district-cache";
const STORE = "blobs";
const VERSION = 1;
function open() {
    return new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, VERSION);
        req.onupgradeneeded = () => req.result.createObjectStore(STORE);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}
export async function cacheGet(key) {
    try {
        const db = await open();
        return new Promise((resolve) => {
            const tx = db.transaction(STORE, "readonly");
            const r = tx.objectStore(STORE).get(key);
            r.onsuccess = () => resolve(r.result ?? null);
            r.onerror = () => resolve(null);
        });
    }
    catch {
        return null;
    }
}
export async function cacheSet(key, value) {
    try {
        const db = await open();
        await new Promise((resolve) => {
            const tx = db.transaction(STORE, "readwrite");
            tx.objectStore(STORE).put(value, key);
            tx.oncomplete = () => resolve();
            tx.onerror = () => resolve();
        });
    }
    catch {
        /* swallow */
    }
}
