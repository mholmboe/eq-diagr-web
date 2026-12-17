// End-to-end test of the app window (webpoc/web/app.html) with Playwright, in
// Chromium, WebKit and Firefox: the main flow of a student, from the database
// search to a diagram, with the checks, the database tools, the help and the
// examples. Each browser starts with empty browser storage.
//
// Usage: node webpoc/tests/ui-test.js [--browsers=chromium,webkit,firefox]
//                                     [--screenshots=review] [--headed] [--only=text]
// --only runs the steps with that text in their name (many steps need the ones before them).
// npm run test:ui, npm run screenshots (Chromium only, screenshots to review/).
// Needs playwright-core (npm install) and, for WebKit and Firefox, Playwright's
// browsers (npm run install-browsers). Chromium is the Chrome installed on this
// computer (channel "chrome"), or Playwright's Chromium if that is installed.
// The test starts webpoc/serve.py on a free port.
"use strict";
const { chromium, webkit, firefox } = require("playwright-core");
const assert = require("assert/strict");
const path = require("path"), fs = require("fs"), net = require("net"), { spawn } = require("child_process");

const arg = (name, def) => { const a = process.argv.find(x => x.startsWith(`--${name}`)); return a ? (a.split("=")[1] ?? true) : def; };
const BROWSERS = String(arg("browsers", "chromium,webkit,firefox")).split(",");
const SHOTS = arg("screenshots", null), HEADED = !!arg("headed", false), ONLY = arg("only", null);
const ROOT = path.join(__dirname, "..", "..");
const wait = ms => new Promise(r => setTimeout(r, ms));
// an item of the Export menu of a diagram tab
const exportItem = async (frame, sel) => { await frame.click("#exportBtn"); await frame.click(sel); };

async function freePort() {
  return new Promise(res => { const s = net.createServer(); s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => res(p)); }); });
}
async function startServer() {
  const port = await freePort();
  const proc = spawn("python3", [path.join(ROOT, "webpoc", "serve.py"), String(port)], { stdio: "ignore" });
  const url = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 50; i++) {
    try { const r = await fetch(url + "/app.html"); if (r.ok) return { url, proc }; } catch (e) {}
    await wait(100);
  }
  proc.kill(); throw new Error("the dev server did not start");
}
async function launch(name) {
  const opts = { headless: !HEADED };
  if (name === "chromium") {
    try { return await chromium.launch(opts); }                  // Playwright's Chromium, if installed
    catch (e) { return chromium.launch({ ...opts, channel: "chrome" }); }   // else the installed Chrome
  }
  return (name === "webkit" ? webkit : firefox).launch(opts);
}

