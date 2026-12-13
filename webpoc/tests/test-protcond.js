// Tests of the proton condition (web/protcond.js), in Node.
//
// Usage: node tests/test-protcond.js
//
// For each case SED makes the table of a logarithmic diagram with pH on the
// X-axis, as the diagram page does, and the proton condition is evaluated on
// it. The pH it gives is compared with that of EC, which solves the same
// solution in one equilibrium calculation with the total concentration of H+
// given: the two must agree, whatever zero level is chosen. The written
// condition and the reduced condition are compared with those worked out by hand.
const path = require("path");
const T = __dirname, WEB = path.join(T, "..", "web");
const engine = require("./node-engine.js")();
const PC = require(path.join(WEB, "protcond.js"));

const results = [];
function record(name, ok, note) {
  results.push(ok);
  if (!ok) console.log(`FAIL ${name}${note ? ": " + note : ""}`);
}

// a chemical system: the components, the reactions [name, log K, coefficients...],
// the number of solid reactions (the last ones)
const head = s => ` ${s.comps.length}, ${s.reactions.length - (s.solids || 0)}, ${s.solids || 0}, 0,\n` + s.comps.join("\n") + "\n" +
  s.reactions.map(r => `${r[0].padEnd(20)}, ${r[1]}  ${r.slice(2).join(" ")}`).join("\n") + "\n";
// conc: for each component [type, value] (T: total concentration, LA: fixed log activity); H+ is varied in SED
const sedDat = (s, conc) => head(s) + "LC,-12, 1, H+,\n" +
  s.comps.map((c, i) => c === "H+" ? "LAV, -1 -13" : `${conc[i][0]}, ${conc[i][1]}`).join(", ") + "\n";
const ecDat = (s, conc, totH) => head(s) + "-1 /\n  " +
  s.comps.map((c, i) => c === "H+" ? `T,${totH}` : `${conc[i][0]},${conc[i][1]}`).join(", ") + ",\n";

async function sedTable(name, dat, extra = []) {
  const base = `/pc/${name}`;
  const r = await engine.run("sed", [`-d=${base}.dat`, "-n=300", "-tbl", "-tble:csv", "-tbls:,", '-tblcs:"', '-tblce:"', ...extra],
                             { files: { [`${base}.dat`]: dat }, outputs: [`${base}.plt`, `${base}.csv`] });
  return r.ok ? PC.table(r.files[`${base}.csv`]) : null;
}
// (with a tight tolerance: at the default of 1e-4 on the totals, EC is the less exact of the two at an equivalence point)
async function ecPH(name, dat, extra = ["-i=0"]) {
  const base = `/pc/${name}_ec`;
  const r = await engine.run("ec", [`${base}.dat`, "-t=25", "-tol=1e-9", ...extra], { files: { [`${base}.dat`]: dat }, outputs: [`${base}.csv`] });
  const csv = r.files && r.files[`${base}.csv`];
  if (!r.ok || !csv) return NaN;
  const rows = csv.replace(/\r/g, "").split("\n").filter(l => l.trim()).map(l => l.split(",").map(c => c.trim()));
  return Number(rows[1][rows[0].indexOf("pH")]);
}
const concsOf = conc => conc.map(c => ({ hur: c[0] === "LA" ? 4 : c[0] === "LAV" ? 5 : 1, cLow: c[1] }));

