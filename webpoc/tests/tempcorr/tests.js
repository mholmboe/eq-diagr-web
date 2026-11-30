// Tests of web/tempcorr.js: the change of log K with temperature that the
// diagram tab adds to the constants of a data file.
// Usage: await require("./tempcorr/tests.js")(engine, record)   (from test-engine.js;
// the databases of the release and of the KTH course are in the engine under /db)
const path = require("path");
const TempCorr = require(path.join(__dirname, "..", "..", "web", "tempcorr.js"));
module.exports = async function (engine, record) {
  const DB = ["/db/Reactions.db"], R = 8.31446 * Math.LN10;
  const test = async (name, fn) => { try { const note = await fn(); record("TempCorr", name, !note, note || ""); } catch (e) { record("TempCorr", name, false, String(e && e.stack || e).split("\n").slice(0, 2).join(" ")); } };
  const fileOf = async (databases, components, extra) => {
    const s = await engine.search(Object.assign({ databases, components }, extra || {}));
    return (await engine.datRead({ text: s.dat })).model;
  };
  // the enthalpy and heat capacity of the reactions, as the search gives them
  const details = async components => Object.fromEntries((await engine.search({ databases: DB, components })).details.map(d => [d.name, d]));
  // van't Hoff with a constant heat capacity, from 25 C to t
  const vh = (d, t) => { const T = t + 273.15, T0 = 298.15; return -(d.deltaH * 1000) / R * (1 / T - 1 / T0) + (d.deltaCp || 0) / R * (T0 / T - 1 + Math.log(T / T0)); };

  const phos = await fileOf(DB, ["H+", "PO4 3-"]), dPhos = await details(["H+", "PO4 3-"]);
  await test("the shift of each reaction is that of the van't Hoff equation with a constant heat capacity", async () => {
    const bad = [];
    for (const t of [0, 10, 40, 60, 90]) {
      const r = await TempCorr.shifts(engine, { databases: DB, model: phos, t });
      if (!r.ok) return r.error;
      for (const row of r.rows) {
        const want = vh(dPhos[row.name], t);
        if (Math.abs(row.shift - want) > 0.004 + 0.01 * Math.abs(want)) bad.push(`${row.name} at ${t} C: ${row.shift.toFixed(4)}, van't Hoff ${want.toFixed(4)}`);
      }
      if (r.rows.length !== 4 || r.uncorrected.length !== 1) bad.push(`${t} C: ${r.rows.length} reactions corrected, ${r.uncorrected.length} not`);
    }
    return bad.join("; ");
  });
  await test("water: pKw 14.94 at 0 C, 13.28 at 50 C and 12.45 at 90 C", async () => {
    const got = [];
    for (const t of [0, 50, 90]) { const r = await TempCorr.shifts(engine, { databases: DB, model: phos, t }); got.push(-r.rows.find(x => x.name === "OH-").to); }
    return Math.abs(got[0] - 14.94) < 0.01 && Math.abs(got[1] - 13.28) < 0.01 && Math.abs(got[2] - 12.45) < 0.01 ? "" : got.map(v => v.toFixed(3)).join(", ");
  });
  await test("a reaction without temperature data is not corrected and is named; at the temperature of the file nothing changes", async () => {
    const r = await TempCorr.shifts(engine, { databases: DB, model: phos, t: 60 }), same = await TempCorr.shifts(engine, { databases: DB, model: phos, t: 25 });
    return r.ok && JSON.stringify(r.uncorrected) === JSON.stringify([{ name: "H4PO4+", why: "data" }]) && !r.rows.some(x => x.name === "H4PO4+") &&
      same.ok && same.rows.length === 5 && same.rows.every(x => x.shift === 0 && x.to === x.logK) && !same.uncorrected.length ? "" : JSON.stringify([r.uncorrected, same.rows.length]);
  });
  await test("the corrected constants are those of a database search at that temperature", async () => {
    // (the species without data left out of the search, as DataBase asks)
    const hot = await fileOf(DB, ["H+", "PO4 3-"], { t: "60", exclude: ["H4PO4+"] });
    const r = await TempCorr.shifts(engine, { databases: DB, model: phos, t: 60 });
    const bad = r.rows.filter(x => Math.abs(x.to - hot.species.find(y => y.name.trim() === x.name).logK) > 1e-9).map(x => `${x.name} ${x.to}`);
    return r.rows.length === 4 && !bad.length ? "" : bad.join("; ");
  });
  await test("a file of the KTH database: its own constants at 25 C, with the shifts of the eq-diagr database", async () => {
    const kth = ["/db/KD1280.skv"];
    const m = await fileOf(kth, ["H+", "PO4 3-"]);
    const r = await TempCorr.shifts(engine, { databases: DB, model: m, t: 50 }), ref = await TempCorr.shifts(engine, { databases: DB, model: phos, t: 50 });
    const bad = r.rows.filter(x => { const y = ref.rows.find(z => z.name === x.name); return !y || Math.abs(x.shift - y.shift) > 1e-12 || Math.abs(x.to - (x.logK + y.shift)) > 1e-12; }).map(x => x.name);
    const h2 = r.rows.find(x => x.name === "H2PO4-");
    return r.ok && r.rows.length === m.species.length && !r.uncorrected.length && !bad.length && h2.logK === 19.553 && Math.abs(h2.to - 19.347) < 0.002 ? "" : JSON.stringify([r.rows.length, r.uncorrected, bad, h2]);
  });
  await test("redox, solids and a gas (Fe 2+, Fe 3+, e-, carbonate): corrected where the database has data, the questions of the search answered", async () => {
    const m = await fileOf(DB, ["H+", "e-", "Fe 2+", "Fe 3+", "CO3 2-"]);
    const r = await TempCorr.shifts(engine, { databases: DB, model: m, t: 60 });
    const names = r.ok ? r.rows.map(x => x.name) : [];
    return r.ok && r.rows.length + r.uncorrected.length === m.species.length && r.rows.length > 20 && names.includes("CO2(g)") && names.some(n => /\((cr|s|am)\)$/.test(n)) &&
      r.uncorrected.every(u => u.why === "data") && r.rows.every(x => isFinite(x.shift) && Math.abs(x.shift) < 20) ? "" : JSON.stringify([r.error, r.rows.length, r.uncorrected.length, m.species.length]);
  });
  await test("a file without a temperature is taken to be at 25 C", async () => {
    // (the model of such a file has temperature null, which must not be read as 0 C)
    const r = await TempCorr.shifts(engine, { databases: DB, model: Object.assign({}, phos, { temperature: null }), t: 60 });
    const r0 = await TempCorr.shifts(engine, { databases: DB, model: phos, t: 60 });
    return r.ok && r0.ok && r.tRef === 25 && r.rows.length > 0 && JSON.stringify(r.rows) === JSON.stringify(r0.rows) ? "" : JSON.stringify([r.tRef, r.error, r0.tRef]);
  });
  await test("the whole database: every shift at 60 C is that of the enthalpy and heat capacity of the reaction", async () => {
    // (also the reactions that the search writes with other components through a redox reaction:
    // eq-diagr 0.4.0 lost the heat capacity of the redox reaction there, patches/0004)
    const e = await engine.elements(DB), all = [...new Set(e.elements.map(x => x[1]))].filter(n => n !== "H2O" && n !== "H+" && n !== "e-");
    const bad = []; let n = 0;
    for (let i = 0; i < all.length; i += 6) {
      const comps = ["H+", "e-"].concat(all.slice(i, i + 6));
      const s = await engine.search({ databases: DB, components: comps });
      if (!s.ok || !s.dat) continue;
      const m = (await engine.datRead({ text: s.dat })).model, d = Object.fromEntries(s.details.map(x => [x.name, x]));
      const r = await TempCorr.shifts(engine, { databases: DB, model: m, t: 60 });
      if (!r.ok) { bad.push(comps.join(",") + ": " + String(r.error).slice(0, 60)); continue; }
      for (const row of r.rows) {
        const x = d[row.name]; n++;
        if (x.analytic || x.lookUp || x.deltaH === null) continue;
        const want = vh(x, 60);
        if (Math.abs(row.shift - want) > 0.02 + 0.02 * Math.abs(want)) bad.push(`${row.name}: ${row.shift.toFixed(2)}, van't Hoff ${want.toFixed(2)}`);
      }
    }
    return n > 900 && !bad.length ? "" : `${n} reactions; ` + bad.slice(0, 6).join("; ");
  });
  await test("exchanged components (CO2(g) for CO3 2-, a solid for a metal ion): as ModChemSyst writes the file of a search at that temperature", async () => {
    // the reference: a search at 25 C and one at 60 C, each with the components exchanged by ModChemSyst
    const exch = async (dat, list) => {
      for (const x of list) {
        const r = await engine.run("modchemsyst", ["-d=/tc/in.dat", "-m=/tc/out.dat", `-exch=${x[0]},${x[1]}`], { files: { "/tc/in.dat": dat }, outputs: ["/tc/out.dat"] });
        if (!r.files["/tc/out.dat"]) throw new Error("exchange " + x.join(" for ") + ": " + String(r.log || r.error).slice(-200));
        dat = r.files["/tc/out.dat"];
      }
      return (await engine.datRead({ text: dat })).model;
    };
    const bad = [];
    for (const [comps, list] of [[["H+", "Ca 2+", "CO3 2-"], [["CO3 2-", "CO2(g)"]]], [["H+", "Fe 3+", "CO3 2-"], [["CO3 2-", "CO2(g)"], ["Fe 3+", "Fe(OH)3(am)"]]], [["H+", "e-", "Fe 2+"], [["e-", "H2(g)"]]]]) {
      const cold = await engine.search({ databases: DB, components: comps });
      const m25 = await exch(cold.dat, list);
      const r = await TempCorr.shifts(engine, { databases: DB, model: m25, t: 60 });
      if (!r.ok) { bad.push(comps.join(",") + ": " + r.error); continue; }
      const hot = await engine.search({ databases: DB, components: comps, t: "60", exclude: r.uncorrected.filter(u => u.why === "data").map(u => u.name) });
      if (!hot.ok) { bad.push(comps.join(",") + ": search at 60 C: " + String(hot.error || (hot.missing || []).join(",")).slice(0, 80)); continue; }
      const m60 = await exch(hot.dat, list);
      if (r.uncorrected.some(u => u.why !== "data")) bad.push(comps.join(",") + ": not matched: " + r.uncorrected.filter(u => u.why !== "data").map(u => u.name).join(","));
      if (r.rows.length < 5) bad.push(comps.join(",") + ": " + r.rows.length + " corrected");
      for (const row of r.rows) {
        const y = m60.species.find(z => z.name.trim() === row.name);
        if (!y || Math.abs(y.logK - row.to) > 0.002) bad.push(`${row.name}: ${row.to.toFixed(3)}, ModChemSyst ${y ? y.logK : "none"}`);
      }
    }
    return bad.slice(0, 6).join("; ");
  });
  await test("another reaction under the same name, a species the database does not have, and a switched-off reaction", async () => {
    const m = JSON.parse(JSON.stringify(phos));
    m.species.find(x => x.name.trim() === "H3PO4").a = [2, 1];                       // not the reaction of the database
    m.species.push({ name: "MyComplex-", logK: 3.2, a: [1, 1], comment: "" });        // not in the database
    m.species.find(x => x.name.trim() === "HPO4 2-").name = "*HPO4 2-";               // switched off: not listed at all
    const r = await TempCorr.shifts(engine, { databases: DB, model: m, t: 60 });
    const u = Object.fromEntries(r.uncorrected.map(x => [x.name, x.why]));
    return r.ok && u["H3PO4"] === "database" && u["MyComplex-"] === "database" && u["H4PO4+"] === "data" && !("HPO4 2-" in u) && !r.rows.some(x => x.name === "HPO4 2-") &&
      r.rows.map(x => x.name).sort().join() === "H2PO4-,OH-" ? "" : JSON.stringify([u, r.rows.map(x => x.name)]);
  });
  await test("components the database does not have: the others are corrected; none at all: nothing is", async () => {
    const m = JSON.parse(JSON.stringify(phos));
    m.components.push({ name: "Lig 2-", comment: "" }); m.species.forEach(x => x.a.push(0)); m.species.push({ name: "HLig-", logK: 9, a: [1, 0, 1], comment: "" });
    const r = await TempCorr.shifts(engine, { databases: DB, model: m, t: 60 });
    const none = await TempCorr.shifts(engine, { databases: DB, model: { temperature: 25, components: [{ name: "Lig 2-" }], species: [{ name: "X", logK: 1, a: [1] }] }, t: 60 });
    return r.ok && r.rows.length === 4 && r.uncorrected.some(x => x.name === "HLig-" && x.why === "database") && none.ok && !none.rows.length && none.uncorrected[0].why === "database" ? ""
      : JSON.stringify([r.rows.length, r.uncorrected, none]);
  });
};
