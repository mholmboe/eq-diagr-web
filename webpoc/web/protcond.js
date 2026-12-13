// The proton condition of an acid-base system, from the table of results of a
// logarithmic diagram with pH on the X-axis (SED, "Logarithmic concentrations").
//
// The proton condition is the mass balance of H+ written relative to a zero
// level: one species for each component other than H+ (what was dissolved, a
// gas at a fixed pressure, or any other species with that component), and
// H2O. Relative to that level every species has a number of protons in excess
// (nu > 0, the left side) or missing (nu < 0, the right side):
//
//     sum of nu(i) [i] = K,   written   left side = right side
//
// K is what was put into the solution, counted the same way: the known
// additions (a strong acid on the right side; a strong base or an alkalinity
// on the left) and, for a component whose zero level is not the species it
// was added as, its total concentration times the nu of that species. A
// constant is a horizontal line in the logarithmic diagram: a helpline.
//
// The two sides are added up at each point of the table. The pH of the
// solution is where they are equal. The table has five digits, and a zero
// level far from the composition of the solution makes the condition a small
// difference of large terms (0.01 M NH3 with 0.01 M of a strong acid, counted
// from NH3: [H+] + [NH4+] = [OH-] + C(acid), where the two large terms differ
// by 2.4e-6). The pH is therefore found with the zero level at the species
// that predominate in the solution, where the condition has only the minor
// species and the rounding of the table hardly counts; all zero levels give
// the same pH. The terms are then given for the zero level that was chosen.
// The reduced condition keeps the terms that are at least a given share of
// the largest one at that pH.
//
// No DOM here: used by spana.js, and by the tests in Node (tests/test-protcond.js).
(function (root) {
  "use strict";
  const EPS = 1e-9;
  const isProton = n => n.trim() === "H+", isElectron = n => n.trim() === "e-";
  const isWater = n => { n = n.trim(); return n === "H2O" || n.toUpperCase() === "H2O(L)"; };
  // a gas or a liquid, as the programs tell them by the name (Util.isGas, isLiquid)
  const isGasOrLiquid = n => n.length > 3 && /\((G|L)\)$/i.test(n);
  // the kinds of known additions: the side of the condition and the name written there
  const KINDS = {
    acid: { side: "R", label: "C(acid)", text: "Strong acid" },
    base: { side: "L", label: "C(base)", text: "Strong base" },
    alk: { side: "L", label: "Alk", text: "Alkalinity" },
    left: { side: "L", label: "C", text: "Other, left side" },
    right: { side: "R", label: "C", text: "Other, right side" }
  };

  // The chemical system as the condition needs it. model: of the data file
  // (components, species with their coefficients a[], na, solidC); concs: of
  // each component {hur, cLow} (1: total concentration, 4: fixed log activity).
  // {ok: false, why: "noH" | "redox"} when there is no condition to write.
  function system(model, concs) {
    const names = model.components.map(c => c.name.trim());
    const iH = names.findIndex(isProton), nSol = model.na - (model.solidC || 0);
    if (iH < 0 || iH >= nSol) return { ok: false, why: "noH" };
    if (names.some(isElectron)) return { ok: false, why: "redox" };
    const J = names.map((n, i) => i).filter(i => i !== iH);          // the components but H+
    // every species with its H+ coefficient (h) and its other components (b)
    const species = names.map((n, i) => ({ name: n, h: i === iH ? 1 : 0, b: J.map(j => j === i ? 1 : 0) }));
    // The reaction products that the programs count in the mass balances: not
    // those switched off (ModReaction), and not a gas or a liquid among the
    // soluble ones (CO2(g) formed from CO3 2-), whose pressure is calculated
    // but which is not part of the solution (ReadChemSyst: noll). The solids are counted.
    model.species.forEach((x, k) => {
      const n = x.name.trim();
      if (n.startsWith("*") || (k < model.nx && isGasOrLiquid(n))) return;
      species.push({ name: n, h: x.a[iH], b: J.map(j => x.a[j]) });
    });
    const comps = J.map(j => {
      const k = concs && concs[j] ? concs[j] : { hur: 1, cLow: 0 };
      return { name: names[j], water: isWater(names[j]), fixed: k.hur >= 4, total: k.hur === 1 && isFinite(k.cLow) ? +k.cLow : null };
    });
    return { ok: true, comps, species };
  }

  // For component q: the species that can be its zero level (all with the
  // component), and those it can have been added as (with this component
  // only, apart from H+ and water). A component with a fixed activity (a gas
  // at a given pressure) is its own zero level: what dissolves of it is not
  // known beforehand, so no other level gives a constant.
  function choices(sys, q) {
    const c = sys.comps[q];
    if (c.fixed || c.water) return { zero: [c.name], added: [] };
    const has = s => Math.abs(s.b[q]) > EPS;
    const alone = s => s.b[q] > EPS && s.b.every((v, k) => k === q || Math.abs(v) < EPS || sys.comps[k].water);
    return { zero: sys.species.filter(has).map(s => s.name), added: sys.species.filter(alone).map(s => s.name) };
  }

  // The number of protons of each species relative to the zero level ref
  // (the name of a species for each component): a Map name -> nu, or null
  // when the species of ref do not stand for one component each.
  function coefficients(sys, ref) {
    const n = sys.comps.length, by = new Map(sys.species.map(s => [s.name, s]));
    const R = sys.comps.map((c, q) => by.get(ref[q]) || by.get(c.name));
    // M: the composition of the zero-level species; I becomes its inverse (Gauss-Jordan)
    const M = R.map(s => s.b.slice()), I = R.map((s, i) => R.map((t, j) => i === j ? 1 : 0));
    for (let c = 0; c < n; c++) {
      let p = c;
      for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      if (Math.abs(M[p][c]) < EPS) return null;
      [M[c], M[p]] = [M[p], M[c]]; [I[c], I[p]] = [I[p], I[c]];
      const d = M[c][c];
      for (let k = 0; k < n; k++) { M[c][k] /= d; I[c][k] /= d; }
      for (let r = 0; r < n; r++) {
        const f = M[r][c];
        if (r !== c && f) for (let k = 0; k < n; k++) { M[r][k] -= f * M[c][k]; I[r][k] -= f * I[c][k]; }
      }
    }
    // a species is x(q) zero-level species and nu protons: x = b M^-1, nu = h - x h(R)
    const nu = new Map();
    for (const s of sys.species) {
      let v = s.h;
      for (let q = 0; q < n; q++) { let x = 0; for (let k = 0; k < n; k++) x += s.b[k] * I[k][q]; v -= x * R[q].h; }
      nu.set(s.name, Math.abs(v) < EPS ? 0 : Math.round(v * 1e9) / 1e9);
    }
    return nu;
  }

  // the settings as they are used: the species each component was added as and its zero level
  function levels(sys, set) {
    const pick = (list, want, other) => want !== undefined && list.includes(want) ? want : other;
    const added = sys.comps.map((c, q) => pick(choices(sys, q).added, set && set.added && set.added[c.name], c.name));
    // (a zero level that was not chosen is the species that was added)
    const zero = sys.comps.map((c, q) => pick(choices(sys, q).zero, set && set.zero && set.zero[c.name], added[q]));
    return { added, zero };
  }

  // The table of results of a logarithmic diagram of SED (csv, as the page has
  // it made): {names, x, rows}, a row being x and the log10 of the
  // concentration of each species (-99: none). null for another table.
  function table(text) {
    const lines = String(text || "").split(/\r?\n/);
    const k = lines.findIndex(l => /first column contains the X-axis values/.test(l));
    if (k < 2 || !/Y-axis data are log10\(concs\.\)\./.test(lines[k - 2])) return null;
    const names = [...lines[k + 1].matchAll(/"([^"]*)"/g)].map(m => m[1].trim()).slice(1);
    const rows = lines.slice(k + 2).map(l => l.split(",").map(v => v.trim()).filter(v => v !== "").map(Number))
      .filter(r => r.length === names.length + 1 && r.every(isFinite));
    return names.length && rows.length >= 2 ? { names, x: rows.map(r => r[0]), rows } : null;
  }

  // Where the two sides (arrays over the points x) are equal: {x, k, f}, the
  // value of x between the points k and k + 1, at the share f of the step.
  // {none: "left"} when the left side is the larger one at every point (the
  // pH is above the axis), "right" when the right one is, "empty" when a side has nothing.
  function crossing(x, L, R) {
    const g = L.map((l, p) => l > 0 && R[p] > 0 ? Math.log10(l / R[p]) : l > 0 ? Infinity : R[p] > 0 ? -Infinity : NaN);
    if (!g.length || g.some(v => v !== v) || L.every(v => !(v > 0)) || R.every(v => !(v > 0))) return { none: "empty" };
    for (let p = 0; p < g.length; p++) {
      if (g[p] === 0) return { x: x[p], k: Math.min(p, g.length - 2), f: p === g.length - 1 ? 1 : 0 };
      if (p + 1 < g.length && g[p] * g[p + 1] < 0) {
        const f = isFinite(g[p]) && isFinite(g[p + 1]) ? g[p] / (g[p] - g[p + 1]) : 0.5;
        return { x: x[p] + f * (x[p + 1] - x[p]), k: p, f };
      }
    }
    return { none: g[0] > 0 ? "left" : "right" };
  }
  // the value of a series between two points (in the logarithm, when it can be taken)
  const between = (c, at) => {
    const a = c[at.k], b = c[at.k + 1];
    return a > 0 && b > 0 ? Math.pow(10, Math.log10(a) + at.f * (Math.log10(b) - Math.log10(a))) : a + at.f * (b - a);
  };

  // The proton condition of the system sys with the settings
  //   set = { added: {component: species}, zero: {component: species},
  //           adds: [{kind, name, c}], cut }
  // and the table T = {names, x, rows} of a logarithmic diagram (the log10 of
  // the concentration of each species at each pH; spana.js parseTable).
  // {ok: false, why} when the condition cannot be written:
  //   "varied"  a component other than H+ has neither a total nor a fixed activity
  //   "basis"   the zero-level species do not stand for one component each
  //   "table"   the table lacks a species of the condition (names: which)
  // otherwise
  //   left, right   the terms: {species | label, coef, value, kept}; value at
  //                 the pH, kept: in the reduced condition
  //   consts        the constants (helplines): {label, species, coef, conc, value, side}
  //   x, L, R       the two sides at each point of the table
  //   pH            where they are equal (null: not on the axis; none says why)
  //   reduced       {left, right, pH, none, cut}; none "constants": no species is left
  function evaluate(sys, set, T) {
    set = set || {};
    if (sys.comps.some(c => !c.water && !c.fixed && c.total === null)) return { ok: false, why: "varied" };
    const { added, zero } = levels(sys, set);
    const by = new Map(sys.species.map(s => [s.name, s]));
    const nuU = coefficients(sys, zero);
    if (!nuU) return { ok: false, why: "basis" };

    // the concentrations along the table
    const conc = new Map(), missing = [];
    for (const s of sys.species) {
      const k = T.names.indexOf(s.name);
      if (k < 0) { if (s.h || s.b.some(v => v)) missing.push(s.name); continue; }
      conc.set(s.name, T.rows.map(r => r[k + 1] <= -90 ? 0 : Math.pow(10, r[k + 1])));
    }
    if (missing.length) return { ok: false, why: "table", names: missing };

    // the constants: the known additions, and what was added as another species than the zero level
    const user = [];
    for (const a of set.adds || []) {
      const K = KINDS[a.kind], c = +a.c;
      if (!K || !(c > 0)) continue;
      user.push({ kind: a.kind, label: String(a.name || "").trim() || K.label, coef: 1, conc: c, value: c, side: K.side });
    }
    // (for the zero level nu: what each component brings, added as its species)
    const shifts = nu => {
      const list = [];
      sys.comps.forEach((c, q) => {
        if (c.water || c.fixed || !c.total) return;
        const s = by.get(added[q]), v = nu.get(s.name) * c.total / s.b[q];
        if (v) list.push({ kind: "added", label: "C", species: s.name, coef: Math.abs(nu.get(s.name) / s.b[q]), conc: Math.abs(c.total), value: Math.abs(v), side: v > 0 ? "R" : "L" });
      });
      return list;
    };
    const shift = shifts(nuU);

    // the terms and the sums of the two sides, for a zero level and its constants
    const first = { L: "H+", R: "OH-" };
    function sides(nu, consts) {
      const terms = { L: [], R: [] };
      for (const s of sys.species) {
        const v = nu.get(s.name);
        if (v) terms[v > 0 ? "L" : "R"].push({ species: s.name, coef: Math.abs(v), c: conc.get(s.name) });
      }
      for (const side of ["L", "R"]) {
        // H+ and OH- first, the other species in the order of the data file, the constants last
        terms[side].sort((a, b) => (b.species === first[side]) - (a.species === first[side]));
        for (const k of consts) if (k.side === side) terms[side].push(Object.assign({}, k));
      }
      const sum = list => T.x.map((x, p) => list.reduce((t, a) => t + (a.c ? a.coef * a.c[p] : a.value), 0));
      return { terms, sum, L: sum(terms.L), R: sum(terms.R) };
    }
    const U = sides(nuU, user.concat(shift));
    // The pH: from the zero level at the species added, then at the species of
    // each component that predominates at the pH found, until that level stays
    // the same. The constants of such a level are added to one number.
    let ref = added, at = null;
    for (let turn = 0; turn < 4; turn++) {
      const nu = coefficients(sys, ref);
      const K = user.concat(shifts(nu)).reduce((t, k) => t + (k.side === "R" ? k.value : -k.value), 0);
      const P = sides(nu, Math.abs(K) > 1e-300 ? [{ label: "K", coef: 1, value: Math.abs(K), side: K > 0 ? "R" : "L" }] : []);
      const here = crossing(T.x, P.L, P.R);
      if (here.none) { if (!at) at = here; break; }
      at = here;
      const next = sys.comps.map((c, q) => {
        const list = choices(sys, q).added;
        return list.length ? list.reduce((a, b) => between(conc.get(b), at) > between(conc.get(a), at) ? b : a) : c.name;
      });
      if (next.every((n, q) => n === ref[q])) break;
      ref = next;
    }
    const out = { ok: true, added, zero, x: T.x, L: U.L, R: U.R, consts: user.concat(shift), pH: at.none ? null : at.x, none: at.none || null };
    const all = U.terms.L.concat(U.terms.R);
    for (const a of all) { a.value = at.none ? null : a.c ? a.coef * between(a.c, at) : a.value; a.kept = true; }

    // the reduced condition: the terms of at least the share cut of the largest one
    const cut = isFinite(+set.cut) && +set.cut >= 0 ? +set.cut : 0.01;
    out.reduced = { cut, pH: null, none: null, left: [], right: [] };
    if (!at.none) {
      const top = Math.max(...all.map(a => a.value));
      for (const list of [U.terms.L, U.terms.R]) {
        const big = Math.max(...list.map(a => a.value));
        for (const a of list) a.kept = a.value >= cut * top || a.value === big;       // (a side keeps its largest term)
      }
      const kL = U.terms.L.filter(a => a.kept), kR = U.terms.R.filter(a => a.kept);
      // (constants alone say nothing of the pH)
      const r = kL.concat(kR).some(a => a.c) ? crossing(T.x, U.sum(kL), U.sum(kR)) : { none: "constants" };
      Object.assign(out.reduced, { pH: r.none ? null : r.x, none: r.none || null });
    }
    const strip = a => { const t = Object.assign({}, a); delete t.c; return t; };
    out.left = U.terms.L.map(strip); out.right = U.terms.R.map(strip);
    out.reduced.left = out.left.filter(a => a.kept); out.reduced.right = out.right.filter(a => a.kept);
    return out;
  }

  // One side of a condition as a text. fmt.species(name) writes "[name]", fmt.constant(term)
  // a constant; "0" for a side without terms.
  const coefText = v => Math.abs(v - 1) < EPS ? "" : (Math.abs(v - Math.round(v)) < EPS ? String(Math.round(v)) : String(+v.toPrecision(3))) + " ";
  function write(terms, fmt) {
    fmt = fmt || {};
    const sp = fmt.species || (n => `[${n}]`);
    const k = fmt.constant || (t => t.species ? `${t.label}(${t.species})` : t.label);
    return terms.length ? terms.map(t => coefText(t.coef) + (t.species && !t.label ? sp(t.species) : k(t))).join(" + ") : "0";
  }

  const api = { KINDS, system, choices, coefficients, levels, table, crossing, evaluate, write, coefText };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ProtCond = api;
})(typeof window !== "undefined" ? window : globalThis);
