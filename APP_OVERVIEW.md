# Eq-Diagr web app: overview for an external reviewer

State on 2026-11-28, after review batch 4 and the additions of 2026-11-27 and 28 (colour themes, live mode with sliders, readout on the diagram, links, drag and drop, printing, databases in the CHESS format, manual input of constants; see `REVIEW.md`, the sections from "Overnight pass" on). Paths are relative to the repository root. Screenshots are in `review/` (list in §3). This document describes; it does not evaluate the chemistry.

## 1. Purpose and users

The app is a browser version of **eq-diagr** (Chemical Equilibrium Diagrams, by Ignasi Puigdomènech; upstream https://github.com/ignasi-p/eq-diagr, GPL-3), a Java desktop suite used in teaching and research to draw aqueous chemical equilibrium diagrams: fraction, logarithmic-concentration, solubility, calculated pH/pe and predominance-area (Pourbaix) diagrams. The upstream Java calculation code (DataBase search, HaltaFall, SED, Predom, PlotPDF, PlotPS, ModChemSyst, ModReaction, DataMaintenance) is compiled to JavaScript with TeaVM and runs in a Web Worker. There is no server-side code.

Users: students in a classroom (normal mode, which hides most options) and advanced users (advanced mode, all options of the desktop programs). The app starts in advanced mode unless normal mode was chosen in the browser.

Typical workflow (screenshots `review/01`–`05`):
1. Open `webpoc/web/app.html`. The **Chemical system** tab shows a periodic table; the KTH course database KD1280 is loaded and H⁺ is preselected.
2. Click an element (e.g. Fe), then a component (Fe 2+).
3. Optionally set temperature/pressure (and, in advanced mode, solids, redox and water options).
4. Click **Search reactions**: the engine finds all complexes and solids of the selected components; the result table lists species, log *K*, reference.
5. Untick species to leave out (the search reruns).
6. Click **Create a diagram**: the generated data file (`.dat`) is saved in IndexedDB and opened in a new diagram tab, with a default diagram (log concentrations vs pH).
7. In the diagram tab, change the diagram type, axes and concentrations (pH, pe/Eh, log *P*, total concentrations), optionally exchange components or switch reactions off.
8. Click **Plot the diagram** (Ctrl/⌘+Enter): SED or Predom runs in the worker; the plot file is rendered as SVG next to the settings; the `.dat` is saved again. With **Live** ticked the diagram is made again after every change, and each fixed concentration has a slider.
9. Point at the diagram to read the coordinates (and, for most SED diagrams, the species at that X-value) under it.
10. Export as SVG, PNG, PDF, EPS, `.plt`, `.csv` table or `.dat`; print the diagram; or copy a link that carries the data file.

## 2. Stack

| Layer | What | Version / notes |
|---|---|---|
| UI | Plain HTML, CSS and JavaScript (ES2017+: classes, async/await; IIFE modules, no framework, no bundler, no npm dependencies) | `webpoc/web/*.html`, `*.js`, `*.css` |
| UI components | Hand-written; native `<dialog>`, `<details>`, `<select>`; no component library | see §6 |
| Calculation engine | Java 8 source of eq-diagr (upstream `master` c94b0d8 plus two local patches) compiled to JS with **TeaVM 0.14.1** into one file | `webpoc/web/engine.js` (3.9 MB, committed build output) |
| Engine bridge | Java classes in `webpoc/src/webec/` (`WebEngine.java` entry point, `DatModel`, `SysEdit`, `Json`, `Fmt`, `FloatMath`, AWT/Swing stand-ins) and `webpoc/src-db/` (`DbOps`, `DbMaint`, `DbTools`) | JSON in/out via `globalThis.engineInput` / `engineReport` |
| Worker / client | `webpoc/web/engine-worker.js` (Web Worker), `webpoc/web/engine-client.js` (`EqDiagrEngine`, promise API, serial queue, `stop()` restarts the worker) | |
| Persistence | IndexedDB (`webpoc/web/store.js`, DB `eq-diagr-web`, stores `files`, `databases`, `settings`) and `localStorage` (mode, sidebar, colour theme, diagram style, search options, saved calculation options, the way constants are shown, the manual input form) | browser only |
| Build | `webpoc/build-web.sh` (bash, python3, perl, javac `--release 8`, TeaVM CLI) | needs JDK ≥ 11 (used: OpenJDK 11.0.24) |
| Dev server | `webpoc/serve.py` (Python `http.server` with `Cache-Control: no-cache` and requests for a part of a file, which the movie of the tour needs) on 127.0.0.1:8765 | |
| Tests | Node (used: v25.9); `playwright-core` 1.52.0 for the UI test (`package.json`); Java for reference runs | §8 |

**Run (development):** `python3 webpoc/serve.py 8765`, then open `http://127.0.0.1:8765/app.html`. Any static file server works; the pages need HTTP (not `file://`) for the Worker and `fetch`.

**Run (production):** published on GitHub Pages at https://mholmboe.github.io/eq-diagr-web/ by `.github/workflows/pages.yml`, after the engine and example tests have passed (see `docs/DEVELOPMENT.md`). Any static host serving `webpoc/web/` as is would do (no build step for the UI). The place of the bundled release databases there is still to be agreed with the upstream author (see §9).

**Rebuild the engine:** `webpoc/build-web.sh [path-to-eq-diagr]`. It needs (a) an eq-diagr checkout with the two patches in `patches/` applied (local branch `calc-split`: SED/Predom calculations and the database search separated from their Swing windows), and (b) the TeaVM 0.14.1 jars in `webpoc/teavm-lib/`. Both `eq-diagr/` and `webpoc/teavm-lib/` are git-ignored (`.gitignore`), so the repository alone cannot rebuild `engine.js`. The script also patches upstream sources on copy (`webpoc/patch_*.py`, perl one-liners for `String.format`, `(float)` casts, `java.awt` geometry) and regenerates `tests-data.js`, `sed-examples.js`/`predom-examples.js` and the help (`webpoc/make_help.py`).

Dependencies that matter: TeaVM (Java→JS; its class library lacks `%e/%g` formatting, float casts and AWT, hence the patches), upstream eq-diagr source, browser support for Web Workers, IndexedDB and `<dialog>`.

## 3. Directory tree (depth 3, generated/vendored folders omitted)

```
.
├── README.md                      what the app is, how to run and test it
├── LICENSE                        GPL-3, as the upstream programs
├── APP_OVERVIEW.md                this document
├── docs/DEVELOPMENT.md            where the app comes from, how it was made, how it is built, tested and published
├── .github/workflows/pages.yml    engine and example tests on every push to main, then GitHub Pages; the UI test in Chromium beside them
├── eq-diagr-review.md             running engineering notes: architecture review, test results, decisions (2026-10 → 11)
├── eq-diagr-split-proposal.md     proposal for upstream: separate SED/Predom/DBSearch from Swing (= patches/)
├── patches/                       0001 SED/Predom calc split, 0002 DBSearch window split, 0003 fixed ionic strength, 0004 search at other temperatures, 0005 Predom columns in parts, 0006 SedCalc gives the chemical system to a subclass (git format-patch vs upstream c94b0d8)
├── build-cli.sh, test-cli.sh      earlier phase: build self-contained CLI jars (jars/, git-ignored) and regression-test EC.jar
├── results/, test-runs/, test-split/   (git-ignored) earlier phase: outputs of CLI runs used in eq-diagr-review.md
├── review/                        screenshots for this review (01–24, see list below)
├── REVIEW.md                      review feedback: what was done, deviations, open questions
├── package.json, package-lock.json   devDependency playwright-core; scripts serve, test:engine, test:examples, test:ui, screenshots
├── eq-diagr/                      (git-ignored) upstream checkout, branch calc-split
└── webpoc/                        the web app and its build
    ├── build-web.sh               full engine build (see §2)
    ├── serve.py                   no-cache static dev server, with Range requests
    ├── make_help.py               builds web/help.html + web/help/ from upstream help, overlays help-web/
    ├── make_overview_appendix.py  writes section 10 of this document again from the files it quotes
    ├── make_examples.py, make_testdata.py, make_webclass.py, patch_*.py   build helpers
    ├── adapters/                  SedWeb.java, PredomWeb.java: headless adapters around SedCalc/PredomCalc
    ├── src/webec/                 engine bridge (WebEngine, DedupLog for the SED/Predom log, DatModel, SysEdit, Json, Fmt, FloatMath, awt/swing stand-ins)
    ├── src-db/                    database search + maintenance bridge (DbOps, DbMaint, DbTools, WebSearchResults)
    ├── src-nodb/                  stub DbOps when the upstream has no window-free DBSearch
    ├── help-web/                  40 help pages written/patched for the web app (37 take the place of upstream pages; DB_By_Hand.htm, S_Proton_Condition.htm and Tut_Tour.htm are new) + 1_web.css
    ├── tests/                     test-engine.js, test-examples.js, ui-test.js, node-engine.js; case folders db/ sed/ predom/ plot/ mod/ maint/ sysedit/ haltafall/ chess/ byhand/ chemtext/
    ├── teavm-lib/                 (git-ignored) TeaVM 0.14.1 jars
    └── web/                       everything that is served
        ├── app.html, app.js, app.css     the app window: menus, sidebar, tabs, status bar (main layout)
        ├── app-view.js            shared by the pages: embedded mode, normal/advanced, command registry, link to app.js
        ├── database.html/.js      Chemical system tab (DATABASE): periodic table, search, result, make .dat
        ├── spana.html/.js         diagram tab (SPANA): chemical system edits, diagram settings, run, export
        ├── maintenance.html/.js   Database tools tab (DataMaintenance, AddShowReferences), advanced mode
        ├── help.html, help/       help viewer (generated) and its 243 files (133 pages, their images and style sheets, and search.json for the search field)
        ├── media/                 the movie of the tour (Eq-Diagr-Tour.mp4, 19 MB), its subtitles (.vtt) and the picture shown before it starts (.jpg)
        ├── diagram.js             parsePlt(), withAxes(), pltToSvg() and pltToPdf(): plot file (.plt) → SVG or PDF in the diagram style, with the axes redrawn by the page; download helpers
        ├── chemtext.js            label formatting of the desktop Spana (chemF: charges, sub- and superscripts), ported from Java
        ├── theme.css              theme tokens (colours, spacing, text, fonts) for the light, dark and original themes, and base styles
        ├── theme.js               sets the chosen theme on <html> before the page is drawn (loaded in every page's head)
        ├── dialogs.js             EqDialog.confirm/prompt/choose (in-page <dialog>)
        ├── protcond.js            ProtCond: the proton condition of a system from the table of a logarithmic diagram (the species relative to a zero level, the constants, the two sides along the pH axis, the pH, the reduced condition); no DOM, used by spana.js and by tests/test-protcond.js
        ├── tempcorr.js            TempCorr.shifts: the change of log K of the reactions of a data file from its temperature to another one, from two searches of the eq-diagr database (the temperature correction of the diagram tab)
        ├── byhand.js              ByHand.build/database: manual input of constants (pKa or pKb values of an acid, stepwise or cumulative constants of a metal with a ligand, log K, log Ksp or E° of a single reaction; a species formed in one entry may be a reactant in another, `resolve` puts its reaction in its place) to a data file (.dat) or a text database with its element file; browser and Node
        ├── byhand.html, byhand-ui.js  the "Manual input" tab (kind `hand`): the entries as blocks, the resulting reactions in a table while typing, kept in localStorage `eqdiagr.byhand`; "Create a diagram" checks the file with `datDefaults`, saves it in IndexedDB `files` and opens a diagram tab
        ├── store.js               IndexedDB key-value store
        ├── chess-tdb.js           ChessTdb.convert/convertFiles: a database in the CHESS format (.tdb) to a text database and element file (reactions in components only, e- for O2(aq), names, analytic log K(T)); used by the loaders of database.js and maintenance.js, and in Node by the tests
        ├── textfile.js            EqText.read/decode: a text file of the user as UTF-8, or as windows-1252 when its bytes are not UTF-8 (older data files, files saved from a Windows text editor); isDataFile() tells a data file with the ending .txt from a text database
        ├── builtin-db.js          bundled database sets and startup choice; readElementsText() reads the components of text databases in the page, so the periodic table appears before the engine has loaded
        ├── engine.js              TeaVM output (generated, committed)
        ├── engine-worker.js, engine-client.js   worker and its promise client
        ├── properties.js          Java .properties reader/writer (references files)
        ├── data/                  kth/, release/ (+other_databases/), sample/, examples/ (17 .dat); README.md
        ├── index.html             opens the app (app.html); tools.html lists the standalone pages
        └── sed.html, predom.html, ec-tests.html (+ *-examples.js, tests-data.js)   standalone test pages
```

Screenshots (`review/`, Playwright + local Chrome, fresh profile, 1360×860 unless stated): `01-chemical-system-start`, `02-menu-file-open` (open dropdown), `03-chemical-system-search-result`, `04-validation-error-temperature` (validation error), `05-diagram-result` (result view), `06-validation-error-concentrations` (second validation message), `07-diagram-advanced-mode`, `08-database-tools`, `09-help`, `10-examples-dialog`, `11-about-dialog`, `12-diagram-pourbaix-example`, `13-phone-chemical-system` (390×844). They are taken by the UI test: `npm run screenshots` (Chromium, with the dev server started by the test). Added 2026-11-27: `14-theme-original`, `15-theme-dark`, `16-live-mode`, `17-edit-data-file` (the text editor of advanced mode with a read error), `18-plot-file` (a plot file opened on its own), `19-reaction-details`, `20-help-search`, `21-kept-diagrams`, `22-white-on-black`, `23-individual-steps`, `24-phone-full-screen`.

## 4. Architecture

There is no backend. "Frontend ↔ backend" here means **page (main thread) ↔ Web Worker running the TeaVM-compiled Java**. Each tab is a separate page in an `<iframe>` of `app.html`; each page creates its own `EqDiagrEngine`, i.e. its own worker and in-memory file system.

```mermaid
flowchart LR
  subgraph Window["app.html + app.js (main thread)"]
    M["Menu bar: MENUS item cmd 'make'"] --> R["runItem()"]
    ST["Status bar"]
    SB["Sidebar: Data files"]
  end
  subgraph Tab["iframe: spana.html + spana.js + app-view.js"]
    C["EqView.command('make')"] --> F["make()"]
    F --> AF["applyForm(): engine.datSet"]
    F --> AS["autoSave(): Store.put"]
    F --> RUN["engine.run('sed' or 'predom')"]
    RUN --> P["showPlot(): pltToSvg() into #plot"]
  end
  subgraph Worker["Web Worker: engine-worker.js + engine.js (TeaVM)"]
    W["onmessage"] --> J["WebEngine.main / dispatch"]
    J --> CALC["SedCalc or PredomCalc + HaltaFall"]
    CALC --> FS[("in-memory FS: /work/*.plt, *.csv")]
  end
  IDB[("IndexedDB eq-diagr-web")]
  R -->|"view(active).command"| C
  AF -->|"postMessage datSet"| W
  RUN -->|"postMessage write, run, read"| W
  W -->|"answer: ok, log, info, files"| RUN
  AS --> IDB
  P -->|"#status observed: EqApp.viewStatus"| ST
  AS -->|"EqView.filesChanged"| SB
```

End-to-end: **Run > Plot the diagram** (or Ctrl/⌘+Enter):
1. `webpoc/web/app.js` `MENUS` item `{label: "Plot the diagram", cmd: "make"}`; click → `runItem(it)` → `view(active).command("make")` (the active tab's `window.EqView`). Enabled state comes from `EqView.can("make")` (`app-view.js`: button exists, not disabled/hidden/advanced-hidden).
2. `app-view.js` `command()` resolves `commands.make = "make"` to the button `#make` in `spana.html` and clicks it.
3. `webpoc/web/spana.js` `make()`: `checkConcs()` (warnings only) → `applyForm()` writes the form into the data file via `engine.datSet(dat, ["diagram.plotType=3", "concs[0].hur=5", …])` (Java `DatModel.set`, upstream reader/writer) → `autoSave()` puts the `.dat` in IndexedDB → `engine.run("sed", ["-d=/work/X.dat", "-tbl", …args()], {files, outputs})`.
4. `webpoc/web/engine-client.js` `run()`: `write` op (files into the worker FS) → `run` op → `read` op for the outputs. Each op is `postMessage({id, op, args})`, queued serially.
5. `webpoc/web/engine-worker.js` sets `self.engineInput`, defines `self.confirm` (see §8), calls `main([])` of TeaVM's `webec.WebEngine`; `dispatch("run")` runs the upstream program with its command-line args; `System.out/err` are captured as `log`; answer `{ok, log, info:{points, failed}, files}` via `engineReport(json)`.
6. Back in `spana.js`: `last = {plt, csv}`; export buttons enabled; `status("ok", "SED: 51 equilibrium calculations in 54 ms; …saved…")`; `showPlot()` → `pltToSvg(plt, plotStyle())` (`diagram.js`) → `#plot.innerHTML`.
7. `app-view.js` observes `#status` and forwards it to `EqApp.viewStatus` → status bar in `app.html`; `setDirty(false)` → `EqApp.viewDirty` removes the ● on the tab; `EqView.filesChanged()` → sidebar redraw.

The database search follows the same path with `engine.search(opts)` → op `search` → `DbOps.search` (upstream `DBSearch` + `LibDB`).

## 5. Menu system

Menus are **hard-coded** in one array, `MENUS` in `webpoc/web/app.js` (verbatim in Appendix A). Item kinds: `{label, cmd}` runs a command registered by the active tab (`EqView.commands` in each page); `{label, act}` runs a function of the app window; `adv: true` = advanced mode only; `check` = check-mark state; `can` = enabled predicate; `"-"` separator; `{group}` heading. Menu items themselves take **no inputs**: they trigger page actions, open dialogs or file pickers; the inputs live in the tab forms (below). Keyboard: arrows within/between menus, Esc closes, Ctrl/⌘+Enter = make, Ctrl/⌘+P = print the diagram. Files dropped on the window (app.js `dropFiles`; the views forward their drops through app-view.js) open as with File > Open data or plot file (`.dat`, `.plt`, and a `.txt` that is a data file) or Database > Load database files (the database extensions).

| Menu > item | Mode | Handler (file: function) | Engine op / effect |
|---|---|---|---|
| File > Open data or plot file… | both | app.js `openDatFile` → `<input type=file accept=.dat,.txt,.plt>` (a `.plt` goes to spana.js `loadPlot`: the drawing alone, class `plotonly`) → `openDiagram({name,text})` → spana.js `loadText` | `datDefaults`, `datRead` |
| File > New chemical system | both | `chem("newSystem")` → database.js `newSystem` | none (clears selection to H⁺, result) |
| File > New chemical system (manual input)… | both | app.js `ensure("hand")` → tab "Manual input" (byhand.html, byhand-ui.js; also the link `#byHand` on the Chemical system tab, through `EqApp.openByHand`) → byhand.js `ByHand.build` while typing; `#create` → `Store.put("files")` → `openDiagram({file})`; `#toDb` (advanced) → `ByHand.database` → `EqApp.dropFiles` (the .txt and .elt go to database.js `loadUser`) | `datDefaults` on Create |
| File > Open an example… | both | app.js `showExamples` → dialog `#examples` → `fetch(data/examples/*.dat)` → `openDiagram` | `datDefaults`, `datRead` |
| File > Save data file in this browser | both, needs file | spana.js `saveMy` → `EqDialog.prompt` (name, default `<file>.dat`, `.dat` appended) | `datSet`; `Store.put("files")` |
| File > Download data file (.dat) | both; diagram tab with a file, or Chemical system tab with a search result | spana.js `#dlDat`; database.js command `dat` → `downloadDat` (the button `#download` is shown in advanced mode only) | `datSet`; browser download |
| File > Edit the data file as text… | advanced, diagram tab with a file | spana.js `#editDat2` ("Edit .dat file…" in the Chemical system section) → `openEdit`, `applyEdit` | `datSet` for the text shown; `datDefaults` and `datRead` on Apply (the text is replaced only if both succeed); not saved until Make or Save |
| File > Copy the diagram as an image (also `Copy` above the diagram) | diagram tab with a diagram | spana.js `copyImage` → `pngBlob` | PNG of the size in the diagram style (`pngSize`), written with `navigator.clipboard.write` of the focused window |
| File > Copy a link to this diagram | diagram tab with a file | app.js `shareDiagram` → spana.js `EqView.shareData` → `shareUrl` (deflate-raw via `CompressionStream`, base64url, in the URL fragment `#dat=<name>&z=<data>`; `&t=` uncompressed where the browser has no `CompressionStream`; then `&o=<JSON, base64url>` with the options of the calculation in effect that differ from those of the programs, spana.js `linkOptions`; and `?db=<id>` before the `#` when a bundled database is in use); clipboard, or a dialog with the link when the clipboard is refused. Opening: app.js `openShared` on start and on `hashchange` → `openDiagram` → spana.js `applyLinkOptions` (only known options, numbers, choices of the lists and ticks are taken; they are used also in normal mode, `linked`, and named in `#linkNote` with a button back to the options of the browser) → Make | `datSet`; nothing leaves the browser (the fragment is not sent to the server) |
| File > SVG / PNG / PDF / Table (also the menu of the `Export` button above the diagram, `#exportBtn`, `#expMenu`: Copy as an image, SVG, PNG, PDF, in advanced mode PostScript and the plot file, then the table of results and the data file) | both, needs diagram | spana.js `#dlSvg` (pltToSvg), `png()` (canvas 1600 px), `#dlPdf` (`pltToPdf`, drawn in the page; labels in the standard PDF fonts Helvetica, Times or Courier, not embedded), `#dlCsv` | none (the PDF is written in JavaScript) |
| File > EPS / Plot file (.plt) | advanced | `convert("plotps")`, `#dlPlt` | `run plotps`: EPS always has the plotter lettering of the plot file, whatever the diagram style (black and white when the style is) |
| File > Print the diagram… (Ctrl/⌘+P) | diagram tab with a diagram | spana.js command `print` → `window.print()` of the view's frame; `@media print` in spana.html leaves the diagram alone | — |
| Help > Report a problem… | when `REPO` is set in app.js | app.js `reportProblem`: a question (`EqDialog.choose`), then the issue form of the repository on GitHub in a new browser tab (`.github/ISSUE_TEMPLATE/problem.yml`), with the query parameters `version` (`VERSION` in app.js, also in the About box) and `browser` (the user agent) | none; nothing of the user's files is sent |
| File > Close tab | closable tab | app.js `closeTab` (asks Save/Don't save/Cancel if dirty) | — |
| Run > Plot the diagram (Ctrl/⌘+Enter) | diagram tab | spana.js `make` | `datSet`, `run sed|predom` |
| Run > Stop the calculation | while busy | `engine.stop()` (terminates and restarts worker) | — |
| Run > Hold the diagram for comparison (also the toggle `Hold` above the diagram, `#keepBtn`, `aria-pressed`) | diagram tab with a diagram | spana.js `setHold` → `holdShown` → `overlays` (up to 6: plot file and a snapshot of the settings; a seventh replaces the oldest) → diagram.js `withOverlays`. While Hold is on, `make()` holds the diagram shown before each run that is not a live run; "Hold this one too" in the row under the diagram adds the diagram shown | none; the held plot files are drawn again with every diagram |
| Run > Remove the held diagrams | diagram tab with Hold on or held diagrams | spana.js `setHold(false)` | none |
| Run > Search the database | chem tab has components | `chem("search")` → database.js `search` | `search` (repeated if a question is accepted) |
| Run > Create a diagram of the search result | after search | `chem("toDiagram")` → database.js `#toDiagram` | `Store.put`, opens tab |
| Database > Load database files… | both | `<input type=file multiple accept=.db,.elb,.txt,.skv,.csv,.elt,.elm,.tdb>` → app.js `loadDbFiles` → database.js `loadUser` (a CHESS file is converted by chess-tdb.js; when databases of the user's own are in use, `EqDialog.choose` asks "Add … to them, or use them instead?") → `load` | `write` (persist), `elements` |
| Database > KTH / eq-diagr / Small sample | both | `chem("useDb", id)` → `useBuiltin` (builtin-db.js `fetch`, `choose`) | `write`, `elements` |
| Database > Wateq4F / MintEQ v4 / Medusa-Hydra / Soltherm | advanced | same | same |
| Database > Statistics and checks / Data for a single component / Convert binary to text / Merge / Add data / Literature references | advanced | `maint(cmd)` opens the Database tools tab and the section | `dbStats`, `dbSingle*`, `dbToText`, `dbMerge`, `add*` |
| Database tools tab: Save session… / Open session… (buttons, no menu item) | advanced | maintenance.js `#sessSave` (all database files of the list as one file, `databases.eqsession`), `#sessOpen` (the files of a session take the place of those in the list) | `write` |
| View > Normal mode, Advanced mode | both | `setAdvanced(false)`, `setAdvanced(true)` (`localStorage eqdiagr.mode`, written on a choice only; advanced without one) | — |
| View > Diagram style… | diagram tab | spana.js `openStyle` → dialog `#styleDlg` (labels, curve colours, texts above the diagram, width, axes, PNG size, PDF and PostScript page; `localStorage eqdiagr.plotStyle`, shared by all tabs) | — |
| View > File list | both | `toggleSidebar` (`localStorage eqdiagr.sidebar`) | — |
| View > Colours: As the computer / Light / Dark / Original | both | `EqTheme.set(name)` (theme.js; `localStorage eqdiagr.theme`; sets `data-theme` on `<html>` of the window and of every view) | — |
| View > Program messages | tab | page `messages` command (opens `<details id=logDetails>`) | — |
| Help > Help contents / A tour of the interface (video) / Make your first diagram / Tutorials / Example diagrams… | both | `help(path)` → help.html `EqView.openTopic` | — |
| Help > Format of the data files, Pages for testing | advanced | help / `window.open("tools.html")` | — |
| Help > About Eq-Diagr | both | `#about.showModal()` | — |

**Form inputs** (where the menu actions take their parameters). On the diagram tab, errors (the checks SED and Predom make) disable Make and warnings do not; the Java programs validate again and report in "Program messages".

Chemical system tab (`webpoc/web/database.html`, handler `database.js search`):

| Input | Type | Default | Validation / notes |
|---|---|---|---|
| Database `#builtin` | select | `kth` (builtin-db.js `DEFAULT`) | advanced sets hidden in normal mode |
| Components | periodic-table buttons → chips | `["H+"]` | Search disabled if none; an element with one component is selected by the click on the element; elements with a selected component are marked (`picked`) |
| Temperature `#t` | number, step any | 25 | `checkTP()`: numeric; with pSat 0 ≤ T < 373.946 °C, else status error (screenshot 04) |
| Pressure `#p` (advanced) | select pSat, 250…5000 bar | pSat | — |
| Solids `#solids` (adv) | select 0–3 | 0 (all) | normal mode forces 0; the search options (T, P, solids, redox) are kept in `localStorage eqdiagr.searchOptions` |
| Redox N/S/P (adv) | checkboxes | checked | normal mode forces true |
| H₂O as component `#h2o` (adv) | checkbox | off | hidden if database has no H2O |
| Species found | checkboxes | ticked | unticking reruns search with `exclude[]`; the result is cleared (`clearResult()`) when components, options or the database change, or a search fails or is cancelled |
| Create a diagram | button | name `<components>.dat` | if name exists: `EqDialog.prompt` with a free name |

Diagram tab (`webpoc/web/spana.html`, handlers `spana.js` `make`, `applyForm`, `args`):

| Input | Type | Default | Validation / notes |
|---|---|---|---|
| Type `#ptype` | select | from file, or `datDefaults` (log conc.) | only types the system allows (`possibleTypes`) |
| X/Y/Main/Fractions/Reference component | selects | from file | X≠Y for Predom; warnings in `#concWarn` |
| Y min/max | number | per type (`Y_DEFAULT`; Eh: −1…1 V) | error unless Y min < Y max |
| Show Eh instead of pe | checkbox | from file | converts displayed values with `fEh(T)` |
| Title (adv) | text | from file | — |
| Diagram name `#diagName` (adv) | text | empty → the name of the data file | the name of the exported files (SVG, PNG, PDF, table) |
| Reaction tick boxes (`data-off`, `data-on`) | checkbox per reaction | ticked | ModReaction writes the reaction with a "*", after the others in the file; the table keeps the row in its place (`kOrder` in spana.js, the order of the rows when the file was opened), struck through, with an empty line for its slider in live mode |
| Delete the unticked reactions… `#delOff` (Chemical system section, shown when a reaction is switched off) | button | — | removes the reactions that are switched off from the data file, after a question |
| Concentration rows | select (total conc., total varied, log total varied, pH/pe/Eh/log P/log activity [varied]) + 1–2 numbers | from file | `checkConcs()` errors (disable Make): axis component not varied, missing or equal values, varied outside the axes (Predom), water as total conc., \|T\| > 100, log T > 2; warnings: varied outside the X-axis (SED), pH outside −2…14 (screenshot 06). A new type starts from its default (`typeDefault()`, after upstream `DefaultPlotAndConcs`); the same quantity switched between fixed and varied keeps its value (`changeType()`, limits at round numbers) |
| Live `#live` (beside Make) | checkbox | off in every new diagram tab; not remembered | `updateStale()` → `scheduleLive()` → `make(true)`: one run at a time, wait = half the time of the last run (40–1000 ms), no run while `checkConcs()` has errors; the `.dat` is saved 2 s after the last live run (`saveWhenIdle`); ticking it opens the Chemical system section `#sysPanel`, and unticking it puts the section back as it was before (`setLive`) |
| Sliders (live mode) | `input type=range`, one under each fixed value | from the value | `sliderSpec()`: pH/pe/Eh/log P/log activity linear between `rangeLimits`; total conc. log scale −9…1 (2 significant digits); total conc. ≤ 0 or of H⁺/e⁻ linear ±max(0.1, 2\|v\|) |
| Steps (adv) | number min 4, max 300/1000 | empty → 50 | min/max not enforced in JS |
| Temperature (adv) | number | empty → file T | — |
| Temperature correction `#tcorr` (adv; also set by a link) | checkbox | off, not remembered | spana.js `correctedDat` → tempcorr.js `TempCorr.shifts` (the eq-diagr database, fetched and written to `/tdb` of the tab's engine; two searches, at the temperature of the file and of the Options) → `datSet` of the shifted log K for the run only. `drawTcorr`: the marked line `#tcorrNote` above the settings (how many reactions, which not and why, the table of the constants used) and the badge `#tcorrBadge` in the bar of Plot the diagram. A failure stops the run. |
| Proton condition `#protPanel` (systems with H⁺ and without e⁻) | `#protOn`, per component "Added as" and "Zero level" lists, known additions (kind, name, concentration), `#protCut` in % | off; for the file of the tab, not saved and not in a link | spana.js "proton condition": `make` keeps `ProtCond.system(model, form.concs)` in `last.pcSys` when the diagram is logarithmic concentrations with pH varied on the X-axis; `showPlot` → `protNow` → `ProtCond.evaluate` on the csv table of the run (`last.pc`); `currentStyle` passes its lines as `style.extras` (diagram.js `withExtras`: on screen, SVG, PNG, PDF; not EPS or .plt); `drawProtResult` writes `#protRes` under the diagram. `#protSetup` sets up the diagram and plots it. A change of the panel draws again without a new calculation. |
| Range of the activity model (no control of its own) | follows `#ionic`, `#model` (default: simplified HKF), `#temp` | — | spana.js "the range of the activity models": `ACT_LIMIT` (Davies 0.1, simplified HKF 0.2 mol/kg; SIT: 25 °C). `checkConcs` adds a warning to `#concWarn` for a fixed ionic strength above the limit and for SIT at another temperature. `make` keeps `actSettings()` of the run and writes `last.act` with `actNote`: for a calculated ionic strength, the stretches of the X-axis where the column "I (molal)" of SED's table is above the limit, and the highest value; without the table (Predom, or the table switched off) a general sentence. `drawActNote` shows it in `#actNote` under the diagram. |
| Ionic strength | number | empty → 0 | −1 = calculated (tooltip only) |
| Activity model, tolerances, units, notation (adv) | selects | default | — |
| Text height, fraction threshold (adv) | number 0.3–10, 0.001–0.1 | empty | bounds not enforced in JS |
| aqueous only, neutral pH (adv, Predom); allow reversed axes (adv) | checkboxes | off | — |
| Diagram style (Style… above the plot, both modes) | 15 selects and further fields. Labels: font (sans, serif, mono, plotter lines), text size 80–150 %. Curves: colours (eq-diagr, colour-blind safe, black and white, white on black, my own colours with one colour field for each of the pens 1 to 11), lines. Texts above the diagram: three check boxes (concentrations, temperature, ionic strength). Width 75–150 %. Axes: tick marks (inside, outside, crossing), minor ticks (none, 2, 5 per step), grid (none, at the numbers, at all ticks), frame (as the programs, axes, box), axis lines. PNG: long side 800–4800 pixels. PDF and PostScript: page (the diagram alone, A4, Letter), orientation, size 50–200 %, left and bottom margins in cm, PostScript file (EPS or a PS page), a header line with name and date | sans, 100 %, eq-diagr, normal; 100 %; inside, none, none, as the programs, normal; the diagram alone, EPS | axis options disabled with plotter lines |
| Tick step, X-axis and Y-axis (adv) | number, units of the axis | empty → the program's ticks | redraws only; kept per data file in IndexedDB `settings` (`ticks:<file>`), not in the `.dat`; ignored in normal mode and above 200 ticks |
| Write the table of results `#tblOn`; table ext/separator/comment chars (adv, SED) | checkbox; select/text | on; csv , `"` `"` | unticked: no table is written and the table button is disabled |
| Debugging (adv) | checkbox + select 0–6 | off, 1 | — |
| Save as defaults / Program defaults `#saveDef`, `#resetDef` (adv) | buttons | — | the calculation options (steps, ionic strength, activity model, tolerances, units, notation, text height, threshold, the check boxes, table and debugging) are kept in `localStorage eqdiagr.calcDefaults` for the diagram tabs opened later; the temperature, the title, the diagram name and the tick steps are not among them |

Manual input tab (`webpoc/web/byhand.html`, handlers `byhand-ui.js`, conversions `byhand.js build`):

| Input | Type | Default | Validation / notes |
|---|---|---|---|
| + Acid or base | block: name of the fully deprotonated form, p*K*a or p*K*b, the values | — | the values are sorted; H*n*B is formed with the sum of the *n* largest p*K*a |
| + Metal ion with a ligand | block: metal, ligand, stepwise or cumulative, the log *K* values | — | stepwise values are added up; OH⁻ as ligand becomes H2O − H⁺ with p*K*w |
| + Solid, redox or other reaction | block: product, reactants with coefficients, kind of constant (log *K*, log *K*sp, *E*° of the reduction in V), the value | — | log *K*sp changes sign; *E*° needs e⁻ among the reactants and becomes log *K* = *n*·*E*°·*F*/(*RT* ln 10); a species formed in one entry may be a reactant in another |
| Water `#water`, p*K*w `#pKw`, temperature `#t` (adv) | checkbox, text, text | on, 14.00, 25 | water off: no H⁺ and OH⁻ are added; a temperature other than 25 °C disables "Use as a database…" |
| Names in the table | text | made by the program | a changed name is kept for that species |
| Create a diagram `#create` | button | name from the components | errors of `build` (listed in `#problems`, the entry at fault marked) disable it; warnings (charges that do not add up) do not; if the name exists: `EqDialog.prompt` with a free name |
| Download .dat `#download`; Use as a database… `#toDb` (adv); Start again `#clear` | buttons | — | `#toDb` writes a text database with its element file and hands them to the Chemical system tab, which asks whether to add them or use them instead |

## 6. UI and design

**Layout regions** (`webpoc/web/app.html`, styles `app.css`): menu bar (38 px; brand, menus; the mode is chosen in the View menu), left sidebar 210 px (Data files from IndexedDB, Databases, note; its border `#sideSplit` can be dragged, 140 to 480 px, app.js), work area with a tab strip and stacked `<iframe>` views, status bar (status text of the active tab, mode). Inside a tab, pages use a two-column grid (`.grid`: settings 300 to 380 px, 42 % of the tab | diagram/results) that stacks below 701 px. The border between the two columns can be dragged (`.splitter`, made by app-view.js for every view with two columns, also the help: at least 240 px for the left column and 260 px for the right one; `--split-w` and the class `split-set` on `<html>`); a double click or Home takes back the width from the start. In the diagram tab the tables of components and reactions (`.scroll`) have `resize: vertical`, and the diagram can be zoomed on the screen (`zoom`, `applyZoom`, `zoomBy` in spana.js: the viewBox of the SVG, 100 to 3200 %, with the buttons − 100 % +, Ctrl/⌘ + wheel at the pointer, a drag to pan, a double click for the whole; the stroke widths are divided by the magnification and each label is scaled down about its own point, so that lines and labels keep their size on the screen, and the readout gains decimals). Below 761 px the sidebar becomes a drawer (☰); below 521 px the mode switch is hidden (View menu remains). In live mode below 861 px the diagram tab is split: the diagram stays in the upper part (at most 52 % of the height) and the settings scroll under it. The diagram itself is always black on white (`.paper`), in every theme, and the help pages stay light.

**Styling approach:** plain CSS with custom properties. Tokens are defined once in `webpoc/web/theme.css` `:root` (Appendix B): colours `--fg --muted --line --bg --panel --accent --fail --ok --warn` (four themes: without `data-theme` the page follows `prefers-color-scheme`; `data-theme="light"`, `"dark"` and `"original"` fix one. The original theme has the greys `#ececec`/`#e0e0e0`, navy `#000099` titles and accent, purple `#990099` warnings, square gradient buttons, Tahoma, and the periodic table on the yellow `#ffff99` panel of the desktop DataBase; `--on-accent` is the text colour on accent backgrounds), spacing `--space-1..6` (2, 4, 6, 8, 12, 16 px), text `--text-xs/-sm/-md/-base/-lg/-xl` (11, 12, 13, 14, 15, 22 px), and `--font-sans` (system UI stack) and `--font-mono` (`ui-monospace, Menlo, Consolas`). `theme.css`, `app.css` and every page `<style>` block (`database.html`, `spana.html`, `maintenance.html`, `index.html`, `ec-tests.html`, and `help.html` via `make_help.py`) use the tokens; borders, widths and sizes above 16 px stay in px, as do inline `style` attributes. Fields use the sans font; textareas and fields with the class `formula` or `code` use the monospaced one. Mode visibility: classes `adv-only` and `standalone-only` (`theme.css`) toggled by `html.adv` / `html.embedded` from `app-view.js`. The diagram itself is drawn on a white "paper" (`.paper`) with the upstream plot palette (`diagram.js` `PALETTE`); labels are SVG text in the font of the diagram style, formatted by `chemtext.js` (or the plot file's line strokes in the "plotter" style); `PLOT_PALETTES` and `PLOT_FONTS` in `diagram.js` define the curve colours and fonts. Help pages use upstream `help/1_.css` plus `help-web/1_web.css`.

**Drawing:** `diagram.js` `plotModel(plt, style)` is the one model behind the SVG (`pltToSvg`) and the PDF (`pltToPdf`): the parsed plot file, the axes of the style (`withAxes`), the held diagrams and their legend (`withOverlays`), and the width (`withWidth`). The style object (localStorage `eqdiagr.plotStyle`, defaults `PLOT_STYLE_DEFAULT`) also holds the pen colours (`palette: "custom"`, `colors`), `xScale`, `pngSize` and the page of PDF and PostScript files (`pdfPage`, `pdfLandscape`, `pdfScale`, `pdfLeft`, `pdfBottom`, `pdfHeader`, `psKind`).

The model also filters the texts above the diagram (`withHeading`: `headConc`, `headTemp`, `headIonic`) and, in live mode (`style.steady`, `style.frameMemo`), keeps the frame of the drawing from changing between diagrams (`steadyFrame`). The button bar (`#makebar`: Plot the diagram, Live, Stop) is the first element of the settings column and sticky at its top.

**Phone layout:** below 521 px the periodic table (`.ptable`) is replaced by a wrapped grid of the elements that the database has (46 px cells, H and e⁻ first; CSS only, `database.html`). With a coarse pointer the fields have 16 px text, so that iOS does not zoom the page on focus, and a tap on a text with a `title` shows the title in a bubble (`.taptip`, `app-view.js`). "Full screen" (`#fullBtn`, shown on small or touch screens) puts the diagram alone on the screen: class `plotfull` in the tab and `EqApp.fullView` → `body.viewfull` in the app window, which hides the menu bar, tabs, file list and status bar. Not tested on a real phone: the checks run in desktop browsers at 390 × 844 with touch emulation.

**Control sizes:** fields, lists and buttons are `--ctl-h` high (32 px); those in tables and toolbars `--ctl-h-sm` (28 px, 26 px for the small table buttons); the main action of a form (`Search`, `Create a diagram`, `Plot the diagram`) has the class `cta` (38 px, 15 px semibold). With a coarse pointer (`@media (pointer: coarse)`) the heights are 36, 32 and 44 px. Other buttons are 14 px medium weight; only `.primary` and `.cta` are semibold. A global `[hidden] { display: none !important }` keeps the `hidden` attribute effective on elements with a display class such as `.row`.

**Reusable pieces** (no component framework): `EqDialog` (`dialogs.js`: confirm, prompt, choose), `Store` (`store.js`), `EqDiagrEngine` (`engine-client.js`), `EqView` (`app-view.js`: command registry, mode, status/dirty/file bridge), `BuiltinDb` (`builtin-db.js`), `pltToSvg` and `download` (`diagram.js`), `JavaProperties` (`properties.js`); CSS patterns `.chip/.chips`, `.check`, `.row`, `.primary`, `details.panel/.tool`, `.menu`, `.tab`.

## 7. State and data

| State | Where | Lifetime |
|---|---|---|
| Open tabs, active tab, dirty flags, cached database set | `app.js` closure (`tabs`, `active`, `dbFiles`) | page session |
| Selected components, search result, exclusions | `database.js` closure | page session (lost on reload) |
| Current data file text (`dat`), parsed model, form, last plot | `spana.js` closure per tab | until tab closed |
| Engine files (databases, `/work/*.dat/.plt/.csv`) | TeaVM in-memory FS inside each worker; databases re-written after `stop()` (`persistent` map) | worker lifetime |
| User data files (`.dat`) | IndexedDB `eq-diagr-web` / `files` (key = file name, value = text) | until removed or site data cleared |
| User's own database files | IndexedDB `databases/current` (array of `{name, buffer}`) if "remember" ticked | same |
| Chosen bundled database | IndexedDB `databases/builtin` (id) | same |
| Mode, sidebar, widths of the panels | `localStorage` `eqdiagr.mode` ("normal" or "advanced"), `eqdiagr.sidebar`, `eqdiagr.sideWidth`, `eqdiagr.split.<page>` (spana, database, maintenance, byhand, help) | same |
| Colour theme, search options, diagram style | `localStorage` `eqdiagr.theme` (system, light, dark, original), `eqdiagr.searchOptions`, `eqdiagr.plotStyle` | same |
| Saved calculation options, constants shown as cumulative or stepwise, the entries of the manual input form | `localStorage` `eqdiagr.calcDefaults`, `eqdiagr.kMode`, `eqdiagr.byhand` | same |
| A shared diagram | the URL fragment of a copied link (`#dat=<name>&z=<deflate, base64url>&o=<options>`); the options of a link hold for the tab and are not stored | as long as the link is kept; removed from the address bar when opened |
| Bundled databases, examples, help | static files under `webpoc/web/data/`, `help/` fetched on demand | — |

File I/O: user files enter through `<input type=file>`, by a drop on the window, or in the fragment of a link (`.dat`, database files) and leave as downloads (`Blob` + `<a download>`), as a link on the clipboard, or to the printer. No uploads, no accounts, no server sessions; nothing of the files is sent anywhere. The hosted app counts its visits with GoatCounter (`COUNTER` in `app.js`): when the app starts, the address of the page, the page the visitor came from, the title and the width of the screen are sent, without cookies; the counter is off on local addresses, and the About box says so where it is on. The data file is the single source of truth for a diagram: every form change is written into it through the upstream writer (`datSet`), and it is saved on each Make, two seconds after the last run of the live mode, on File > Save, and on closing a dirty tab with "Save".

## 8. Error handling, logging, tests

**Errors.** Every engine answer has `ok`, `log` (all `System.out/err` of the Java programs) and on failure `error` (`WebEngine.main` catches `Throwable`). A worker that fails answers all pending calls with `{ok:false, engineFailed:true}` and is replaced by a new one, with the persistent files (the databases); one that never starts answers every later call at once with the reason. An operation is not started when its input file could not be written, and `datSet` refuses a value outside its range or that is no finite number, naming the assignment (`engine-client.js`, `DatModel.java`). Pages show a one-line status (`#status`, mirrored to the app status bar, green/red) and the full log in a "Program messages"/"Search messages" `<details>`. SED/Predom report failed points (`info.failed`). Storage calls are wrapped in `try/catch`; failures show in the status line. Questions from the Java code (`WebEngine.confirm`, e.g. "two components of the same element") cannot block a worker: `engine-worker.js` answers "no" to the first new question and returns it as `result.ask`; `database.js search` asks the user with `EqDialog.confirm` and reruns with `accepted[]`. Native `confirm()/prompt()` are not used (they are suppressed in some embedded browsers). There is no persistent log; the only telemetry is the visit counter of the hosted app (§7).

**Tests:**
- `node webpoc/tests/test-engine.js` — 259 tests, ~30 s, through the real worker code in a Node `vm` (`webpoc/tests/node-engine.js`). Groups: EC 3 (vs upstream reference outputs), HaltaFall 22 (vs PHREEQC `.pqo` and Fortran EC, cases from upstream haltaFall repo), SED 17 and Predom 6 (plot files identical to desktop jars; for the two cases with a fixed ionic strength the jars are built with `patches/0003`, and two tests compare the activity coefficients and the shift of the curves with the Davies equation; the SIT case is run with the coefficient file of the release, and two tests cover the model without the file and with a fixed ionic strength), Database 27 (search results identical to desktop DataBase; components of text databases read in the page = engine), Plot 9 (PlotPDF/PlotPS), Modify 7 (ModChemSyst/ModReaction), Model 4, Maint 16 (DataMaintenance/AddShowReferences), SysEdit 80 (data-file edits), Setup 14 (progress of SED and Predom, a Predom diagram shared among three engines against the reference plot files and the messages of one engine, with the SIT file, with a wrong number of steps, and the files of `-cols` and `-colsIn`, defaults, values that `datSet` refuses and values it takes, exclusion, the details of a reaction, question handling, text = binary database), Chess 6 (the conversion of `webpoc/tests/chess/small.tdb` against its reference files, what is left out, the search in the result at 25 and 60 °C, and a reactant in no element file named by the search), ByHand 21 (pKa, pKb, stepwise and cumulative constants and a log Ksp written with OH- give the accumulated log K; the data file against `webpoc/tests/byhand/system.dat`; what is wrong is told; the engine reads the file; the same reactions as a text database are found by the search; E° becomes log K and a product of one entry is a reactant in another; the redox system read by the engine and searched; and the 14 tests of `webpoc/tests/byhand/tests.js`: the names made by the program, names and charges as eq-diagr reads them, number formats, the options for water, pKw, temperature and own names, a chain of two steps against the same file written from the components, every error message, the charge warning, the element file, and six runs of SED on files of the form compared with the chemistry: equal concentrations at pH = pKa and at log [L] = −log Kn, the solubility product, Eh = E° for one, two and five electrons, a solid entered from the reduced ion), Style 4 (`chemtext.js` gives the desktop chemF result for all 178 labels of the example plot files and extra cases, `webpoc/tests/chemtext/`; labels as text and palettes in the SVG; axes with the program's ticks, a given tick step, grid and box; a valid PDF), TempCorr 11 (`web/tempcorr.js`, `webpoc/tests/tempcorr/`: the shifts against the van't Hoff equation with a constant heat capacity, for one system and for the whole eq-diagr database; against a search at the temperature; a KTH file; redox, solids and a gas; exchanged components against ModChemSyst; reactions and components the database does not have), Client 12 (`engine-client.js` with a stand-in for the worker, `webpoc/tests/client/`: no program is run when its input file could not be written or an old result not removed, Stop during a write, a worker that fails is replaced with the persistent files, a worker that never starts answers at once; `runShared`: every column goes to one engine once and the results are put together in order, Stop ends all engines, an engine that fails leaves the diagram to one engine).
- `node webpoc/tests/test-protcond.js` — 42 tests, ~9 s, of `web/protcond.js` with the same engine: for six systems (several acid-base pairs; open to CO2(g); an alkalinity; calcite with water as a component, with and without activity coefficients; an equivalence point; a gas listed as a reaction product) SED makes the table of the logarithmic diagram, and the pH of the condition is compared with that of EC for the same solution (`-tol=1e-9`), within 0.003; the written and the reduced conditions, the constants of another zero level, the known additions, a pH outside the axis, a reduced condition of constants alone, zero-level species that cannot be used, and systems without a condition.
- `node webpoc/tests/test-examples.js` — the 17 bundled examples; each plot made in the browser engine (after a read/write round trip and after rebuilding settings from scratch) must equal the plot made by the desktop `jars/SED.jar` / `Predom.jar` (needs Java and the git-ignored `jars/`; without them the plots kept in `webpoc/tests/examples-ref/` are the reference, as in the workflow). 17/17 pass.
- `./test-cli.sh` — desktop `jars/EC.jar` vs upstream references (earlier phase).
- `webpoc/web/ec-tests.html` — EC tests in the browser.
- `npm run test:ui` (`webpoc/tests/ui-test.js`) — 54 steps of the main flow with assertions in Chromium, WebKit 18.4 and Firefox 137, each with empty storage: start state, menus, search and primary button, the details of a reaction, temperature validation, search to diagram, stale plot, blocking errors and type defaults, advanced mode, database statistics, a session file and a database file added to those in use, help, its search and the movie of the tour, examples and About, Pourbaix example, diagram style and PDF download, axis grid and a per-diagram tick step, no label cut off (17 examples × 3 fonts at 150 %, and once with ticks outside, minor ticks, grid and box), the readout and cross-hair on the diagram, the zoom of the diagram (buttons, wheel, drag, double click, finer readout), held diagrams (the Hold toggle, broken lines, legend, PDF), live mode with a slider and the idle save, a log K slider with its mark and reset, the constants shown as stepwise pKa or pKb with a step changed alone, the sliders of the ionic strength and the temperature, and the saves that leave a changed log K out, the tables of held diagrams in the .csv file, the text editor of the data file (read error, discard question, apply), the clipboard copy with the PNG size and a plot file opened on its own, save question on close, a CHESS database (.tdb) converted on loading and searched, manual input of a chemical system (pKa values, stepwise constants, a solubility product, a wrong value, a changed name, the diagram plotted), manual input with redox (E° of Fe 3+/Fe 2+, Fe(OH)2(s) entered from Fe 2+, the predominance diagram against Eh and pH), the rest of the manual input form (pKb, pKw, water off, temperature, a warning, the download, the question on an existing file, the text database handed to the Chemical system tab, Start again, the page on its own), a KTH sulfate search, a dropped data file with the species readout and the print layout, a link to a diagram, a link with the options of the calculation and the database (opened in normal mode, dropped, and with values that must be refused), the temperature correction of log K (off, on, the note and the constants used, a link, off again), the SIT model (refused in the form with a fixed ionic strength, its coefficients read with a calculated one), deleting unticked reactions with the diagram name, the table switch and the saved defaults, the style options (own colours, white on black, width, the PDF and PostScript page), a data file of the user's own (in the Windows encoding, with the ending .txt, dropped, one that is no data file, and opened on the diagram page on its own), the range of the activity models (the warning for a fixed ionic strength, the note with the stretches of the axis for a calculated one, the Davies limit, the SIT model at 60 °C, a predominance diagram), the proton condition (its diagram set up, the species added, another zero level with its helpline, a known addition, the reduced condition, the SVG and PDF files), the colour themes, the dragged borders of the panels and the file list, phone layout (file drawer, elements as large buttons, an explanation on tap, the diagram in full screen and in landscape). 44/44 pass in all three. `npm run screenshots` runs it in Chromium and saves `review/`. Not covered: merging, the add-data editor, the references tool, and the question on an existing file name of the Chemical system tab (the same question is tested for the manual input form).

## 9. Known issues, tech debt, uncertainties

Build and distribution
- The engine cannot be rebuilt from this repository alone: `eq-diagr/` (upstream + local `calc-split` patches) and `webpoc/teavm-lib/` are git-ignored; `engine.js` (3.9 MB) is committed build output. The patches are in `patches/` but the upstream base and TeaVM jars must be fetched by hand.
- The `calc-split` changes are not upstream; they are a proposal (`eq-diagr-split-proposal.md`).
- Bundled data (`webpoc/web/data/release`, `examples`) are copied from a desktop installation (release 0.4.0, GPL-3); they are public on GitHub Pages since 2026-11-27, and their place there is still to be agreed with the upstream author.
- Each tab loads its own worker and parses the 3.9 MB engine; memory use with many tabs is untested.

Validation and UX
- Diagram tab: `min/max` of the option fields (steps, text height, fraction threshold) are not enforced; out-of-range values go to SED, which reports them in the log.
- Ionic strength "−1 = calculated" is explained only in a tooltip.
- The calculation options of the diagram tab are remembered only through "Save as defaults" (advanced mode; `eqdiagr.calcDefaults`), which leaves out the temperature, the title, the diagram name and the tick steps. The search options are remembered without a button.
- The add-data editor accepts only `.txt` databases, so the KTH `.skv` database cannot be extended in the browser.
- The KTH database KD1280 has no log K for H2SO4; the search leaves such species out with a note (the desktop DataBase stops instead).
- Water is a component only with the advanced option "include H2O as a component" (asked first; the diagram tab warns when no ionic strength is given).
- PDF export uses the 14 standard PDF fonts without embedding them (small files, same widths everywhere; a viewer may substitute a similar font). EPS (advanced) still comes from PlotPS with the plotter lettering and does not follow the diagram style.
- The axes of a diagram drawn with a font are redrawn by the page from the axis data of the plot file (frame, ticks, numbers; the titles are moved with the numbers); the plotter style, EPS and `.plt` keep the program's axes. Tick steps are not part of the data file, so they do not travel with a downloaded `.dat`.
- Missing relative to the desktop (compared menu by menu with the Java sources on 2026-11-27; the full list and what was added since is in `REVIEW.md`): bitmap formats other than PNG, copying as EMF or WMF, separate colours and line width for printing, the index of keywords of the help, and two diagrams in separate windows (kept diagrams compare them in one drawing instead).
- The species listed at the pointer are interpolated linearly between the points of the SED table (51 by default), so they are approximate where a curve bends sharply; the line is left out when the table is not in the units of the axes (e.g. concentrations drawn in mM, Eh axes) or has a changed format. Predom diagrams give coordinates only (the plot file has the borders, not the predominant species of a point).
- The reactions table shows the constants either as the accumulated log K of the data file or as stepwise pKa or pKb (`#kMode`: `cum`, `step`, `stepb`; localStorage `eqdiagr.kMode`). pKb is pKw − pKa of the step, with pKw from the reaction of OH⁻ in the data file (`pKw` in `spana.js`). A step is defined for soluble species that differ only in their number of H⁺ from one other species, a component or water (`chains`, `stepOf` in `spana.js`); it is the pKa of that step. Editing a step writes the accumulated log K of the species and of all species further out in its chain (`kAssign`), so the other steps keep their values. Species with the same stoichiometry (isomers) and species without such a neighbour keep the accumulated value.
- A log K changed with a slider or in its field is left out of the automatic saves (when a diagram is plotted, and in live mode): `putStored(name, auto)` writes the file with the values it was opened with, the tab stays dirty, and File > Save (or "Save" on closing the tab) writes the changed values, which then become the values of the file. A log K changed in the text editor counts as part of the file. The original values are remembered only while the tab is open. The kept diagrams are not saved; their tables are added to the downloaded `.csv`, their data files are not exported.
- A kept diagram is redrawn from its plot file in the axes of the present diagram; one with other quantities on the axes is only named in the legend. The legend texts are generated from the differences in concentrations, log K, switched-off reactions, ionic strength, temperature, steps and activity model; other differences give "the same settings".
- Live mode saves the data file after two idle seconds, so playing with a slider overwrites the stored file as Make does. There is one calculation at a time; a system that takes seconds per diagram follows the slider with that delay.
- A link to a diagram is as long as the compressed data file (260 to 1,400 characters for the 17 bundled examples, several thousand for large systems), which some mail and chat programs truncate. `CompressionStream` is needed for the short form (Chrome 80, Firefox 113, Safari 16.4); older browsers write an uncompressed link and cannot open a compressed one.
- The original theme imitates the colours of the Java programs, read from their sources; it has not been compared side by side with the desktop windows on Windows.
- The help pages and the diagram stay light in the dark theme.
- Autosave on Make is skipped when a file opened from disk or an example has the same name as a stored file (the status line then just omits "saved"); the tab stays marked dirty.
- Mode switch is hidden below 521 px width (View menu only).

Code structure
- Standalone pages (`database.html`, `spana.html`, `maintenance.html`, `byhand.html`, `sed.html`, `predom.html`) still work outside the app; this keeps duplicate paths (e.g. the "Database tools" convert block in `database.html` is hidden in the app but duplicates the Database tools tab).
- Page modules are single large closures (`spana.js` about 1,500 lines, `maintenance.js` 520, `app.js` 570) with DOM ids as the contract between HTML, JS and `app-view.js` command names; no types, no lint config.
- The question mechanism reruns the whole search once per accepted question.
- No TODO/FIXME markers in the web code (`grep` over `webpoc/web/*.js|html`, excluding `engine.js`).

Tests and documentation
- The UI test covers the main flow only (see §8); it needs `npm install` and `npm run install-browsers` (WebKit and Firefox, ~200 MB).
- Browser coverage: the UI test passes in Chromium, WebKit 18.4 (Safari's engine) and Firefox 137; older Safari versions are untested (`<dialog>` needs Safari ≥ 15.4).
- Help: 40 pages written or patched for the web app (`webpoc/help-web/`); the remaining 93 are upstream pages on chemistry and file formats, a few of which still refer to the desktop programs (the installation folder, Spana's ini file, command-line arguments); some images are desktop screenshots. Browsers may show cached old help pages after an update (dev server sends `no-cache`; a production host would need the same).

Unsure
- Performance on low-end classroom laptops/Chromebooks (typical SED run 50–100 ms, Predom 2,601 points ~50 ms on the development Mac).
- Whether all upstream edge cases of `DBSearch` questions are covered (only the "two redox components" and "error in file" questions exist in `DBSearch.java`).
- Accessibility beyond keyboard navigation of menus and native controls has not been audited (no screen-reader testing).

## 10. Appendix (verbatim)

Written by `webpoc/make_overview_appendix.py` from the files as they are; run it again after a change to them.

### A. Menu configuration: `webpoc/web/app.js`, lines 460–543

```js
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
```

### B. Theme file: `webpoc/web/theme.css` (complete)

```css
/* The theme of all pages: colours, type and spacing tokens, and the base styles.
   Colours: --fg text, --muted secondary text, --line borders, --bg page, --panel
   panels and fields, --accent links and primary buttons, --fail/--ok/--warn status.
   Spacing: --space-1..6 = 2, 4, 6, 8, 12, 16 px. Text: --text-xs 11, -sm 12, -md 13,
   -base 14, -lg 15, -xl 22 px. Fonts: --font-sans for text and fields, --font-mono
   for formulas, file names and code (class "formula" or "code" on a field).
   Controls: fields, lists and buttons are --ctl-h high (32 px), those in tables
   and toolbars --ctl-h-sm (28 px); the one main action of a form has the class
   "cta" (38 px). With a finger as the pointer all are 4 px higher. */
:root {
  --fg: #1d1d1f; --muted: #6e6e73; --line: #d2d2d7; --bg: #ffffff; --panel: #f5f5f7; --accent: #0a62c9; --fail: #c62828; --ok: #1a7f37; --warn: #9a6700; --on-accent: #ffffff;
  --space-1: 2px; --space-2: 4px; --space-3: 6px; --space-4: 8px; --space-5: 12px; --space-6: 16px;
  --text-xs: 11px; --text-sm: 12px; --text-md: 13px; --text-base: 14px; --text-lg: 15px; --text-xl: 22px;
  --font-sans: -apple-system, "Segoe UI", Helvetica, Arial, sans-serif;
  --font-mono: ui-monospace, Menlo, Consolas, monospace;
  --ctl-h: 32px; --ctl-h-sm: 28px;
  color-scheme: light dark;
}
/* The themes (theme.js sets data-theme on <html>; without it the page follows
   the computer). Dark: */
@media (prefers-color-scheme: dark) {
  :root:not([data-theme]) { --fg: #f5f5f7; --muted: #a1a1a6; --line: #3a3a3c; --bg: #1c1c1e; --panel: #2c2c2e; --accent: #4da3ff; --fail: #ff6b6b; --ok: #3fb950; --warn: #e3b341; --on-accent: #06213f; }
}
:root[data-theme="dark"] { --fg: #f5f5f7; --muted: #a1a1a6; --line: #3a3a3c; --bg: #1c1c1e; --panel: #2c2c2e; --accent: #4da3ff; --fail: #ff6b6b; --ok: #3fb950; --warn: #e3b341; --on-accent: #06213f; color-scheme: dark; }
:root[data-theme="light"] { color-scheme: light; }
/* Original: the greys, the navy titles and the square controls of the desktop
   programs (Spana and DataBase, Java Swing); the periodic table of DataBase is
   on a yellow panel (database.html). */
:root[data-theme="original"] {
  --fg: #000000; --muted: #4a4a4a; --line: #a6a6a6; --bg: #ececec; --panel: #e0e0e0; --accent: #000099; --fail: #cc0000; --ok: #006600; --warn: #990099;
  --font-sans: Tahoma, "Segoe UI", Verdana, "DejaVu Sans", Arial, sans-serif;
  color-scheme: light;
}
:root[data-theme="original"] :is(button, select, input, textarea, details, pre, dialog, .menu, .paper, .chip) { border-radius: 2px !important; }
:root[data-theme="original"] :is(select, textarea, input:not([type=checkbox], [type=radio], [type=range], [type=file])) { background: #ffffff !important; }
:root[data-theme="original"] button:not(.primary, [aria-pressed="true"], [role^="menuitem"], [aria-haspopup], .sidetoggle, .item, .t, .x, .rm, .picked, .none) { background: linear-gradient(#fbfbfb, #dedede); border-color: #8c8c8c; }
:root[data-theme="original"] :is(h1, h2, h3, summary, .side-h) { color: #000099; }
* { box-sizing: border-box; }
/* the hidden attribute wins over the display of a class (for example .row) */
[hidden] { display: none !important; }
body { font: var(--text-lg)/1.45 var(--font-sans); color: var(--fg); background: var(--bg); margin: 0; padding: 24px var(--space-6); }
main { max-width: 1180px; margin: 0 auto; }
h1 { font-size: var(--text-xl); margin: 0 0 var(--space-2); }
p.lede { color: var(--muted); margin: 0 0 var(--space-5); max-width: 860px; }
nav { margin: 0 0 20px; font-size: var(--text-base); }
nav a { color: var(--accent); margin-right: var(--space-6); }
nav a[aria-current] { color: var(--fg); font-weight: 600; text-decoration: none; }
.grid { display: grid; grid-template-columns: minmax(0, 380px) minmax(0, 1fr); gap: 24px; align-items: start; }
@media (max-width: 700px) { .grid { grid-template-columns: minmax(0, 1fr); } }
label { display: block; font-size: var(--text-md); font-weight: 600; color: var(--muted); margin: var(--space-5) 0 var(--space-2); }
select, input[type=text], input[type=number], textarea { width: 100%; font: var(--text-base) var(--font-sans); color: var(--fg); background: var(--panel); border: 1px solid var(--line); border-radius: 6px; padding: var(--space-4) var(--space-4); }
select:not([multiple]), input[type=text], input[type=number] { height: var(--ctl-h); padding-top: 0; padding-bottom: 0; }
/* A field is not wider than its contents need, however wide its panel is: a
   number has room for a value such as -1.2345e-10, a list is as wide as its
   longest choice (and short lists are equally wide), a text has room for a
   name or a title. In a narrow place they are as wide as the place. */
input[type=number] { max-width: 10em; }
input[type=text] { max-width: 24em; }
select:not([multiple]) { width: auto; min-width: min(100%, 12em); max-width: 100%; }
textarea { font-size: var(--text-md); }
/* formulas, file names and code keep the monospaced font */
textarea, input.formula, input.code { font-family: var(--font-mono) !important; }
textarea { min-height: 260px; resize: vertical; white-space: pre; }
.row { display: flex; gap: var(--space-5); align-items: center; flex-wrap: wrap; margin-top: var(--space-6); }
button { font: inherit; font-size: var(--text-base); font-weight: 500; border: 1px solid var(--line); background: var(--panel); color: var(--fg); border-radius: 6px; padding: 5px var(--space-5); cursor: pointer; }
button.primary { background: var(--accent); border-color: var(--accent); color: var(--on-accent); font-weight: 600; }
/* the main action of a form (Search reactions, Plot the diagram) */
button.cta { font-size: var(--text-lg); font-weight: 600; padding: var(--space-4) 18px; }
@media (pointer: coarse) {
  :root { --ctl-h: 36px; --ctl-h-sm: 32px; }
  button { padding-top: 7px; padding-bottom: 7px; }
  button.cta { padding-top: 10px; padding-bottom: 10px; }
}
button:disabled { opacity: 0.5; cursor: default; }
/* a disabled primary button looks like any disabled button, not like a faded call to action */
button.primary:disabled { background: var(--panel); border-color: var(--line); color: var(--muted); opacity: 1; }
.check { display: flex; gap: var(--space-3); align-items: center; font-size: var(--text-base); color: var(--fg); margin: 0; font-weight: 400; }
.check[hidden] { display: none; }
.hint { font-size: var(--text-sm); color: var(--muted); margin-top: var(--space-2); }
#status { min-height: 22px; margin: 0 0 var(--space-5); }
#status.ok { color: var(--ok); } #status.fail { color: var(--fail); }
.paper { background: #fff; border: 1px solid var(--line); border-radius: 8px; padding: var(--space-4); }
.paper svg { display: block; width: 100%; height: auto; }
.empty { color: #6e6e73; padding: 80px var(--space-6); text-align: center; font-size: var(--text-base); }
details { margin-top: var(--space-6); }
summary { cursor: pointer; font-weight: 600; font-size: var(--text-base); }
pre:empty { display: none; }
pre { font: var(--text-sm)/1.35 var(--font-mono); overflow: auto; border: 1px solid var(--line); border-radius: 6px; padding: var(--space-5); max-height: 340px; margin: var(--space-4) 0 0; }
code { font: var(--text-md) var(--font-mono); }

/* ---- normal and advanced mode (app-view.js) */
html:not(.adv) .adv-only { display: none !important; }
html.embedded .standalone-only { display: none !important; }

/* ---- the page as a view (tab) in the app window, app.html */
html.embedded body { padding: 0; background: var(--bg); }
html.embedded main { max-width: none; margin: 0; }
html.embedded main > h1, html.embedded p.lede, html.embedded nav { display: none; }
html.embedded .grid { gap: 0; }
html.embedded .grid > section { padding: var(--space-5) var(--space-6) var(--space-6); min-width: 0; }
html.embedded details.panel, html.embedded details.tool {
  border: 0; border-bottom: 1px solid var(--line); border-radius: 0; padding: var(--space-4) 0 var(--space-5); margin: 0; }
html.embedded details.panel > summary, html.embedded details.tool > summary { font-size: var(--text-base); }
/* side by side from 701 px (a 1024 px window with the file list open) */
@media (min-width: 701px) {
  html.embedded, html.embedded body { height: 100%; overflow: hidden; }
  html.embedded main, html.embedded .grid { height: 100%; }
  html.embedded .grid { align-items: stretch; grid-template-columns: minmax(0, clamp(300px, 42%, 380px)) minmax(0, 1fr); }
  html.embedded .grid > section { overflow: auto; }
  html.embedded .grid > section:first-child { border-right: 1px solid var(--line); background: var(--panel); }
  html.embedded .grid > section:first-child select, html.embedded .grid > section:first-child input,
  html.embedded .grid > section:first-child textarea { background: var(--bg); }
}
/* the border between the two columns of a view can be dragged (app-view.js) */
.splitter { position: fixed; z-index: 4; width: 9px; margin-left: -4.5px; cursor: col-resize; touch-action: none; }
.splitter[hidden] { display: none; }
.splitter::after { content: ""; position: absolute; top: 0; bottom: 0; left: 3.5px; width: 2px; background: transparent; transition: background .12s; }
.splitter:hover::after, .splitter:focus-visible::after, html.splitting .splitter::after { background: var(--accent); }
.splitter:focus-visible { outline: none; }
html.splitting, html.splitting * { cursor: col-resize !important; user-select: none !important; -webkit-user-select: none !important; }
@media (min-width: 701px) {
  html.embedded.split-set div.grid, html.embedded.split-set div.help {
    grid-template-columns: minmax(0, min(var(--split-w), calc(100% - 260px))) minmax(0, 1fr); }
}
@media print { .splitter { display: none; } }
@media (max-width: 700px) {
  html.embedded .grid > section:first-child { border-bottom: 1px solid var(--line); }
}

/* ---- a touch screen has no hover: the explanation of a text (its title) is
   shown in a bubble when the text is tapped (app-view.js) */
.taptip { position: fixed; z-index: 60; max-width: min(300px, calc(100vw - 24px)); padding: var(--space-4) var(--space-5); border-radius: 8px;
  background: var(--fg); color: var(--bg); font: var(--text-md)/1.4 var(--font-sans); white-space: pre-wrap; box-shadow: 0 6px 18px rgba(0, 0, 0, .25); pointer-events: none; }
/* controls shown on small or touch screens only */
.touch-only { display: none !important; }
@media (max-width: 700px), (pointer: coarse) { .touch-only { display: inline-block !important; } }
/* iOS Safari zooms the page when a field with text smaller than 16 px gets the focus */
@media (pointer: coarse) {
  select, input[type=text], input[type=number], textarea { font-size: 16px !important; }
}

/* ---- questions in the page (dialogs.js) */
dialog.eqdlg { max-width: min(480px, calc(100vw - 32px)); border: 1px solid var(--line); border-radius: 10px; color: var(--fg); background: var(--bg); padding: var(--space-6) 18px; }
dialog.eqdlg::backdrop { background: rgba(0, 0, 0, .3); }
dialog.eqdlg .msg { margin: 0 0 var(--space-5); white-space: pre-wrap; font-size: var(--text-base); }
dialog.eqdlg input[hidden] { display: none; }
dialog.eqdlg .btns { display: flex; flex-direction: row-reverse; gap: var(--space-4); margin-top: var(--space-6); }
```

### C. Main layout component: `webpoc/web/app.html` (complete)

```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Eq-Diagr</title>
<link rel="icon" href="help/images/thco35_s.gif">
<script src="theme.js"></script>
<link rel="stylesheet" href="theme.css">
<link rel="stylesheet" href="app.css">
</head>
<body class="app">
<header class="menubar">
  <button class="sidetoggle" id="sideToggle" title="Show or hide the file list" aria-label="Show or hide the file list" aria-controls="sidebar">☰</button>
  <span class="brand">Eq-Diagr</span>
  <nav class="menus" id="menus" role="menubar" aria-label="Menu"></nav>
  <span class="spacer"></span>
</header>
<div class="appbody">
  <aside id="sidebar" class="sidebar" aria-label="Files">
    <div class="side-h"><span>Data files</span><button id="sideOpen" title="Open a data file (.dat) or a plot file (.plt) from this computer">Open…</button></div>
    <ul id="sideFiles" class="sidelist"></ul>
    <div class="side-h"><span>Databases</span><button id="sideLoadDb" title="Load database files from this computer">Load…</button></div>
    <ul id="sideDbs" class="sidelist"></ul>
    <p class="side-note" id="sideNote">Files stay in this browser.</p>
  </aside>
  <div class="sidesplit" id="sideSplit" role="separator" aria-orientation="vertical" aria-label="Width of the file list" tabindex="0" title="Drag to change the width of the file list; double-click for the width from the start"></div>
  <div class="work">
    <div class="tabs" id="tabs" role="tablist" aria-label="Open views"></div>
    <div class="views" id="views">
      <div class="loadfail" id="loadFail" role="alert" hidden>
        <h2>This tab did not load</h2>
        <p>The server did not send this part of the program, or the connection was lost. This usually passes in a short while.</p>
        <p>Your data files and databases are not affected.</p>
        <p><button class="primary" id="loadFailRetry">Try again</button></p>
        <p class="why" id="loadFailWhy"></p>
      </div>
    </div>
  </div>
</div>
<footer class="statusbar">
  <span id="sbStatus" class="sb-status"></span>
  <span id="sbMode" class="sb-mode"></span>
</footer>
<div class="dropzone" aria-hidden="true">Drop data files (.dat), plot files (.plt) or database files to open them</div>
<input id="openDat" type="file" accept=".dat,.txt,.plt" hidden>
<input id="openDb" type="file" multiple accept=".db,.elb,.txt,.skv,.csv,.elt,.elm,.tdb" hidden>
<dialog id="examples" class="about examples">
  <h2>Example diagrams</h2>
  <p>The example files of the desktop programs. Open one, look at the chemical system and the settings, and click "Plot the diagram". The Help tutorials explain them.</p>
  <ul id="exList" class="exlist"></ul>
  <form method="dialog"><button>Cancel</button></form>
</dialog>
<dialog id="about" class="about">
  <h2>Eq-Diagr</h2>
  <p>Chemical equilibrium diagrams with the programs of Ignasi Puigdomènech (DataBase, Spana, SED, Predom, HaltaFall and their tools), compiled from Java to JavaScript and run in this browser. The calculations are the same as in the desktop programs (a fixed ionic strength is applied, which the desktop release 0.4.0 does not do), and your files and databases stay on this computer.</p>
  <p>Normal mode shows the options needed for most diagrams. Advanced mode adds the calculation options, the table and debugging output, merging chemical systems, and the database maintenance tools, as the advanced preference of the desktop programs does.</p>
  <p><span id="aboutVersion"></span><a id="aboutRepo" hidden target="_blank" rel="noopener">Source code and problem reports on GitHub</a></p>
  <p id="aboutCounter" hidden>Visits to this site are counted with GoatCounter (goatcounter.com): when the app starts, the address of the page, the page you came from and the width of the screen are reported, without cookies. Your files, databases and diagrams are not sent.</p>
  <form method="dialog"><button class="primary">Close</button></form>
</dialog>
<script src="store.js"></script>
<script src="builtin-db.js"></script>
<script src="dialogs.js"></script>
<script src="textfile.js"></script>
<script src="app.js"></script>
</body>
</html>
```

### D. Representative form and its handler

The two sections of the Chemical system tab (database and periodic table; components, options, search and result), `webpoc/web/database.html`, lines 80–143:

```html
    <section>
      <label>Database</label>
      <div class="row" style="margin-top:0">
        <select id="builtin" style="width:auto; flex:0 1 32em; min-width:0" title="The databases that come with the program"></select>
        <button id="pickFiles" class="adv-only">Load your own files…</button>
        <input id="files" type="file" multiple accept=".db,.elb,.txt,.skv,.csv,.elt,.elm,.tdb" hidden>
      </div>
      <p id="dbstatus">Loading the database…</p>
      <div class="row adv-only" style="margin-top:4px">
        <label class="check"><input id="remember" type="checkbox" checked> remember your own database files in this browser</label>
      </div>

      <label>Elements <span class="note">(choose an element, then a component)</span></label>
      <div id="ptable" class="ptable"></div>
      <label id="availLabel">Available components</label>
      <div id="avail" class="chips"></div>
      <p class="note" id="handNote" style="margin-top: var(--space-6)">Constants of your own (p<i>K</i><sub>a</sub> values, stability constants, solubility products, standard potentials)? <a href="byhand.html" id="byHand">Enter a chemical system manually</a></p>
    </section>
    <section>
      <label>Selected components <span class="note">(click to remove)</span></label>
      <div id="chosen" class="chips"></div>

      <fieldset>
        <legend>Options</legend>
        <div class="opts">
          <div><label for="t">Temperature (°C)</label><input id="t" type="number" value="25" step="any"></div>
          <div class="adv-only"><label for="p">Pressure (bar)</label>
            <select id="p" title="pSat: the saturation pressure of water (at least 1 bar)"><option value="pSat" title="the saturation pressure of water, at least 1 bar">pSat</option><option>250</option><option>500</option><option>750</option><option>1000</option><option>2000</option><option>3000</option><option>4000</option><option>5000</option></select></div>
        </div>
        <div class="adv-only">
        <label for="solids">Solids</label>
        <select id="solids">
          <option value="0">include all solids</option>
          <option value="1">exclude (cr) solids</option>
          <option value="2">exclude (c) solids</option>
          <option value="3">exclude (cr) and (c) solids</option>
        </select>
        <label>Redox equilibria (when e⁻ is a component)</label>
        <div class="row" style="margin-top:2px">
          <label class="check"><input id="redoxN" type="checkbox" checked> nitrogen</label>
          <label class="check"><input id="redoxS" type="checkbox" checked> sulfur</label>
          <label class="check"><input id="redoxP" type="checkbox" checked> phosphorus</label>
        </div>
        </div>
        <label class="check adv-only" id="h2oRow" style="margin-top:8px" title="Needed only to model ionic-medium effects on water, for example for gypsum, CaSO4·2H2O(cr); otherwise the activity of water is taken as 1"><input id="h2o" type="checkbox"> <span>include H<sub>2</sub>O as a component</span></label>
      </fieldset>
      <div class="row">
        <button id="search" class="primary cta" disabled>Search reactions</button>
        <button id="toDiagram" class="cta" disabled>Create a diagram</button>
      </div>
      <p id="status"></p>
      <div id="found"></div>
      <label for="dat" class="adv-only">Data file (<code>.dat</code>)</label>
      <textarea id="dat" class="adv-only" spellcheck="false" readonly placeholder="The chemical system appears here after a search."></textarea>
      <div class="row adv-only">
        <button id="download" disabled>Download .dat</button>
      </div>
      <p class="note adv-only">The data file holds the chemical system. "Create a diagram" saves it in this browser and opens the diagram setup, where you choose the diagram type, the axes and the concentrations.</p>
      <details id="logDetails"><summary>Search messages</summary><pre id="log"></pre></details>
      <details class="standalone-only"><summary>Database tools</summary>
        <p class="note">Convert a loaded binary database (<code>.db</code> with <code>.elb</code>) to the text format (<code>.txt</code> with <code>.elt</code>), as DataMaintenance does. The text files can be edited, for example to add your own reactions, and loaded here again. Note that the text format keeps fewer digits of the enthalpy data, so log <i>K</i> away from 25 °C can differ in the third decimal.</p>
        <div class="row"><select id="convertDb" style="width:auto"></select><button id="convert">Convert to text</button></div>
      </details>
    </section>
```

Its handler, `webpoc/web/database.js`, lines 208–300 (`checkTP`, `clearResult`, `setPrimary`, `search`); the click is wired by `$("search").addEventListener("click", () => search(false))` further down in the same file:

```js
  // the saturation pressure of water is defined from 0 °C to the critical point
  // (373.946 °C); DataBase's SetTempPressDialog asks for a pressure above it
  const T_CRIT = 373.946;
  // the pressure is an option of advanced mode; normal mode uses pSat
  const isAdv = () => window.EqView ? EqView.advanced : true;
  const pressure = () => (isAdv() && $("p").value) || "pSat";
  function checkTP() {
    const t = $("t").value.trim() === "" ? 25 : Number($("t").value);
    if (!isFinite(t)) return "The temperature is not a number.";
    if (pressure() === "pSat" && t < 0) return "The temperature must be at least 0 °C.";
    if (pressure() === "pSat" && t >= T_CRIT)
      return `Above ${T_CRIT} °C (the critical point of water) the saturation pressure is not defined: choose a pressure${isAdv() ? "" : " (advanced mode)"}.`;
    return null;
  }

  // The search result belongs to the components, database and options it was
  // made with: when any of them changes, or a search fails or is cancelled,
  // the old result is removed, so that it cannot be taken for the new one.
  function clearResult(message = "") {
    last = null; excluded = new Set(); noLogK = new Set();
    $("found").innerHTML = ""; $("dat").value = "";
    $("download").disabled = true; $("toDiagram").disabled = true;
    status(message ? "fail" : "", message);
    setPrimary();
  }
  // one primary button for each state: Search until there is a result, then
  // "Create a diagram"
  function setPrimary() {
    const done = !!(last && last.ok);
    $("search").classList.toggle("primary", !done);
    $("toDiagram").classList.toggle("primary", done);
  }

  async function search(keepExcluded) {
    // in normal mode the advanced options are not used (as on the diagram page)
    const adv = window.EqView ? EqView.advanced : true;
    if (!keepExcluded) { excluded = new Set(); noLogK = new Set(); }
    const bad = checkTP();
    if (bad) { clearResult(bad); return; }
    status("", "Searching…");
    $("search").disabled = true;
    const t0 = performance.now(), accepted = [];
    let r;
    // the pressure is an option of advanced mode
    const sent = { t: $("t").value || "25", p: pressure() };
    for (;;) {
      r = await engine.search({
        databases: databases.map(d => "/db/" + d), components: chosen,
        t: sent.t, p: sent.p, allSolids: adv ? $("solids").value : "0",
        redoxN: !adv || $("redoxN").checked, redoxS: !adv || $("redoxS").checked, redoxP: !adv || $("redoxP").checked,
        includeH2O: adv && $("h2o").checked, exclude: [...excluded], accepted
      });
      // a species without log K in the database (e.g. H2SO4 in the KTH database)
      // stops the desktop DataBase when it writes the data file; here it is left
      // out, with a note, and the search is made again
      const nan = !r.ok && /species "(.+?)"\s+has logK = Not-a-Number/.exec(r.error || r.log || "");
      if (nan && !excluded.has(nan[1])) { excluded.add(nan[1]); noLogK.add(nan[1]); continue; }
      if (!r.ask) break;
      // a question of the search (engine-worker.js): ask, and search again if the answer is yes
      const m = r.ask.match(/^([\s\S]*?)\s*\(OK = (.*)\)\s*$/);
      if (!(await EqDialog.confirm(m ? m[1] : r.ask, { ok: m ? m[2] : "Continue" }))) {
        $("search").disabled = false; log(r.log || r.error);
        clearResult("The search was cancelled."); return;
      }
      accepted.push(r.ask);
    }
    $("search").disabled = false;
    const ms = Math.round(performance.now() - t0);
    last = r; log(r.log || r.error);
    last.t = sent.t; last.p = sent.p;        // the temperature and pressure of this search, for the details
    const species = r.species || [], esc = t => t.replace(/&/g, "&amp;").replace(/</g, "&lt;");
    const all = (r.details || []).concat([...excluded].map(n => ({ name: n, off: true,
      comment: noLogK.has(n) ? "left out: no log K in the database" : "" })));
    $("found").innerHTML = (all.length
        ? `<label>Species found (${species.length}${excluded.size ? `, ${excluded.size} left out` : ""}) <span class="note">untick a species to leave it out of the data file</span></label>` +
          `<div class="spwrap"><table class="sp"><tr><th></th><th>Species</th><th>log K</th><th>Reference</th></tr>` +
          all.map(d => `<tr class="${d.off ? "off" : ""}"><td><input type="checkbox" data-sp="${esc(d.name)}"${d.off ? "" : " checked"}></td>` +
            `<td class="n" title="${esc(d.reaction || "")}">${d.equation ? `<a href="#" role="button" data-detail="${esc(d.name)}">${esc(d.name)}</a>` : esc(d.name)}</td><td>${d.logK === null || d.logK === undefined ? "" : d.logK.toFixed(3)}</td>` +
            `<td title="${esc(refText(d.reference))}">${esc(d.reference || "")}${d.comment ? ` <span class="note">${esc(d.comment)}</span>` : ""}</td></tr>`).join("") +
          `</table></div>` : "")
      + ((r.warnings || []).length ? `<label>Warnings</label><pre>${esc(r.warnings.join("\n\n"))}</pre>` : "");
    $("dat").value = r.ok ? r.dat : "";
    $("download").disabled = !r.ok;
    $("toDiagram").disabled = !r.ok;
    setPrimary();
    if (r.ok) status("ok", `${species.length} species found in ${ms} ms.` +
      (noLogK.size ? ` Left out, without log K in the database: ${[...noLogK].join(", ")}.` : "") +
      ((r.warnings || []).length ? " See the warnings." : ""));
    else if (r.missing && r.missing.length) {
      status("fail", "Temperature-pressure data are missing for: " + r.missing.join(", ") + ". Change the temperature.");
      $("logDetails").open = true;
    } else { status("fail", "The search stopped; see the messages below."); $("logDetails").open = true; }
  }
```
