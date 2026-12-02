// A small key-value store in the browser (IndexedDB), for the user's data files
// and database files. Everything stays in this browser; nothing is uploaded.
//   await Store.put("files", name, value); await Store.get("files", name);
//   await Store.keys("files"); await Store.remove("files", name);
(function (global) {
  const DB_NAME = "eq-diagr-web", STORES = ["files", "databases", "settings"];
  // The connection is kept while it lasts. A browser may close it on its own:
  // Safari does when it loses its storage process (a tab that was long in the
  // background, a computer that slept), and every transaction on the old
  // connection then fails with "The database connection is closing". A closed
  // connection is therefore forgotten, and an operation that fails on a lost
  // connection is made once more on a new one (the four operations can be
  // repeated without harm).
  let dbPromise = null;
  const forget = p => { if (dbPromise === p) dbPromise = null; };
  function open() {
    if (!dbPromise) {
      const p = dbPromise = new Promise((resolve, reject) => {
        if (!global.indexedDB) { reject(new Error("no IndexedDB in this browser")); return; }
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => { for (const s of STORES) if (!req.result.objectStoreNames.contains(s)) req.result.createObjectStore(s); };
        req.onsuccess = () => {
          const db = req.result;
          db.onclose = () => forget(p);                               // closed by the browser
          db.onversionchange = () => { forget(p); db.close(); };      // another page wants to change the store
          resolve(db);
        };
        req.onerror = () => reject(req.error);
      });
      p.catch(() => forget(p));      // an opening that failed is tried again the next time
    }
    return dbPromise;
  }
  // InvalidStateError: the connection is closed or closing. UnknownError: the
  // browser lost it while the transaction ran (Safari: "Connection to Indexed
  // Database server lost").
  const lost = e => !!e && (e.name === "InvalidStateError" || e.name === "UnknownError" || /connection/i.test(e.message || ""));
  async function once(store, mode, fn) {
    const p = open(), db = await p;
    try {
      return await new Promise((resolve, reject) => {
        const t = db.transaction(store, mode), r = fn(t.objectStore(store));
        t.oncomplete = () => resolve(r && "result" in r ? r.result : undefined);
        t.onerror = t.onabort = () => reject(t.error || (r && r.error) || new Error("the transaction was aborted"));
      });
    } catch (e) {
      if (lost(e)) { forget(p); try { db.close(); } catch (e2) {} }
      throw e;
    }
  }
  async function tx(store, mode, fn) {
    try { return await once(store, mode, fn); }
    catch (e) { if (!lost(e)) throw e; }
    return once(store, mode, fn);
  }
  global.Store = {
    get: (store, key) => tx(store, "readonly", s => s.get(key)),
    put: (store, key, value) => tx(store, "readwrite", s => s.put(value, key)),
    remove: (store, key) => tx(store, "readwrite", s => s.delete(key)),
    keys: async store => ((await tx(store, "readonly", s => s.getAllKeys())) || []).map(String).sort(),
  };
})(typeof window !== "undefined" ? window : globalThis);