// ---- the systems
const MIXED = {
  comps: ["H+", "NH3", "CO3 2-", "PO4 3-", "CH3COO-", "Na+"],
  reactions: [["NH4+", 9.25, 1, 1, 0, 0, 0, 0], ["HCO3-", 10.329, 1, 0, 1, 0, 0, 0], ["H2CO3", 16.681, 2, 0, 1, 0, 0, 0],
              ["HPO4 2-", 12.35, 1, 0, 0, 1, 0, 0], ["H2PO4-", 19.562, 2, 0, 0, 1, 0, 0], ["H3PO4", 21.702, 3, 0, 0, 1, 0, 0],
              ["CH3COOH", 4.757, 1, 0, 0, 0, 1, 0], ["OH-", -14.0, -1, 0, 0, 0, 0, 0]]
};
// 0.01 M NH4HCO3, 0.005 M NaH2PO4 and 0.002 M acetic acid
const MIXED_CONC = [null, ["T", 0.01], ["T", 0.01], ["T", 0.005], ["T", 0.002], ["T", 0.005]];
const MIXED_ADDED = { "NH3": "NH4+", "CO3 2-": "HCO3-", "PO4 3-": "H2PO4-", "CH3COO-": "CH3COOH" };
const OPEN = {
  comps: ["H+", "CO2(g)", "NH3", "CH3COO-", "Na+"],
  reactions: [["H2CO3", -1.469, 0, 1, 0, 0, 0], ["HCO3-", -7.821, -1, 1, 0, 0, 0], ["CO3 2-", -18.15, -2, 1, 0, 0, 0],
              ["NH4+", 9.25, 1, 0, 1, 0, 0], ["CH3COOH", 4.757, 1, 0, 0, 1, 0], ["OH-", -14.0, -1, 0, 0, 0, 0]]
};
const GAS = { comps: ["H+", "CO2(g)"], reactions: [["H2CO3", -1.469, 0, 1], ["HCO3-", -7.821, -1, 1], ["CO3 2-", -18.15, -2, 1], ["OH-", -14.0, -1, 0]] };
// (the system of eq-diagr's EC test CO3-Ca-NaCl: water is a component, and solids form)
const CALCITE = {
  comps: ["H+", "CO3 2-", "Ca 2+", "H2O", "Na+", "Cl-"], solids: 4,
  reactions: [["CO2", 16.681, 2, 1, 0, -1, 0, 0], ["HCO3-", 10.329, 1, 1, 0, 0, 0, 0], ["H2CO3", 13.859, 2, 1, 0, 0, 0, 0],
              ["CaCO3", 3.224, 0, 1, 1, 0, 0, 0], ["CaHCO3+", 11.435, 1, 1, 1, 0, 0, 0], ["CaOH+", -12.78, -1, 0, 1, 1, 0, 0],
              ["OH-", -14.0, -1, 0, 0, 1, 0, 0], ["NaCO3-", 1.27, 0, 1, 0, 0, 1, 0], ["NaHCO3", 10.079, 1, 1, 0, 0, 1, 0],
              ["NaOH", -14.4, -1, 0, 0, 1, 1, 0], ["CaCO3(cr)", 8.48, 0, 1, 1, 0, 0, 0], ["Ca(OH)2(cr)", -22.8, -2, 0, 1, 2, 0, 0],
              ["CaCO3(s)", 8.336, 0, 1, 1, 0, 0, 0], ["CaO(cr)", -32.7, -2, 0, 1, 1, 0, 0]]
};

const both = r => `${PC.write(r.left)} = ${PC.write(r.right)}`;
const reduced = r => `${PC.write(r.reduced.left)} = ${PC.write(r.reduced.right)}`;

