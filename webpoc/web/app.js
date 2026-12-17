// The app window: one page with a menu bar, a file sidebar, tabs and a status
// bar. Each tab is one of the pages (database search, diagram setup, database
// maintenance, help) running in an iframe with "?embed"; app-view.js in the
// page connects it to this window (window.EqApp). The pages keep their own
// engine and state, so several diagrams can be open at the same time.
(function () {
  const $ = id => document.getElementById(id);
  const esc = t => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
  // The mode: "normal" or "advanced", kept when the user has chosen one. Without a choice the
  // app starts in advanced mode. (Until version 0.2.0 the key eqdiagr.advanced was written at
  // every start, so its value says nothing about a choice: it is not read, and removed.)
  const ADV_KEY = "eqdiagr.mode", SIDE_KEY = "eqdiagr.sidebar";
  // The version of the web app (that of the release on GitHub), and the
  // repository where the source is and where problems are reported. Without a
  // repository the Help menu cannot report a problem.
  const VERSION = "0.3.9", REPO = "https://github.com/mholmboe/eq-diagr-web";
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  };
  const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
  const MOD = isMac ? "⌘" : "Ctrl+";

  let advanced = store.get(ADV_KEY) !== "normal";
  try { localStorage.removeItem("eqdiagr.advanced"); } catch (e) {}
  let tabs = [], active = null, seq = 0;
  // the database set, as the views last reported it: {builtin: id or null, names}
  // (at the start from BuiltinDb.startupInfo, which fetches nothing)
  let dbInfo = null, dbInfoLoading = null;

  // ---------------------------------------------------------------- tabs
  // kind: chem (database search), diagram, maint (database tools, advanced), help,
  // hand (manual input: a chemical system from constants of the user)
  const PAGES = { chem: "database.html", diagram: "spana.html", maint: "maintenance.html", help: "help.html", hand: "byhand.html" };
  const TITLES = { chem: "Chemical system", diagram: "Diagram", maint: "Database tools", help: "Help", hand: "Manual input" };

  function openTab(kind, opts = {}) {
    const tab = { id: "t" + (++seq), kind, title: opts.title || TITLES[kind], closable: kind !== "chem",
                  status: "", statusCls: "", file: opts.file || null };
    const frame = document.createElement("iframe");
    const q = new URLSearchParams({ embed: "1" });
    if (opts.file) q.set("file", opts.file);
    tab.url = `${PAGES[kind]}?${q}`;
    frame.src = tab.url;
    frame.title = tab.title;
    tab.frame = frame;
    // ready: the page of the tab is there (see "a tab that did not load")
    tab.ready = new Promise(res => { tab.loaded = res; });
    frame.addEventListener("load", () => loadEnded(tab));
    watch(tab);
    $("views").appendChild(frame);
    tabs.push(tab);
    drawTabs();
    activate(tab);
    return tab;
  }
  const view = tab => { try { return tab && tab.frame.contentWindow && tab.frame.contentWindow.EqView; } catch (e) { return null; } };

  // ---- a tab that did not load
  // The pages of the tabs come from the server one by one, so a tab can fail while
  // the window works. The host then answers with an error page of its own (GitHub
  // Pages: "We're having a really bad day"), which the frame would show as it is,
  // or the connection is lost. A page that has come has connected itself to this
  // window (EqView, app-view.js) when its frame reports "load", and app-view.js
  // reports a script or a style sheet of the page that did not come
  // (EqApp.viewBroken). Without that the tab shows a message with "Try again" in
  // place of the frame, and tab.ready waits for the page. A frame may report
  // nothing at all (WebKit, when the server is not reached): after PROBE_MS the
  // server is asked for the page, and the message is shown if it is not reached.
  // A frame that reports nothing within LOAD_MS gets the message too, and loses
  // it if the page comes after all.
  const LOAD_MS = 20000, PROBE_MS = 4000, FAIL_TEXT = "This tab did not load.";
  function watch(tab) {
    clearTimeout(tab.timer);
    const waiting = () => tabs.includes(tab) && !tab.ok && (!tab.failed || tab.failed.trying);
    const turn = tab.turn = (tab.turn || 0) + 1;       // (the answers of an earlier try are not for this one)
    tab.timer = setTimeout(async () => {
      let reached = true;
      try { await fetch(tab.url, { cache: "no-store" }); } catch (e) { reached = false; }
      if (tab.turn !== turn || !waiting()) return;
      if (!reached) { loadFailed(tab, false, "The server could not be reached."); return; }
      tab.timer = setTimeout(() => { if (tab.turn === turn && waiting()) loadFailed(tab, true); }, LOAD_MS - PROBE_MS);
    }, PROBE_MS);
  }
  function loadEnded(tab) {
    if (tab.ok || !tabs.includes(tab)) return;     // (a page may load another one later, as the help does)
    clearTimeout(tab.timer);
    if (!view(tab) || tab.broken) { loadFailed(tab, false); return; }
    tab.ok = true;
    const was = tab.failed;
    tab.failed = null;
    // (a page with a status line has written its own by now)
    if (tab.status === FAIL_TEXT) { tab.status = ""; tab.statusCls = ""; }
    if (was && tab === active) activate(tab);
    tab.loaded(tab);
  }
  async function loadFailed(tab, slow, known) {
    const f = tab.failed = { why: "" };
    tab.status = FAIL_TEXT; tab.statusCls = "fail";
    if (tab === active) activate(tab);
    // what the server answers for the page now (the frame does not tell)
    let why;
    if (known) why = known;
    else if (slow) why = `The page has not come after ${LOAD_MS / 1000} seconds.`;
    else if (typeof tab.broken === "string") why = `A file of the page did not come: ${tab.broken.split(/[?#]/)[0].split("/").pop()}.`;
    else {
      try { const r = await fetch(tab.url, { cache: "no-store" }); why = r.ok ? "" : `The server answered with the error ${r.status}.`; }
      catch (e) { why = "The server could not be reached."; }
    }
    if (tab.failed !== f) return;
    f.why = why;
    drawLoadFail();
  }
  function drawLoadFail() {
    const f = active && active.failed;
    $("loadFail").hidden = !f;
    if (!f) return;
    $("loadFailWhy").textContent = f.why;
    $("loadFailRetry").disabled = !!f.trying;
    $("loadFailRetry").textContent = f.trying ? "Trying again…" : "Try again";
  }
  $("loadFailRetry").addEventListener("click", () => {
    const tab = active;
    if (!tab || !tab.failed || tab.failed.trying) return;
    tab.failed.trying = true; tab.broken = false;
    tab.tries = (tab.tries || 0) + 1;
    drawLoadFail();
    tab.frame.src = `${tab.url}&retry=${tab.tries}`;
    watch(tab);
  });
  const find = kind => tabs.find(t => t.kind === kind);
  async function ensure(kind) {
    const t = find(kind) || openTab(kind);
    activate(t);
    await t.ready;
    return t;
  }

  function activate(tab) {
    if (!tab) return;
    active = tab;
    for (const t of tabs) t.frame.hidden = t !== tab || !!t.failed;
    drawLoadFail();
    drawTabs();
    showStatus();
    drawSidebar();
    const v = view(tab);
    if (v && v.onShow) v.onShow();
  }

  async function closeTab(tab) {
    if (!tab || !tab.closable) return;
    // a diagram with changes not saved in this browser
    const v = view(tab);
    if (v && v.isDirty && v.isDirty()) {
      activate(tab);
      const a = await EqDialog.choose(`Save the changes to "${tab.title}" in this browser before closing the tab?`,
        [["save", "Save"], ["discard", "Don't save"], ["cancel", "Cancel"]]);
      if (a === "save") { if (!(await v.saveNow())) return; }
      else if (a !== "discard") return;
    }
    const i = tabs.indexOf(tab);
    tabs.splice(i, 1);
    clearTimeout(tab.timer);
    tab.frame.remove();
    if (active === tab) activate(tabs[Math.min(i, tabs.length - 1)] || find("chem"));
    else drawTabs();
  }

  function drawTabs() {
    $("tabs").innerHTML = tabs.map(t =>
      `<div class="tab${t === active ? " active" : ""}" data-id="${t.id}"${t.kind === "maint" && !advanced ? " hidden" : ""}>` +
      `<button class="t" role="tab" aria-selected="${t === active}" title="${esc(t.title)}${t.dirty ? " (not saved)" : ""}">${t.dirty ? '<span class="dirty" aria-label="not saved">●</span> ' : ""}${esc(t.title)}</button>` +
      (t.closable ? `<button class="x" title="Close" aria-label="Close ${esc(t.title)}">×</button>` : "") + `</div>`).join("");
    const el = $("tabs").querySelector(".tab.active");
    if (el) el.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
  $("tabs").addEventListener("click", e => {
    const el = e.target.closest(".tab");
    if (!el) return;
    const tab = tabs.find(t => t.id === el.dataset.id);
    if (e.target.classList.contains("x")) closeTab(tab); else activate(tab);
  });
  $("tabs").addEventListener("auxclick", e => {
    const el = e.target.closest(".tab");
    if (el && e.button === 1) closeTab(tabs.find(t => t.id === el.dataset.id));
  });

  // diagrams: a file in browser storage (opts.file) or a file from this computer (opts.name, opts.text)
  async function openDiagram(opts) {
    if (opts.file) {
      const open = tabs.find(t => t.kind === "diagram" && t.file === opts.file);
      if (open) {
        activate(open);
        // the stored file was replaced (a new search result saved under its name)
        const v = view(open);
        if (opts.reload && v && v.openText) { const text = await Store.get("files", opts.file); if (text) await v.openText(opts.file, text, true); }
        return open;
      }
    }
    const tab = openTab("diagram", { file: opts.file, title: opts.file ? opts.file.replace(/\.dat$/i, "") : opts.name ? opts.name.replace(/\.(dat|plt|txt)$/i, "") : "Diagram" });
    if (opts.text != null) {
      await tab.ready;
      const v = view(tab);
      // a file that cannot be read leaves no empty tab
      if (v && v.openText && (await v.openText(opts.name, opts.text)) === false) {
        const why = v.openError || `"${opts.name}" could not be read.`;
        await closeTab(tab);
        $("sbStatus").className = "sb-status fail"; $("sbStatus").textContent = why;
        await EqDialog.choose(why, [["ok", "OK"]]);
        return null;
      }
    }
    return tab;
  }

  // A link to a diagram: the address of this page with the data file in the
  // part after "#", compressed (deflate) and base64url-encoded. The file goes
  // from browser to browser in the link; the server never sees that part.
  const b64u = bytes => { let t = ""; for (let i = 0; i < bytes.length; i += 0x8000) t += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(t).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
  const unb64u = t => Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
  const pipe = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
  // options: the options of the calculation (spana.js linkOptions), as "&o=";
  // db: the database that comes with the program and is in use, as "?db="
  // before the "#" (builtin-db.js reads it when the link is opened)
  async function shareUrl(name, text, options, db) {
    const raw = new TextEncoder().encode(text);
    let kind = "t", bytes = raw;
    try { bytes = await pipe(raw, new CompressionStream("deflate-raw")); kind = "z"; } catch (e) { bytes = raw; }
    return `${location.origin}${location.pathname}${db ? "?db=" + encodeURIComponent(db) : ""}#dat=${encodeURIComponent(name)}&${kind}=${b64u(bytes)}` +
      (options ? `&o=${b64u(new TextEncoder().encode(JSON.stringify(options)))}` : "");
  }
  async function shareDiagram() {
    const v = view(active), d = v && v.shareData ? await v.shareData() : null;
    if (!d) return;
    const db = dbChoice(), nOpt = Object.keys(d.options || {}).length;
    const url = await shareUrl(d.name, d.text, d.options || {}, db), s = $("sbStatus");
    const holds = "The link holds the data file itself" + (nOpt ? `, ${nOpt} option${nOpt > 1 ? "s" : ""} of the calculation` : "") +
      (db && window.BuiltinDb && BuiltinDb.SETS[db] ? `, and opens with the ${BuiltinDb.SETS[db].short}` : "") + ".";
    try {
      await navigator.clipboard.writeText(url);
      active.status = `A link to this diagram is on the clipboard (${url.length.toLocaleString("en")} characters). ${holds}`;
      active.statusCls = "ok"; showStatus();
    } catch (e) {
      await EqDialog.prompt("Copy this link to the diagram. " + holds, url, { ok: "Close" });
    }
  }
  async function openShared() {
    const m = location.hash.match(/^#dat=([^&]*)&(z|t)=([A-Za-z0-9_-]+)(?:&o=([A-Za-z0-9_-]*))?$/);
    if (!m) return;
    history.replaceState(null, "", location.pathname + location.search);
    try {
      let bytes = unb64u(m[3]);
      if (m[2] === "z") bytes = await pipe(bytes, new DecompressionStream("deflate-raw"));
      const name = decodeURIComponent(m[1]).replace(/[\\/:*?"<>|]/g, "_") || "shared.dat";
      // the options of the calculation that came with the link (none in a link of an earlier version)
      let options = null;
      if (m[4] !== undefined) { try { options = JSON.parse(new TextDecoder().decode(unb64u(m[4]))); } catch (e) { options = null; } }
      const tab = await openDiagram({ name, text: new TextDecoder().decode(bytes) });
      // the diagram of the link is made at once
      const v = view(tab);
      if (v && options && v.applyLinkOptions) v.applyLinkOptions(options);
      if (v && v.can("make")) v.command("make");
    } catch (e) {
      $("sbStatus").className = "sb-status fail"; $("sbStatus").textContent = "The link to a diagram could not be read: " + e.message;
    }
  }
  window.addEventListener("hashchange", openShared);

  // Help > Report a problem: the form for a new issue on GitHub, in a new tab
  // of the browser, with the version of the app and the browser filled in.
  // Nothing of the user's files or diagrams is sent; the form asks for a link
  // to the diagram, which the user copies and pastes if they want to.
  async function reportProblem() {
    if (!REPO) return;
    const a = await EqDialog.choose("Problems with the web version are reported on GitHub, where the source of the program is. " +
      "You need a GitHub account (they are free), and the report is public.\n\n" +
      "The form opens in a new tab, with the version of the program and the name of your browser filled in. " +
      "Your files are not sent. To show a diagram, paste a link to it in the form (File > Copy a link to this diagram).",
      [["open", "Open the form"], ["cancel", "Cancel"]]);
    if (a !== "open") return;
    const q = new URLSearchParams({ template: "problem.yml", version: VERSION, browser: navigator.userAgent });
    window.open(`${REPO}/issues/new?${q}`, "_blank", "noopener");
  }

  async function help(path) {
    const t = await ensure("help");
    const v = view(t);
    if (path && v && v.openTopic) v.openTopic(path);
  }
  async function chem(cmd, arg) {
    const t = await ensure("chem"), v = view(t);
    if (!cmd || !v) return;
    if (arg !== undefined) { const c = v.commands[cmd]; if (typeof c === "function") c(arg); }
    else v.command(cmd);
  }
  const dbChoice = () => dbInfo ? dbInfo.builtin : null;
  async function maint(cmd) {
    if (!advanced) setAdvanced(true);
    const t = await ensure("maint");
    const v = view(t);
    if (cmd && v) v.command(cmd);
  }

  // ---------------------------------------------------------------- files
  async function openDatFile() { $("openDat").click(); }

  // the example files of the desktop programs (data/examples), as in their Help > Tutorials
  const EXAMPLES = ["01-Make your 1st diagram", "02-Fraction diagram", "03-fixed CO2 pressure", "04-Log conc diagr",
    "05-pH calculated", "05-pH calculated (log)", "06-Eh calculated", "06-Eh calculated (log)", "07-Solubility Al",
    "08-Solubility calcite", "09-Predom Cd-NTA", "10-Poubaix diag Cu", "11-logO2-pH 300C", "12-logO2-pH Au 250C",
    "13-Titration acetic acid", "14-Titration Mg-edta", "15-H-affinity (oxalate-carbonate mix)"];
  function showExamples() {
    $("exList").innerHTML = EXAMPLES.map(n => `<li><button data-ex="${esc(n)}">${esc(n.replace(/^(\d+)-/, "$1 · "))}</button></li>`).join("");
    $("examples").showModal();
  }
  $("exList").addEventListener("click", async e => {
    const b = e.target.closest("[data-ex]");
    if (!b) return;
    $("examples").close();
    try {
      const r = await fetch("data/examples/" + encodeURIComponent(b.dataset.ex + ".dat"));
      if (!r.ok) throw new Error(r.status);
      await openDiagram({ name: b.dataset.ex + ".dat", text: await EqText.read(r) });
    } catch (err) { $("sbStatus").textContent = "Could not open the example: " + err.message; }
  });
  $("openDat").addEventListener("change", async e => {
    const f = e.target.files[0]; e.target.value = "";
    if (f) await openDiagram({ name: f.name, text: await EqText.read(f) });
  });
  async function loadDbFiles(list) {
    const files = await Promise.all([...list].map(async f => ({ name: f.name, buffer: await f.arrayBuffer() })));
    if (!files.length) return;
    const t = await ensure("chem"), v = view(t);
    if (v && v.loadFiles) await v.loadFiles(files);
  }
  // Files dropped on the window (or on a view, which hands them over): data
  // files (.dat) open in diagram tabs, database files are loaded together.
  const DB_EXT = /\.(db|elb|txt|skv|csv|elt|elm|tdb)$/i;
  async function dropFiles(list) {
    dragging(false);
    const files = [...list], dats = files.filter(f => /\.(dat|plt)$/i.test(f.name)), dbs = [];
    // a .txt file is a text database, or a data file saved with that ending
    for (const f of files.filter(f => DB_EXT.test(f.name))) {
      if (/\.txt$/i.test(f.name) && EqText.isDataFile(await EqText.read(f.slice(0, 400)))) dats.push(f); else dbs.push(f);
    }
    if (!dats.length && !dbs.length) {
      if (files.length) { $("sbStatus").className = "sb-status fail"; $("sbStatus").textContent = "Drop data files (.dat), plot files (.plt) or database files (.db, .elb, .txt, .skv, .csv, .elt, .elm, or .tdb of CHESS)."; }
      return;
    }
    if (dbs.length) await loadDbFiles(dbs);
    for (const f of dats) await openDiagram({ name: f.name, text: await EqText.read(f) });
  }
  let dragTimer = null;
  function dragging(on) {
    clearTimeout(dragTimer);
    if (on) { document.body.classList.add("dropping"); dragTimer = setTimeout(() => dragging(false), 1500); }
    else document.body.classList.remove("dropping");
  }
  const hasFiles = e => e.dataTransfer && [...e.dataTransfer.types].includes("Files");
  window.addEventListener("dragover", e => { if (hasFiles(e)) { e.preventDefault(); dragging(true); } });
  window.addEventListener("drop", e => { if (hasFiles(e)) { e.preventDefault(); dropFiles(e.dataTransfer.files); } });
  $("openDb").addEventListener("change", async e => {
    const list = [...e.target.files];
    e.target.value = "";
    if (!list.length) return;
    await loadDbFiles(list);
  });

  async function drawSidebar() {
    let keys = [];
    try { keys = (await Store.keys("files")).filter(k => !/\.plt$/i.test(k)); } catch (e) {}
    const current = active && active.kind === "diagram" ? active.file : null;
    $("sideFiles").innerHTML = keys.length ? keys.map(k =>
      `<li${k === current ? ' class="current"' : ""}><button class="item" data-file="${esc(k)}" title="Open ${esc(k)}">${esc(k)}</button>` +
      `<button class="rm" data-rm="${esc(k)}" title="Remove from this browser" aria-label="Remove ${esc(k)}">×</button></li>`).join("")
      : `<li class="empty-li">None yet. Search a chemical system, or open a .dat file.</li>`;
    // when the storage of the browser cannot be used, the files are in the memory of the page (store.js)
    const why = Store.temporary(), note = $("sideNote");
    note.textContent = why ? "The storage of this browser cannot be used now, so the files are kept only until this page is closed or reloaded. Download the files you want to keep."
      : "Files stay in this browser.";
    note.classList.toggle("warn", !!why);
    note.title = why ? "The browser says: " + why : "";
    if (dbInfo === null) {
      dbInfoLoading = dbInfoLoading || BuiltinDb.startupInfo().catch(() => ({ builtin: null, names: [] }));
      const info = await dbInfoLoading;
      if (dbInfo === null) dbInfo = info;
    }
    // a bundled database by its name, files loaded by the user by their file names
    const names = dbInfo.names, b = dbChoice();
    $("sideDbs").innerHTML = b ? `<li><button class="item side-db" data-db="1" title="${esc(names.join(", "))}">${esc(BuiltinDb.SETS[b].short)}</button></li>`
      : names.length ? names.map(n => `<li><button class="item" data-db="${esc(n)}">${esc(n)}</button></li>`).join("")
      : `<li class="empty-li">No database loaded.</li>`;
  }
  $("sidebar").addEventListener("click", async e => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.file) { await openDiagram({ file: b.dataset.file }); closeDrawer(); }
    else if (b.dataset.db) { await ensure("chem"); closeDrawer(); }
    else if (b.dataset.rm) {
      if (!(await EqDialog.confirm(`Remove ${b.dataset.rm} from this browser? This cannot be undone.`, { ok: "Remove" }))) return;
      try { await Store.remove("files", b.dataset.rm); } catch (err) {}
      drawSidebar();
    }
  });
  $("sideOpen").addEventListener("click", openDatFile);
  $("sideLoadDb").addEventListener("click", () => $("openDb").click());

  function toggleSidebar() {
    if (matchMedia("(max-width: 760px)").matches) { document.body.classList.toggle("sideopen"); return; }
    const hide = !document.body.classList.contains("noside");
    document.body.classList.toggle("noside", hide);
    store.set(SIDE_KEY, hide ? "0" : "1");
  }
  const closeDrawer = () => document.body.classList.remove("sideopen");
  $("sideToggle").addEventListener("click", toggleSidebar);
  if (store.get(SIDE_KEY) === "0") document.body.classList.add("noside");
  // The border of the file list can be dragged; the width is remembered. A
  // double click, or the Home key, takes back the width from the start.
  (function () {
    const KEY = "eqdiagr.sideWidth", MIN = 140, handle = $("sideSplit"), side = $("sidebar");
    const max = () => Math.max(MIN, Math.min(480, Math.round(innerWidth * 0.5)));
    const apply = w => { if (w) document.documentElement.style.setProperty("--side-w", Math.round(Math.min(Math.max(w, MIN), max())) + "px"); else document.documentElement.style.removeProperty("--side-w"); };
    const save = () => store.set(KEY, String(Math.round(side.getBoundingClientRect().width)));
    const reset = () => { try { localStorage.removeItem(KEY); } catch (e) {} apply(null); };
    let drag = null;
    handle.addEventListener("pointerdown", e => {
      if (e.button) return;
      e.preventDefault(); handle.focus();
      try { handle.setPointerCapture(e.pointerId); } catch (x) {}       // (the pointer then also reports over the views, which are frames)
      drag = { x: e.clientX, w: side.getBoundingClientRect().width };
      document.body.classList.add("sidesplitting");
    });
    handle.addEventListener("pointermove", e => { if (drag) apply(drag.w + e.clientX - drag.x); });
    const end = () => { if (!drag) return; drag = null; document.body.classList.remove("sidesplitting"); save(); };
    handle.addEventListener("pointerup", end); handle.addEventListener("pointercancel", end);
    handle.addEventListener("dblclick", reset);
    handle.addEventListener("keydown", e => {
      if (e.key === "Home") { e.preventDefault(); reset(); return; }
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      e.preventDefault(); e.stopPropagation();
      apply(side.getBoundingClientRect().width + (e.key === "ArrowLeft" ? -16 : 16)); save();
    });
    const w = parseFloat(store.get(KEY));
    if (w >= MIN) apply(w);
  })();

  // ---------------------------------------------------------------- normal and advanced mode
  function setAdvanced(on, keep = true) {
    advanced = !!on;
    if (keep) store.set(ADV_KEY, advanced ? "advanced" : "normal");
    document.documentElement.classList.toggle("adv", advanced);
    $("sbMode").textContent = advanced ? "Advanced mode" : "Normal mode";
    for (const t of tabs) { const v = view(t); if (v) v.setAdvanced(advanced); }
    if (!advanced && active && active.kind === "maint") activate(find("chem"));
    drawTabs();
  }

  // ---------------------------------------------------------------- menus
  // an item: {label, cmd} runs a command of the active view; {label, act} runs
  // a function of this window; adv: advanced mode only; check: a check mark
  const MENUS = [
    { label: "File", items: [
      { label: "Open data or plot file…", act: openDatFile, key: "" },
      { label: "New chemical system", act: () => chem("newSystem") },
      { label: "New chemical system (manual input)…", act: () => ensure("hand") },
      { label: "Open an example…", act: showExamples },
      "-",
      { label: "Save data file in this browser", cmd: "saveMy" },
      { label: "Download data file (.dat)", cmd: "dat" },
      { label: "Edit the data file as text…", cmd: "editDat", adv: true },
      { label: "Copy a link to this diagram", act: shareDiagram, can: () => { const v = view(active); return !!(v && v.shareData && v.hasFile && v.hasFile()); } },
      "-",
      { group: "Export the diagram" },
      { label: "SVG image", cmd: "svg" },
      { label: "PNG image", cmd: "png" },
      { label: "PDF document", cmd: "pdf" },
      { label: "EPS (PostScript)", cmd: "eps", adv: true },
      { label: "Plot file (.plt)", cmd: "plt", adv: true },
      { label: "Table of results", cmd: "table" },
      { label: "Copy the diagram as an image", cmd: "copyImg" },
      { label: "Print the diagram…", cmd: "print", key: MOD + "P" },
      "-",
      { label: "Close tab", act: () => closeTab(active), can: () => active && active.closable }
    ] },
    { label: "Run", items: [
      { label: "Plot the diagram", cmd: "make", key: MOD + "Enter" },
      { label: "Stop the calculation", cmd: "stop" },
      "-",
      { label: "Hold the diagram for comparison", cmd: "keep", check: () => { const v = view(active); return !!(v && v.holding && v.holding()); } },
      { label: "Remove the held diagrams", cmd: "unkeep" },
      "-",
      { label: "Search the database", act: () => chem("search"), can: () => { const v = view(find("chem")); return v && v.can("search"); } },
      { label: "Create a diagram of the search result", act: () => chem("toDiagram"), can: () => { const v = view(find("chem")); return v && v.can("toDiagram"); } }
    ] },
    { label: "Database", items: [
      { label: "Load database files…", act: () => $("openDb").click() },
      { group: "Databases that come with the program" },
      { label: `eq-diagr database (${BuiltinDb.SETS.release.temp})`, act: () => chem("useDb", "release"), check: () => dbChoice() === "release" },
      { label: `KTH course database KD1280 (${BuiltinDb.SETS.kth.temp})`, act: () => chem("useDb", "kth"), check: () => dbChoice() === "kth" },
      { label: `Small sample database (${BuiltinDb.SETS.sample.temp})`, act: () => chem("useDb", "sample"), check: () => dbChoice() === "sample" },
      { label: `Wateq4F (${BuiltinDb.SETS.wateq4f.temp})`, act: () => chem("useDb", "wateq4f"), check: () => dbChoice() === "wateq4f", adv: true },
      { label: `MintEQ v4 (${BuiltinDb.SETS.minteq.temp})`, act: () => chem("useDb", "minteq"), check: () => dbChoice() === "minteq", adv: true },
      { label: `Medusa-Hydra (${BuiltinDb.SETS.hydra.temp})`, act: () => chem("useDb", "hydra"), check: () => dbChoice() === "hydra", adv: true },
      { label: `Soltherm (${BuiltinDb.SETS.soltherm.temp})`, act: () => chem("useDb", "soltherm"), check: () => dbChoice() === "soltherm", adv: true },
      "-",
      { group: "Maintenance", adv: true },
      { label: "Statistics and checks", act: () => maint("stats"), adv: true },
      { label: "Data for a single component", act: () => maint("single"), adv: true },
      { label: "Convert a binary database to text", act: () => maint("toText"), adv: true },
      { label: "Merge the databases", act: () => maint("merge"), adv: true },
      { label: "Add data or edit a text database", act: () => maint("addData"), adv: true },
      { label: "Literature references", act: () => maint("refs"), adv: true }
    ] },
    { label: "View", items: [
      { group: "Mode" },
      { label: "Normal mode", check: () => !advanced, act: () => setAdvanced(false) },
      { label: "Advanced mode", check: () => advanced, act: () => setAdvanced(true) },
      "-",
      { label: "Diagram style…", cmd: "plotStyle" },
      { label: "File list", check: () => !document.body.classList.contains("noside") && (!matchMedia("(max-width: 760px)").matches || document.body.classList.contains("sideopen")), act: toggleSidebar },
      "-",
      { group: "Colours" },
      { label: "As the computer (light or dark)", check: () => EqTheme.get() === "system", act: () => EqTheme.set("system") },
      { label: "Light", check: () => EqTheme.get() === "light", act: () => EqTheme.set("light") },
      { label: "Dark", check: () => EqTheme.get() === "dark", act: () => EqTheme.set("dark") },
      { label: "Original (as the desktop programs)", check: () => EqTheme.get() === "original", act: () => EqTheme.set("original") },
      "-",
      { label: "Program messages", cmd: "messages" }
    ] },
    { label: "Help", items: [
      { label: "Help contents", act: () => help() },
      { label: "A tour of the interface (video)", act: () => help("help/Tut_Tour.htm") },
      { label: "Make your first diagram", act: () => help("help/Tut_Make_1st_Diag.htm") },
      { label: "Tutorials", act: () => help("help/Tut_0_Tutorials.htm") },
      { label: "Example diagrams…", act: showExamples },
      { label: "Format of the data files", act: () => help("help/SP_Data_File_Format.htm"), adv: true },
      "-",
      { label: "Report a problem…", act: reportProblem, can: () => !!REPO },
      { label: "About Eq-Diagr", act: () => $("about").showModal() },
      { label: "Pages for testing the programs", act: () => window.open("tools.html", "_blank"), adv: true }
    ] }
  ];

  function itemEnabled(it) {
    if (it.can) return !!it.can();
    if (it.cmd) { const v = view(active); return !!v && v.can(it.cmd) === true; }
    return true;
  }
  function buildMenus() {
    $("menus").innerHTML = MENUS.map((m, i) =>
      `<div><button id="mb${i}" aria-haspopup="menu" aria-expanded="false" aria-controls="menu${i}">${m.label}</button>` +
      `<div class="menu" id="menu${i}" role="menu" aria-labelledby="mb${i}" hidden></div></div>`).join("");
  }
  function fillMenu(i) {
    const items = MENUS[i].items.filter(it => it === "-" || !it.adv || advanced);
    // no separator at the start, at the end or twice in a row
    const clean = items.filter((it, k) => it !== "-" || (k > 0 && k < items.length - 1 && items[k - 1] !== "-"));
    $("menu" + i).innerHTML = clean.map((it, k) => {
      if (it === "-") return "<hr>";
      if (it.group) return `<div class="grp">${it.group}</div>`;
      const checked = it.check ? ` role="menuitemcheckbox" aria-checked="${!!it.check()}"` : ` role="menuitem"`;
      return `<button data-m="${i}" data-k="${MENUS[i].items.indexOf(it)}"${checked}${itemEnabled(it) ? "" : " disabled"}>` +
        `<span>${it.label}</span>${it.key ? `<span class="key">${it.key}</span>` : ""}</button>`;
    }).join("");
  }
  let openMenu = -1;
  function showMenu(i, focusFirst) {
    closeMenus();
    if (i < 0) return;
    fillMenu(i);
    const menu = $("menu" + i);
    menu.hidden = false; menu.style.left = "0"; menu.style.right = "";
    const r = menu.getBoundingClientRect();
    if (r.right > window.innerWidth - 4) { menu.style.left = "auto"; menu.style.right = "0"; }
    $("mb" + i).setAttribute("aria-expanded", "true");
    openMenu = i;
    if (focusFirst) { const b = menu.querySelector("button:not(:disabled)"); if (b) b.focus(); }
  }
  function closeMenus() {
    if (openMenu < 0) return;
    $("menu" + openMenu).hidden = true;
    $("mb" + openMenu).setAttribute("aria-expanded", "false");
    openMenu = -1;
  }
  buildMenus();
  $("menus").addEventListener("click", e => {
    const top = e.target.closest("[aria-haspopup]");
    if (top) { const i = +top.id.slice(2); if (openMenu === i) closeMenus(); else showMenu(i, e.detail === 0); return; }
    const b = e.target.closest(".menu button");
    if (!b || b.disabled) return;
    const it = MENUS[+b.dataset.m].items[+b.dataset.k];
    closeMenus();
    runItem(it);
  });
  $("menus").addEventListener("mouseover", e => {
    const top = e.target.closest("[aria-haspopup]");
    if (top && openMenu >= 0 && +top.id.slice(2) !== openMenu) showMenu(+top.id.slice(2));
  });
  $("menus").addEventListener("keydown", e => {
    if (openMenu < 0) return;
    const menu = $("menu" + openMenu), list = [...menu.querySelectorAll("button:not(:disabled)")];
    const k = list.indexOf(document.activeElement);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const n = list.length; if (!n) return;
      list[(k + (e.key === "ArrowDown" ? 1 : n - 1) + (k < 0 && e.key === "ArrowUp" ? 1 : 0)) % n].focus();
    } else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      showMenu((openMenu + (e.key === "ArrowRight" ? 1 : MENUS.length - 1)) % MENUS.length, true);
    }
  });
  function runItem(it) {
    if (it.act) it.act();
    else if (it.cmd) { const v = view(active); if (v) v.command(it.cmd); }
  }
  document.addEventListener("mousedown", e => {
    if (!e.target.closest(".menus")) closeMenus();
    if (!e.target.closest(".sidebar, .sidetoggle")) closeDrawer();
  });

  // ---------------------------------------------------------------- keyboard
  function key(e) {
    if (e.key === "Escape") {
      if (openMenu >= 0) { const b = $("mb" + openMenu); closeMenus(); b.focus(); }
      closeDrawer();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      const v = view(active);
      if (v && v.can("make")) { e.preventDefault(); v.command("make"); }
    }
    // printing prints the diagram of the active tab (otherwise the browser prints the window)
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "p") {
      const v = view(active);
      if (v && v.can("print")) { e.preventDefault(); v.command("print"); }
    }
  }
  window.addEventListener("keydown", key);

  // ---------------------------------------------------------------- status bar
  function showStatus() {
    const s = $("sbStatus");
    s.textContent = active ? active.status : "";
    s.className = "sb-status " + (active ? active.statusCls : "");
  }

  // ---------------------------------------------------------------- the connection with the views (app-view.js)
  const tabOf = win => tabs.find(t => t.frame.contentWindow === win);
  // ---------------------------------------------------------------- visit counter (hosted app)
  // GoatCounter (goatcounter.com) counts the visits to the hosted app: one page
  // view when the app window starts (not one per tab), with the address of the
  // page, the referring page, the page title and the screen width; no cookies,
  // and nothing of the files or diagrams (the script does not send the part of
  // the address after "#", where a link to a diagram carries its data file).
  // COUNTER is the site code, the first part of CODE.goatcounter.com; empty: no
  // counter. Addresses on this computer are never counted.
  const COUNTER = "eq-diagr";
  const counted = !!COUNTER && location.protocol === "https:" && !/^(localhost|127\.|\[::1\])/.test(location.hostname);
  if (counted) {
    const sc = document.createElement("script");
    sc.async = true; sc.src = "https://gc.zgo.at/count.js";
    sc.dataset.goatcounter = `https://${COUNTER}.goatcounter.com/count`;
    document.head.appendChild(sc);
  }
  $("aboutCounter").hidden = !counted;
  $("aboutVersion").textContent = "Web version " + VERSION + ". ";
  if (REPO) { const a = $("aboutRepo"); a.href = REPO; a.hidden = false; }

  window.EqApp = {
    // a view alone on the screen (the diagram on a phone): no menus, tabs, file list or status bar
    fullView(on) { document.body.classList.toggle("viewfull", !!on); },
    viewStatus(win, text, cls) {
      const t = tabOf(win);
      if (!t) return;
      t.status = text; t.statusCls = cls || "";
      if (t === active) showStatus();
    },
    viewTitle(win, title) {
      const t = tabOf(win);
      if (!t || !title) return;
      t.title = title; t.frame.title = title;
      drawTabs();
    },
    filesChanged() { drawSidebar(); },
    // a script or a style sheet of a page did not come, before the page was there
    viewBroken(win, url) {
      const t = tabOf(win);
      if (t && !t.ok && !t.broken) t.broken = url || true;
    },
    viewDirty(win, d) {
      const t = tabOf(win);
      if (!t || t.dirty === d) return;
      t.dirty = d; drawTabs();
    },
    viewFile(win, name) {
      const t = tabOf(win);
      if (t) { t.file = name; drawSidebar(); }
    },
    databasesChanged(win, files) {
      dbInfo = { builtin: window.BuiltinDb ? BuiltinDb.which(files) : null, names: files.map(f => f.name) };
      for (const t of tabs) {
        if (t.frame.contentWindow === win) continue;
        const v = view(t);
        if (v && v.useDatabases) v.useDatabases(files);
      }
      drawSidebar();
    },
    openDiagram,
    openByHand: () => ensure("hand"),
    openHelp: help,
    dropFiles, dragging, shareUrl,
    key,
    closeMenus() { closeMenus(); closeDrawer(); }
  };

  // leaving the page (closing the browser tab, reloading) with diagrams not saved
  window.addEventListener("beforeunload", e => {
    if (tabs.some(t => t.dirty)) { e.preventDefault(); e.returnValue = ""; }
  });

  // ---------------------------------------------------------------- start
  setAdvanced(advanced, false);
  openTab("chem");
  const want = new URLSearchParams(location.search).get("file");
  if (want) openDiagram({ file: want });
  openShared();
  drawSidebar();
})();
