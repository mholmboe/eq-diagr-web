// A small key-value store in the browser (IndexedDB), for the user's data files
// and database files. Everything stays in this browser; nothing is uploaded.
//   await Store.put("files", name, value); await Store.get("files", name);
//   await Store.keys("files"); await Store.remove("files", name);
//   Store.temporary()   null, or why the files are kept for this visit only
//
// The storage of the browser cannot be counted on:
//  - A browser may close the connection on its own. Safari does when it loses
//    its storage process (a tab that was long in the background, a computer
//    that slept), and every transaction on the old connection then fails with
//    "The database connection is closing". A closed connection is therefore
//    forgotten, and an operation that fails on a lost connection is made once
//    more on a new one (the four operations can be repeated without harm).
//  - The new connection may fail in the same way: Safari is known to stay in
//    that state until it is quit and started again. An opening may also never
//    answer, and a browser may give the page no storage at all.
// The program must work all the same. What cannot be written to the storage
// of the browser is kept in the memory of the page, in one place for all the
// tabs of the app window (they are frames of one page), and is read from
// there: the files are then there until the page is closed or reloaded.
// Store.temporary() tells it, and the app window says so in its file list.
(function (global) {
  const DB_NAME = "eq-diagr-web", STORES = ["files", "databases", "settings"];
  const OPEN_MS = 4000;            // an opening without an answer is given up after this time,
  const DEAD_MS = 60000;           // and not tried again, by any tab, for this time
  // the memory of the page: that of the app window when this is one of its frames
  const mem = (() => {
    let w = global;
    try { if (global.top && global.top.document) w = global.top; } catch (e) {}       // (a frame of another site)
    if (!w.__eqStoreMemory) w.__eqStoreMemory = { files: new Map(), databases: new Map(), settings: new Map(), why: null, failing: false, deadUntil: 0 };
    return w.__eqStoreMemory;
  })();
  let dbPromise = null;
  const forget = p => { if (dbPromise === p) dbPromise = null; };
  function open() {
    if (!dbPromise) {
      const p = dbPromise = new Promise((resolve, reject) => {
        if (!global.indexedDB) { reject(new Error("no IndexedDB in this browser")); return; }
        if (Date.now() < mem.deadUntil) { reject(new Error("the storage of the browser does not answer")); return; }
        let gone = false;
        const late = setTimeout(() => { gone = true; mem.deadUntil = Date.now() + DEAD_MS; reject(new Error("the storage of the browser does not answer")); }, OPEN_MS);
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => { for (const s of STORES) if (!req.result.objectStoreNames.contains(s)) req.result.createObjectStore(s); };
        req.onsuccess = () => {
          clearTimeout(late);
          const db = req.result;
          if (gone) { db.close(); return; }                           // (too late: given up already)
          db.onclose = () => forget(p);                               // closed by the browser
          db.onversionchange = () => { forget(p); db.close(); };      // another page wants to change the store
          resolve(db);
        };
        req.onerror = () => { clearTimeout(late); reject(req.error || new Error("the storage of the browser could not be opened")); };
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
  // the storage of the browser where it works, the memory of the page where it does not
  const failed = e => { mem.failing = true; mem.why = (e && (e.message || e.name)) || "the storage of the browser cannot be used"; };
  const inMemory = () => STORES.some(s => mem[s].size > 0);
  // the storage works (again): what was kept in the memory meanwhile is written to it
  let moving = false;
  async function worked() {
    mem.failing = false;
    if (moving || !inMemory()) return;
    moving = true;
    try {
      for (const store of STORES) for (const [key, value] of [...mem[store]]) {
        await tx(store, "readwrite", s => s.put(value, key));
        if (mem[store].get(key) === value) mem[store].delete(key);
      }
    } catch (e) { failed(e); }
    moving = false;
  }
  global.Store = {
    async get(store, key) {
      if (mem[store].has(key)) return mem[store].get(key);       // (what is there was written after the storage failed)
      try { const v = await tx(store, "readonly", s => s.get(key)); worked(); return v; }
      catch (e) { failed(e); return undefined; }
    },
    async put(store, key, value) {
      try { await tx(store, "readwrite", s => s.put(value, key)); mem[store].delete(key); worked(); }
      catch (e) { failed(e); mem[store].set(key, value); }
    },
    async remove(store, key) {
      mem[store].delete(key);
      try { await tx(store, "readwrite", s => s.delete(key)); worked(); }
      catch (e) { failed(e); }
    },
    async keys(store) {
      let stored = [];
      try { stored = (await tx(store, "readonly", s => s.getAllKeys())) || []; worked(); }
      catch (e) { failed(e); }
      return [...new Set(stored.map(String).concat([...mem[store].keys()].map(String)))].sort();
    },
    // null while the storage of the browser works; else the reason why the files are kept for this visit only
    temporary: () => mem.failing || inMemory() ? mem.why : null,
  };
})(typeof window !== "undefined" ? window : globalThis);
