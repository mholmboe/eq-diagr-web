// Shared by the pages that also run as views (tabs) inside the app window,
// app.html. Loaded before the page's own script.
//  - In the app (page opened with "?embed" in an iframe of app.html) the page
//    gets the class "embedded" on <html>, and the class "adv" in advanced mode.
//    Elements with the class "adv-only" are shown in advanced mode only, as
//    the desktop programs do with their normal/advanced preference.
//  - Opened on its own, the page is shown as before, with all options.
//  - The page registers its commands (EqView.commands: name -> button id or
//    function) for the app's menus, and may set EqView.openText, onShow, ...
(function () {
  const root = document.documentElement;
  let app = null;
  try { if (window.parent !== window && /[?&]embed\b/.test(location.search)) app = window.parent.EqApp || null; } catch (e) {}
  const embedded = !!app;
  if (embedded) root.classList.add("embedded");

  // advanced mode unless normal mode was chosen in this browser (as app.js)
  const KEY = "eqdiagr.mode";
  function storedAdvanced() { try { return localStorage.getItem(KEY) !== "normal"; } catch (e) { return true; } }

  const commands = {};
  function element(c) { return typeof c === "string" ? document.getElementById(c) : null; }
  const EqView = {
    embedded, app, commands,
    get advanced() { return root.classList.contains("adv"); },
    setAdvanced(on) {
      root.classList.toggle("adv", !embedded || !!on);
      document.dispatchEvent(new CustomEvent("eqmode", { detail: { advanced: EqView.advanced } }));
    },
    /** null: no such command here; false: not possible now; true: possible */
    can(name) {
      const c = commands[name];
      if (!c) return null;
      if (typeof c === "function") return true;
      if (typeof c === "object") return c.can ? !!c.can() : true;
      const el = element(c);
      // (not offsetParent: a view in a tab that is not shown has none)
      return !!el && !el.disabled && !el.closest("[hidden], .hidden") &&
        !(el.closest(".adv-only") && !EqView.advanced) && !(embedded && el.closest(".standalone-only"));
    },
    command(name) {
      const c = commands[name];
      if (!c || EqView.can(name) === false) return false;
      if (typeof c === "function") c();
      else if (typeof c === "object") c.run();
      else element(c).click();
      return true;
    },
    setTitle(t) { if (app) app.viewTitle(window, t); },
    /** the view has changes not saved in this browser (shown in its tab; asked about on closing) */
    setDirty(d) { if (app && app.viewDirty) app.viewDirty(window, !!d); },
    /** the name of the view's file in browser storage, after it was saved under a new name */
    setFile(name) { if (app && app.viewFile) app.viewFile(window, name); },
    filesChanged() { if (app) app.filesChanged(); },
    publishDatabases(files) { if (app) app.databasesChanged(window, files); }
  };
  window.EqView = EqView;

  // Touch screens have no hover: a tap on a text that has an explanation (a
  // title) shows it in a bubble, until the next tap or scroll. Controls keep
  // their own action (buttons, lists, fields, links, and labels of fields).
  let tip = null, tipTimer = null;
  const hideTip = () => { if (tip) { tip.remove(); tip = null; } clearTimeout(tipTimer); };
  document.addEventListener("pointerup", e => {
    if (e.pointerType === "mouse") return;
    hideTip();
    const el = e.target.closest ? e.target.closest("[title]") : null;
    if (!el || !el.title.trim() || el.closest("button, select, input, textarea, a, summary, label, dialog[open] .btns")) return;
    tip = document.createElement("div");
    tip.className = "taptip"; tip.setAttribute("role", "tooltip"); tip.textContent = el.title;
    document.body.appendChild(tip);
    const r = tip.getBoundingClientRect(), x = Math.max(8, Math.min(e.clientX - r.width / 2, innerWidth - r.width - 8));
    const above = e.clientY - r.height - 14;
    tip.style.left = x + "px"; tip.style.top = (above > 8 ? above : Math.min(e.clientY + 18, innerHeight - r.height - 8)) + "px";
    tipTimer = setTimeout(hideTip, 7000);
  });
  document.addEventListener("scroll", hideTip, true);
  EqView.setAdvanced(storedAdvanced());

  if (!embedded) return;
  // A script or a style sheet of the page that the server did not send (it answers
  // with an error): the page is then there but does not work, and the app shows
  // its message in the tab, with "Try again" (app.js: a tab that did not load).
  window.addEventListener("error", e => {
    const t = e.target;
    if (!t || t === window || !app.viewBroken) return;
    if (t.tagName === "SCRIPT" && t.src) app.viewBroken(window, t.src);
    else if (t.tagName === "LINK" && /\bstylesheet\b/i.test(t.rel || "") && t.href) app.viewBroken(window, t.href);
  }, true);
  document.addEventListener("DOMContentLoaded", () => {
    // the status line of the view is shown in the app's status bar
    const s = document.getElementById("status");
    if (s) {
      const send = () => app.viewStatus(window, s.textContent, s.className);
      new MutationObserver(send).observe(s, { childList: true, characterData: true, subtree: true, attributes: true });
      send();
    }
  });
  // The border between the two columns of a view (settings | diagram,
  // elements | search, contents | help page) can be dragged, to give a table
  // or the diagram more room. The width is remembered for each kind of view;
  // a double click, or the Home key, takes back the width from the start.
  document.addEventListener("DOMContentLoaded", () => {
    const grid = document.querySelector("div.grid, div.help");
    if (!grid || grid.children.length < 2) return;
    const first = grid.firstElementChild, second = first.nextElementSibling;
    const KEY = "eqdiagr.split." + (location.pathname.split("/").pop() || "view").replace(/\.html$/, "");
    const MIN = 240, REST = 260;                 // the least width of the left column, and what is left for the right one
    const handle = document.createElement("div");
    handle.className = "splitter"; handle.tabIndex = 0;
    handle.setAttribute("role", "separator"); handle.setAttribute("aria-orientation", "vertical");
    handle.setAttribute("aria-label", "Width of the left panel");
    handle.title = "Drag to change the width of the panels; double-click for the width from the start";
    document.body.appendChild(handle);
    function apply(w) {
      if (w) { root.style.setProperty("--split-w", Math.round(w) + "px"); root.classList.add("split-set"); }
      else { root.style.removeProperty("--split-w"); root.classList.remove("split-set"); }
      place();
    }
    // the handle lies on the border, as high as the columns; none while there is one column only
    function place() {
      const a = first.getBoundingClientRect(), b = second.getBoundingClientRect(), g = grid.getBoundingClientRect();
      const two = a.width > 0 && b.width > 0 && b.left >= a.right - 1 && matchMedia("(min-width: 701px)").matches;
      handle.hidden = !two;
      if (!two) return;
      handle.style.left = (a.right + b.left) / 2 + "px"; handle.style.top = g.top + "px"; handle.style.height = g.height + "px";
      handle.setAttribute("aria-valuenow", Math.round(a.width));
    }
    const clamp = w => Math.min(Math.max(w, MIN), Math.max(MIN, grid.getBoundingClientRect().width - REST));
    const save = () => { try { localStorage.setItem(KEY, String(Math.round(first.getBoundingClientRect().width))); } catch (e) {} };
    const reset = () => { try { localStorage.removeItem(KEY); } catch (e) {} apply(null); };
    let drag = null;
    handle.addEventListener("pointerdown", e => {
      if (e.button) return;
      e.preventDefault(); handle.focus();
      try { handle.setPointerCapture(e.pointerId); } catch (x) {}
      drag = { x: e.clientX, w: first.getBoundingClientRect().width };
      root.classList.add("splitting");
    });
    handle.addEventListener("pointermove", e => { if (drag) apply(clamp(drag.w + e.clientX - drag.x)); });
    const end = () => { if (!drag) return; drag = null; root.classList.remove("splitting"); save(); };
    handle.addEventListener("pointerup", end); handle.addEventListener("pointercancel", end);
    handle.addEventListener("dblclick", reset);
    handle.addEventListener("keydown", e => {
      if (e.key === "Home") { e.preventDefault(); reset(); return; }
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      e.preventDefault(); e.stopPropagation();
      apply(clamp(first.getBoundingClientRect().width + (e.key === "ArrowLeft" ? -16 : 16))); save();
    });
    let w = null;
    try { w = parseFloat(localStorage.getItem(KEY)); } catch (e) {}
    apply(w >= MIN ? w : null);
    // (placed in the next frame: a change made inside the observer's own call is reported as an error by WebKit)
    if (window.ResizeObserver) { const ro = new ResizeObserver(() => requestAnimationFrame(place)); ro.observe(grid); ro.observe(first); }
    window.addEventListener("resize", place);
    // (a view in a tab that is not shown has no size: placed when the tab is shown)
    new MutationObserver(place).observe(root, { attributes: true, attributeFilter: ["class"] });
  });
  // the view alone on the screen, without the menus, tabs and status bar of the app
  EqView.setFull = on => { if (app.fullView) app.fullView(!!on); };
  // keyboard shortcuts of the app also work while the focus is in the view
  window.addEventListener("keydown", e => app.key(e));
  window.addEventListener("mousedown", () => app.closeMenus());
  // files dropped on the view are opened by the app
  const hasFiles = e => e.dataTransfer && [...e.dataTransfer.types].includes("Files");
  window.addEventListener("dragover", e => { if (hasFiles(e) && app.dragging) { e.preventDefault(); app.dragging(true); } });
  window.addEventListener("drop", e => { if (hasFiles(e) && app.dropFiles) { e.preventDefault(); app.dropFiles(e.dataTransfer.files); } });
})();