// ---------------------------------------------------------------- the steps
// Each step is [name, async (t) => {...}]; t has the page and helpers.
const STEPS = [
  ["the app starts with the eq-diagr database and H+ selected; the KTH database is chosen for the steps that follow", async t => {
    await t.page.waitForFunction(() => document.querySelectorAll("#menus > div").length === 5);
    const db = await t.frame("database.html");
    await db.waitForFunction(() => /^The eq-diagr database: Reactions\.db \(169 components/.test(document.getElementById("dbstatus").textContent), null, { timeout: 30000 });
    assert.deepEqual(await db.$$eval("#chosen button", b => b.map(x => x.textContent.replace("×", "").trim())), ["H+"]);
    assert.equal(await db.$eval("#builtin", e => e.options[0].value + " " + e.value), "release release", "the default is the first of the list, and chosen");
    assert.equal(await t.page.textContent("#sideDbs"), "eq-diagr database");
    assert.equal(await t.page.textContent("#tabs .tab.active .t"), "Chemical system");
    // (most steps were written for the KTH course database, the default until version 0.3.2)
    await t.menu("Database", "KTH course database KD1280");
    await db.waitForFunction(() => /^The KTH course database/.test(document.getElementById("dbstatus").textContent), null, { timeout: 15000 });
    assert.deepEqual(await db.$$eval("#chosen button", b => b.map(x => x.textContent.replace("×", "").trim())), ["H+"]);
    await t.shot("01-chemical-system-start");
  }],
  ["File menu opens, with disabled items while no diagram is open", async t => {
    await t.menu("File");
    const items = await t.page.$$eval(".menu:not([hidden]) button", b => b.map(x => [x.textContent.trim(), x.disabled]));
    assert.ok(items.some(([l, d]) => l.startsWith("Open an example") && !d), "Open an example… is enabled");
    assert.ok(items.some(([l, d]) => l.startsWith("SVG image") && d), "SVG image is disabled");
    await t.shot("02-menu-file-open");
    await t.page.keyboard.press("Escape");
    assert.equal(await t.page.$(".menu:not([hidden])"), null, "Escape closes the menu");
  }],
  ["database search finds the Fe(II) species; Make a diagram becomes the primary button", async t => {
    const db = await t.frame("database.html");
    assert.ok(await db.$eval("#search", b => b.classList.contains("primary")), "Search is primary before a result");
    assert.deepEqual(await db.$$eval("#search, #toDiagram", b => b.map(x => x.textContent)), ["Search reactions", "Create a diagram"]);
    await db.click('#ptable button:text-is("Fe")');
    await db.click('#avail button:text-is("Fe 2+")');
    await db.click("#search");
    await db.waitForFunction(() => /species found/.test(document.getElementById("status").textContent));
    assert.match(await db.textContent("#status"), /^6 species found/);
    assert.equal(await db.$$eval("#found tr", r => r.length - 1), 6);
    assert.ok(await db.$eval("#toDiagram", b => b.classList.contains("primary") && !b.disabled));
    assert.ok(!(await db.$eval("#search", b => b.classList.contains("primary"))));
    await t.shot("03-chemical-system-search-result");
  }],
  ["a species name opens the details of its reaction", async t => {
    const db = await t.frame("database.html");
    await db.click('#found a[data-detail="FeOH+"]');
    await db.waitForFunction(() => document.getElementById("detailDlg").open);
    const rows = await db.$$eval("#dtTable tr", r => r.map(x => x.cells[0].textContent + ": " + x.cells[1].textContent));
    assert.match(rows[0], /^Reaction: Fe 2\+ \+ H2O =\s+H\+ \+ FeOH\+$/);
    assert.match(rows[1], /^log K° \(25 °C\): −10\.2$/);
    assert.ok(rows.some(r => /^ΔH°: /.test(r)) && rows.some(r => /^References: 1996BP-Fe/.test(r)) && rows.some(r => /^Valid up to: 25 °C and 1 bar/.test(r)));
    assert.ok(!rows.some(r => /^log K° \(25 °C, pSat\)/.test(r)), "no second log K at 25 °C");
    await t.shot("19-reaction-details");
    await db.click('#detailDlg button[value="close"]');
    assert.ok(!(await db.$eval("#detailDlg", d => d.open)));
  }],
  ["a temperature above the critical point is refused and the old result removed", async t => {
    const db = await t.frame("database.html");
    await db.fill("#t", "400");
    await db.click("#search");
    await db.waitForFunction(() => /critical point/.test(document.getElementById("status").textContent));
    assert.equal(await db.$$eval("#found tr", r => r.length), 0, "no stale result");
    assert.ok(await db.$eval("#toDiagram", b => b.disabled));
    await t.shot("04-validation-error-temperature");
    await db.fill("#t", "25");
  }],
  ["the search result opens in a diagram tab and the diagram is made", async t => {
    const db = await t.frame("database.html");
    await db.click("#search");
    await db.waitForFunction(() => !document.getElementById("toDiagram").disabled);
    // normal mode: the button "Download .dat" is not shown, the item of the File menu downloads the file
    assert.ok(await db.$eval("#download", b => b.offsetParent === null), "no download button in normal mode");
    await t.menu("File");
    const [dl] = await Promise.all([t.page.waitForEvent("download"), t.page.click('.menu:not([hidden]) button:has-text("Download data file (.dat)")')]);
    assert.equal(dl.suggestedFilename(), "H+_Fe2+.dat");
    assert.match(fs.readFileSync(await dl.path(), "utf8"), /Fe 2\+/, "the data file of the search");
    await db.click("#toDiagram");
    await t.page.waitForFunction(() => document.querySelector("#tabs .tab.active .t").textContent.includes("H+_Fe2+"));
    const sp = await t.spana();
    assert.equal(await sp.$eval("#ptype", s => s.value), "3", "a logarithmic diagram by default");
    await sp.click("#make");
    await sp.waitForFunction(() => /equilibrium calculations/.test(document.getElementById("status").textContent), null, { timeout: 20000 });
    assert.match(await sp.textContent("#status"), /^SED: 301 equilibrium calculations/);     // (300 steps without a number: the default of the page for SED)
    assert.ok(await sp.$$eval("#plot svg path, #plot svg text", p => p.length) > 10, "the plot is drawn");
    await t.page.waitForFunction(() => [...document.querySelectorAll("#sideFiles [data-file]")].some(b => b.dataset.file === "H+_Fe2+.dat"));
    assert.equal(await t.page.$("#tabs .tab.active .dirty"), null, "saved, so not marked as changed");
    await t.shot("05-diagram-result");
  }],
  ["a changed setting dims the plot until the diagram is made again", async t => {
    {
      // the names of the button and of the diagram types; both axes have a row in the table
      const sp = await t.spana();
      assert.equal(await sp.textContent("#make"), "Plot the diagram");
      assert.ok(await sp.evaluate(() => document.getElementById("makebar").getBoundingClientRect().bottom <= document.getElementById("sysPanel").getBoundingClientRect().top), "the button is above the Chemical system section");
      assert.ok(await sp.$$eval("#ptype option", o => o.length > 2 && o.every(x => !/\((SED|Predom)\)/.test(x.textContent))));
      assert.match(await sp.$eval("#concTable tr:nth-child(2) td.name", e => e.textContent), /H\+\s*X-axis/);
      assert.deepEqual(await sp.$eval("#concTable tr.yrow", r => [r.cells[0].textContent, r.cells[1].textContent, r.querySelector("#yLow").value, r.querySelector("#yHigh").value]),
                       ["Y-axis", "log concentration", "-9", "1"]);
    }
    const sp = await t.spana();
    // (where the diagram and the buttons above it are: the badge must not move them)
    const places = () => sp.evaluate(() => ["#plot svg", "#exportBtn", "#zoomIn", "#keepBtn", "#styleBtn"].map(q => { const r = document.querySelector(q).getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top)]; }));
    const before = await places();
    await sp.fill("#yLow", "-8"); await sp.dispatchEvent("#yLow", "change");
    await sp.waitForFunction(() => !document.getElementById("staleBadge").hidden);
    assert.deepEqual(await places(), before, "the badge takes free room of the toolbar only");
    await t.page.waitForSelector("#tabs .tab.active .dirty");
    await sp.click("#staleBadge");
    await sp.waitForFunction(() => document.getElementById("staleBadge").hidden && !document.getElementById("plot").classList.contains("stale"));
    await t.page.waitForFunction(() => !document.querySelector("#tabs .tab.active .dirty"));
  }],
  ["an axis component with a fixed value is an error that disables Make", async t => {
    const sp = await t.spana();
    await sp.selectOption('[data-hur="0"]', "4");
    assert.equal(await sp.$eval('[data-low="0"]', i => i.value), "6.5", "the same quantity keeps its value: the middle of pH 1-12");
    assert.match(await sp.textContent("#concWarn"), /must be varied/);
    assert.ok(await sp.$eval("#make", b => b.disabled));
    await t.shot("06-validation-error-concentrations");
    await sp.selectOption('[data-hur="0"]', "5");
    assert.deepEqual(await sp.$$eval('[data-low="0"], [data-high="0"]', i => i.map(x => x.value)), ["1", "12"]);
    assert.ok(!(await sp.$eval("#make", b => b.disabled)));
  }],
  ["a calculation that takes a while shows its progress over the diagram, and can be stopped there", async t => {
    // a predominance diagram with 1000 steps, the most there are: 1001 x 1001 equilibrium calculations
    const own = fs.readFileSync(path.join(ROOT, "webpoc", "tests", "predom", "in", "Fe_Eh-pH.dat"));
    const wasAdv = await t.page.evaluate(() => document.documentElement.classList.contains("adv"));
    await t.mode(true);
    await t.page.setInputFiles("#openDat", { name: "slow.dat", mimeType: "text/plain", buffer: own });
    await t.page.waitForFunction(() => document.querySelector("#tabs .tab.active .t").textContent === "slow");
    const sp = await t.spana();
    await sp.waitForFunction(() => !document.getElementById("make").disabled);
    await sp.evaluate(() => { for (const d of document.querySelectorAll("#settings details")) d.open = true; });
    // (one engine here, as on a computer with one processor core; several engines are the next step)
    await sp.evaluate(() => Object.defineProperty(navigator, "hardwareConcurrency", { get: () => 1, configurable: true }));
    // (this file has no temperature: the field shows 25, the temperature the programs use, and the summary says so)
    assert.equal(await sp.inputValue("#temp"), "25");
    assert.match(await sp.textContent("#sysSummary"), /no temperature in the file \(25 °C is used\)$/);
    assert.match(await sp.textContent("#tempNote"), /those of the data file \(none given: 25 °C\)/);
    // a diagram with few steps is made without the box
    await sp.fill("#nsteps", "20"); await sp.dispatchEvent("#nsteps", "change");
    await sp.evaluate(() => { window.__boxes = 0; new MutationObserver(() => { if (document.querySelector(".progressbox")) window.__boxes++; }).observe(document.getElementById("plot"), { childList: true }); });
    await sp.click("#make");
    await sp.waitForFunction(() => /^Predom: /.test(document.getElementById("status").textContent));
    assert.equal(await sp.evaluate(() => window.__boxes), 0, "no progress box for a quick diagram");
    await sp.fill("#nsteps", "1000"); await sp.dispatchEvent("#nsteps", "change");
    await sp.click("#make");
    await sp.waitForSelector("#plot .progressbox", { timeout: 30000 }).catch(async e => { throw new Error("no progress box; status: " + await sp.textContent("#status") + "; steps " + await sp.inputValue("#nsteps") + "; make disabled " + await sp.$eval("#make", b => b.disabled) + "; stop hidden " + await sp.$eval("#stop", b => b.hidden)); });
    const now = () => sp.$eval("#plot .progressbox", b => [b.querySelector("progress").value, b.querySelector("progress").max, b.querySelector("[data-text]").textContent]).catch(() => null);
    const first = await now();
    assert.ok(first && first[1] === 1001 && /^Calculating: \d+ % \(column \d+ of 1001\)$/.test(first[2]), `the box tells how far the calculation has come: ${first}`);
    assert.ok(await sp.$eval("#plot .progressbox", b => { const r = b.getBoundingClientRect(), q = document.getElementById("plot").getBoundingClientRect(); return r.left >= q.left && r.right <= q.right && r.top >= q.top && r.bottom <= q.bottom; }), "inside the diagram box");
    await sp.waitForFunction(v => { const b = document.querySelector("#plot .progressbox progress"); return !b || b.value > v; }, first[0], { timeout: 60000 });
    await sp.waitForFunction(() => /^Predom: /.test(document.getElementById("status").textContent) && !document.getElementById("make").disabled, null, { timeout: 180000 });
    assert.equal(await sp.$(".progressbox"), null, "the box goes when the diagram is made");
    assert.match(await sp.textContent("#status"), /^Predom: 1\D?002\D?001 equilibrium calculations/);
    assert.ok(await sp.$$eval("#plot svg path", x => x.length) > 3, "the diagram is drawn");
    // stopped from the box
    await sp.fill("#nsteps", "999"); await sp.dispatchEvent("#nsteps", "change");
    await sp.click("#make");
    await sp.waitForSelector("#plot .progressbox", { timeout: 30000 }).catch(async e => { throw new Error("no progress box; status: " + await sp.textContent("#status") + "; steps " + await sp.inputValue("#nsteps") + "; make disabled " + await sp.$eval("#make", b => b.disabled) + "; stop hidden " + await sp.$eval("#stop", b => b.hidden)); });
    await sp.click("#plot .progressbox [data-stop]");
    await sp.waitForFunction(() => document.getElementById("status").textContent === "Stopped." && !document.querySelector(".progressbox") && !document.getElementById("make").disabled);
    await t.page.click('#tabs .tab:has(.t:text-is("slow")) .x');
    // (the tab asks only when the file has changes that are not saved in this browser)
    const ask = await t.page.waitForSelector('dialog[open] button:text-is("Don\'t save")', { timeout: 1500 }).catch(() => null);
    if (ask) await ask.click();
    await t.page.waitForFunction(() => !document.querySelector("dialog[open]") && ![...document.querySelectorAll("#tabs .tab .t")].some(e => e.textContent === "slow"));
    await t.mode(wasAdv);
  }],
  ["a predominance diagram with 300 steps or more is calculated by several engines: the same diagram as with one, and Stop ends them all", async t => {
    const own = fs.readFileSync(path.join(ROOT, "webpoc", "web", "data", "examples", "12-logO2-pH Au 250C.dat"));
    const wasAdv = await t.page.evaluate(() => document.documentElement.classList.contains("adv"));
    await t.mode(true);
    await t.page.setInputFiles("#openDat", { name: "shared.dat", mimeType: "text/plain", buffer: own });
    await t.page.waitForFunction(() => document.querySelector("#tabs .tab.active .t").textContent === "shared");
    const sp = await t.spana();
    await sp.waitForFunction(() => !document.getElementById("make").disabled);
    await sp.evaluate(() => { for (const d of document.querySelectorAll("#settings details")) d.open = true; });
    // the engines: one for each processor core the browser tells of, at most 8
    const engines = Math.min(8, await sp.evaluate(() => navigator.hardwareConcurrency || 1));
    const steps = async n => { await sp.fill("#nsteps", String(n)); await sp.dispatchEvent("#nsteps", "change"); };
    const made = async () => {
      await sp.click("#make");
      await sp.evaluate(() => { document.getElementById("status").textContent = ""; });
      await sp.waitForFunction(() => /^(Predom: |The diagram was not made)/.test(document.getElementById("status").textContent) && !document.getElementById("make").disabled, null, { timeout: 180000 });
      return [await sp.textContent("#status"), await sp.$eval("#plot svg", e => e.outerHTML), await sp.textContent("#log")];
    };
    const messages = t => t.replace(/wall-clock time=[0-9:.]+/g, "T").replace(/^.*PREDOM started.*$/m, "");
    // with one engine, as on a computer with one core
    await sp.evaluate(() => Object.defineProperty(navigator, "hardwareConcurrency", { get: () => 1, configurable: true }));
    await steps(300);
    const one = await made();
    assert.match(one[0], /^Predom: 90\D?601 equilibrium calculations in \d+ ms(?! \()/);
    // with those of this computer: the same drawing and the same messages
    await sp.evaluate(() => { delete navigator.hardwareConcurrency; });
    const all = await made();
    if (engines > 1) assert.match(all[0], new RegExp(`^Predom: 90\\D?601 equilibrium calculations in \\d+ ms \\(${engines} engines in parallel\\)`));
    assert.equal(all[1], one[1], "the same diagram with one engine and with several");
    assert.equal(messages(all[2]), messages(one[2]), "the same messages");
    assert.ok(!/#predom-columns#/.test(all[2]) && /Calculated 301 x 301 points/.test(all[2]), "the messages of a whole calculation");
    // fewer than 300 steps: one engine
    await steps(299);
    assert.match((await made())[0], /^Predom: 90\D?000 equilibrium calculations in \d+ ms(?! \()/);
    // 1000 steps: the box tells of the columns done by all engines, and its Stop button ends them
    await steps(1000);
    await sp.click("#make");
    await sp.waitForSelector("#plot .progressbox", { timeout: 60000 });
    const said = await sp.$eval("#plot .progressbox [data-text]", e => e.textContent).catch(() => "");
    if (engines > 1 && said) assert.match(said, new RegExp(`^Calculating: \\d+ % \\(\\d+ of 1001 columns, ${engines} engines\\)$`));
    await sp.click("#plot .progressbox [data-stop]");
    await sp.waitForFunction(() => document.getElementById("status").textContent === "Stopped." && !document.querySelector(".progressbox") && !document.getElementById("make").disabled);
    // (no calculation goes on behind the stop, and the engines work again)
    await steps(300);
    const again = await made();
    assert.equal(again[1], one[1], "the same diagram after a stop");
    if (engines > 1) assert.match(again[0], new RegExp(`\\(${engines} engines in parallel\\)`));
    await t.page.click('#tabs .tab:has(.t:text-is("shared")) .x');
    const ask = await t.page.waitForSelector('dialog[open] button:text-is("Don\'t save")', { timeout: 1500 }).catch(() => null);
    if (ask) await ask.click();
    await t.page.waitForFunction(() => !document.querySelector("dialog[open]") && ![...document.querySelectorAll("#tabs .tab .t")].some(e => e.textContent === "shared"));
    await t.mode(wasAdv);
  }],
  ["the curves of chosen species are left out of a diagram, with the calculation and the table of all species", async t => {
    const own = fs.readFileSync(path.join(ROOT, "webpoc", "tests", "sed", "in", "H3PO4_log.dat"));
    const wasAdv = await t.page.evaluate(() => document.documentElement.classList.contains("adv"));
    await t.mode(true);
    await t.page.setInputFiles("#openDat", { name: "curves.dat", mimeType: "text/plain", buffer: own });
    await t.page.waitForFunction(() => document.querySelector("#tabs .tab.active .t").textContent === "curves");
    const sp = await t.spana();
    await sp.waitForFunction(() => !document.getElementById("make").disabled);
    const made = async () => {
      await sp.click("#make");
      await sp.evaluate(() => { document.getElementById("status").textContent = ""; });
      await sp.waitForFunction(() => /^(SED: |Predom: |The diagram was not made)/.test(document.getElementById("status").textContent) && !document.getElementById("make").disabled, null, { timeout: 60000 });
      return { status: await sp.textContent("#status"), svg: await sp.$eval("#plot svg", e => e.outerHTML), text: await sp.$eval("#plot svg", e => e.textContent),
               table: await sp.textContent("#csv"), log: await sp.textContent("#log") };
    };
    const list = () => sp.$$eval("#curvesList input", x => x.map(e => (e.checked ? "" : "-") + e.dataset.curve));
    const tick = (name, on) => sp.$eval(`#curvesList input[data-curve="${name}"]`, (e, on) => { if (e.checked !== on) e.click(); }, on);
    // all species at first
    assert.equal(await sp.textContent("#curvesSum"), "all");
    assert.deepEqual(await list(), ["H+", "PO4 3-", "HPO4 2-", "H2PO4-", "H3PO4", "OH-"]);
    const all = await made();
    // (without a number of steps SED takes 300, the default of the page; a number given is used)
    assert.match(all.status, /^SED: 301 equilibrium calculations/);
    assert.equal(await sp.getAttribute("#nsteps", "placeholder"), "300");
    await sp.evaluate(() => { for (const d of document.querySelectorAll("#settings details:not(#curvesBox)")) d.open = true; });
    await sp.fill("#nsteps", "50"); await sp.dispatchEvent("#nsteps", "change");
    assert.match((await made()).status, /^SED: 51 equilibrium calculations/);
    await sp.fill("#nsteps", ""); await sp.dispatchEvent("#nsteps", "change");
    assert.match(all.text, /OH/);
    // without H+ and OH-: a change that dims the diagram, then a diagram without their curves and labels
    await sp.$eval("#curvesBox", e => { e.open = true; });
    await tick("H+", false); await tick("OH-", false);
    assert.equal(await sp.textContent("#curvesSum"), "4 of 6");
    await sp.waitForFunction(() => !document.getElementById("staleBadge").hidden);
    const some = await made();
    assert.match(some.status, /^SED: /);
    assert.ok(!/OH/.test(some.text) && /PO/.test(some.text), "no label of OH-");
    assert.ok(some.svg.length < all.svg.length, "fewer curves");
    const values = t => t.replace(/^.*file written.*$/m, "");
    assert.equal(values(some.table), values(all.table), "the table has all species");
    assert.ok(!/hide/.test(some.log), "the programs are not told of an argument they do not know");
    // the readout at the pointer names the species shown: at pH 13, where OH- is 0.1 mol/kg
    const box = await sp.$eval("#plot svg", e => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
    const fb = await (await sp.frameElement()).boundingBox();
    await t.page.mouse.move(fb.x + box.x + box.w * 0.88, fb.y + box.y + box.h * 0.4);
    await wait(150);
    const at = await sp.textContent("#readout");
    assert.ok(/At this pH/.test(at) && /PO/.test(at) && !/OH/.test(at), "the readout: " + at);
    await t.page.mouse.move(fb.x + box.x + 4, fb.y + box.y + 4);
    // a held diagram is named by the curves it has not
    await sp.click("#keepBtn");
    await sp.waitForSelector("#kept .k");
    await sp.click("#curvesAll");
    const over = await made();
    assert.ok(over.svg.includes("stroke-dasharray"), "the held diagram is under the new one");
    assert.match(await sp.$eval("#kept .k .nm", e => e.textContent), /^without the curves of H\+, OH.$/);
    await sp.click("#keepBtn");
    await sp.waitForFunction(() => !document.querySelector("#kept .k"));
    await tick("H+", false); await tick("OH-", false);
    // the link to the diagram carries the choice, and brings it back
    assert.deepEqual((await sp.evaluate(() => EqView.shareData())).options.hide, ["H+", "OH-"]);
    assert.ok(await sp.evaluate(() => EqView.applyLinkOptions({ hide: ["PO4 3-", 7, "x".repeat(80), "not there"] })));
    assert.deepEqual(await list(), ["H+", "-PO4 3-", "HPO4 2-", "H2PO4-", "H3PO4", "OH-"]);
    assert.equal(await sp.textContent("#curvesSum"), "5 of 6");
    await sp.click("#linkDrop").catch(() => {});
    // none, and all again: the first diagram
    await sp.click("#curvesNone");
    assert.equal(await sp.textContent("#curvesSum"), "none");
    const none = await made();
    assert.ok(!/PO/.test(none.text.replace(/\[PO.*?TOT/, "")), "no curve labels");
    await sp.click("#curvesAll");
    assert.equal(await sp.textContent("#curvesSum"), "all");
    assert.equal((await made()).svg, all.svg, "all curves again");
    // fractions: the species of the component; a predominance diagram has no such list
    await tick("OH-", false);
    await sp.selectOption("#ptype", { label: "Fractions" });
    await sp.selectOption("#compY", { label: "PO4 3-" });
    assert.deepEqual(await list(), ["PO4 3-", "HPO4 2-", "H2PO4-", "H3PO4"]);
    assert.equal(await sp.textContent("#curvesSum"), "all");
    await tick("H3PO4", false);
    const fr = await made();
    assert.match(fr.status, /^SED: /);
    assert.ok(/HPO/.test(fr.text) && !/H3PO4|H₃PO₄/.test(fr.text.replace(/\s/g, "")) , "no label of H3PO4");
    await sp.selectOption("#ptype", { label: "Predominance area diagram (Predom)" }).catch(() => sp.selectOption("#ptype", "0"));
    assert.ok(await sp.$eval("#curvesBox", e => getComputedStyle(e).display === "none"), "no list of curves for Predom");
    assert.equal(await sp.getAttribute("#nsteps", "placeholder"), "50", "Predom keeps the 50 steps of the program");
    await t.page.click('#tabs .tab:has(.t:text-is("curves")) .x');
    const ask = await t.page.waitForSelector('dialog[open] button:text-is("Don\'t save")', { timeout: 1500 }).catch(() => null);
    if (ask) await ask.click();
    await t.page.waitForFunction(() => !document.querySelector("dialog[open]") && ![...document.querySelectorAll("#tabs .tab .t")].some(e => e.textContent === "curves"));
    await t.mode(wasAdv);
  }],
  ["without a choice in this browser the app starts in advanced mode; a choice is remembered", async t => {
    // (the other steps start in normal mode, chosen before the app is loaded)
    const ctx = await t.page.context().browser().newContext({ viewport: { width: 1360, height: 860 } }), p = await ctx.newPage();
    // (the mode in use has the check mark in the View menu)
    const state = async () => {
      await p.click('#menus > div > button:text-is("View")');
      const marked = await p.$$eval(".menu:not([hidden]) button", b => b.filter(x => / mode$/.test(x.textContent.trim().replace(/^✓\s*/, ""))).map(x => [x.textContent.replace(/^[^A-Z]*/, "").trim(), x.getAttribute("aria-checked")]));
      await p.keyboard.press("Escape");
      return [await p.evaluate(() => document.documentElement.classList.contains("adv")), JSON.stringify(marked), await p.textContent("#sbMode"), await p.evaluate(() => localStorage.getItem("eqdiagr.mode"))];
    };
    const start = async () => { await p.goto(new URL("app.html", t.page.url()).href); await p.waitForFunction(() => document.querySelectorAll("#menus > div").length === 5 && document.getElementById("sbMode").textContent); };
    try {
      await start();
      assert.deepEqual(await state(), [true, ON_ADV, "Advanced mode", null], "advanced, and nothing is written without a choice");
      await setMode(p, false);
      assert.deepEqual(await state(), [false, ON_NORMAL, "Normal mode", "normal"]);
      await start();
      assert.deepEqual(await state(), [false, ON_NORMAL, "Normal mode", "normal"], "normal mode is remembered");
      await setMode(p, true);
      await start();
      assert.deepEqual(await state(), [true, ON_ADV, "Advanced mode", "advanced"]);
    } finally { await ctx.close(); }
  }],
  ["advanced mode shows the advanced options and exports", async t => {
    let sp = await t.spana();
    await sp.click("#make");
    await sp.waitForFunction(() => document.getElementById("staleBadge").hidden && !document.getElementById("make").disabled);
    await t.page.waitForFunction(() => !document.querySelector("#tabs .tab.active .dirty"));   // made, so saved
    await t.mode(true);
    sp = await t.spana();
    await sp.waitForFunction(() => getComputedStyle(document.getElementById("dlEps")).display !== "none");
    assert.ok(await sp.$eval("#nsteps", e => e.offsetParent !== null || getComputedStyle(e.closest(".adv-only")).display !== "none"));
    // the temperature field shows the temperature of the data file, not an empty field
    assert.equal(await sp.inputValue("#temp"), "25");
    // the note at the temperature says what it changes, with the temperature of the data file
    assert.match(await sp.$eval("#tempNote", n => getComputedStyle(n).display === "none" ? "" : n.textContent), /does not change the log K values, which are those of the data file \(25 °C\)/);
    assert.ok(await sp.$eval("#staleBadge", b => b.hidden), "switching to advanced mode does not make the plot stale");
    await sp.evaluate(() => document.querySelectorAll("details").forEach(d => { d.open = true; }));
    await t.shot("07-diagram-advanced-mode");
  }],
  ["the database tools make the statistics of the KTH database", async t => {
    await t.menu("Database", "Statistics and checks");
    await t.page.waitForFunction(() => document.querySelector("#tabs .tab.active .t").textContent === "Database tools");
    const m = await t.frame("maintenance.html");
    await m.waitForFunction(() => /KD1280/.test(document.getElementById("dbList").textContent), null, { timeout: 15000 });
    await m.click("#statsRun");
    await m.waitForFunction(() => /Total nbr reactions/.test(document.querySelector("#tStats pre").textContent), null, { timeout: 20000 });
    await t.shot("08-database-tools");
  }],
  ["a session file holds the database files; a file of the user is added to the databases in use", async t => {
    const fs = require("fs");
    const m = await t.frame("maintenance.html");
    const [dl] = await Promise.all([t.page.waitForEvent("download"), m.click("#sessSave")]);
    assert.equal(dl.suggestedFilename(), "databases.eqsession");
    const sess = JSON.parse(fs.readFileSync(await dl.path(), "utf8"));
    assert.equal(sess.format, "eq-diagr session");
    assert.deepEqual(sess.files.map(f => f.name).sort(), ["KD1280.elm", "KD1280.skv"]);
    await m.setInputFiles("#sessFile", { name: "databases.eqsession", mimeType: "application/json", buffer: fs.readFileSync(await dl.path()) });
    await m.click('dialog[open] .btns button:text-is("Use the session")');
    await m.waitForFunction(() => /Session opened: /.test(document.getElementById("status").textContent));
    assert.match(await m.textContent("#dbList"), /KD1280\.skv/);
    await m.setInputFiles("#sessFile", { name: "x.eqsession", mimeType: "application/json", buffer: Buffer.from("{}") });
    await m.waitForFunction(() => /is not a session file/.test(document.getElementById("status").textContent));
    // the sample database is added to the KTH database (Database > Load database files)
    const sample = f => path.join(ROOT, "webpoc", "web", "data", "sample", f);
    await t.page.setInputFiles("#openDb", [sample("Reactions.db"), sample("Reactions.elb")]);
    const db = await t.frame("database.html");
    await db.waitForSelector("dialog[open] .btns button");
    assert.match(await db.textContent("dialog[open] .msg"), /KD1280\.skv[\s\S]*Add the 2 files to them, or use them instead\?/);
    await db.click('dialog[open] .btns button:text-is("Add")');
    await db.waitForFunction(() => /Your files: KD1280\.skv, Reactions\.db/.test(document.getElementById("dbstatus").textContent), null, { timeout: 15000 });
    // back to the KTH database alone
    await t.menu("Database", "KTH course database KD1280");
    await db.waitForFunction(() => /^The KTH course database/.test(document.getElementById("dbstatus").textContent), null, { timeout: 15000 });
  }],
  ["the help opens on the first-diagram tutorial", async t => {
    await t.menu("Help", "Make your first diagram");
    const h = await t.frame("help.html");
    await t.page.waitForFunction(() => document.querySelector("#tabs .tab.active .t").textContent === "Help");
    const topic = await (await h.$("iframe[name=topic]")).contentFrame();
    await topic.waitForFunction(() => document.title === "Make your first diagram");
    await t.shot("09-help");
  }],
  ["the help is searched: pages with all the words, titles first", async t => {
    const h = await t.frame("help.html");
    await h.fill("#q", "ionic strength");
    await h.waitForFunction(() => !document.getElementById("results").hidden && document.querySelectorAll("#results li").length > 5);
    assert.ok(await h.$eval("#toc", e => e.hidden), "the results take the place of the contents");
    const titles = await h.$$eval("#results li a", a => a.map(x => x.textContent));
    assert.match(titles[0], /ionic strength/i);
    assert.ok(titles.includes("Making a diagram"));
    assert.ok(await h.$eval("#results .snip mark", m => /ionic|strength/i.test(m.textContent)));
    await t.shot("20-help-search");
    await h.click('#results li a:text-is("Making a diagram")');
    const topic = await (await h.$("iframe[name=topic]")).contentFrame();
    await topic.waitForFunction(() => /S_Making_Diagrams\.htm$/.test(location.pathname));
    await h.fill("#q", "zzzqqq");
    await h.waitForFunction(() => /No page has this word/.test(document.getElementById("results").textContent));
    await h.press("#q", "Escape");
    await h.waitForFunction(() => document.getElementById("results").hidden && !document.getElementById("toc").hidden && document.getElementById("q").value === "");
  }],
  ["the tour: a movie in the help, not downloaded before it is started, with subtitles and a list of times", async t => {
    const media = [], seen = r => { if (/\/media\//.test(r.url())) media.push(r.url().split("/").pop().split("?")[0]); };
    t.page.on("request", seen);
    await t.menu("Help", "A tour of the interface (video)");
    const h = await t.frame("help.html");
    const topic = await (await h.$("iframe[name=topic]")).contentFrame();
    await topic.waitForFunction(() => document.title === "A tour of the interface (video)");
    assert.equal(await h.$eval('#toc a[href="help/Tut_Tour.htm"]', a => a.textContent), "A tour of the interface (video)", "the contents have the page");
    const v = await topic.$eval("#tour", v => ({
      controls: v.controls, preload: v.getAttribute("preload"), poster: v.getAttribute("poster"),
      src: v.querySelector("source").getAttribute("src"), type: v.querySelector("source").type,
      track: (t => [t.kind, t.srclang, t.label, t.getAttribute("src"), t.default])(v.querySelector("track")),
      wide: v.clientWidth, high: v.clientHeight, room: document.body.clientWidth }));
    assert.deepEqual([v.controls, v.preload, v.poster, v.src, v.type], [true, "none", "../media/Eq-Diagr-Tour.jpg", "../media/Eq-Diagr-Tour.mp4", "video/mp4"]);
    assert.deepEqual(v.track, ["subtitles", "en", "English", "../media/Eq-Diagr-Tour.vtt", false]);
    assert.ok(v.wide > 300 && v.wide <= v.room && Math.abs(v.wide / v.high - 16 / 9) < 0.02, `the movie fits the page, 16:9 (${v.wide} x ${v.high} in ${v.room})`);
    // the picture is shown at once; the movie is not asked for before it is started
    for (let i = 0; i < 100 && !media.includes("Eq-Diagr-Tour.jpg"); i++) await t.page.waitForTimeout(50);
    await t.page.waitForTimeout(300);
    assert.deepEqual([...new Set(media)], ["Eq-Diagr-Tour.jpg"]);
    t.page.off("request", seen);
    // the files are there: the movie (a part of it, as a player asks for), and the subtitles
    const got = await topic.evaluate(async () => {
      const r = await fetch("../media/Eq-Diagr-Tour.mp4", { headers: { Range: "bytes=4-7" } });
      const vtt = await (await fetch("../media/Eq-Diagr-Tour.vtt")).text();
      const starts = [...vtt.matchAll(/^(\d\d):(\d\d)\.\d{3} --> (\d\d):(\d\d)\.\d{3}$/gm)].map(m => [60 * m[1] + +m[2], 60 * m[3] + +m[4]]);
      return { status: r.status, range: r.headers.get("Content-Range"), box: new TextDecoder().decode(await r.arrayBuffer()), head: vtt.slice(0, 6), starts };
    });
    assert.deepEqual([got.status, got.box, got.head], [206, "ftyp", "WEBVTT"]);
    const size = +/^bytes 4-7\/(\d+)$/.exec(got.range)[1], end = got.starts[got.starts.length - 1][1];
    assert.ok(size > 1e6 && got.starts.length > 20 && end > 60, `${size} bytes, ${got.starts.length} subtitles until ${end} s`);
    // the list of times: written as the second it leads to, in order, and where a sentence of the subtitles starts
    const times = await topic.$$eval("a[data-t]", a => a.map(x => [x.textContent, +x.dataset.t]));
    assert.ok(times.length >= 8 && times[0][1] === 0);
    times.forEach(([text, s], i) => {
      assert.equal(text, `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`);
      assert.ok(i === 0 || s > times[i - 1][1], "in order");
      assert.ok(s < end && got.starts.some(c => Math.abs(c[0] - s) <= 1), `${text} is where a subtitle starts`);
    });
    // a time does not leave the page (whether the movie then plays depends on what the browser can decode)
    await topic.click('a[data-t="90"]');
    await t.page.waitForTimeout(200);
    assert.deepEqual(await topic.evaluate(() => { document.getElementById("tour").pause(); return [document.title, location.hash]; }), ["A tour of the interface (video)", ""]);
  }],
  ["the examples dialog lists the 17 examples; the About box opens", async t => {
    // the visit counter of the hosted app is off on this computer
    assert.equal(await t.page.$$eval('script[src*="gc.zgo.at"], script[data-goatcounter]', x => x.length), 0);
    assert.ok(await t.page.$eval("#aboutCounter", e => e.hidden));
    await t.menu("File", "Open an example");
    assert.equal(await t.page.$$eval("#exList button", b => b.length), 17);
    await t.shot("10-examples-dialog");
    await t.page.keyboard.press("Escape");
    await t.menu("Help", "About Eq-Diagr");
    assert.ok(await t.page.$eval("#about", d => d.open));
    assert.match(await t.page.textContent("#aboutVersion"), /^Web version \d+\.\d+/);
    assert.match(await t.page.$eval("#aboutRepo", a => a.hidden ? "" : a.href), /^https:\/\/github\.com\/[^/]+\/[^/]+$/);
    await t.shot("11-about-dialog");
    await t.page.keyboard.press("Escape");
    // Help > Report a problem: a question first, then the form on GitHub in a new tab (not opened here)
    await t.page.evaluate(() => { window.__opened = null; window.open = u => { window.__opened = u; return null; }; });
    await t.menu("Help", "Report a problem");
    assert.match(await t.page.textContent("dialog[open] .msg"), /reported on GitHub[\s\S]*Your files are not sent/);
    await t.page.click('dialog[open] .btns button:text-is("Cancel")');
    await wait(200);
    assert.equal(await t.page.evaluate(() => window.__opened), null, "nothing is opened on Cancel");
    await t.menu("Help", "Report a problem");
    await t.page.click('dialog[open] .btns button:text-is("Open the form")');
    await t.page.waitForFunction(() => !!window.__opened);
    const opened = new URL(await t.page.evaluate(() => window.__opened));
    assert.equal(opened.origin + opened.pathname.replace(/^\/[^/]+\/[^/]+/, ""), "https://github.com/issues/new");
    assert.deepEqual([opened.searchParams.get("template"), /^\d+\.\d+/.test(opened.searchParams.get("version")), !!opened.searchParams.get("browser"), [...opened.searchParams.keys()].length], ["problem.yml", true, true, 3], "the version and the browser, and nothing else");
  }],
  ["the Pourbaix example makes a predominance diagram", async t => {
    await t.menu("File", "Open an example");
    await t.page.click('#exList [data-ex="10-Poubaix diag Cu"]');
    await t.page.waitForFunction(() => document.querySelector("#tabs .tab.active .t").textContent === "10-Poubaix diag Cu");
    const sp = await t.spana();
    await sp.waitForFunction(() => !document.getElementById("make").disabled);
    assert.deepEqual(await sp.$$eval('[data-low="1"], [data-high="1"]', i => i.map(x => x.value)), ["-0.3", "0.6"], "Eh in volts");
    await sp.click("#make");
    await sp.waitForFunction(() => /^Predom: 2,601/.test(document.getElementById("status").textContent), null, { timeout: 20000 });
    await t.shot("12-diagram-pourbaix-example");
  }],
  ["the diagram style changes the labels and colours; the PDF is drawn as on the screen", async t => {
    const sp = await t.spana();
    assert.ok(await sp.$$eval("#plot svg text", x => x.length) > 10, "labels as text by default");
    await sp.click("#styleBtn");
    await sp.selectOption("#stFont", "plotter");
    await sp.selectOption("#stPalette", "bw");
    assert.equal(await sp.$$eval("#plot svg text", x => x.length), 0, "plotter lines");
    assert.ok(await sp.$$eval("#plot svg path", p => p.every(x => x.getAttribute("stroke") === "#000000")), "black and white");
    await sp.click("#stDefault");
    assert.ok(await sp.$$eval("#plot svg text", x => x.length) > 10);
    // axes: a grid from the style, and a tick step for this diagram (advanced mode)
    await sp.selectOption("#stGrid", "major");
    assert.ok(await sp.$$eval("#plot svg path", p => p.some(x => x.getAttribute("stroke") === "#cfd3d8")), "grid lines");
    await sp.click("#stDefault");
    await sp.click("#styleDlg button.primary");
    const numbers = () => sp.$$eval("#plot svg text", t => t.map(x => x.textContent).filter(x => /^[\u2013-]?\d+(\.\d+)?$/.test(x)));
    const before = await numbers();
    await sp.evaluate(() => document.querySelectorAll("details").forEach(d => { d.open = true; }));
    await sp.fill("#tickX", "1"); await sp.dispatchEvent("#tickX", "change");
    await sp.waitForFunction(n => [...document.querySelectorAll("#plot svg text")].length > n, (await sp.$$eval("#plot svg text", x => x.length)) - 1);
    const after = await numbers();
    assert.ok(after.length > before.length && ["3", "5", "7"].every(v => after.includes(v)), `tick step 1 on the pH axis: ${after.join(" ")}`);
    assert.ok(await sp.$eval("#staleBadge", b => b.hidden), "a tick step only redraws");
    await sp.fill("#tickX", ""); await sp.dispatchEvent("#tickX", "change");
    const [dl] = await Promise.all([t.page.waitForEvent("download"), exportItem(sp, "#dlPdf")]);
    const file = await dl.path();
    assert.equal(fs.readFileSync(file).subarray(0, 8).toString("latin1"), "%PDF-1.4");
    assert.match(dl.suggestedFilename(), /\.pdf$/);
  }],
  ["no label is cut off: 17 examples x 3 fonts at 150 % text size", async t => {
    const sp = await t.spana();
    const bad = await sp.evaluate(async () => {
      const names = ["01-Make your 1st diagram", "02-Fraction diagram", "03-fixed CO2 pressure", "04-Log conc diagr",
        "05-pH calculated", "05-pH calculated (log)", "06-Eh calculated", "06-Eh calculated (log)", "07-Solubility Al",
        "08-Solubility calcite", "09-Predom Cd-NTA", "10-Poubaix diag Cu", "11-logO2-pH 300C", "12-logO2-pH Au 250C",
        "13-Titration acetic acid", "14-Titration Mg-edta", "15-H-affinity (oxalate-carbonate mix)"];
      const engine = new EqDiagrEngine(), out = [], box = document.createElement("div");
      box.style.cssText = "position:absolute;left:0;top:0;width:900px;visibility:hidden";
      document.body.appendChild(box);
      for (const n of names) {
        const dat = await (await fetch("data/examples/" + encodeURIComponent(n + ".dat"))).text();
        const program = /^\s*(\S+\s+){0}/.test(dat) && /predom|Predom/i.test(n) || /^(09|10|11|12)/.test(n) ? "predom" : "sed";
        const r = await engine.run(program, ["-d=/x/e.dat"], { files: { "/x/e.dat": dat }, outputs: ["/x/e.plt"] });
        const plt = r.files["/x/e.plt"];
        if (!plt) { out.push(`${n}: no plot`); continue; }
        // each font at 150 %, and once with ticks outside, minor ticks, a grid and a box
        const styles = ["sans", "serif", "mono"].map(font => ({ font, textScale: 1.5 }))
          .concat([{ font: "sans", textScale: 1.5, ticks: "out", minor: 5, grid: "all", frame: "box" }]);
        for (const st of styles) {
          const font = st.ticks ? "sans, ticks outside" : st.font;
          box.innerHTML = pltToSvg(plt, st);
          const svg = box.querySelector("svg"), vb = svg.viewBox.baseVal, inv = svg.getScreenCTM().inverse();
          for (const el of svg.querySelectorAll("text")) {
            const b = el.getBBox(), m = inv.multiply(el.getScreenCTM());
            const pts = [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]]
              .map(([x, y]) => new DOMPoint(x, y).matrixTransform(m));
            const tol = 0.5;
            if (pts.some(p => p.x < vb.x - tol || p.x > vb.x + vb.width + tol || p.y < vb.y - tol || p.y > vb.y + vb.height + tol))
              out.push(`${n} / ${font}: "${el.textContent}"`);
          }
        }
      }
      box.remove();
      return out;
    });
    assert.deepEqual(bad, [], `labels outside the drawing: ${bad.slice(0, 6).join("; ")}${bad.length > 6 ? ` … (${bad.length})` : ""}`);
  }],
  ["pointing at the diagram shows the coordinates and a cross-hair", async t => {
    const sp = await t.spana();
    const box = await sp.$eval("#plot svg", s => { const r = s.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
    const fb = await (await sp.frameElement()).boundingBox();
    assert.match(await sp.textContent("#readout"), /Point at the diagram/);
    await t.page.mouse.move(fb.x + box.x + box.w * 0.55, fb.y + box.y + box.h * 0.5);
    await wait(150);
    const m = (await sp.textContent("#readout")).match(/pH = ([\d.]+)\s+E\s*SHE \/ V = ([−\d.]+)/);
    assert.ok(m, "the readout names the axes: " + await sp.textContent("#readout"));
    assert.ok(+m[1] > 2 && +m[1] < 12, "pH inside the axis");
    assert.equal(await sp.$eval("#plot svg .cross", g => g.getAttribute("visibility")), "visible");
    await t.page.mouse.move(fb.x + box.x + 4, fb.y + box.y + 4);
    await wait(150);
    assert.equal(await sp.$eval("#plot svg .cross", g => g.getAttribute("visibility")), "hidden");
  }],
  ["the diagram is zoomed with the buttons, the wheel and a rectangle, moved with Pan, and shown whole again; the readout is finer", async t => {
    const sp = await t.spana();
    const vb = () => sp.$eval("#plot svg", s => s.getAttribute("viewBox").split(/\s+/).map(v => Math.round(+v)));
    const box = await sp.$eval("#plot svg", s => { const r = s.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
    const fb = await (await sp.frameElement()).boundingBox();
    const px = fb.x + box.x + box.w * 0.55, py = fb.y + box.y + box.h * 0.5;
    const whole = await vb();
    assert.equal(await sp.textContent("#zoomPct"), "100 %");
    assert.ok(await sp.$eval("#zoomOut", b => b.disabled), "nothing to zoom out of");
    assert.ok(await sp.$eval("#panBtn", b => b.disabled && b.getAttribute("aria-pressed") === "false"), "nothing to move at 100 %");
    const cursor = () => sp.$eval("#plot svg", s => getComputedStyle(s).cursor);
    assert.equal(await cursor(), "crosshair", "the pointer is a cross over the diagram");
    const digits = async () => { await t.page.mouse.move(px + 1, py); await t.page.mouse.move(px, py); await wait(120); return ((await sp.textContent("#readout")).match(/pH = \d+\.(\d+)/) || [0, ""])[1].length; };
    const d0 = await digits();
    // (the heights of the labels on the screen, and where the first one is)
    const labels = () => sp.$$eval("#plot svg text", ts => ts.map(x => +x.getBoundingClientRect().height.toFixed(1)));
    const h0 = await labels(), n0 = await sp.$$eval("#plot svg text", ts => ts.length);
    for (let i = 0; i < 5; i++) await sp.click("#zoomIn");
    assert.equal(await sp.textContent("#zoomPct"), "759 %");
    const z = await vb();
    assert.ok(Math.abs(z[2] - whole[2] / 7.59) < 2 && Math.abs(z[3] - whole[3] / 7.59) < 2, "a part of the drawing fills the diagram");
    assert.deepEqual(await sp.$eval("#plot svg", s => { const r = s.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }), [Math.round(box.w), Math.round(box.h)], "the diagram keeps its size");
    assert.ok(await sp.$eval("#plot svg path[stroke-width]", q => Math.abs(+q.getAttribute("stroke-width") * 7.59 - +q.dataset.w) < 0.05), "the lines keep their width on the screen");
    const h1 = await labels();
    assert.ok(n0 > 5 && h1.length === n0 && h1.every((h, i) => Math.abs(h - h0[i]) <= 1), "the labels keep their size on the screen");
    assert.equal(await digits(), d0 + 1, "the readout has one more decimal");
    // zoomed, the pointer is still a cross (the point read is not covered); with Pan on it is a hand and a drag moves the part shown
    const drag = async (dx, dy, mod) => {
      if (mod) await t.page.keyboard.down(mod);
      await t.page.mouse.move(px, py); await t.page.mouse.down(); await t.page.mouse.move(px + dx, py + dy, { steps: 4 });
      const marked = await sp.$(".zoombox") !== null;
      await t.page.mouse.up();
      if (mod) await t.page.keyboard.up(mod);
      return marked;
    };
    assert.equal(await cursor(), "crosshair");
    await sp.click("#panBtn");
    assert.deepEqual([await sp.$eval("#panBtn", b => b.getAttribute("aria-pressed")), await cursor()], ["true", "grab"]);
    assert.equal(await drag(-60, -30), false, "no rectangle while Pan is on");
    const moved = await vb();
    assert.ok(moved[0] > z[0] && moved[1] > z[1] && moved[2] === z[2], "dragged to the left and upwards: the part shown lies further right and down");
    assert.equal(await sp.textContent("#zoomPct"), "759 %");
    await sp.click("#panBtn");
    assert.deepEqual([await sp.$eval("#panBtn", b => b.getAttribute("aria-pressed")), await cursor()], ["false", "crosshair"]);
    // Pan off: Shift with a drag moves it too
    assert.equal(await drag(40, 20, "Shift"), false);
    const back = await vb();
    assert.ok(back[0] < moved[0] && back[1] < moved[1] && back[2] === z[2], "Shift with a drag moves the part shown");
    // Pan off: a drag marks a rectangle, and the part inside it fills the diagram
    await sp.click("#zoomPct");
    assert.deepEqual(await vb(), whole);
    assert.equal(await drag(box.w * 0.2, box.h * 0.2), true, "a rectangle is drawn during the drag");
    assert.equal(await sp.$(".zoombox"), null, "and removed after it");
    const part = await vb();
    // (a fifth of the width and of the height of the drawing on the screen, which has a margin beside the diagram or above it)
    const k = parseInt(await sp.textContent("#zoomPct")) / 100;
    assert.ok(k > 4.5 && k <= 5.01, `about 500 %: ${k}`);
    assert.ok(Math.abs(part[2] - whole[2] / k) < 3 && Math.abs(part[0] + part[2] / 2 - (whole[0] + whole[2] * 0.65)) < whole[2] * 0.03 && Math.abs(part[1] + part[3] / 2 - (whole[1] + whole[3] * 0.6)) < whole[3] * 0.03,
      `the rectangle (about 65 % along and 60 % down) fills the diagram: ${part} of ${whole}`);
    assert.equal(await drag(2, 2), false, "a click marks nothing");
    await drag(5, 5);
    assert.deepEqual(await vb(), part, "a rectangle of a few pixels (a slip of the hand) does not zoom");
    assert.equal(await sp.$(".zoombox"), null);
    await sp.click("#zoomIn");
    const pct = parseInt(await sp.textContent("#zoomPct"));
    assert.ok(Math.abs(pct - k * 150) <= 2, "zoomed in further with the button");
    // Ctrl + wheel zooms at the pointer; a double click shows the whole diagram
    await t.page.mouse.move(px, py);
    await t.page.keyboard.down("Control"); await t.page.mouse.wheel(0, 100); await t.page.keyboard.up("Control");
    await sp.waitForFunction(n => parseInt(document.getElementById("zoomPct").textContent) < n, pct);
    await t.page.mouse.dblclick(px, py);
    assert.equal(await sp.textContent("#zoomPct"), "100 %");
    assert.deepEqual(await vb(), whole);
    assert.ok(await sp.$eval("#plot svg path[stroke-width]", q => q.getAttribute("stroke-width") === q.dataset.w));
    assert.ok(await sp.$$eval("#plot svg text", ts => ts.every(x => (x.getAttribute("transform") || "") === x.dataset.tf)), "the labels as they were");
    assert.deepEqual(await labels(), h0);
  }],
  ["Hold: held diagrams stay in the drawing with broken lines, named by what differs, until Hold is clicked again", async t => {
    const sp = await t.spana();
    const made = () => sp.waitForFunction(() => document.getElementById("staleBadge").hidden && !document.getElementById("make").disabled && !document.getElementById("plot").classList.contains("stale"));
    assert.equal(await sp.$$eval("#plot svg path[stroke-dasharray]", p => p.length), 0);
    assert.equal(await sp.textContent("#keepBtn"), "Hold");
    await sp.click("#keepBtn");
    await sp.waitForSelector("#kept .k");
    assert.equal(await sp.getAttribute("#keepBtn", "aria-pressed"), "true", "the button stays on");
    assert.equal(await sp.$("#kept [data-holdadd]"), null, "the diagram shown is held already");
    const cu = '#concTable [data-low="2"]', before = await sp.$eval(cu, e => e.value);
    await sp.fill(cu, "1e-3"); await sp.press(cu, "Tab");
    await sp.click("#make"); await made();
    assert.ok(await sp.$$eval("#plot svg path[stroke-dasharray]", p => p.length) > 0, "the held diagram is drawn with broken lines");
    assert.ok(await sp.$eval("#plot svg clipPath rect", r => +r.getAttribute("width") > 100), "inside the axes");
    const legend = await sp.$$eval("#plot svg .legend text", x => x.map(e => e.textContent));
    // (the name of a species is written as a formula, as the labels of the curves: Cu with 2+ raised)
    assert.deepEqual(legend, ["Cu2+ total 0.001", "Cu2+ total " + before]);
    assert.deepEqual(await sp.$$eval("#plot svg .legend text", x => x.map(e => [...e.querySelectorAll("tspan")].map(q => [q.textContent, +q.getAttribute("dy") < 0]))[0]),
      [["Cu", false], ["2+", true], [" total 0.001", false]], "the charge is a superscript in the legend");
    assert.equal(await sp.$eval("#kept .k .nm", e => e.innerHTML), "Cu<sup>2+</sup> total " + before);
    assert.ok(await sp.$("#kept [data-holdadd]"), "the diagram shown can be held too (for live mode)");
    // while Hold is on, the next "Plot the diagram" holds the diagram that was shown; the PDF has them too
    await sp.fill(cu, "1e-9"); await sp.press(cu, "Tab");
    await sp.click("#make"); await made();
    assert.equal(await sp.$$eval("#plot svg .legend text", x => x.length), 3);
    const [dl] = await Promise.all([t.page.waitForEvent("download"), exportItem(sp, "#dlPdf")]);
    const pdf = require("fs").readFileSync(await dl.path(), "latin1");
    assert.ok(/\] 0 d/.test(pdf) && /re W n/.test(pdf) && /\(Cu\) Tj [^\n]*? Ts \(2\+\) Tj [^\n]*? 0\.00 Ts \( total 0\.001\) Tj/.test(pdf), "broken lines, clipped, with the legend in the PDF");
    await t.shot("21-kept-diagrams");
    // Hold clicked again: the held diagrams go; the concentration as it was
    await sp.click("#keepBtn");
    assert.equal(await sp.getAttribute("#keepBtn", "aria-pressed"), "false");
    assert.equal(await sp.$$eval("#plot svg path[stroke-dasharray]", p => p.length), 0);
    assert.ok(await sp.$eval("#kept", k => k.hidden));
    await sp.fill(cu, before); await sp.press(cu, "Tab");
    await sp.click("#make"); await made();
  }],
  ["live mode: the diagram follows a slider, and the file is saved when the changes stop", async t => {
    const sp = await t.spana();
    await sp.evaluate(() => { document.getElementById("sysPanel").open = false; });   // (opened by an earlier step)
    await sp.check("#live");
    await sp.waitForSelector("#concTable input[type=range]");
    assert.ok(await sp.$eval("#sysPanel", d => d.open), "live mode opens the Chemical system section");
    assert.ok(await sp.$$eval("#sysPanel input[type=range]", s => s.length) > 0, "with the sliders of the log K values");
    const before = await sp.$eval("#plot", p => p.innerHTML);
    const value = () => sp.$eval('#concTable tr:has(+ tr.slide) [data-low]', e => e.value);
    const v0 = await value();
    await sp.focus("#concTable input[type=range]");
    for (let i = 0; i < 25; i++) await t.page.keyboard.press("ArrowRight");
    await sp.waitForFunction(b => document.getElementById("plot").innerHTML !== b, before);
    assert.notEqual(await value(), v0, "the slider writes the value");
    assert.ok(await sp.$eval("#staleBadge", b => b.hidden), "no stale badge in live mode");
    assert.ok(!(await sp.$eval("#plot", p => p.classList.contains("stale"))));
    await sp.waitForFunction(() => /saved in this browser/.test(document.getElementById("status").textContent), null, { timeout: 6000 });
    assert.equal(await t.page.$$eval("#tabs .dirty", d => d.length), 0, "saved: the tab is not marked as changed");
    // an error stops the live runs: the diagram is dimmed until it is corrected
    await sp.fill('#concTable [data-high="0"]', ""); await sp.press('#concTable [data-high="0"]', "Tab");
    await wait(400);
    assert.ok(await sp.$eval("#make", b => b.disabled));
    await sp.fill('#concTable [data-high="0"]', "11"); await sp.press('#concTable [data-high="0"]', "Tab");
    await sp.waitForFunction(() => !document.getElementById("plot").classList.contains("stale") && !document.getElementById("make").disabled);
    await t.shot("16-live-mode");
    // live mode is not remembered: a diagram tab opened now starts without it
    assert.equal(await sp.evaluate(() => localStorage.getItem("eqdiagr.live")), null, "nothing kept in the browser");
    assert.ok(await t.page.evaluate(async () => {
      const f = document.createElement("iframe"); f.hidden = true; f.src = "spana.html?embed"; document.body.appendChild(f);
      await new Promise(r => f.addEventListener("load", r));
      const off = !f.contentDocument.getElementById("live").checked && !f.contentDocument.documentElement.classList.contains("live");
      f.remove(); return off;
    }), "a new diagram tab starts without live mode");
    await sp.uncheck("#live");
    assert.equal(await sp.$$eval("#concTable input[type=range]", s => s.length), 0, "no sliders without live mode");
    assert.ok(!(await sp.$eval("#sysPanel", d => d.open)), "the Chemical system section is closed again");
    // a section that was open before live mode stays open
    await sp.evaluate(() => { document.getElementById("sysPanel").open = true; });
    await sp.check("#live"); await sp.uncheck("#live");
    assert.ok(await sp.$eval("#sysPanel", d => d.open), "open before live mode: left open");
    await sp.evaluate(() => { document.getElementById("sysPanel").open = false; });
  }],
  ["advanced mode: the data file is edited as text, with the errors of the programs", async t => {
    const sp = await t.spana();
    assert.equal(await sp.$("#editDat"), null, "no Edit .dat button above the diagram");
    await t.menu("File", "Edit the data file as text");
    await sp.waitForFunction(() => document.getElementById("editDlg").open);
    const text = await sp.$eval("#editText", e => e.value);
    assert.match(text, /^Cu\(OH\)2 +, -16\.24 /m);
    // a text that is not a data file stays in the box, with the line of the error selected
    await sp.fill("#editText", text.replace("-16.24", "abc"));
    await sp.click("#editApply");
    await sp.waitForFunction(() => !document.getElementById("editErr").hidden);
    assert.match(await sp.textContent("#editErr"), /Could not read a float value[\s\S]*in line: "Cu\(OH\)2 /);
    assert.ok(await sp.$eval("#editDlg", d => d.open));
    assert.match(await sp.$eval("#editText", e => e.value.slice(e.selectionStart, e.selectionEnd)), /^Cu\(OH\)2 +, abc/);
    await t.shot("17-edit-data-file");
    // leaving with changes asks first
    await sp.click("#editCancel");
    await sp.click('dialog[open] .btns button:text-is("Keep editing")');
    assert.ok(await sp.$eval("#editDlg", d => d.open));
    // a changed constant and a removed solid: the system is read again and the diagram is out of date
    await sp.fill("#editText", text.replace("-16.24", "-15.24").replace(/^Cu2O\(cr\).*\n/m, "").replace(" 3, 18, 4, 0,", " 3, 18, 3, 0,"));
    await sp.click("#editApply");
    await sp.waitForFunction(() => !document.getElementById("editDlg").open);
    assert.match(await sp.textContent("#sysSummary"), /3 components, 18 complexes, 3 solids/);
    assert.match(await sp.textContent("#datText"), /^Cu\(OH\)2 +, -15\.24 /m);
    assert.ok(!(await sp.$eval("#staleBadge", b => b.hidden)), "the diagram shown is out of date");
    await t.page.waitForSelector("#tabs .tab.active .dirty");
    await sp.click("#make");
    await sp.waitForFunction(() => document.getElementById("staleBadge").hidden && !document.getElementById("make").disabled);
    // the same editor from the Chemical system section; unchanged text closes without a question
    await sp.evaluate(() => { document.getElementById("sysPanel").open = true; });
    assert.equal(await sp.textContent("#editDat2"), "Edit .dat file…");
    await sp.click("#editDat2");
    await sp.waitForFunction(() => document.getElementById("editDlg").open);
    await sp.click("#editCancel");
    await sp.waitForFunction(() => !document.getElementById("editDlg").open);
    // normal mode has no editor
    await t.mode(false);
    await sp.waitForFunction(() => getComputedStyle(document.getElementById("editDat2").closest(".adv-only")).display === "none");
    await t.mode(true);
  }],
  ["the diagram is copied as an image of the chosen size; its plot file opens on its own", async t => {
    const sp = await t.spana();
    // the clipboard of the test: the items written, in the view and in the app window
    const spy = () => { window.copied = []; navigator.clipboard.write = async items => { for (const it of items) { const b = await it.getType("image/png"); const bm = await createImageBitmap(b); window.copied.push([it.types.join(), bm.width, bm.height]); } }; };
    await sp.evaluate(spy); await t.page.evaluate(spy);
    const copied = async () => (await sp.evaluate(() => window.copied)).concat(await t.page.evaluate(() => window.copied));
    await exportItem(sp, "#copyImg");
    await t.page.waitForFunction(() => /on the clipboard/.test(document.getElementById("sbStatus").textContent));
    let c = await copied();
    assert.equal(c.length, 1); assert.equal(c[0][0], "image/png"); assert.equal(Math.max(c[0][1], c[0][2]), 1600, "1600 pixels by default");
    // a smaller image, chosen in the diagram style, also for the PNG file
    await sp.click("#styleBtn");
    await sp.selectOption("#stPng", "800");
    await sp.click('#styleDlg button[value="close"]');
    await t.menu("File", "Copy the diagram as an image");
    for (let i = 0; i < 100 && (await copied()).length < 2; i++) await wait(100);
    c = await copied();
    assert.equal(c.length, 2);
    assert.ok(c.some(x => Math.max(x[1], x[2]) === 800), "the image has the size chosen");
    await sp.click("#styleBtn"); await sp.selectOption("#stPng", "1600"); await sp.click('#styleDlg button[value="close"]');
    // the plot file of the diagram, opened as a file from this computer
    const [dl] = await Promise.all([t.page.waitForEvent("download"), exportItem(sp, "#dlPlt")]);
    const plt = require("fs").readFileSync(await dl.path());
    await t.page.setInputFiles("#openDat", { name: "copper.plt", mimeType: "text/plain", buffer: plt });
    await t.page.waitForFunction(() => document.querySelector("#tabs .tab.active .t").textContent === "copper");
    const pl = await t.spana();
    await pl.waitForSelector("#plot svg");
    assert.equal(await pl.$eval("#settings", s => getComputedStyle(s).display), "none", "a plot file has no settings");
    assert.ok(!(await pl.$eval("#dlPdf", b => b.disabled)) && !(await pl.$eval("#copyImg", b => b.disabled)));
    assert.match(await t.page.textContent("#sbStatus"), /Plot file copper\.plt/);
    await t.shot("18-plot-file");
    await t.page.click("#tabs .tab.active .x");
    // a file that is not a plot file opens no tab
    const n = await t.page.$$eval("#tabs .tab", x => x.length);
    await t.page.setInputFiles("#openDat", { name: "bad.plt", mimeType: "text/plain", buffer: Buffer.from("hello\n") });
    await t.page.waitForFunction(() => /could not be read as a plot file/.test(document.getElementById("sbStatus").textContent));
    assert.match(await t.page.textContent("dialog[open] .msg"), /"bad\.plt" could not be read as a plot file/);
    await t.page.click("dialog[open] button.primary");
    assert.equal(await t.page.$$eval("#tabs .tab", x => x.length), n);
    await t.page.click('#tabs .tab .t:text-is("10-Poubaix diag Cu")');
  }],
  ["live mode: a slider changes a log K; the change is marked and undone", async t => {
    const sp = await t.spana();
    await sp.evaluate(() => { document.getElementById("sysPanel").open = true; });
    await sp.check("#live");
    await sp.waitForSelector('#specTable input[data-kslide="0"]');
    // sliders of the options: the ionic strength, and the temperature of the calculation (advanced)
    assert.ok(await sp.$eval(".live-only", e => getComputedStyle(e).display !== "none"), "a note says where the sliders are");
    await sp.evaluate(() => { document.getElementById("ionic").closest("details").open = true; });
    assert.deepEqual(await sp.$$eval(".optslide", x => x.map(e => [e.dataset.for, getComputedStyle(e).display, e.value])), [["temp", "block", "25"], ["ionic", "block", "0"]]);
    const frame = () => sp.$eval("#plot svg", x => x.getAttribute("viewBox"));
    const frame0 = await frame();
    const headPos = start => sp.$$eval("#plot svg text", (x, st) => { const e = x.find(y => y.textContent.startsWith(st)); const r = e.getBoundingClientRect(); return { x: r.x, y: r.y }; }, start);
    const tPos0 = await headPos("t=");
    // (the curves themselves: the ionic strength must change the calculation, not only the text above the diagram)
    const curves = () => sp.$$eval("#plot svg path", ps => ps.map(q => q.getAttribute("d")).join("|"));
    const curves0 = await curves();
    await sp.focus('.optslide[data-for="ionic"]');
    for (let i = 0; i < 10; i++) await t.page.keyboard.press("ArrowRight");
    assert.equal(await sp.$eval("#ionic", e => e.value), "0.1");
    await sp.waitForFunction(() => document.getElementById("staleBadge").hidden && !document.getElementById("plot").classList.contains("stale") && /I= ?0\.1/.test(document.querySelector("#plot svg").textContent));
    assert.notEqual(await curves(), curves0, "the curves of the diagram move with the ionic strength");
    assert.equal(await frame(), frame0, "the drawing keeps its frame when the heading gets the ionic strength (live mode)");
    // the temperature keeps its place; the ionic strength is on a new line above it
    assert.ok(Math.abs((await headPos("t=")).x - tPos0.x) < 1 && Math.abs((await headPos("t=")).y - tPos0.y) < 1, "the temperature stays where it was");
    assert.ok((await headPos("I=")).y < tPos0.y - 5, "the ionic strength is above");
    await sp.fill("#ionic", "0.5");
    assert.equal(await sp.$eval('.optslide[data-for="ionic"]', e => e.value), "0.5", "the field moves the slider");
    await sp.fill("#ionic", "");
    await sp.waitForFunction(() => document.getElementById("staleBadge").hidden && !/I= ?0\.\d/.test(document.querySelector("#plot svg").textContent));
    await sp.evaluate(() => { document.getElementById("ionic").closest("details").open = false; });
    // (an earlier step changed this log K to -15.24 in the text of the file, which is then its value)
    assert.deepEqual(await sp.$eval('#specTable input[data-kslide="0"]', e => [e.min, e.max, e.value]), ["-18.24", "-12.24", "-15.24"]);
    assert.ok(await sp.$eval('[data-kreset="0"]', b => b.hidden));
    // the button has its room while it is not shown, so that no field or slider moves when a value is changed
    assert.ok(await sp.$eval('[data-kreset="0"]', b => b.getBoundingClientRect().width > 10 && getComputedStyle(b).visibility === "hidden"));
    const kPlaces = () => sp.$$eval("#specTable [data-logk], #specTable [data-kslide]", els => els.map(e => { const r = e.getBoundingClientRect(), t = e.closest(".scroll").getBoundingClientRect(), y = e.closest(".scroll").scrollTop; return [Math.round(r.left - t.left), Math.round(r.top - t.top + y), Math.round(r.width)]; }));
    const kBefore = await kPlaces();
    await sp.focus('#specTable input[data-kslide="0"]');
    for (let i = 0; i < 10; i++) await t.page.keyboard.press("ArrowRight");
    await sp.waitForFunction(() => /^Cu\(OH\)2 +, -14\.74 /m.test(document.getElementById("datText").textContent));
    assert.equal(await sp.$eval('#specTable [data-logk="0"]', e => e.value), "-14.74");
    await sp.waitForFunction(() => document.querySelector('#specTable [data-logk="0"]').closest("tr").classList.contains("changed") && !document.querySelector('[data-kreset="0"]').hidden);
    assert.ok(await sp.$('#specTable input[data-kslide="0"]'), "the table is not drawn again while the slider moves");
    assert.deepEqual(await kPlaces(), kBefore, "no field or slider of the table moved");
    // the automatic save of live mode leaves the changed log K out: the stored file keeps its value
    const storedK = () => sp.evaluate(async () => /^Cu\(OH\)2 +, (\S+)/m.exec(await Store.get("files", "10-Poubaix diag Cu.dat"))[1]);
    await t.page.waitForFunction(() => /without the changed log K/.test(document.getElementById("sbStatus").textContent), null, { timeout: 8000 });
    assert.equal(await storedK(), "-15.24");
    assert.equal(await t.page.$$eval("#tabs .tab.active .dirty", d => d.length), 1, "the tab stays marked as changed");
    // the button takes the value of the file back
    await sp.click('[data-kreset="0"]');
    await sp.waitForFunction(() => /^Cu\(OH\)2 +, -15\.24 /m.test(document.getElementById("datText").textContent) && document.querySelector('[data-kreset="0"]').hidden);
    // File > Save keeps a changed log K, which is then the value of the file
    await sp.uncheck("#live");
    await sp.fill('#specTable [data-logk="0"]', "-14"); await sp.press('#specTable [data-logk="0"]', "Tab");
    await sp.waitForFunction(() => /^Cu\(OH\)2 +, -14 /m.test(document.getElementById("datText").textContent) && !document.querySelector('[data-kreset="0"]').hidden);
    await sp.click("#make");
    await sp.waitForFunction(() => document.getElementById("staleBadge").hidden && !document.getElementById("make").disabled);
    await t.page.waitForFunction(() => /without the changed log K/.test(document.getElementById("sbStatus").textContent));
    assert.equal(await storedK(), "-15.24");
    await t.menu("File", "Save data file in this browser");
    await sp.click('dialog[open] .btns button:text-is("Save")');
    await t.page.waitForFunction(() => !document.querySelector("#tabs .tab.active .dirty"));
    assert.equal(await storedK(), "-14");
    assert.ok(await sp.$eval('[data-kreset="0"]', b => b.hidden), "the saved value is the value of the file");
    await sp.check("#live");
    await sp.waitForSelector('#specTable input[data-kslide="0"]');
    await sp.uncheck("#live");
    assert.equal(await sp.$$eval("#specTable input[type=range]", x => x.length), 0);
    await sp.evaluate(() => { document.getElementById("sysPanel").open = false; });
  }],
  ["closing a changed tab asks whether to save", async t => {
    const sp = await t.spana();
    await sp.click("#eh");
    await t.page.waitForSelector("#tabs .tab.active .dirty");
    await t.page.click("#tabs .tab.active .x");
    await t.page.waitForSelector("dialog.eqdlg[open]");
    await t.page.click('dialog.eqdlg[open] button[value="discard"]');
    await t.page.waitForFunction(() => ![...document.querySelectorAll("#tabs .tab .t")].some(b => b.textContent === "10-Poubaix diag Cu"));
  }],
  ["manual input of a chemical system: pKa values, stepwise constants and a solubility product become a data file", async t => {
    await t.menu("File", "New chemical system (manual input)");
    const h = await t.frame("byhand.html");
    assert.equal(await t.page.textContent("#tabs .tab.active .t"), "Manual input");
    await h.click("#clear");
    assert.ok(await h.$eval("#create", b => b.disabled) && await h.isVisible("#empty"));
    const rows = () => h.$$eval("#preview tbody tr", r => r.map(x => [(x.cells[0].querySelector("input") || {}).value || x.cells[0].textContent, x.cells[2].textContent.replace("−", "-")]));
    // phosphoric acid from its pKa values, with decimal commas and in any order
    await h.fill('fieldset[data-i="0"] [data-f="base"]', "PO4 3-");
    await h.fill('fieldset[data-i="0"] [data-f="values"]', "7,20 2,15 12,35");
    assert.deepEqual(await rows(), [["HPO4 2-", "12.35"], ["H2PO4-", "19.55"], ["H3PO4", "21.7"], ["OH-", "-14"]]);
    // the ammine complexes of copper from stepwise constants; the hydroxide from its solubility product, written with OH-
    await h.click("#addComplex");
    await h.fill('fieldset[data-i="1"] [data-f="metal"]', "Cu 2+");
    await h.fill('fieldset[data-i="1"] [data-f="ligand"]', "NH3");
    await h.fill('fieldset[data-i="1"] [data-f="values"]', "4.04 3.43 2.80 1.48");
    await h.click("#addReaction");
    await h.fill('fieldset[data-i="2"] [data-f="product"]', "Cu(OH)2(s)");
    await h.fill('fieldset[data-i="2"] [data-r="0"][data-c="1"]', "Cu 2+");
    await h.fill('fieldset[data-i="2"] [data-r="1"][data-c="0"]', "2");
    await h.fill('fieldset[data-i="2"] [data-r="1"][data-c="1"]', "OH-");
    await h.selectOption('fieldset[data-i="2"] [data-f="kind"]', "ksp");
    await h.fill('fieldset[data-i="2"] [data-f="logK"]', "-19.66");
    assert.deepEqual((await rows()).slice(3), [["CuNH3 2+", "4.04"], ["Cu(NH3)2 2+", "7.47"], ["Cu(NH3)3 2+", "10.27"], ["Cu(NH3)4 2+", "11.75"], ["OH-", "-14"], ["Cu(OH)2(s)", "-8.34"]]);
    assert.equal(await h.$eval("#preview tbody tr:last-child td.r", e => e.textContent.replace(/ /g, " ")), "Cu 2+ + 2 H2O ⇌ Cu(OH)2(s) + 2 H+");
    // a value that is no number: told in the entry, and no file can be made
    await h.fill('fieldset[data-i="1"] [data-f="values"]', "4.04 x");
    assert.match(await h.textContent('fieldset[data-i="1"] .err'), /not all numbers/);
    assert.ok(await h.$eval("#create", b => b.disabled) && await h.$eval('fieldset[data-i="1"]', f => f.classList.contains("bad")));
    await h.fill('fieldset[data-i="1"] [data-f="values"]', "4.04 3.43 2.80 1.48");
    // a name made by the program is changed in the table
    await h.fill('#preview input[data-auto="CuNH3 2+"]', "Cu(NH3) 2+");
    await h.press('#preview input[data-auto="CuNH3 2+"]', "Tab");
    assert.equal((await rows())[3][0], "Cu(NH3) 2+");
    assert.equal(await h.getAttribute("#name", "placeholder"), "PO4-Cu-NH3");
    await t.shot("24-manual-input");
    // what is entered is kept over a reload of the view
    // (the page before the reload is marked, so that the test goes on in the new one and not in the old one that is about to go)
    await h.evaluate(() => { window.__beforeReload = true; location.reload(); }).catch(() => {});
    let h2 = null;
    for (let i = 0; i < 150 && !h2; i++) {
      const f = await t.frame("byhand.html");
      if (await f.evaluate(() => !window.__beforeReload && document.readyState === "complete" && !!document.querySelector('#preview input[data-auto="CuNH3 2+"]') && !document.getElementById("create").disabled).catch(() => false)) h2 = f;
      else await wait(100);
    }
    assert.ok(h2, "the view is loaded again, with what was entered");
    assert.equal(await h2.inputValue('fieldset[data-i="0"] [data-f="values"]'), "7,20 2,15 12,35");
    await h2.fill("#name", "My copper");
    await h2.click("#create");
    await t.page.waitForFunction(() => document.querySelector("#tabs .tab.active .t").textContent === "My copper", null, { timeout: 15000 });
    assert.match(await h2.textContent("#status"), /Saved in this browser as My copper\.dat/);
    await t.page.waitForFunction(() => [...document.querySelectorAll("#sideFiles [data-file]")].some(b => b.dataset.file === "My copper.dat"));
    // in the diagram tab the steps are the pKa values that were entered
    const sp = await t.spana();
    await sp.evaluate(() => { document.getElementById("sysPanel").open = true; });
    await sp.selectOption("#kMode", "step");
    const steps = await sp.$$eval("#specTable tr", r => r.filter(x => x.querySelector("[data-logk]")).map(x => x.cells[1].textContent + " " + ((x.querySelector(".kkind") || {}).textContent || "") + " " + x.querySelector("[data-logk]").value));
    for (const x of ["H3PO4 pKa 2.15", "H2PO4- pKa 7.2", "HPO4 2- pKa 12.35", "Cu(NH3)4 2+ log K 11.75", "Cu(OH)2(s) log K -8.34"]) assert.ok(steps.includes(x), `${x} (${steps.join("; ")})`);
    await sp.selectOption("#kMode", "cum");
    await sp.click("#make");
    await sp.waitForFunction(() => /equilibrium calculations/.test(document.getElementById("status").textContent), null, { timeout: 30000 });
    assert.ok(await sp.$$eval("#plot svg path, #plot svg text", p => p.length) > 10, "the plot is drawn");
    // the link on the Chemical system tab opens the same form
    await t.page.click("#tabs .tab .t");
    const db = await t.frame("database.html");
    await db.click("#byHand");
    await t.page.waitForFunction(() => document.querySelector("#tabs .tab.active .t").textContent === "Manual input");
    assert.equal(await t.page.$$eval("#tabs .tab .t", x => x.filter(b => b.textContent === "Manual input").length), 1);
  }],
  ["manual input with redox: a standard potential becomes log K, and a species formed in one entry is a reactant in another", async t => {
    await t.menu("File", "New chemical system (manual input)");
    const h = await t.frame("byhand.html");
    // the example with redox replaces what was entered before, after a question
    await h.click("#exampleRedox");
    await h.click('dialog[open] .btns button:text-is("Replace")');
    await h.waitForFunction(() => /example with redox/.test(document.getElementById("status").textContent));
    const rows = () => h.$$eval("#preview tbody tr", r => r.map(x => [(x.cells[0].querySelector("input") || {}).value || x.cells[0].textContent, x.cells[1].textContent.replace(/\u00a0/g, " "), x.cells[2].textContent.replace("−", "-")]));
    // Fe 2+ from E° = 0.771 V; Fe(OH)2(s), entered with its solubility product from Fe 2+, is written from Fe 3+ and e-
    assert.deepEqual(await rows(), [
      ["Fe 2+", "e- + Fe 3+ ⇌ Fe 2+", "13.0326"], ["FeOH 2+", "Fe 3+ + H2O ⇌ FeOH 2+ + H+", "-2.19"], ["Fe(OH)2+", "Fe 3+ + 2 H2O ⇌ Fe(OH)2+ + 2 H+", "-5.7"],
      ["OH-", "H2O ⇌ OH- + H+", "-14"], ["Fe(OH)3(s)", "Fe 3+ + 3 H2O ⇌ Fe(OH)3(s) + 3 H+", "-3.2"], ["Fe(OH)2(s)", "e- + Fe 3+ + 2 H2O ⇌ Fe(OH)2(s) + 2 H+", "0.1326"]]);
    assert.match(await h.$eval("#preview tbody tr td.s", e => e.textContent.replace(/\u00a0/g, " ")), /^E° 0\.771 V \(log K 13\.0326\): Fe 3\+ \+ e- ⇌ Fe 2\+$/);
    assert.equal(await h.getAttribute('fieldset[data-i="0"] [data-f="logK"]', "placeholder"), "0.771");
    // a standard potential without electrons among the reactants is told in the entry
    await h.fill('fieldset[data-i="0"] [data-r="1"][data-c="0"]', "");
    await h.fill('fieldset[data-i="0"] [data-r="1"][data-c="1"]', "");
    assert.match(await h.textContent('fieldset[data-i="0"] .err'), /with E° the electrons are among the reactants/);
    assert.ok(await h.$eval("#create", b => b.disabled));
    await h.fill('fieldset[data-i="0"] [data-r="1"][data-c="1"]', "e-");
    // two species formed from each other
    await h.fill('fieldset[data-i="3"] [data-f="product"]', "Fe 3+");
    assert.match(await h.textContent('fieldset[data-i="3"] .err'), /Fe 3\+ and Fe 2\+ are each formed from the other/);
    await h.fill('fieldset[data-i="3"] [data-f="product"]', "Fe(OH)2(s)");
    assert.equal(await h.getAttribute("#name", "placeholder"), "Fe");
    await t.shot("25-manual-input-redox");
    await h.click("#create");
    await t.page.waitForFunction(() => document.querySelector("#tabs .tab.active .t").textContent === "Fe", null, { timeout: 15000 });
    // a predominance diagram against Eh and pH
    const sp = await t.spana();
    await sp.selectOption("#ptype", { label: "Predominance area diagram" });
    await sp.selectOption("#compY", { label: "e-" });
    await sp.click("#make");
    await sp.waitForFunction(() => /Predom: [\d,.\s]+ equilibrium calculations/.test(document.getElementById("status").textContent), null, { timeout: 30000 });
    const labels = await sp.$eval("#plot svg", s => s.textContent.replace(/\s+/g, ""));
    for (const x of ["Fe2+", "Fe(OH)3(s)", "Fe(OH)2(s)", "pH"]) assert.ok(labels.includes(x), `${x} in the diagram (${labels.slice(0, 200)})`);
    await t.shot("26-manual-input-redox-diagram");
  }],
  ["manual input: pKb values, pKw, water and temperature; the file downloaded, replaced, used as a database; the page on its own", async t => {
    await t.mode(true);
    const form = async () => { await t.menu("File", "New chemical system (manual input)"); return t.frame("byhand.html"); };
    let h = await form();
    const rows = () => h.$$eval("#preview tbody tr", r => r.map(x => [(x.cells[0].querySelector("input") || {}).value || x.cells[0].textContent, x.cells[2].textContent.replace("−", "-")]));
    const k = async name => ((await rows()).find(x => x[0] === name) || [])[1];
    // the first example replaces the redox example, after a question
    await h.click("#example");
    await h.click('dialog[open] .btns button:text-is("Replace")');
    await h.waitForFunction(() => /An example: ammonia/.test(document.getElementById("status").textContent));
    assert.deepEqual(await rows(), [["NH4+", "9.25"], ["CuNH3 2+", "4.04"], ["Cu(NH3)2 2+", "7.47"], ["Cu(NH3)3 2+", "10.27"], ["Cu(NH3)4 2+", "11.75"], ["OH-", "-14"], ["Cu(OH)2(s)", "-8.34"]]);
    // the same acid from its pKb value
    await h.selectOption('fieldset[data-i="0"] [data-f="kind"]', "pKb");
    await h.fill('fieldset[data-i="0"] [data-f="values"]', "4,75");
    assert.equal(await k("NH4+"), "9.25");
    assert.match(await h.$eval("#preview tbody tr td.s", e => e.textContent.replace(/ /g, " ")), /^pKb 4\.75 \(pKa 9\.25\): NH3 \+ H2O ⇌ NH4\+ \+ OH-$/);
    // another pKw changes what is entered with pKb or with OH-
    await h.fill("#pKw", "13");
    assert.deepEqual([await k("NH4+"), await k("OH-"), await k("Cu(OH)2(s)")], ["8.25", "-13", "-6.34"]);
    await h.fill("#pKw", "x");
    assert.match(await h.textContent("#problems"), /pKw is not a number/);
    assert.ok(await h.$eval("#create", b => b.disabled));
    await h.fill("#pKw", "14.00");
    // without water there is no OH-; H+ stays, since the entries use it
    await h.uncheck("#water");
    assert.ok(!(await rows()).some(x => x[0] === "OH-"));
    assert.match((await h.textContent("#dat")).split("\n")[0], /^ 3, 5, 1, 0,/);
    await h.check("#water");
    assert.match((await h.textContent("#dat")).split("\n")[0], /^ 3, 6, 1, 0,   \/manual input, t= 25$/);
    // another temperature (advanced mode) is written to the file; a text database is then not offered
    assert.ok(await h.isVisible("#t") && !(await h.$eval("#toDb", b => b.disabled)));
    await h.fill("#t", "37");
    assert.match((await h.textContent("#dat")).split("\n")[0], /t= 37$/);
    assert.ok(await h.$eval("#toDb", b => b.disabled));
    await h.fill("#t", "25");
    // a kind of constant changes the value asked for and the explanation
    await h.selectOption('fieldset[data-i="2"] [data-f="kind"]', "E0");
    assert.equal(await h.getAttribute('fieldset[data-i="2"] [data-f="logK"]', "placeholder"), "0.771");
    assert.match(await h.textContent('fieldset[data-i="2"] .note'), /With E° the electrons are among the reactants/);
    assert.match(await h.textContent('fieldset[data-i="2"] .err'), /with E° the electrons are among the reactants/);
    await h.selectOption('fieldset[data-i="2"] [data-f="kind"]', "ksp");
    assert.equal(await h.textContent('fieldset[data-i="2"] .err'), "");
    // one more reactant: the hydroxide carbonate, with a warning on the charges while a coefficient is missing
    await h.click("#addReaction");
    await h.fill('fieldset[data-i="3"] [data-f="product"]', "Cu2(OH)2CO3(s)");
    await h.click('fieldset[data-i="3"] [data-addre]');
    for (const [r, c, v] of [[0, 0, "2"], [0, 1, "Cu 2+"], [1, 1, "OH-"], [2, 1, "CO3 2-"]]) await h.fill(`fieldset[data-i="3"] [data-r="${r}"][data-c="${c}"]`, v);
    await h.fill('fieldset[data-i="3"] [data-f="logK"]', "33.8");
    assert.match(await h.textContent("#problems"), /2 Cu 2\+ \+ OH- \+ CO3 2- ⇌ Cu2\(OH\)2CO3\(s\): the charges do not add up \(\+1 on the left, 0 on the right\)/);
    assert.ok(!(await h.$eval("#create", b => b.disabled)), "a warning does not stop the file");
    await h.fill('fieldset[data-i="3"] [data-r="1"][data-c="0"]', "2");
    assert.equal(await h.textContent("#problems"), "");
    assert.equal(await k("Cu2(OH)2CO3(s)"), "5.8");
    // an entry is removed
    await h.click('fieldset[data-i="3"] [data-rm]');
    assert.equal(await h.$$eval("fieldset.block", f => f.length), 3);
    // the data file is downloaded as it is shown
    const [dl] = await Promise.all([t.page.waitForEvent("download"), h.click("#download")]);
    assert.equal(dl.suggestedFilename(), "NH3-Cu.dat");
    const dat = fs.readFileSync(await dl.path(), "utf8");
    assert.equal(dat, await h.textContent("#dat"));
    assert.match(dat, /^ 3, 6, 1, 0,   \/manual input, t= 25\nH\+\nNH3\nCu 2\+\nNH4\+ +,  9\.25 +1  1  0\n/);
    // created twice: the second time the program asks for a name, and offers a free one
    await h.click("#create");
    await t.page.waitForFunction(() => document.querySelector("#tabs .tab.active .t").textContent === "NH3-Cu", null, { timeout: 15000 });
    h = await form();
    await h.click("#create");
    await h.waitForSelector("dialog[open] input");
    assert.match(await h.textContent("dialog[open] .msg"), /There is already a data file "NH3-Cu\.dat" in this browser/);
    assert.equal(await h.inputValue("dialog[open] input"), "NH3-Cu (2).dat");
    await h.click('dialog[open] .btns button:text-is("Save")');
    await t.page.waitForFunction(() => document.querySelector("#tabs .tab.active .t").textContent === "NH3-Cu (2)", null, { timeout: 15000 });
    await t.page.waitForFunction(() => ["NH3-Cu.dat", "NH3-Cu (2).dat"].every(n => [...document.querySelectorAll("#sideFiles [data-file]")].some(b => b.dataset.file === n)));
    // with the name kept the old file is replaced, and its tab is used again; a cancelled question saves nothing
    h = await form();
    await h.click("#create");
    await h.waitForSelector("dialog[open] input");
    await h.click('dialog[open] .btns button:text-is("Cancel")');
    await h.waitForFunction(() => document.getElementById("status").textContent === "" && !document.querySelector("dialog[open]"));
    assert.equal(await t.page.textContent("#tabs .tab.active .t"), "Manual input");
    await h.click("#create");
    await h.waitForSelector("dialog[open] input");
    await h.fill("dialog[open] input", "NH3-Cu.dat");
    await h.click('dialog[open] .btns button:text-is("Save")');
    await t.page.waitForFunction(() => document.querySelector("#tabs .tab.active .t").textContent === "NH3-Cu", null, { timeout: 15000 });
    assert.equal(await t.page.$$eval("#tabs .tab .t", x => x.filter(b => b.textContent === "NH3-Cu").length), 1);
    // the same reactions as a text database: handed to the Chemical system tab, which asks what to do with them
    h = await form();
    await h.click("#toDb");
    const db = await t.frame("database.html");
    await db.waitForSelector("dialog[open] .btns button");
    assert.match(await db.textContent("dialog[open] .msg"), /Add the 2 files to them, or use them instead\?/);
    await db.click('dialog[open] .btns button:text-is("Add")');
    await db.waitForFunction(() => /NH3-Cu\.txt/.test(document.getElementById("dbstatus").textContent), null, { timeout: 15000 });
    assert.match(await h.textContent("#status"), /NH3-Cu\.txt and NH3-Cu\.elt go to the databases of the Chemical system tab/);
    await t.menu("Database", "KTH course database KD1280");
    await db.waitForFunction(() => /^The KTH course database/.test(document.getElementById("dbstatus").textContent), null, { timeout: 15000 });
    // "Start again" empties the form, after a question
    h = await form();
    await h.click("#clear");
    await h.click('dialog[open] .btns button:text-is("Remove")');
    await h.waitForFunction(() => !document.getElementById("empty").hidden);
    assert.ok(await h.isVisible("#empty") && await h.$eval("#create", b => b.disabled));
    assert.equal(await h.$$eval("fieldset.block", f => f.length), 1);
    for (const title of ["NH3-Cu", "NH3-Cu (2)"]) await t.page.click(`#tabs .tab:has(.t:text-is("${title}")) .x`);
    // the page on its own: the example, and the diagram page opens with the new file
    const alone = await t.page.context().newPage();
    try {
      await alone.goto(new URL("byhand.html", t.page.url()).href);
      await alone.bringToFront();
      await alone.click("#example");
      await alone.fill("#name", "Alone");
      await alone.click("#create");
      await alone.waitForURL(/spana\.html\?file=Alone\.dat$/, { timeout: 15000 });
      await alone.waitForFunction(() => document.getElementById("fileName").textContent === "Alone.dat" && !document.getElementById("make").disabled);
    } finally { await alone.close(); await t.page.bringToFront(); }
    // a new page starts in normal mode (the init script of this test), which the stored setting follows: back to advanced
    await t.mode(false);
    await t.mode(true);
  }],
  ["a database in the CHESS format (.tdb) is converted when it is loaded, and searched", async t => {
    await t.page.click("#tabs .tab .t");
    await t.menu("File", "New chemical system");
    const db = await t.frame("database.html");
    await t.page.setInputFiles("#openDb", path.join(ROOT, "webpoc", "tests", "chess", "small.tdb"));
    await db.waitForSelector("dialog[open] .btns button");
    await db.click('dialog[open] .btns button:text-is("Use instead")');
    await db.waitForFunction(() => /^Your files: small-chess\.txt/.test(document.getElementById("dbstatus").textContent), null, { timeout: 15000 });
    await db.waitForFunction(() => /CHESS format/.test(document.getElementById("status").textContent));
    assert.match(await db.textContent("#status"), /small\.tdb \(CHESS format\) was converted to small-chess\.txt: 6 components, 7 aqueous species, 1 gas, 2 solids\. Left out: 1 surface site, 2 reactions\./);
    assert.match(await db.textContent("#log"), /NoK\(aq\): no log K at 25 C/);
    // calcium (the only component of its element) and carbonate; the mineral has the ending of a solid
    await db.click('#ptable button:text-is("Ca")');
    await db.click('#ptable button:text-is("C")');
    await db.click('#avail button:text-is("CO3 2-")');
    await db.click("#search");
    await db.waitForFunction(() => /species found/.test(document.getElementById("status").textContent));
    const found = await db.$$eval("#found tr", r => r.slice(1).map(x => x.textContent.replace(/\s+/g, " ").trim()));
    for (const n of ["OH-", "HCO3-", "CaCO3(aq)", "CO2(g)", "Calcite(s)"]) assert.ok(found.some(x => x.startsWith(n)), `${n} is found (${found.join(", ")})`);
    // a file with that ending that is no CHESS database changes nothing
    await t.page.setInputFiles("#openDb", { name: "notes.tdb", mimeType: "text/plain", buffer: Buffer.from("hello\n") });
    await db.waitForFunction(() => /"notes\.tdb" is not a database in the CHESS format/.test(document.getElementById("status").textContent));
    assert.match(await db.textContent("#dbstatus"), /^Your files: small-chess\.txt/);
    await t.menu("Database", "KTH course database KD1280");
    await db.waitForFunction(() => /^The KTH course database/.test(document.getElementById("dbstatus").textContent), null, { timeout: 15000 });
  }],
  ["a KTH search with sulfate leaves out H2SO4, which has no log K", async t => {
    await t.page.click("#tabs .tab .t");
    await t.menu("File", "New chemical system");
    const db = await t.frame("database.html");
    await db.click('#ptable button:text-is("S")');
    await db.click('#avail button:text-is("SO4 2-")');
    await db.click("#search");
    await db.waitForFunction(() => /species found/.test(document.getElementById("status").textContent));
    assert.match(await db.textContent("#status"), /Left out, without log K in the database: H2SO4/);
    assert.ok(!(await db.$eval("#toDiagram", b => b.disabled)));
  }],
  ["a connection to the browser storage that the browser closed is opened again: the search result is saved and opened", async t => {
    // Safari closes the connections to IndexedDB when it loses its storage process (a tab long in
    // the background, a computer that slept); every transaction on them then fails with "The
    // database connection is closing". Here every connection of the page is closed (see the init script).
    await t.page.click("#tabs .tab .t");
    await t.menu("File", "New chemical system");
    const db = await t.frame("database.html");
    await db.click('#ptable button:text-is("F")');       // (fluoride, the only component of its element, is chosen at once)
    await db.click("#search");
    await db.waitForFunction(() => /species found/.test(document.getElementById("status").textContent));
    let closed = 0;
    for (const f of t.page.frames()) closed += await f.evaluate(() => { const c = window.__idb || []; c.forEach(d => d.close()); return c.length; }).catch(() => 0);
    assert.ok(closed >= 2, "the connections of the window and of the tab were open: " + closed);
    await db.click("#toDiagram");
    await t.page.waitForFunction(() => /^H\+_F-/.test(document.querySelector("#tabs .tab.active .t").textContent), null, { timeout: 8000 })
      .catch(async () => { throw new Error("no diagram tab: " + await db.textContent("#status")); });
    await t.page.waitForFunction(() => [...document.querySelectorAll("#sideFiles [data-file]")].some(b => b.dataset.file === "H+_F-.dat"))
      .catch(async () => { throw new Error("not in the list of files: " + await t.page.$$eval("#sideFiles [data-file]", x => x.map(b => b.dataset.file).join(", "))); });
    const sp = await t.spana();
    await sp.waitForFunction(() => !document.getElementById("make").disabled);
    assert.equal(await t.page.evaluate(() => Store.temporary()), null, "saved in the storage of the browser");
    assert.equal(await t.page.textContent("#sideNote"), "Files stay in this browser.");
    // The storage stays lost (Safari can be in that state until it is started again): every new connection
    // is closed too. The file is then kept in the memory of the page, the diagram is opened and made, and the
    // list of files says that the files are there for this visit only.
    const closeAll = async () => { for (const f of t.page.frames()) await f.evaluate(() => (window.__idb || []).forEach(d => d.close())).catch(() => {}); };
    await t.page.evaluate(() => { window.__idbDead = true; });
    await closeAll();
    await t.page.click("#tabs .tab .t");
    await t.menu("File", "New chemical system");
    await db.click('#ptable button:text-is("Cl")');
    await db.click("#search");
    await db.waitForFunction(() => /species found/.test(document.getElementById("status").textContent));
    await db.click("#toDiagram");
    await t.page.waitForFunction(() => /^H\+_Cl-/.test(document.querySelector("#tabs .tab.active .t").textContent), null, { timeout: 8000 })
      .catch(async () => { throw new Error("no diagram tab without storage: " + await db.textContent("#status")); });
    assert.match(await db.textContent("#status"), /^The storage of this browser cannot be used now \(.*\): H\+_Cl-\.dat is kept until the page is closed or reloaded/);
    await t.page.waitForFunction(() => /cannot be used now, so the files are kept only until this page is closed/.test(document.getElementById("sideNote").textContent));
    assert.ok(await t.page.$eval("#sideNote", e => e.classList.contains("warn") && /^The browser says: /.test(e.title)));
    // (the files saved before cannot be read and are not listed; the new one is)
    assert.deepEqual(await t.page.$$eval("#sideFiles [data-file]", x => x.map(b => b.dataset.file)), ["H+_Cl-.dat"]);
    const sp1 = await t.spana();
    await sp1.waitForFunction(() => !document.getElementById("make").disabled);
    await sp1.click("#make");
    await sp1.waitForFunction(() => /^SED: /.test(document.getElementById("status").textContent), null, { timeout: 20000 });
    assert.ok(await sp1.$$eval("#plot svg path", p => p.length) > 5, "the diagram is made");
    // the storage works again: the file kept in the memory is written to it, and the note goes
    await t.page.evaluate(() => { window.__idbDead = false; });
    await t.page.evaluate(async () => { await Store.keys("files"); });
    await t.page.waitForFunction(() => Store.temporary() === null);
    const inStorage = await t.page.evaluate(() => new Promise((res, rej) => {
      const r = indexedDB.open("eq-diagr-web", 1);
      r.onerror = () => rej(r.error);
      r.onsuccess = () => { const q = r.result.transaction("files").objectStore("files").getAllKeys(); q.onsuccess = () => { r.result.close(); res(q.result.map(String)); }; };
    }));
    assert.ok(inStorage.includes("H+_Cl-.dat") && inStorage.includes("H+_F-.dat"), "in the storage of the browser: " + inStorage.join(", "));
    await t.page.click("#tabs .tab .t");
    await t.menu("File", "New chemical system");
    await t.page.waitForFunction(() => document.getElementById("sideNote").textContent === "Files stay in this browser.")
      .catch(async () => { throw new Error("the note stays: " + await t.page.textContent("#sideNote")); });
    await db.click('#ptable button:text-is("F")');
    await db.click("#search");
    await db.waitForFunction(() => /species found/.test(document.getElementById("status").textContent));
    // when the file cannot be saved at all, the diagram is opened all the same, and the tab says that it is not saved
    await db.evaluate(() => { Store.realPut = Store.put; Store.put = () => Promise.reject(new Error("no room")); });
    await db.click("#toDiagram");
    // (the name is taken: the tab asks for another one)
    await db.waitForSelector('dialog[open] button:text-is("Save")');
    await db.fill("dialog[open] input", "unsaved.dat");
    await db.click('dialog[open] button:text-is("Save")');
    await t.page.waitForFunction(() => document.querySelector("#tabs .tab.active .t").textContent === "unsaved")
      .catch(async () => { throw new Error("no tab of the unsaved file: " + await db.textContent("#status") + " | tab: " + await t.page.textContent("#tabs .tab.active .t") + " | dialog: " + await t.page.$$eval("dialog[open]", x => x.map(d => d.textContent.slice(0, 120)).join())); });
    assert.match(await db.textContent("#status"), /could not be saved in this browser \(no room\)/);
    assert.ok(!(await t.page.$$eval("#sideFiles [data-file]", x => x.map(b => b.dataset.file))).includes("unsaved.dat"));
    const sp2 = await t.spana();
    await sp2.waitForFunction(() => !document.getElementById("make").disabled);
    assert.match(await sp2.textContent("#sysSummary"), /2 components/);
    for (const name of ["unsaved", "H+_Cl-", "H+_F-"]) {
      await t.page.click(`#tabs .tab:has(.t:text-is("${name}")) .x`);
      const no = await t.page.waitForSelector('dialog[open] button:text-is("Don\'t save")', { timeout: 1500 }).catch(() => null);
      if (no) await no.click();
      await t.page.waitForFunction(n => !document.querySelector("dialog[open]") && ![...document.querySelectorAll("#tabs .tab .t")].some(e => e.textContent === n), name);
    }
    await db.evaluate(() => { Store.put = Store.realPut; delete Store.realPut; });
  }],
  ["constants as stepwise pKa or pKb: the values of phosphoric acid; a step changes alone", async t => {
    await t.page.click("#tabs .tab .t");
    await t.menu("File", "New chemical system");
    const db = await t.frame("database.html");
    await db.click('#ptable button:text-is("P")');
    await db.click('#avail button:text-is("PO4 3-")');
    await db.click("#search");
    await db.waitForFunction(() => /species found/.test(document.getElementById("status").textContent));
    await db.click("#toDiagram");
    await t.page.waitForFunction(() => /^H\+_PO43-/.test(document.querySelector("#tabs .tab.active .t").textContent));
    const sp = await t.spana();
    await sp.evaluate(() => { document.getElementById("sysPanel").open = true; });
    const rows = () => sp.$$eval("#specTable tr", r => r.filter(x => x.querySelector("[data-logk]")).map(x => [x.cells[1].textContent, (x.querySelector(".kkind") || {}).textContent || "", x.querySelector("[data-logk]").value]));
    assert.deepEqual(await rows(), [["H2PO4-", "", "19.553"], ["H3PO4", "", "21.702"], ["HPO4 2-", "", "12.346"], ["OH-", "", "-14"]]);
    await sp.selectOption("#kMode", "step");
    assert.deepEqual(await rows(), [["H2PO4-", "pKa", "7.207"], ["H3PO4", "pKa", "2.149"], ["HPO4 2-", "pKa", "12.346"], ["OH-", "pKw", "14"]]);
    assert.equal(await sp.$eval('#specTable tr:has(td.name:text-is("H2PO4-")) .kkind', e => e.title), "H2PO4- ⇌ HPO4 2- + H+");
    // pKa2 one unit higher: the accumulated log K of H2PO4- and H3PO4 move, the other steps stay
    const f = '#specTable tr:has(td.name:text-is("H2PO4-")) [data-logk]';
    await sp.fill(f, "8.207"); await sp.press(f, "Tab");
    await sp.waitForFunction(() => /^H2PO4- +, +20\.553 /m.test(document.getElementById("datText").textContent));
    const dat = await sp.textContent("#datText");
    assert.ok(/^H3PO4 +, +22\.702 /m.test(dat) && /^HPO4 2- +, +12\.346 /m.test(dat));
    assert.deepEqual(await rows(), [["H2PO4-", "pKa", "8.207"], ["H3PO4", "pKa", "2.149"], ["HPO4 2-", "pKa", "12.346"], ["OH-", "pKw", "14"]]);
    assert.equal(await sp.$$eval("#specTable tr.changed", x => x.length), 1, "one step is marked as changed");
    await t.shot("23-individual-steps");
    await sp.click("#specTable tr.changed [data-kreset]");
    await sp.waitForFunction(() => /^H2PO4- +, +19\.553 /m.test(document.getElementById("datText").textContent) && !document.querySelector("#specTable tr.changed"));
    // the same steps as pKb of their bases (pKb = pKw - pKa); a pKb is changed alone too
    await sp.selectOption("#kMode", "stepb");
    assert.deepEqual(await rows(), [["H2PO4-", "pKb", "6.793"], ["H3PO4", "pKb", "11.851"], ["HPO4 2-", "pKb", "1.654"], ["OH-", "pKw", "14"]]);
    assert.equal(await sp.$eval('#specTable tr:has(td.name:text-is("H2PO4-")) .kkind', e => e.title), "HPO4 2- + H2O ⇌ H2PO4- + OH-");
    assert.equal(await sp.textContent("#specTable tr th:nth-child(3)"), "pKb or log K");
    await sp.fill(f, "5.793"); await sp.press(f, "Tab");
    await sp.waitForFunction(() => /^H2PO4- +, +20\.553 /m.test(document.getElementById("datText").textContent));
    assert.deepEqual(await rows(), [["H2PO4-", "pKb", "5.793"], ["H3PO4", "pKb", "11.851"], ["HPO4 2-", "pKb", "1.654"], ["OH-", "pKw", "14"]]);
    await sp.click("#specTable tr.changed [data-kreset]");
    await sp.waitForFunction(() => /^H2PO4- +, +19\.553 /m.test(document.getElementById("datText").textContent) && !document.querySelector("#specTable tr.changed"));
    // back to the accumulated view, which later steps expect
    await sp.selectOption("#kMode", "cum");
    assert.deepEqual((await rows()).map(r => r[2]), ["19.553", "21.702", "12.346", "-14"]);
  }],
  ["a dropped data file opens in a tab; the readout lists the species; the diagram can be printed", async t => {
    const dat = await t.page.evaluate(async () => (await fetch("data/examples/" + encodeURIComponent("01-Make your 1st diagram.dat"))).text());
    const dt = await t.page.evaluateHandle(text => { const d = new DataTransfer(); d.items.add(new File([text], "dropped.dat", { type: "text/plain" })); return d; }, dat);
    await t.page.dispatchEvent("body", "dragover", { dataTransfer: dt });
    assert.ok(await t.page.evaluate(() => document.body.classList.contains("dropping")), "the drop zone is shown");
    await t.page.dispatchEvent("body", "drop", { dataTransfer: dt });
    await t.page.waitForFunction(() => document.querySelector("#tabs .tab.active .t").textContent === "dropped");
    const sp = await t.spana();
    await sp.waitForFunction(() => !document.getElementById("make").disabled);
    await t.menu("File");
    assert.ok(await t.page.$eval('.menu:not([hidden]) button:has-text("Print the diagram")', b => b.disabled), "nothing to print yet");
    await t.page.keyboard.press("Escape");
    await sp.click("#make");
    await sp.waitForSelector("#plot svg");
    const box = await sp.$eval("#plot svg", s => { const r = s.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
    const fb = await (await sp.frameElement()).boundingBox();
    // (the pointer is moved until the readout answers: in Chromium the first move after the
    // diagram appears is sometimes not delivered to the new drawing)
    let text = "";
    for (let i = 0; i < 20 && !/At this pH/.test(text); i++) {
      await t.page.mouse.move(fb.x + box.x + box.w * 0.6 + (i % 2), fb.y + box.y + box.h * 0.5);
      await wait(150);
      text = await sp.$eval("#readout", e => e.textContent);
    }
    assert.match(text, /At this pH:.*Fe2\+ −5\.\d\d.*H\+ −\d/, "species at the pointer: " + text);
    await t.menu("File");
    assert.ok(!(await t.page.$eval('.menu:not([hidden]) button:has-text("Print the diagram")', b => b.disabled)));
    await t.page.keyboard.press("Escape");
    await t.page.emulateMedia({ media: "print" });
    assert.deepEqual(await sp.evaluate(() => ["settings", "exportBar", "plot"].map(id => getComputedStyle(document.getElementById(id)).display)), ["none", "none", "block"]);
    await t.page.emulateMedia({ media: "screen" });
  }],
  ["the .csv file has the tables of the held diagrams after the one of the diagram shown", async t => {
    const sp = await t.spana();
    assert.equal(await t.page.textContent("#tabs .tab.active .t"), "dropped");
    const made = () => sp.waitForFunction(() => document.getElementById("staleBadge").hidden && !document.getElementById("make").disabled && !document.getElementById("plot").classList.contains("stale"));
    await sp.click("#keepBtn");
    await sp.fill('#concTable [data-low="1"]', "1e-4"); await sp.press('#concTable [data-low="1"]', "Tab");
    await sp.click("#make"); await made();
    const [dl] = await Promise.all([t.page.waitForEvent("download"), exportItem(sp, "#dlCsv")]);
    const csv = require("fs").readFileSync(await dl.path(), "utf8");
    assert.ok(csv.startsWith('"===== Diagram shown: Fe 2+ total 1e-4 ====="\n'), csv.slice(0, 80));
    assert.ok(csv.includes('\n"===== Held diagram 1: Fe 2+ total 1e-5 ====="\n'));
    assert.equal(csv.split("TABLE output from program SED").length - 1, 2, "two tables");
    await sp.click('#kept button[data-unkeep="0"]');
    const [dl2] = await Promise.all([t.page.waitForEvent("download"), exportItem(sp, "#dlCsv")]);
    assert.ok(!/=====/.test(require("fs").readFileSync(await dl2.path(), "utf8")), "the table alone without held diagrams");
    // Hold is still on: the diagram shown is held with the button of the row; Hold off lets it go
    await sp.click("#kept [data-holdadd]");
    assert.equal(await sp.$$eval("#kept .k", k => k.length), 1);
    await sp.click("#keepBtn");
    assert.ok(await sp.$eval("#kept", k => k.hidden) && (await sp.getAttribute("#keepBtn", "aria-pressed")) === "false");
  }],
  ["a link to a diagram carries the data file and makes the diagram", async t => {
    await t.menu("File");
    assert.ok(!(await t.page.$eval('.menu:not([hidden]) button:has-text("Copy a link to this diagram")', b => b.disabled)));
    await t.page.keyboard.press("Escape");
    const sp0 = await t.spana();
    const url = await t.page.evaluate(async text => EqApp.shareUrl("linked.dat", text), await sp0.$eval("#datText", e => e.textContent));
    assert.match(url, /app\.html#dat=linked\.dat&[zt]=[A-Za-z0-9_-]+$/);
    assert.ok(url.length < 2500, `a short link for a small system (${url.length} characters)`);
    await t.page.evaluate(u => { location.hash = u.slice(u.indexOf("#")); }, url);
    await t.page.waitForFunction(() => document.querySelector("#tabs .tab.active .t").textContent === "linked");
    const sp = await t.spana();
    await sp.waitForSelector("#plot svg", { timeout: 15000 });
    assert.equal(await t.page.evaluate(() => location.hash), "", "the data leaves the address bar");
    assert.equal(await sp.$eval("#datText", e => e.textContent), await sp0.$eval("#datText", e => e.textContent), "the same data file");
    assert.ok(await sp.$eval("#linkNote", n => n.hidden), "a link without options sets none");
  }],
  ["a copied link also carries the options of the calculation and the database; they hold in normal mode and can be dropped", async t => {
    const wasAdv = await t.page.evaluate(() => document.documentElement.classList.contains("adv"));
    await t.mode(true);
    const sp0 = await t.spana();
    const made = f => f.waitForFunction(() => document.getElementById("staleBadge").hidden && !document.getElementById("make").disabled && !document.getElementById("plot").classList.contains("stale") && !!document.querySelector("#plot svg"));
    await sp0.evaluate(() => { document.querySelectorAll("details.panel").forEach(d => { d.open = true; }); });
    await sp0.fill("#nsteps", "30"); await sp0.dispatchEvent("#nsteps", "change");
    await sp0.fill("#ionic", "0.1"); await sp0.dispatchEvent("#ionic", "change");
    await sp0.selectOption("#model", "0");
    await sp0.click("#make"); await made(sp0);
    const points = async f => +(await t.page.textContent("#sbStatus")).match(/([\d,]+) equilibrium calculations/)[1].replace(/,/g, "");
    const n0 = await points();
    // the link as File > Copy a link makes it
    const d = await sp0.evaluate(() => EqView.shareData());
    assert.deepEqual(d.options, { nsteps: "30", ionic: "0.1", model: "0" }, "the options that differ from those of the programs");
    // the menu command itself: the link on the clipboard has the options, and the database when it is one that comes with the program
    await t.page.evaluate(() => { window.__copied = null; Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async s => { window.__copied = s; } } }); });
    await t.menu("File", "Copy a link to this diagram");
    await t.page.waitForFunction(() => !!window.__copied);
    const copied = await t.page.evaluate(() => window.__copied), said = await t.page.textContent("#sbStatus");
    assert.match(copied, /app\.html(\?db=[a-z0-9]+)?#dat=[^&]+&[zt]=[A-Za-z0-9_-]+&o=[A-Za-z0-9_-]+$/);
    assert.match(said, /The link holds the data file itself, 3 options of the calculation/);
    assert.equal(/\?db=/.test(copied), /and opens with the /.test(said), "the status line names the database of the link");
    const url = await t.page.evaluate(async ([text, o]) => EqApp.shareUrl("fromlink.dat", text, o, "release"), [d.text, d.options]);
    assert.match(url, /app\.html\?db=release#dat=fromlink\.dat&[zt]=[A-Za-z0-9_-]+&o=[A-Za-z0-9_-]+$/);
    // opened in normal mode, where steps and activity coefficients are not shown
    await t.mode(false);
    await t.page.evaluate(u => { location.hash = u.slice(u.indexOf("#")); }, url);
    await t.page.waitForFunction(() => document.querySelector("#tabs .tab.active .t").textContent === "fromlink");
    const sp = await t.spana();
    await made(sp);
    assert.deepEqual(await sp.evaluate(() => ["nsteps", "ionic", "model"].map(i => document.getElementById(i).value)), ["30", "0.1", "0"]);
    assert.equal(await sp.$eval("#linkNote", n => n.hidden ? "" : document.getElementById("linkText").textContent), "Options from the link: 30 steps; ionic strength 0.1; activity coefficients: Davies.");
    assert.equal(await points(), n0, "the same number of points as where the link was copied, although normal mode does not show the steps");
    assert.match(await sp.$eval("#plot svg", s => s.textContent), /I= ?0\.1/, "the ionic strength is in the diagram");
    await t.shot("22-link-options");
    // the options of this browser again
    await sp.click("#linkDrop");
    assert.ok(await sp.$eval("#linkNote", n => n.hidden));
    assert.deepEqual(await sp.evaluate(() => ["nsteps", "ionic", "model"].map(i => document.getElementById(i).value)), ["", "", ""]);
    assert.ok(!(await sp.$eval("#staleBadge", b => b.hidden)), "the diagram shown is no longer that of the settings");
    // values of an address are not trusted: only known options, numbers, choices of the lists and ticks
    assert.ok(await sp.evaluate(() => EqView.applyLinkOptions({ nsteps: "1e400x", ionic: "<b>1</b>", model: "99", temp: "25; DROP", aqu: "yes", height: "2", other: 1 })));
    assert.deepEqual(await sp.evaluate(() => ["nsteps", "ionic", "model", "temp", "height"].map(i => document.getElementById(i).value).concat(document.getElementById("aqu").checked)), ["", "", "", "25", "2", false]);
    assert.equal(await sp.textContent("#linkText"), "Options from the link: text height 2.");
    await sp.click("#linkDrop");
    await sp.click("#make"); await made(sp);
    await t.mode(wasAdv);
  }],
  ["temperature correction: log K at the temperature of the Options, shown above the settings, and off again", async t => {
    const wasAdv = await t.page.evaluate(() => document.documentElement.classList.contains("adv"));
    await t.mode(true);
    await t.menu("File", "Open an example");
    await t.page.click('#exList [data-ex="04-Log conc diagr"]');
    await t.page.waitForFunction(() => document.querySelector("#tabs .tab.active .t").textContent === "04-Log conc diagr");
    const sp = await t.spana();
    const made = () => sp.waitForFunction(() => document.getElementById("staleBadge").hidden && !document.getElementById("make").disabled && !document.getElementById("plot").classList.contains("stale") && !!document.querySelector("#plot svg"));
    const curves = () => sp.$$eval("#plot svg path", ps => ps.map(q => q.getAttribute("d")).join("|"));
    await sp.evaluate(() => { document.querySelectorAll("details.panel").forEach(d => { d.open = true; }); });
    // the temperature alone changes no curve of this diagram (no ionic strength)
    await sp.click("#make"); await made();
    const at25 = await curves(), file = await sp.textContent("#datText");
    await sp.fill("#temp", "60"); await sp.dispatchEvent("#temp", "change");
    await sp.click("#make"); await made();
    assert.equal(await curves(), at25, "the temperature of the Options does not change log K");
    assert.ok(await sp.$eval("#tcorrNote", n => n.hidden), "no note while the correction is off");
    // with the correction: said above the settings before and after the run, and the curves move
    await sp.check("#tcorr");
    assert.match(await sp.$eval("#tcorrNote", n => n.hidden ? "" : n.textContent), /Temperature correction on\.\s+The diagram shown was made without it\. Plot the diagram to apply it\./);
    await sp.click("#make"); await made();
    const note = await sp.$eval("#tcorrNote", n => n.hidden ? "" : document.getElementById("tcorrText").textContent);
    const m = note.match(/^log K at 60 °C for (\d+) of (\d+) reactions \(the file is at 25 °C\), with the enthalpy data of the eq-diagr database\./);
    assert.ok(m && +m[1] > 10 && +m[1] <= +m[2], note);
    assert.notEqual(await curves(), at25, "the curves are those of 60 °C");
    assert.match(await t.page.textContent("#sbStatus"), /temperature correction: log K at 60 °C for \d+ of \d+ reactions/);
    assert.equal(await sp.textContent("#datText"), file.replace(/\r/g, ""), "the data file is not changed");
    // the constants used are listed: water goes from -14.00 to -13.03 (pKw at 60 °C)
    const rows = await sp.$$eval("#tcorrTable tr", r => r.map(x => [...x.cells].map(c => c.textContent)));
    const oh = rows.find(r => r[0] === "OH-");
    assert.ok(oh && Math.abs(parseFloat(oh[1].replace("−", "-")) + 14.0) < 0.01 && Math.abs(parseFloat(oh[2].replace("−", "-")) + 13.03) < 0.02, JSON.stringify(oh));
    // a link carries it; the note is also there in normal mode, where the option itself is not shown
    assert.equal((await sp.evaluate(() => EqView.shareData())).options.tcorr, true);
    await t.shot("25-temperature-correction");
    // off again: the note goes and the diagram is that of the file
    await sp.uncheck("#tcorr");
    assert.ok(await sp.$eval("#tcorrNote", n => n.hidden));
    await sp.click("#make"); await made();
    assert.equal(await curves(), at25);
    await sp.fill("#temp", ""); await sp.dispatchEvent("#temp", "change");
    await sp.click("#make"); await made();
    await t.mode(wasAdv);
  }],
  ["the SIT model: a fixed ionic strength is refused in the form, and with a calculated one the coefficients of the release are used", async t => {
    const wasAdv = await t.page.evaluate(() => document.documentElement.classList.contains("adv"));
    await t.mode(true);
    const sp = await t.spana();
    const made = () => sp.waitForFunction(() => document.getElementById("staleBadge").hidden && !document.getElementById("make").disabled && !document.getElementById("plot").classList.contains("stale") && !!document.querySelector("#plot svg"));
    await sp.evaluate(() => { document.querySelectorAll("details.panel").forEach(d => { d.open = true; }); });
    await sp.selectOption("#model", "1");
    await sp.fill("#ionic", "0.5"); await sp.dispatchEvent("#ionic", "change");
    assert.match(await sp.textContent("#concWarn"), /With the SIT model the ionic strength must be calculated/);
    assert.ok(await sp.$eval("#make", b => b.disabled), "no diagram can be made with SIT and a fixed ionic strength");
    await sp.fill("#ionic", "-1"); await sp.dispatchEvent("#ionic", "change");
    assert.doesNotMatch(await sp.textContent("#concWarn"), /SIT model/);
    await sp.click("#make"); await made();
    const log = await sp.textContent("#log");
    assert.match(log, /Reading SIT data from "\/SIT-coefficients\.dta"/, "the coefficients of the release are read");
    assert.doesNotMatch(log, /no SIT data file found|will not be performed/);
    assert.match(await t.page.textContent("#sbStatus"), /equilibrium calculations/);
    // the species of one charge have coefficients of their own (the table of results has them)
    const f = await sp.$eval("#csv", c => { const ls = c.textContent.split(/\r?\n/), h = ls.find(l => /logf\(/.test(l)).split(","), r = ls[ls.indexOf(ls.find(l => /logf\(/.test(l))) + 5].split(",").map(parseFloat);
      return h.map((n, i) => [n.replace(/"/g, "").trim(), r[i]]).filter(x => /^logf\(/.test(x[0]) && x[1] < -0.001).map(x => x[1]); });
    assert.ok(f.length >= 2 && new Set(f.map(v => v.toFixed(4))).size >= 2, "activity coefficients are calculated: " + f.join(", "));
    await sp.selectOption("#model", ""); await sp.fill("#ionic", ""); await sp.dispatchEvent("#ionic", "change");
    await sp.click("#make"); await made();
    await t.mode(wasAdv);
  }],
  ["unticked reactions are deleted for good; diagram name, no table, saved defaults", async t => {
    await t.menu("File", "Open an example");
    await t.page.click('#exList [data-ex="07-Solubility Al"]');
    await t.page.waitForFunction(() => document.querySelector("#tabs .tab.active .t").textContent === "07-Solubility Al");
    const sp = await t.spana();
    await sp.evaluate(() => document.querySelectorAll("details").forEach(d => { d.open = true; }));
    const count = async () => (await sp.textContent("#sysSummary")).match(/(\d+) complexes, (\d+) solids/).slice(1).map(Number);
    const [nx, nf] = await count();
    assert.ok(await sp.$eval("#delOff", b => b.hidden), "nothing to delete");
    const name = await sp.$eval("#specTable input[data-off]", e => e.dataset.off);
    const rowNames = () => sp.$$eval("#specTable td.name", c => c.map(x => x.textContent.trim()));
    const rowsBefore = await rowNames();
    await sp.click("#specTable input[data-off]");
    await sp.waitForFunction(() => !document.getElementById("delOff").hidden);
    assert.deepEqual(await rowNames(), rowsBefore, "the unticked reaction stays in its row");
    assert.ok(await sp.$eval("#specTable tr", (r, n) => { const first = document.querySelector("#specTable td.name").closest("tr"); return first.classList.contains("off") && first.querySelector("td.name").textContent.trim() === n.trim(); }, name), "struck through, in the first row");
    assert.ok((await sp.textContent("#datText")).includes("*" + name));
    await sp.click("#delOff");
    assert.ok((await sp.textContent("dialog[open] .msg")).includes(name));
    await sp.click('dialog[open] .btns button:text-is("Delete")');
    await sp.waitForFunction(() => document.getElementById("delOff").hidden && !/\*/.test(document.getElementById("datText").textContent));
    const [nx2, nf2] = await count();
    assert.equal(nx2 + nf2, nx + nf - 1);
    assert.ok(!(await sp.textContent("#datText")).split("\n").some(l => l.split(",")[0].trim() === name));
    // the diagram name names the exported files; without the table there is no .csv
    await sp.fill("#diagName", "aluminium what-if");
    await sp.uncheck("#tblOn");
    await sp.click("#saveDef");
    assert.equal(await sp.evaluate(() => JSON.parse(localStorage.getItem("eqdiagr.calcDefaults")).tblOn), false);
    await sp.click("#make");
    await sp.waitForFunction(() => !!document.querySelector("#plot svg") && document.getElementById("staleBadge").hidden && !document.getElementById("make").disabled);
    assert.ok(await sp.$eval("#dlCsv", b => b.disabled), "no table of results");
    const [dl] = await Promise.all([t.page.waitForEvent("download"), exportItem(sp, "#dlSvg")]);
    assert.equal(dl.suggestedFilename(), "aluminium what-if.svg");
    // the saved defaults are those of a new tab; "Program defaults" takes them back
    await t.menu("File", "Open an example");
    await t.page.click('#exList [data-ex="02-Fraction diagram"]');
    await t.page.waitForFunction(() => document.querySelector("#tabs .tab.active .t").textContent === "02-Fraction diagram");
    const sp2 = await t.spana();
    assert.ok(!(await sp2.$eval("#tblOn", e => e.checked)), "the saved default");
    await sp2.evaluate(() => document.querySelectorAll("details").forEach(d => { d.open = true; }));
    await sp2.click("#resetDef");
    assert.ok(await sp2.$eval("#tblOn", e => e.checked));
    assert.equal(await sp2.evaluate(() => localStorage.getItem("eqdiagr.calcDefaults")), null);
  }],
  ["diagram style: own pen colours, white on black, width, and the page of the PDF and PostScript files", async t => {
    const sp = await t.spana();
    await sp.click("#make");
    await sp.waitForFunction(() => !!document.querySelector("#plot svg") && document.getElementById("staleBadge").hidden && !document.getElementById("make").disabled);
    const vb = () => sp.$eval("#plot svg", s => s.getAttribute("viewBox").split(" ").map(Number));
    const w0 = (await vb())[2];
    await sp.click("#styleBtn");
    assert.ok(await sp.$eval("#stColors", e => e.hidden));
    // the texts above the diagram can be left out
    const heading = () => sp.$$eval("#plot svg text", x => x.map(e => e.textContent).filter(e => /=/.test(e)));
    assert.ok((await heading()).some(e => /^t=/.test(e)) && (await heading()).some(e => /TOT/.test(e)));
    await sp.uncheck("#stHeadTemp");
    assert.ok(!(await heading()).some(e => /^t=/.test(e)) && (await heading()).some(e => /TOT/.test(e)), "no temperature");
    await sp.uncheck("#stHeadConc");
    assert.deepEqual(await heading(), []);
    await sp.check("#stHeadTemp"); await sp.check("#stHeadConc");
    await sp.selectOption("#stPalette", "custom");
    assert.ok(!(await sp.$eval("#stColors", e => e.hidden)));
    await sp.$eval('#stPens input[data-pen="1"]', el => { el.value = "#00aa00"; el.dispatchEvent(new Event("change", { bubbles: true })); });
    await sp.waitForFunction(() => document.querySelectorAll('#plot svg path[stroke="#00aa00"]').length > 0);
    await sp.selectOption("#stWidth", "1.5");
    assert.ok((await vb())[2] > 1.3 * w0, "a wider diagram");
    assert.ok(await sp.$eval("#stOrient", e => e.disabled), "no orientation for the diagram alone");
    await sp.selectOption("#stPage", "a4"); await sp.selectOption("#stOrient", "1"); await sp.selectOption("#stScale", "75");
    await sp.check("#stHeader"); await sp.selectOption("#stPs", "ps");
    await sp.click('#styleDlg button[value="close"]');
    const fs = require("fs");
    const [d1] = await Promise.all([t.page.waitForEvent("download"), exportItem(sp, "#dlPdf")]);
    const pdf = fs.readFileSync(await d1.path(), "latin1");
    assert.ok(pdf.includes("/MediaBox [0 0 841.89 595.28]"), "A4, landscape");
    assert.ok(/q 0\.7500 0 0 0\.7500 28\.35 28\.35 cm/.test(pdf), "75 %, 1 cm from the left and from the bottom");
    assert.match(pdf, /\(02-Fraction diagram {4}\d{4}-\d\d-\d\d \d\d:\d\d:\d\d\) Tj/);
    assert.equal(await sp.textContent("#dlEpsExt"), ".ps");
    const [d2] = await Promise.all([t.page.waitForEvent("download"), exportItem(sp, "#dlEps")]);
    assert.equal(d2.suggestedFilename(), "02-Fraction diagram.ps");
    assert.match(fs.readFileSync(await d2.path(), "latin1"), /^%!PS-Adobe/);
    await sp.click("#styleBtn");
    await sp.selectOption("#stPalette", "wb");
    await sp.waitForFunction(() => document.querySelector("#plot svg rect").getAttribute("fill") === "#000000");
    assert.ok(await sp.$$eval("#plot svg path", p => p.every(x => x.getAttribute("stroke") === "#ffffff" || x.getAttribute("stroke") === "#555555")));
    await sp.click('#styleDlg button[value="close"]');
    await t.shot("22-white-on-black");
    await sp.click("#styleBtn");
    await sp.click("#stDefault");
    assert.deepEqual(await sp.evaluate(() => ["stPalette", "stWidth", "stPage", "stScale", "stPs"].map(i => document.getElementById(i).value)), ["eqdiagr", "1", "fit", "100", "eps"]);
    assert.equal(await sp.textContent("#dlEpsExt"), ".eps");
    await sp.click('#styleDlg button[value="close"]');
  }],
  ["a data file of one's own: the Windows encoding, a .txt ending, a file that is no data file", async t => {
    // in the Windows encoding (windows-1252), as two examples of eq-diagr are: the middle dot is the single byte B7, "ö" is F6
    const own = [" 3, 2, 1, 0,   /SPANA (MEDUSA), t= 25, p= 1", "H+", "Fe 2+", "SO4 2-",
      "FeSO4               ,  2.25      0  1  1", "OH-                 , -14       -1  0  0",
      "FeSO4\u00b77H2O(cr)      ,  2.209     0  1  1 /melanterite, gr\u00f6n", "LS,-9, 0.5, H+,", "LAV, -1 -12", "T,  0.01", "T,  1", ""].join("\r\n");
    const tabsNow = () => t.page.$$eval("#tabs .tab", x => x.length);
    const opened = async title => { await t.page.waitForFunction(x => document.querySelector("#tabs .tab.active .t").textContent === x, title); return t.spana(); };
    const names = sp => sp.$$eval("#specTable [data-logk]", els => els.map(i => i.closest("tr").textContent));
    await t.page.setInputFiles("#openDat", { name: "melanterite.dat", mimeType: "application/octet-stream", buffer: Buffer.from(own, "latin1") });
    let sp = await opened("melanterite");
    await sp.waitForFunction(() => !document.getElementById("make").disabled);
    assert.ok((await names(sp)).some(x => x.includes("FeSO4\u00b77H2O(cr)") && x.includes("gr\u00f6n")), "the names of a file in the Windows encoding");
    await sp.click("#make");
    await sp.waitForFunction(() => document.getElementById("status").className === "ok");
    assert.ok(await sp.$$eval("#plot svg path", x => x.length) > 3, "the diagram of the file is drawn");
    // the same file in UTF-8 and with the ending .txt, by the dialog and dropped on the window
    await t.page.setInputFiles("#openDat", { name: "own system.txt", mimeType: "text/plain", buffer: Buffer.from(own, "utf8") });
    sp = await opened("own system");
    assert.equal(await sp.textContent("#fileName"), "own system.dat");
    assert.ok((await names(sp)).some(x => x.includes("FeSO4\u00b77H2O(cr)")));
    const dt = await t.page.evaluateHandle(text => { const d = new DataTransfer(); d.items.add(new File([text], "dropped own.txt", { type: "text/plain" })); return d; }, own);
    await t.page.dispatchEvent("body", "drop", { dataTransfer: dt });
    sp = await opened("dropped own");
    await sp.waitForFunction(() => !document.getElementById("make").disabled);
    // a file that is no data file: the reason is told and no tab is left
    const n = await tabsNow();
    await t.page.setInputFiles("#openDat", { name: "notes.dat", mimeType: "text/plain", buffer: Buffer.from("this is not a data file\n1 2 3\n") });
    await t.page.waitForSelector("dialog[open]");
    assert.match(await t.page.textContent("dialog[open] .msg"), /"notes\.dat" is not a data file the program can read: .*Nbr of components/);
    await t.page.click("dialog[open] button.primary");
    assert.equal(await tabsNow(), n);
    for (const title of ["dropped own", "own system", "melanterite"]) await t.page.click(`#tabs .tab:has(.t:text-is("${title}")) .x`);
    // the page on its own: a file is opened when none is open yet
    const alone = await t.page.context().newPage();
    try {
      await alone.goto(new URL("spana.html", t.page.url()).href);
      await alone.bringToFront();
      await alone.setInputFiles("#openFile", { name: "melanterite.dat", mimeType: "application/octet-stream", buffer: Buffer.from(own, "latin1") });
      await alone.waitForFunction(() => document.getElementById("fileName").textContent === "melanterite.dat" && !document.getElementById("make").disabled);
    } finally { await alone.close(); await t.page.bringToFront(); }
  }],
  ["a component whose name begins as that of water (H2ox, oxalic acid) takes a total concentration", async t => {
    // the exercise of a computer lab: barium oxalate, with oxalic acid and the solid as components,
    // total oxalic acid 0 to 50 mM on the X-axis. H2ox was taken for H2O and its total concentration refused.
    const own = [" 3, 5, 4, 0,   /DATABASE (HYDRA), t= 25, p= 1", "H+", "Ba 2+", "ox 2-",
      "Ba(ox)             ,   2.33     0  1  1", "BaOH+              ,  -13.47   -1  1  0", "H2ox               ,   5.65     2  0  1",
      "Hox-               ,   4.25     1  0  1", "OH-                ,  -14.002  -1  0  0", "Ba(OH)2·8H2O(s)    ,  -24.4    -2  1  0",
      "Ba(ox)(s)          ,   6.84     0  1  1", "BaO(cr)            ,  -48.08   -2  1  0", "H2ox(cr)           ,   3.226    2  0  1 /alpha", ""].join("\n");
    await t.page.setInputFiles("#openDat", { name: "Ba oxalate.dat", mimeType: "text/plain", buffer: Buffer.from(own, "utf8") });
    await t.page.waitForFunction(() => document.querySelector("#tabs .tab.active .t").textContent === "Ba oxalate");
    const sp = await t.spana();
    await sp.waitForFunction(() => !document.getElementById("make").disabled);
    await sp.evaluate(() => { document.getElementById("sysPanel").open = true; });
    const comps = () => sp.$$eval("#compTable [data-exch]", x => x.map(e => e.title.replace(/^Exchange (.*) for one of its reaction products$/, "$1").trim()));
    for (const [from, to] of [["ox 2-", "H2ox"], ["Ba 2+", "Ba(ox)(s)"]]) {
      const i = (await comps()).indexOf(from);
      await sp.selectOption(`#compTable [data-exch="${i}"]`, to);
      await sp.waitForFunction(n => [...document.querySelectorAll("#compTable [data-exch]")].some(e => e.title.startsWith(`Exchange ${n} for`)), to);
    }
    const now = await comps(), h = now.indexOf("H+"), ox = now.indexOf("H2ox"), ba = now.indexOf("Ba(ox)(s)");
    assert.ok(h >= 0 && ox >= 0 && ba >= 0, `the components after the exchanges: ${now.join(", ")}`);
    await sp.selectOption("#compX", { label: "H2ox" });
    const set = async (i, hur, low, high) => {
      await sp.selectOption(`#concTable [data-hur="${i}"]`, String(hur));
      await sp.fill(`#concTable [data-low="${i}"]`, low); await sp.press(`#concTable [data-low="${i}"]`, "Tab");
      if (high !== undefined) { await sp.fill(`#concTable [data-high="${i}"]`, high); await sp.press(`#concTable [data-high="${i}"]`, "Tab"); }
    };
    await set(ox, 2, "0", "0.05"); await set(h, 1, "0"); await set(ba, 4, "0");
    for (const type of ["Logarithmic concentrations", "Fractions", "Logarithmic solubilities"]) {
      await sp.selectOption("#ptype", { label: type });
      await sp.click("#make");
      await sp.evaluate(() => { document.getElementById("status").textContent = ""; });
      await sp.waitForFunction(() => document.getElementById("status").textContent.trim() && !/^(Calculating|Running|Making)/.test(document.getElementById("status").textContent) && !document.getElementById("make").disabled);
      const said = await sp.textContent("#status");
      assert.ok(/^SED: \d+ equilibrium calculations/.test(said), `${type}: ${said}`);
      assert.ok(await sp.$$eval("#plot svg path", x => x.length) > 3, `${type}: the diagram is drawn`);
    }
    await t.page.click('#tabs .tab:has(.t:text-is("Ba oxalate")) .x');
    // (a file from the computer is not saved in this browser by itself: the tab asks)
    await t.page.click('dialog[open] button:text-is("Don\'t save")');
    await t.page.waitForFunction(() => !document.querySelector("dialog[open]") && ![...document.querySelectorAll("#tabs .tab .t")].some(e => /Ba oxalate/.test(e.textContent)));
  }],
  ["a tab whose page the server did not send shows a message; Try again loads it, with the file that was opened", async t => {
    // (as GitHub Pages answers when it fails: an error page of its own, with a status 5xx)
    const HOST = "<!doctype html><title>Unicorn!</title><h1>We're having a really bad day.</h1>";
    const failed = () => t.page.waitForFunction(() => !document.getElementById("loadFail").hidden &&
      document.getElementById("loadFailWhy").textContent && document.getElementById("loadFailRetry").textContent === "Try again" && !document.getElementById("loadFailRetry").disabled);
    const shown = () => t.page.$$eval("#views iframe", f => f.filter(x => !x.hidden).length);
    const dat = [" 2, 2, 0, 0,   /t= 25", "H+", "PO4 3-", "HPO4 2- , 12.35  1 1", "OH- , -14  -1 0", ""].join("\n");
    // the page of the tab is not sent: a file from this computer is opened into a tab that fails
    await t.page.route(/\/spana\.html/, r => r.fulfill({ status: 503, contentType: "text/html", body: HOST }));
    await t.page.setInputFiles("#openDat", { name: "not sent.dat", mimeType: "text/plain", buffer: Buffer.from(dat) });
    await failed();
    assert.equal(await t.page.textContent("#loadFail h2"), "This tab did not load");
    assert.equal(await t.page.textContent("#loadFailWhy"), "The server answered with the error 503.");
    assert.equal(await t.page.textContent("#tabs .tab.active .t"), "not sent");
    assert.equal(await shown(), 0, "the error page of the host is not shown");
    assert.equal(await t.page.$eval("#sbStatus", s => s.textContent + "|" + s.className), "This tab did not load.|sb-status fail");
    // the other tabs are as they were, and the message comes back with its tab
    await t.page.click('#tabs .tab:has(.t:text-is("Chemical system")) .t');
    assert.equal(await t.page.$eval("#loadFail", e => e.hidden), true);
    assert.equal(await shown(), 1);
    await t.page.click('#tabs .tab:has(.t:text-is("not sent")) .t');
    assert.equal(await t.page.$eval("#loadFail", e => e.hidden), false);
    // Try again while the server still fails: the message stays
    await t.page.click("#loadFailRetry");
    await failed();
    assert.equal(await shown(), 0);
    // the page comes, but one of its scripts does not: the page is there and does not work
    const before = t.errors.length;
    await t.page.unroute(/\/spana\.html/);
    await t.page.route(/\/diagram\.js/, r => r.fulfill({ status: 503, contentType: "text/html", body: HOST }));
    await t.page.click("#loadFailRetry");
    await t.page.waitForFunction(() => /diagram\.js/.test(document.getElementById("loadFailWhy").textContent));
    await failed();
    assert.equal(await t.page.textContent("#loadFailWhy"), "A file of the page did not come: diagram.js.");
    assert.equal(await shown(), 0);
    // (the page without its script reports errors of its own, which are expected here)
    t.errors.splice(before);
    // everything comes: the tab is shown, with the file that was opened, and makes its diagram
    await t.page.unroute(/\/diagram\.js/);
    await t.page.click("#loadFailRetry");
    await t.page.waitForFunction(() => document.getElementById("loadFail").hidden);
    assert.equal(await shown(), 1);
    const sp = await t.spana();
    assert.ok(/not sent/.test(await sp.textContent("#fileName")), await sp.textContent("#fileName"));
    await sp.waitForFunction(() => !document.getElementById("make").disabled);
    await sp.click("#make");
    await sp.waitForFunction(() => /^SED: \d+ equilibrium calculations/.test(document.getElementById("status").textContent), null, { timeout: 30000 });
    assert.ok(/^SED: /.test(await t.page.textContent("#sbStatus")), "the status of the tab is that of its page again");
    // (the file is as it was opened, so the tab closes without a question)
    await t.page.click('#tabs .tab:has(.t:text-is("not sent")) .x');
    await t.page.waitForFunction(() => !document.querySelector("dialog[open]") && ![...document.querySelectorAll("#tabs .tab .t")].some(e => /not sent/.test(e.textContent)));
  }],
  ["an ionic strength above the range of the activity model is told: before the run when it is fixed, and where along the axis when it is calculated", async t => {
    // a logarithmic diagram from pH 0 to 14, where the solution is 1 M at both ends
    const dat = [" 3, 4, 0, 0,   /t= 25", "H+", "CO3 2-", "NH3", "HCO3- , 10.329  1 1 0", "H2CO3 , 16.681  2 1 0", "NH4+ , 9.25  1 0 1", "OH- , -14  -1 0 0",
                 "LC,-9, 1, H+,", "LAV, 0 -14, T, 0.01, T, 0.01", ""].join("\n");
    const wasAdv = await t.page.evaluate(() => document.documentElement.classList.contains("adv"));
    await t.mode(false);
    await t.page.setInputFiles("#openDat", { name: "range.dat", mimeType: "text/plain", buffer: Buffer.from(dat) });
    await t.page.waitForFunction(() => document.querySelector("#tabs .tab.active .t").textContent.includes("range"));
    const sp = await t.spana();
    await sp.waitForFunction(() => !document.getElementById("make").disabled);
    await sp.evaluate(() => { document.querySelectorAll("details.panel").forEach(d => { d.open = true; }); });
    const set = async (id, v) => { await sp.fill(id, v); await sp.dispatchEvent(id, "change"); };
    const plot = async () => {
      await sp.click("#make");
      await sp.waitForFunction(() => document.getElementById("staleBadge").hidden && !document.getElementById("make").disabled && !document.getElementById("plot").classList.contains("stale") &&
        !!document.querySelector("#plot svg") && /equilibrium calculations/.test(document.getElementById("status").textContent), null, { timeout: 60000 });
    };
    const note = () => sp.$eval("#actNote", e => e.hidden ? "" : e.textContent), warn = () => sp.textContent("#concWarn");
    // without an ionic strength there is no model, and nothing is said
    await plot();
    assert.equal(await note(), "");
    assert.equal(await warn(), "");
    // a fixed ionic strength above the range of the model of normal mode: a warning before the run, a note under the diagram
    await set("#ionic", "0.5");
    assert.equal(await warn(), "An ionic strength of 0.5 mol/kg is above the range of the simplified HKF model, about 0.2 mol/kg: the activity coefficients are uncertain.");
    assert.ok(!(await sp.$eval("#make", b => b.disabled)), "a warning: the diagram can be made");
    await plot();
    assert.equal(await note(), "This diagram was made with an ionic strength of 0.5 mol/kg, above the range of the simplified HKF model (about 0.2 mol/kg): its activity coefficients are uncertain.");
    // within the range: nothing
    await set("#ionic", "0.15");
    assert.equal(await warn(), "");
    await plot();
    assert.equal(await note(), "");
    // calculated at each point: where it is above the range, from the table of results
    await set("#ionic", "-1");
    assert.equal(await warn(), "");
    await plot();
    const m = /^The calculated ionic strength is above the range of the simplified HKF model, about 0\.2 mol\/kg, from pH 0\.00 to (0\.\d\d) and from pH (1[23]\.\d\d) to 14\.00; the highest is (\d\.\d+) mol\/kg, at pH (0\.00|14\.00)\. The diagram is uncertain there\.$/.exec(await note());
    assert.ok(m, await note());
    assert.ok(+m[1] > 0.6 && +m[1] < 1.1 && +m[2] > 12.8 && +m[2] < 13.4 && +m[3] > 1 && +m[3] < 2, m.slice(1).join(" "));
    // (the values are those of the table: the first point above 0.2 from the right end is the one named)
    const fromTable = await sp.$eval("#csv", c => {
      const ls = c.textContent.split(/\r?\n/), k = ls.findIndex(l => /first column contains/.test(l));
      const names = [...ls[k + 1].matchAll(/"([^"]*)"/g)].map(x => x[1].trim()), col = names.indexOf("I (molal)");
      const rows = ls.slice(k + 2).map(l => l.split(",").map(v => v.trim()).filter(v => v !== "").map(Number)).filter(r => r.length === names.length);
      const above = rows.filter(r => r[col] > 0.2 && r[0] > 7);
      return [rows.length, above[0][0].toFixed(2), Math.max(...rows.map(r => r[col]))];
    });
    assert.equal(fromTable[0], 301);
    assert.equal(fromTable[1], m[2], "the stretch at the basic end begins at the first point of the table above the limit");
    assert.ok(Math.abs(fromTable[2] - +m[3]) < 0.006, `${fromTable[2]} ${m[3]}`);
    // a narrower axis, inside the range: nothing
    await set('#concTable [data-low="0"]', "3"); await set('#concTable [data-high="0"]', "11");
    await plot();
    assert.equal(await note(), "");
    // advanced mode: the Davies equation has a lower limit, and the SIT model is for 25 °C
    await t.mode(true);
    await sp.evaluate(() => { document.querySelectorAll("details.panel").forEach(d => { d.open = true; }); });
    await sp.selectOption("#model", "0");
    await set("#ionic", "0.15");
    assert.equal(await warn(), "An ionic strength of 0.15 mol/kg is above the range of the Davies equation, about 0.1 mol/kg: the activity coefficients are uncertain.");
    await sp.selectOption("#model", "1");
    await set("#ionic", "-1");
    assert.equal(await warn(), "");
    await set("#temp", "60");
    assert.equal(await warn(), "The coefficients of the SIT model are for 25 °C: at 60 °C the activity coefficients are uncertain.");
    await plot();
    assert.equal(await note(), "This diagram was made with the SIT model at 60 °C; its coefficients are for 25 °C, so the activity coefficients are uncertain.");
    await set("#temp", "25");
    assert.equal(await warn(), "");
    // a predominance diagram has no table: the note can only say that the ionic strength is calculated
    await sp.selectOption("#model", "");
    await sp.selectOption("#ptype", "0");
    await sp.waitForFunction(() => !document.getElementById("make").disabled);
    await plot();
    assert.equal(await note(), "The ionic strength is calculated at each point. Where it is above about 0.2 mol/kg, the range of the simplified HKF model, the diagram is uncertain; the program can tell where only for a diagram of SED with its table of results.");
    await t.shot("27-activity-model-range");
    await t.mode(wasAdv);
    // (the file was saved in this browser by the plots, so the tab closes without a question)
    await t.page.click('#tabs .tab:has(.t:text-is("range")) .x');
    await t.page.waitForFunction(() => !document.querySelector("dialog[open]") && ![...document.querySelectorAll("#tabs .tab .t")].some(e => /range/.test(e.textContent)));
  }],
  ["the proton condition: its diagram, the species added, the zero level, a known addition and the reduced condition", async t => {
    // 0.01 M NH4HCO3, in a file with a fraction diagram
    const dat = [" 3, 4, 0, 0,   /t= 25", "H+", "CO3 2-", "NH3", "HCO3- , 10.329  1 1 0", "H2CO3 , 16.681  2 1 0", "NH4+ , 9.25  1 0 1", "OH- , -14  -1 0 0",
                 "CO3 2-, H+,", "LAV, -1 -12, T, 0.01, T, 0.01", ""].join("\n");
    await t.page.setInputFiles("#openDat", { name: "proton.dat", mimeType: "text/plain", buffer: Buffer.from(dat) });
    await t.page.waitForFunction(() => document.querySelector("#tabs .tab.active .t").textContent.includes("proton"));
    const sp = await t.spana();
    await sp.waitForFunction(() => !document.getElementById("make").disabled);
    // (the charges are written with a typographic minus)
    const plain = s => s.replace(/[–−]/g, "-").replace(/\s+/g, " ").trim();
    const text = async sel => plain(await sp.$eval(sel, e => e.textContent));
    const legend = async () => (await sp.$$eval("#plot svg .legend text", x => x.map(e => e.textContent))).map(plain);
    const change = async (sel, v) => { await sp.fill(sel, v); await sp.dispatchEvent(sel, "change"); };
    assert.equal(await sp.$eval("#ptype", e => e.value), "1", "the file has a fraction diagram");
    assert.equal(await sp.$eval("#protPanel", e => e.hidden), false, "a system with H+ has the panel");
    assert.equal(await sp.$eval("#protRes", e => e.hidden), true, "nothing under the diagram before it is asked for");
    await sp.click("#protPanel > summary");
    assert.equal(await sp.$eval("#protSetupBox", e => e.hidden), false, "the diagram of the file is not the one of the condition");
    // the button sets up the logarithmic diagram with pH on the X-axis, and plots it
    await sp.click("#protSetup");
    await sp.waitForFunction(() => /^SED: \d+ equilibrium calculations/.test(document.getElementById("status").textContent) && !!document.getElementById("protPH"), null, { timeout: 30000 });
    assert.equal(await sp.$eval("#ptype", e => e.value), "3");
    assert.ok(await sp.$eval("#protOn", e => e.checked) && await sp.$eval("#protSetupBox", e => e.hidden));
    // counted from the components (CO3 2- and NH3 as what was added): a solution of two bases
    assert.equal(await text("#protEq"), "[H+] + [HCO3-] + 2 [H2CO3] + [NH4+] = [OH-]");
    assert.equal(await text("#protPH"), "pH 11.15");
    // what was dissolved: NH4HCO3. The zero level follows the species added.
    await sp.selectOption('[data-padded="CO3 2-"]', "HCO3-");
    await sp.selectOption('[data-padded="NH3"]', "NH4+");
    assert.equal(await sp.$eval('[data-pzero="CO3 2-"]', e => e.value), "HCO3-");
    assert.equal(await text("#protEq"), "[H+] + [H2CO3] = [OH-] + [CO32-] + [NH3]");
    assert.equal(await text("#protPH"), "pH 7.78", "as EC gives for this solution (7.781)");
    assert.equal(await text("#protRed"), "Reduced, without the 2 terms below 1 % of the largest one: [H2CO3] = [CO32-] + [NH3], which gives pH 7.78.");
    // in the drawing: the two sides and the pH, named under the diagram
    assert.deepEqual(await legend(), ["left side: [H+] + [H2CO3]", "right side: [OH-] + [CO32-] + [NH3]", "pH 7.78: the two sides are equal"]);
    assert.equal(await sp.$$eval('#plot svg path[clip-path][stroke-dasharray]', x => x.length), 3);
    assert.ok(await sp.$eval("#staleBadge", b => b.hidden), "the diagram is not calculated again");
    // another zero level: a constant, drawn as a helpline; the pH is the same
    await sp.focus('[data-pzero="CO3 2-"]');
    await sp.selectOption('[data-pzero="CO3 2-"]', "H2CO3");
    assert.equal(await sp.evaluate(() => document.activeElement.dataset.pzero), "CO3 2-", "the list keeps the focus when the tables are written again");
    assert.equal(await text("#protEq"), "[H+] + C(HCO3-) = [OH-] + 2 [CO32-] + [NH3] + [HCO3-]");
    assert.equal(await text("#protPH"), "pH 7.78");
    assert.equal(await text("#protRed"), "Reduced, without the 3 terms below 1 % of the largest one: C(HCO3-) = [NH3] + [HCO3-], which gives pH 7.82 (+0.04).");
    assert.ok((await legend()).includes("helpline: C(HCO3-) = 0.01"), (await legend()).join(" | "));
    // a known addition: 0.01 M of a strong acid, with a name of its own
    await sp.click("#protAdd");
    assert.equal(await sp.evaluate(() => document.activeElement.dataset.pc), "0", "the concentration of the new addition has the focus");
    await change('[data-pc="0"]', "0.01");
    assert.equal(await text("#protEq"), "[H+] + C(HCO3-) = [OH-] + 2 [CO32-] + [NH3] + [HCO3-] + C(acid)");
    assert.equal(await text("#protPH"), "pH 4.18", "0.01 M H2CO3 with 0.01 M NH4+ (4.176)");
    assert.match(await text("#protRed"), /C\(HCO3-\) = C\(acid\), which has no species left and so gives no pH/);
    await change('[data-pname="0"]', "HCl");
    assert.match(await text("#protEq"), / \+ HCl$/);
    assert.ok((await legend()).includes("helpline: HCl = 0.01"));
    await sp.selectOption('[data-pkind="0"]', "base");
    assert.equal(await text("#protEq"), "[H+] + HCl + C(HCO3-) = [OH-] + 2 [CO32-] + [NH3] + [HCO3-]", "a base is on the left side");
    await sp.click('[data-prm="0"]');
    assert.equal(await text("#protPH"), "pH 7.78");
    assert.equal(await sp.$$eval("#protAdds tr", r => r.length), 0);
    // the limit of the reduced condition, and the terms
    await sp.selectOption('[data-pzero="CO3 2-"]', "HCO3-");
    await change("#protCut", "50");
    assert.equal(await text("#protRed"), "Reduced, without the 3 terms below 50 % of the largest one: [H2CO3] = [NH3], which gives pH 7.80 (+0.02).");
    await sp.click("#protTerms > summary");
    assert.equal(await sp.$$eval("#protTerms tr", r => r.length), 6);
    assert.equal(await sp.$$eval("#protTerms tr.out", r => r.length), 3);
    await t.shot("26-proton-condition");
    // the lines are in the SVG and PDF files
    const [d1] = await Promise.all([t.page.waitForEvent("download"), exportItem(sp, "#dlSvg")]);
    assert.ok(/left side: /.test(fs.readFileSync(await d1.path(), "utf8")), "the legend of the condition in the SVG file");
    const [d2] = await Promise.all([t.page.waitForEvent("download"), exportItem(sp, "#dlPdf")]);
    const pdf = fs.readFileSync(await d2.path(), "latin1");
    assert.ok(/\(left side: \[\) Tj/.test(pdf) && /re W n/.test(pdf), "and in the PDF file");
    // switched off: the diagram is as the program draws it
    await sp.uncheck("#protOn");
    assert.equal(await sp.$eval("#protRes", e => e.hidden), true);
    assert.equal(await sp.$$eval("#plot svg .legend", x => x.length), 0);
    // another diagram type: the condition says what it needs
    await sp.check("#protOn");
    await sp.selectOption("#ptype", "1");
    await sp.click("#make");
    await sp.waitForFunction(() => /not one of logarithmic concentrations/.test(document.getElementById("protRes").textContent), null, { timeout: 30000 });
    assert.equal(await sp.$eval("#protSetupBox", e => e.hidden), false);
    await t.page.click('#tabs .tab:has(.t:text-is("proton")) .x');
    await t.page.waitForFunction(() => !document.querySelector("dialog[open]") && ![...document.querySelectorAll("#tabs .tab .t")].some(e => /proton/.test(e.textContent)));
  }],
  ["the colour themes (View menu) reach the views and are remembered", async t => {
    const pick = async label => { await t.menu("View"); await t.page.click(`.menu:not([hidden]) button span:text-is("${label}")`); await wait(200); };
    const db = await t.frame("database.html");
    const bg = f => f.evaluate(() => getComputedStyle(document.body).backgroundColor);
    // (Firefox has no computed styles in the frame of a tab that is not shown)
    await t.page.click("#tabs .tab .t"); await wait(200);
    await pick("Original (as the desktop programs)");
    assert.equal(await db.evaluate(() => document.documentElement.dataset.theme), "original");
    assert.equal(await bg(db), "rgb(236, 236, 236)");
    assert.equal(await db.$eval("#ptable", e => getComputedStyle(e).backgroundColor), "rgb(255, 255, 153)", "the periodic table is on the yellow panel of DataBase");
    await t.page.click("#tabs .tab .t"); await wait(200);
    await t.shot("14-theme-original");
    await pick("Dark");
    assert.equal(await bg(db), "rgb(28, 28, 30)");
    assert.equal(await t.page.evaluate(() => localStorage.getItem("eqdiagr.theme")), "dark");
    await t.shot("15-theme-dark");
    await pick("Light");
    assert.equal(await bg(db), "rgb(255, 255, 255)");
    await pick("As the computer (light or dark)");
    assert.equal(await db.evaluate(() => document.documentElement.hasAttribute("data-theme")), false);
  }],
  ["the borders between the panels are dragged; the widths are remembered, a double click takes them back", async t => {
    const sp = await t.frame("database.html");       // the Chemical system tab: elements | search
    const width = () => sp.$eval("div.grid > section", e => Math.round(e.getBoundingClientRect().width));
    const frameBox = async () => (await t.page.$("#views iframe:not([hidden])")).boundingBox();
    const w0 = await width(), fr = await frameBox();
    const h = await sp.$eval(".splitter", e => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + 200]; });
    await t.page.mouse.move(fr.x + h[0], fr.y + h[1]); await t.page.mouse.down();
    await t.page.mouse.move(fr.x + h[0] + 140, fr.y + h[1], { steps: 4 }); await t.page.mouse.up();
    assert.equal(await width(), w0 + 140, "the left panel is wider");
    assert.equal(await sp.evaluate(() => localStorage.getItem("eqdiagr.split.database")), String(w0 + 140));
    assert.ok(await sp.$eval("div.grid > section:last-child", e => e.getBoundingClientRect().width >= 260), "room is left for the other panel");
    await sp.dblclick(".splitter");
    assert.equal(await width(), w0);
    assert.equal(await sp.evaluate(() => localStorage.getItem("eqdiagr.split.database")), null);
    // the file list of the app window
    const side = () => t.page.$eval("#sidebar", e => Math.round(e.getBoundingClientRect().width));
    const s0 = await side(), sb = await t.page.$eval("#sideSplit", e => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + 300]; });
    await t.page.mouse.move(sb[0], sb[1]); await t.page.mouse.down();
    await t.page.mouse.move(sb[0] + 80, sb[1], { steps: 4 }); await t.page.mouse.up();
    assert.equal(await side(), s0 + 80, "the file list is wider");
    assert.equal(await t.page.evaluate(() => localStorage.getItem("eqdiagr.sideWidth")), String(s0 + 80));
    await t.page.dblclick("#sideSplit");
    assert.equal(await side(), s0);
  }],
  ["at phone width the file list is a drawer", async t => {
    await t.page.setViewportSize({ width: 390, height: 844 });
    await t.page.click("#tabs .tab .t");
    await wait(300);
    assert.ok(await t.page.$eval("#sideToggle", b => getComputedStyle(b).display !== "none"));
    assert.ok(await t.page.$eval("#sidebar", s => getComputedStyle(s).display === "none"));
    await t.shot("13-phone-chemical-system");
  }],
  ["on a phone: the elements as large buttons, explanations on tap, the diagram in full screen", async t => {
    const db = await t.frame("database.html");
    // the elements of the database only, each large enough for a finger, H and e- first
    const cells = await db.$$eval("#ptable button", b => b.filter(x => x.offsetParent).map(x => { const r = x.getBoundingClientRect(); return [x.textContent, r.width, r.height, r.top, r.left]; }));
    assert.ok(cells.length > 25 && cells.length < 60, "only the elements with components: " + cells.length);
    assert.ok(cells.every(c => c[1] >= 44 && c[2] >= 40), "cells of at least 44 x 40 px");
    assert.deepEqual(cells.slice().sort((a, b) => a[3] - b[3] || a[4] - b[4]).slice(0, 2).map(c => c[0]), ["H", "e⁻"]);
    assert.equal(await db.$$eval("#ptable button.none", b => b.filter(x => x.offsetParent).length), 0);
    // a diagram tab: a tap on the mark of a constant shows its reaction (no hover on a touch screen)
    await t.page.click('#tabs .tab .t:text-is("H+_PO43-")');
    const sp = await t.spana();
    await sp.evaluate(() => { document.getElementById("sysPanel").open = true; });
    await sp.selectOption("#kMode", "step");
    await sp.$eval("#specTable .kkind", e => { const r = e.getBoundingClientRect(); e.dispatchEvent(new PointerEvent("pointerup", { pointerType: "touch", bubbles: true, clientX: r.x + 5, clientY: r.y + 5 })); });
    assert.equal(await sp.textContent(".taptip"), "H2PO4- ⇌ HPO4 2- + H+");
    const tip = await sp.$eval(".taptip", e => { const r = e.getBoundingClientRect(); return [r.left, r.right, innerWidth]; });
    assert.ok(tip[0] >= 0 && tip[1] <= tip[2], "the bubble is inside the screen");
    // a tap elsewhere removes it; a tap on a control does not show one
    await sp.$eval("#make", e => e.dispatchEvent(new PointerEvent("pointerup", { pointerType: "touch", bubbles: true, clientX: 30, clientY: 30 })));
    assert.equal(await sp.$$eval(".taptip", x => x.length), 0);
    await sp.selectOption("#kMode", "cum");
    // the diagram alone on the screen, without the menus and tabs of the app
    await sp.click("#make");
    await sp.waitForFunction(() => !!document.querySelector("#plot svg") && !document.getElementById("fullBtn").disabled);
    assert.ok(await sp.$eval("#fullBtn", b => getComputedStyle(b).display !== "none"));
    await sp.click("#fullBtn");
    assert.ok(await t.page.evaluate(() => document.body.classList.contains("viewfull") && getComputedStyle(document.querySelector(".menubar")).display === "none" && getComputedStyle(document.getElementById("tabs")).display === "none"));
    assert.ok(await sp.$eval("#settings", e => getComputedStyle(e).display === "none"));
    await t.page.setViewportSize({ width: 844, height: 390 });       // the phone turned
    await wait(300);
    const svg = await sp.$eval("#plot svg", x => { const r = x.getBoundingClientRect(); return [r.width, r.height, r.bottom, innerHeight]; });
    assert.ok(svg[1] > 250 && svg[2] <= svg[3], "the diagram fills the height and fits in it");
    await t.shot("24-phone-full-screen");
    assert.equal(await sp.textContent("#fullBtn"), "Close full screen");
    await sp.click("#fullBtn");
    assert.ok(await t.page.evaluate(() => !document.body.classList.contains("viewfull")));
    await t.page.setViewportSize({ width: 390, height: 844 });
  }]
];

// normal or advanced mode, chosen in the View menu
async function setMode(page, adv) {
  await page.click('#menus > div > button:text-is("View")');
  await page.click(`.menu:not([hidden]) button:has-text("${adv ? "Advanced mode" : "Normal mode"}")`);
}
const ON_ADV = JSON.stringify([["Normal mode", "false"], ["Advanced mode", "true"]]), ON_NORMAL = JSON.stringify([["Normal mode", "true"], ["Advanced mode", "false"]]);
const RUN = ONLY ? STEPS.filter(x => x[0].includes(ONLY)) : STEPS;

async function runBrowser(name, url) {
  const result = { name, passed: 0, failed: [], errors: [] };
  let browser;
  try { browser = await launch(name); }
  catch (e) { result.failed.push(["launch", e.message.split("\n")[0]]); return result; }
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 860 }, colorScheme: "light" });
  const page = await ctx.newPage();
  page.setDefaultTimeout(10000);
  page.on("pageerror", e => result.errors.push(String(e)));
  const t = {
    page,
    errors: result.errors,       // the page errors so far (a step that makes a page fail takes its own out)
    // the frame of a view; waits until the tab's page has loaded
    async frame(sub) {
      for (let i = 0; i < 100; i++) {
        const f = page.frames().filter(x => x.url().includes(sub)).pop();
        if (f && await f.evaluate(() => document.readyState === "complete").catch(() => false)) return f;
        await wait(100);
      }
      throw new Error(`no ${sub} view`);
    },
    async spana() {       // the diagram frame of the active tab
      for (let i = 0; i < 50; i++) {
        const el = await page.$(`#views iframe:not([hidden])`);
        const f = el && await el.contentFrame();
        // the data file has been read when the file name is shown
        if (f && f.url().includes("spana.html") &&
            await f.evaluate(() => document.getElementById("fileName").textContent !== "none").catch(() => false)) return f;
        await wait(100);
      }
      throw new Error("no diagram tab");
    },
    mode(adv) { return setMode(page, adv); },
    async menu(top, item) {
      await page.click(`#menus > div > button:text-is("${top}")`);
      if (item) await page.click(`.menu:not([hidden]) button:has-text("${item}")`);
    },
    async shot(file) {
      if (!SHOTS) return;
      fs.mkdirSync(path.resolve(ROOT, SHOTS), { recursive: true });
      await page.screenshot({ path: path.resolve(ROOT, SHOTS, `${file}.png`) });
    }
  };
  // (the connections to IndexedDB that the pages open, for the step that closes them)
  await ctx.addInitScript(() => {
    const open = IDBFactory.prototype.open;
    // (with __idbDead set in the window of the app, every new connection is closed at once: a storage that stays lost)
    IDBFactory.prototype.open = function (...a) {
      const r = open.apply(this, a);
      r.addEventListener("success", () => { (window.__idb = window.__idb || []).push(r.result); let dead = false; try { dead = !!window.top.__idbDead; } catch (e) {} if (dead) r.result.close(); });
      return r;
    };
  });
  await ctx.addInitScript(() => { if (window === window.top && !sessionStorage.getItem("started")) { localStorage.setItem("eqdiagr.mode", "normal"); sessionStorage.setItem("started", "1"); } });
  await page.goto(url + "/app.html");
  for (const [step, fn] of RUN) {
    try { await fn(t); result.passed++; console.log(`  ok    ${name}: ${step}`); }
    catch (e) {
      result.failed.push([step, e.message.split("\n")[0]]);
      console.log(`  FAIL  ${name}: ${step}\n        ${e.message.split("\n").slice(0, 6).join("\n        ")}`);
      if (/no diagram tab|Target closed|crashed/.test(e.message)) break;   // later steps depend on this one
    }
  }
  await browser.close();
  return result;
}

(async () => {
  const { url, proc } = await startServer();
  const results = [];
  try { for (const b of BROWSERS) { console.log(`${b}:`); results.push(await runBrowser(b, url)); } }
  finally { proc.kill(); }
  console.log("\nsummary");
  let bad = 0;
  for (const r of results) {
    const n = RUN.length;
    console.log(`  ${r.name.padEnd(9)} ${r.passed} of ${n} steps passed` + (r.errors.length ? `; ${r.errors.length} page error(s): ${r.errors.slice(0, 3).join(" | ")}` : ""));
    if (r.failed.length || r.errors.length) bad++;
  }
  process.exit(bad ? 1 : 0);
})();