(async () => {
  const t0 = Date.now();
  async function setup(name, s, conc, extra) {
    const dat = sedDat(s, conc), model = (await engine.datRead({ text: dat })).model;
    const sys = PC.system(model, concsOf(conc.map((c, i) => c || ["LAV", -1])));
    return { sys, table: await sedTable(name, dat, extra) };
  }
  // the pH must be that of EC, to 0.003
  const near = (a, b, tol = 0.003) => isFinite(a) && isFinite(b) && Math.abs(a - b) <= tol;
  const pH = v => v === null || v === undefined ? "none" : v.toFixed(4);

  // ---- several acid-base pairs
  {
    const { sys, table } = await setup("mixed", MIXED, MIXED_CONC);
    const ref = await ecPH("mixed", ecDat(MIXED, MIXED_CONC, 0.032));
    record("mixed: the system and the table", !!(sys && sys.ok && table), "no table");
    if (sys && sys.ok && table) {
      const r = PC.evaluate(sys, { added: MIXED_ADDED, cut: 0.01 }, table);
      record("mixed: pH as EC", r.ok && near(r.pH, ref), `${pH(r.pH)} vs ${ref}`);
      record("mixed: the condition", r.ok && both(r) === "[H+] + [H2CO3] + [H3PO4] = [OH-] + [NH3] + [CO3 2-] + 2 [PO4 3-] + [CH3COO-] + [HPO4 2-]", r.ok ? both(r) : r.why);
      record("mixed: no constants", r.ok && r.consts.length === 0);
      record("mixed: the reduced condition", r.ok && reduced(r) === "[H2CO3] = [CH3COO-] + [HPO4 2-]", r.ok ? reduced(r) : "");
      record("mixed: pH of the reduced condition", r.ok && near(r.reduced.pH, ref, 0.02) && r.reduced.pH !== r.pH, pH(r.reduced.pH));
      // the two sides are equal at the pH: the terms add up to the same
      const sum = l => l.reduce((t, a) => t + a.value, 0);
      record("mixed: the sides are equal", r.ok && Math.abs(sum(r.left) / sum(r.right) - 1) < 2e-3, `${sum(r.left)} ${sum(r.right)}`);
      // another zero level for carbonate: a constant on the left, the same pH
      const z = PC.evaluate(sys, { added: MIXED_ADDED, zero: { "CO3 2-": "H2CO3" } }, table);
      record("zero level H2CO3: pH unchanged", z.ok && z.pH === r.pH, pH(z.pH));
      record("zero level H2CO3: the condition", z.ok && both(z) === "[H+] + [H3PO4] + C(HCO3-) = [OH-] + [NH3] + 2 [CO3 2-] + 2 [PO4 3-] + [CH3COO-] + [HCO3-] + [HPO4 2-]", z.ok ? both(z) : z.why);
      record("zero level H2CO3: the helpline", z.ok && z.consts.length === 1 && z.consts[0].side === "L" && z.consts[0].value === 0.01 && z.consts[0].species === "HCO3-");
      // the fully deprotonated species as the zero level of all: constants on the right
      const d = PC.evaluate(sys, { added: MIXED_ADDED, zero: { "NH3": "NH3", "CO3 2-": "CO3 2-", "PO4 3-": "PO4 3-", "CH3COO-": "CH3COO-" } }, table);
      record("zero level the components: the condition", d.ok && both(d) ===
        "[H+] + [NH4+] + [HCO3-] + 2 [H2CO3] + [HPO4 2-] + 2 [H2PO4-] + 3 [H3PO4] + [CH3COOH] = [OH-] + C(NH4+) + C(HCO3-) + 2 C(H2PO4-) + C(CH3COOH)", d.ok ? both(d) : d.why);
      record("zero level the components: the constants add up to 0.032", d.ok && Math.abs(d.consts.reduce((t, k) => t + k.value, 0) - 0.032) < 1e-12);
      // nothing said about what was added, and the protons given as a strong acid: the same solution
      const a = PC.evaluate(sys, { adds: [{ kind: "acid", c: 0.032 }] }, table);
      record("strong acid 0.032: pH as EC", a.ok && near(a.pH, ref), pH(a.pH));
      record("strong acid 0.032: on the right side", a.ok && PC.write(a.right).endsWith("+ C(acid)"), a.ok ? PC.write(a.right) : "");
      // a strong base that takes the same amount away again
      const b = PC.evaluate(sys, { adds: [{ kind: "acid", c: 0.04 }, { kind: "base", name: "NaOH", c: 0.008 }] }, table);
      record("acid 0.04 and base 0.008: pH as EC", b.ok && near(b.pH, ref) && PC.write(b.left).endsWith("+ NaOH"), b.ok ? `${pH(b.pH)} ${PC.write(b.left)}` : "");
      // zero-level species that do not stand for one component each
      const bad = PC.coefficients(sys, ["NH4+", "NH4+", "PO4 3-", "CH3COO-", "Na+"]);
      record("two components with one zero-level species: refused", bad === null);
      // without the added species the pH is another one (the solution of the bases alone)
      const none = PC.evaluate(sys, {}, table);
      record("the components as added: a basic solution", none.ok && none.pH > 10, pH(none.pH));
    }
  }
  // ---- open to a gas at a fixed pressure, with a base and the salt of an acid
  {
    const conc = [null, ["LA", -3.4], ["T", 0.001], ["T", 0.001], ["T", 0.001]];
    const { sys, table } = await setup("open", OPEN, conc);
    const ref = await ecPH("open", ecDat(OPEN, conc, 0));
    const r = sys && sys.ok && table ? PC.evaluate(sys, {}, table) : { ok: false, why: "no table" };
    record("open to CO2(g): pH as EC", r.ok && near(r.pH, ref), `${pH(r.pH)} vs ${ref}`);
    record("open to CO2(g): the condition", r.ok && both(r) === "[H+] + [NH4+] + [CH3COOH] = [OH-] + [HCO3-] + 2 [CO3 2-]", r.ok ? both(r) : r.why);
    record("open to CO2(g): the gas is its own zero level", !!sys && PC.choices(sys, 0).zero.join() === "CO2(g)" && PC.choices(sys, 0).added.length === 0);
    record("open to CO2(g): the reduced condition", r.ok && reduced(r) === "[NH4+] = [HCO3-] + 2 [CO3 2-]", r.ok ? reduced(r) : "");
    const five = r.ok ? PC.evaluate(sys, { cut: 0.05 }, table) : r;
    record("open to CO2(g): reduced at 5 %", five.ok && reduced(five) === "[NH4+] = [HCO3-]" && near(five.reduced.pH, ref, 0.02), five.ok ? `${reduced(five)} ${pH(five.reduced.pH)}` : "");
  }
  // ---- an alkalinity, in water open to CO2(g)
  {
    const conc = [null, ["LA", -3.4]];
    const { sys, table } = await setup("alk", GAS, conc);
    const ref = await ecPH("alk", ecDat(GAS, conc, -0.002));
    const r = sys && sys.ok && table ? PC.evaluate(sys, { adds: [{ kind: "alk", c: 0.002 }], cut: 0.05 }, table) : { ok: false, why: "no table" };
    record("alkalinity 0.002: pH as EC", r.ok && near(r.pH, ref), `${pH(r.pH)} vs ${ref}`);
    record("alkalinity 0.002: the condition", r.ok && both(r) === "[H+] + Alk = [OH-] + [HCO3-] + 2 [CO3 2-]", r.ok ? both(r) : r.why);
    record("alkalinity 0.002: the reduced condition", r.ok && reduced(r) === "Alk = [HCO3-]", r.ok ? reduced(r) : "");
    // without it: rain water
    const rain = sys && sys.ok && table ? PC.evaluate(sys, {}, table) : { ok: false };
    const refRain = await ecPH("rain", ecDat(GAS, conc, 0));
    record("no additions: pH as EC", rain.ok && near(rain.pH, refRain), `${pH(rain.pH)} vs ${refRain}`);
    // more base than the axis reaches
    const far = sys && sys.ok && table ? PC.evaluate(sys, { adds: [{ kind: "acid", c: 5 }] }, table) : { ok: false };
    record("pH outside the axis: said", far.ok && far.pH === null && far.none === "right", JSON.stringify([far.pH, far.none]));
  }
  // ---- solids that precipitate, and water as a component
  {
    const conc = [null, ["T", 0.01], ["T", 0.01], ["LA", 0], ["T", 0.02], ["T", 0.02]];
    const { sys, table } = await setup("calcite", CALCITE, conc);
    const ref = await ecPH("calcite", ecDat(CALCITE, conc, 0));
    const r = sys && sys.ok && table ? PC.evaluate(sys, {}, table) : { ok: false, why: "no table" };
    record("calcite: pH as EC", r.ok && near(r.pH, ref), `${pH(r.pH)} vs ${ref}`);
    record("calcite: the condition, with the solids", r.ok && both(r) ===
      "[H+] + 2 [CO2] + [HCO3-] + 2 [H2CO3] + [CaHCO3+] + [NaHCO3] = [OH-] + [CaOH+] + [NaOH] + 2 [Ca(OH)2(cr)] + 2 [CaO(cr)]", r.ok ? both(r) : r.why);
    record("calcite: water has no choice", !!sys && sys.comps[2].water && PC.choices(sys, 2).zero.join() === "H2O");
    // a complex as the zero level of one of its two components
    const nu = sys ? PC.coefficients(sys, ["CaHCO3+", "Ca 2+", "H2O", "Na+", "Cl-"]) : null;
    record("zero level CaHCO3+ for carbonate", !!nu && nu.get("HCO3-") === 0 && nu.get("CO3 2-") === -1 && nu.get("CaCO3(cr)") === -1 && nu.get("H2CO3") === 1,
           nu ? JSON.stringify([...nu]) : "refused");
    // with activity coefficients (Davies, ionic strength calculated): the table has more columns
    const dav = await sedTable("calcite_i", sedDat(CALCITE, conc), ["-i=-1", "-m=0", "-t=25"]);
    const refI = await ecPH("calcite_i", ecDat(CALCITE, conc, 0), ["-i=-1", "-m=0"]);
    const ri = sys && dav ? PC.evaluate(sys, {}, dav) : { ok: false, why: "no table" };
    record("calcite, Davies: pH as EC", ri.ok && near(ri.pH, refI), `${pH(ri.pH)} vs ${refI}`);
    if (process.argv.includes("--show")) console.log(`calcite, Davies: ${pH(ri.pH)} vs EC ${refI}; without: ${pH(r.pH)} vs EC ${ref}`);
  }
  // ---- an equivalence point: the condition counted from NH3 is a small difference of two large terms
  {
    const AMM = { comps: ["H+", "NH3"], reactions: [["NH4+", 9.25, 1, 1], ["OH-", -14.0, -1, 0]] };
    const conc = [null, ["T", 0.01]];
    const { sys, table } = await setup("amm", AMM, conc);
    const ref = await ecPH("amm", ecDat(AMM, conc, 0.01));
    const r = sys && sys.ok && table ? PC.evaluate(sys, { adds: [{ kind: "acid", c: 0.01 }] }, table) : { ok: false, why: "no table" };
    record("0.01 M NH3 with 0.01 M strong acid: pH as EC", r.ok && near(r.pH, ref), `${pH(r.pH)} vs ${ref}`);
    record("0.01 M NH3 with 0.01 M strong acid: the condition", r.ok && both(r) === "[H+] + [NH4+] = [OH-] + C(acid)", r.ok ? both(r) : r.why);
    // the same solution, said as NH4+ added: the same pH, and a condition without constants
    const n = sys && sys.ok && table ? PC.evaluate(sys, { added: { "NH3": "NH4+" } }, table) : { ok: false };
    record("0.01 M NH4+: the same pH", n.ok && r.ok && Math.abs(n.pH - r.pH) < 1e-9 && both(n) === "[H+] = [OH-] + [NH3]", n.ok ? `${pH(n.pH)} ${both(n)}` : "");
    // a reduced condition of constants alone gives no pH
    const c = sys && sys.ok && table ? PC.evaluate(sys, { added: { "NH3": "NH4+" }, zero: { "NH3": "NH3" }, adds: [{ kind: "base", c: 0.01 }], cut: 0.5 }, table) : { ok: false };
    record("constants alone in the reduced condition: no pH", c.ok && reduced(c) === "C(base) = C(NH4+)" && c.reduced.pH === null && c.reduced.none === "constants",
           c.ok ? `${reduced(c)} ${pH(c.reduced.pH)} ${c.reduced.none}` : "");
  }
  // ---- a gas as a reaction product: the programs leave it out of the mass balance, and it is no term
  {
    const SODA = { comps: ["H+", "CO3 2-", "Na+"],
                   reactions: [["HCO3-", 10.329, 1, 1, 0], ["CO2", 16.681, 2, 1, 0], ["CO2(g)", 18.149, 2, 1, 0], ["NaCO3-", 1.27, 0, 1, 1], ["OH-", -14.0, -1, 0, 0]] };
    const conc = [null, ["T", 0.01], ["T", 0.01]];
    const { sys, table } = await setup("soda", SODA, conc);
    const r = sys && sys.ok && table ? PC.evaluate(sys, { added: { "CO3 2-": "HCO3-" } }, table) : { ok: false, why: "no table" };
    record("0.01 M NaHCO3 with CO2(g) in the file: the condition", r.ok && both(r) === "[H+] + [CO2] = [OH-] + [CO3 2-] + [NaCO3-]", r.ok ? both(r) : r.why);
    record("0.01 M NaHCO3 with CO2(g) in the file: no choice of the gas", !!sys && !PC.choices(sys, 0).zero.includes("CO2(g)") && !PC.choices(sys, 0).added.includes("CO2(g)"));
    // the condition itself with the concentrations at the pH: equal sides (EC stops 1.4e-4 from the total of carbonate here, 0.003 in pH)
    const sum = l => l.reduce((t, a) => t + a.value, 0);
    record("0.01 M NaHCO3 with CO2(g) in the file: pH 8.30 and equal sides", r.ok && near(r.pH, 8.2995, 0.001) && Math.abs(sum(r.left) / sum(r.right) - 1) < 1e-3, r.ok ? `${pH(r.pH)} ${sum(r.left)} ${sum(r.right)}` : "");
  }
  // ---- systems without a proton condition
  {
    const redox = PC.system({ na: 3, solidC: 0, components: [{ name: "H+" }, { name: "e-" }, { name: "Fe 2+" }], species: [] }, []);
    record("e- as a component: no condition", !redox.ok && redox.why === "redox");
    const noH = PC.system({ na: 1, solidC: 0, components: [{ name: "Cl-" }], species: [] }, []);
    record("no H+: no condition", !noH.ok && noH.why === "noH");
    record("the texts of coefficients", PC.coefText(1) === "" && PC.coefText(2) === "2 " && PC.coefText(0.5) === "0.5 ");
  }
  const passed = results.filter(Boolean).length;
  console.log(`proton condition  ${passed} of ${results.length} passed (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  process.exit(passed === results.length ? 0 : 1);
})();
