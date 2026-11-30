// The equilibrium constants of a data file at another temperature.
//
// A data file holds log K for one temperature, that of the database search it
// was made with. The temperature of the diagram's Options changes the
// activity coefficients and the Eh scale only. This module gives, for the
// reactions of a data file, how much log K changes from the temperature of
// the file to another one:
//
//   shift = log K(t) - log K(tRef)        of the same reaction in a database
//
// The values are those of the database search of eq-diagr (DataBase), which
// uses the enthalpy of reaction and, where the database has it, the heat
// capacity: the van't Hoff equation with a constant heat capacity,
//   log K(T) = log K(T0) - dH/(R ln 10) (1/T - 1/T0) + dCp/(R ln 10) (T0/T - 1 + ln(T/T0)),
// or the analytic expression or look-up table of the reaction. The database
// is searched at both temperatures with the components of the data file, and
// a reaction of the file is corrected when the database has a reaction with
// the same name and the same stoichiometry in those components. The shift is
// added to the constant of the file, so that a constant of another database,
// or one changed by the user, keeps its value at the temperature of the file.
//
// A file whose components were exchanged for reaction products (CO2(g) in
// place of CO3 2-, a solid in place of a metal ion) is handled: the database
// component behind such a component is found, the reactions of the file are
// rewritten in the components of the database for the comparison, and the
// change of the constant of the exchanged species is taken off.
//
// Not corrected, and named in the answer:
//   - a reaction the database does not have under that name, or has as another
//     reaction (other coefficients);
//   - a reaction without temperature data up to t (DataBase names these and
//     stops; here they are left at the value of the file).
//
//   const r = await TempCorr.shifts(engine, { databases: ["/tdb/Reactions.db"], model, t: 60 });
//   r.ok, r.t, r.tRef
//   r.rows:        [{ k, name, logK, shift, to }]   k: the number of the reaction in model.species
//   r.uncorrected: [{ name, why }]                  why: "data" (no temperature data) or "database" (not there)
//   r.error                                         when the database could not be searched
// Works in the browser and in Node (tests).
(function (global) {
  const bare = n => String(n).trim().replace(/^\*/, "");
  const cache = new Map();

  // One search of the database at a temperature, with the questions of the
  // search answered "continue" and the species without data left out. The
  // answer: the reactions found, by name, and the names left out.
  async function searchAt(engine, databases, components, water, t) {
    const id = JSON.stringify([databases, components, water, +t]);
    if (cache.has(id)) return cache.get(id);
    const accepted = [], exclude = [];
    let r = null;
    for (let i = 0; i < 400; i++) {
      r = await engine.search({ databases, components, t: String(t), p: "pSat", allSolids: "0", redoxN: true, redoxS: true, redoxP: true,
                                includeH2O: water, exclude, accepted });
      if (r.ask && !accepted.includes(r.ask)) { accepted.push(r.ask); continue; }
      const more = (r.missing || []).filter(n => !exclude.includes(n));
      if (!r.ok && more.length) { exclude.push(...more); continue; }
      const nan = !r.ok && /species "(.+?)"\s+has logK = Not-a-Number/.exec(r.error || r.log || "");
      if (nan && !exclude.includes(nan[1])) { exclude.push(nan[1]); continue; }
      break;
    }
    let out;
    if (!r || !r.ok || !r.dat) out = { ok: false, error: (r && (r.error || r.log)) || "no answer from the database search" };
    else {
      const m = await engine.datRead({ text: r.dat });
      if (!m.ok) out = { ok: false, error: m.error || m.log || "the result of the search could not be read" };
      else out = { ok: true, components: m.model.components.map(c => c.name.trim()), species: m.model.species.map(x => ({ name: bare(x.name), logK: x.logK, a: x.a })),
                   left: exclude.map(bare),
                   // the highest temperature of the data of each reaction (25: no enthalpy, so no temperature data)
                   tMax: Object.fromEntries((r.details || []).map(d => [bare(d.name), d.analytic || d.lookUp ? Infinity : +d.tMax])) };
    }
    if (out.ok) cache.set(id, out);
    return out;
  }

  // the coefficients of a reaction as {component name: coefficient}, zeros left out
  const coeffs = (a, components) => { const o = {}; a.forEach((v, i) => { if (v) o[components[i]] = v; }); return o; };
  const same = (p, q) => { const ks = new Set(Object.keys(p).concat(Object.keys(q))); for (const k of ks) if (Math.abs((p[k] || 0) - (q[k] || 0)) > 1e-9) return false; return true; };

  const isWater = n => /^H2O(\(l\))?$/i.test(n);

  // A component of the file that the database does not have as a component
  // may be one of its species: a component of the file that was exchanged for
  // a reaction product, as CO3 2- for CO2(g) or Fe 3+ for Fe(OH)3(s). The
  // database components to search with are then found by trial: those of the
  // chemical elements in the name, e- and H+, alone and two together, until
  // the search has a species of that name. Answers the components to add.
  async function resolve(engine, databases, comps, water, name, elements, tRef) {
    const has = async extra => { const s = await searchAt(engine, databases, comps.concat(extra), water, tRef); return s.ok && s.species.some(y => y.name === name); };
    if (await has([])) return [];
    const symbols = [...new Set(name.match(/[A-Z][a-z]?/g) || [])];
    const of = sym => elements.filter(x => x[0] === sym).map(x => String(x[1]).trim());
    const heavy = [...new Set(symbols.filter(y => y !== "H" && y !== "O").flatMap(of))];
    const cands = [...new Set(heavy.concat(["e-", "H+"], symbols.filter(y => y === "O" || y === "H").flatMap(of)))].filter(c => !comps.includes(c) && !isWater(c));
    for (const c of cands) if (await has([c])) return [c];
    let tried = 0;
    for (let i = 0; i < cands.length; i++) for (let j = i + 1; j < cands.length; j++) {
      if (++tried > 80) return null;
      if (await has([cands[i], cands[j]])) return [cands[i], cands[j]];
    }
    return null;
  }

  async function shifts(engine, opts) {
    const model = opts.model, t = +opts.t, tRef = isFinite(+opts.tRef) ? +opts.tRef : (typeof model.temperature === "number" && isFinite(model.temperature) ? model.temperature : 25);
    if (!isFinite(t)) return { ok: false, error: "no temperature" };
    const fileComps = model.components.map(c => c.name.trim());
    const active = model.species.map((x, k) => ({ k, name: bare(x.name), logK: x.logK, a: coeffs(x.a, fileComps), off: x.name.trim().startsWith("*") })).filter(x => !x.off);
    if (Math.abs(t - tRef) < 1e-9) return { ok: true, t, tRef, rows: active.map(x => ({ k: x.k, name: x.name, logK: x.logK, shift: 0, to: x.logK })), uncorrected: [] };
    // the components of the file that the database has (water is an option of the search, not a component to choose)
    const e = await engine.elements(opts.databases);
    if (!e.ok) return { ok: false, error: e.error || e.log || "the element files of the database could not be read" };
    const known = new Set(e.elements.map(x => String(x[1]).trim()));
    const water = fileComps.some(isWater);
    const comps = fileComps.filter(n => known.has(n) && !isWater(n));
    // the other components of the file: species of the database, after an exchange of components?
    const foreign = fileComps.filter(n => !known.has(n) && !isWater(n)), exchanged = new Set();
    for (const x of foreign) {
      const add = await resolve(engine, opts.databases, comps, water, x, e.elements, tRef);
      if (add) { exchanged.add(x); for (const c of add) if (!comps.includes(c)) comps.push(c); }
    }
    if (!comps.length) return { ok: true, t, tRef, rows: [], uncorrected: active.map(x => ({ name: x.name, why: "database" })) };
    const ref = await searchAt(engine, opts.databases, comps, water, tRef);
    if (!ref.ok) return { ok: false, error: ref.error };
    const hot = await searchAt(engine, opts.databases, comps, water, t);
    if (!hot.ok) return { ok: false, error: hot.error };
    const byName = (s, name) => s.species.filter(y => y.name === name);
    // The change of log K of a reaction of the database, by name and coefficients (in the
    // components of the search): {shift}, {noData: true} or null (no such reaction). A
    // component itself, "formed" from itself, has no constant and no change.
    const change = (name, c) => {
      const keys = Object.keys(c);
      if (keys.length === 1 && keys[0] === name && Math.abs(c[name] - 1) < 1e-9) return { shift: 0 };
      const a = byName(ref, name).find(y => same(coeffs(y.a, ref.components), c)), b = byName(hot, name).find(y => same(coeffs(y.a, hot.components), c));
      // (a reaction without an enthalpy has the same log K at every temperature up to 25 C in
      // the database: that is no correction, and it is named with the ones without data)
      const data = a && (ref.tMax[name] === undefined || ref.tMax[name] > 25.01);
      if (a && b && data && isFinite(a.logK) && isFinite(b.logK)) return { shift: b.logK - a.logK };
      return a || b || ref.left.includes(name) || hot.left.includes(name) ? { noData: true } : null;
    };
    // an exchanged component: its reaction in the database, and the change of its constant
    const ex = {};
    for (const x of exchanged) {
      const y = byName(ref, x)[0];
      ex[x] = y ? { c: coeffs(y.a, ref.components), d: change(x, coeffs(y.a, ref.components)) } : null;
    }
    const rows = [], uncorrected = [];
    for (const x of active) {
      // the reaction in the components of the database: X = sum(n c) put in for each exchanged component X,
      // so that log K(file) = log K(database) - sum(coefficient of X * log K of X)
      const c = {};
      let own = 0, lost = false, noData = false;
      for (const [comp, v] of Object.entries(x.a)) {
        if (exchanged.has(comp) && ex[comp]) {
          for (const [k2, n] of Object.entries(ex[comp].c)) c[k2] = (c[k2] || 0) + v * n;
          if (!ex[comp].d || ex[comp].d.noData) noData = true; else own += v * ex[comp].d.shift;
        } else if (known.has(comp) || isWater(comp)) c[comp] = (c[comp] || 0) + v;
        else lost = true;                     // a component the database does not know at all
      }
      for (const k2 of Object.keys(c)) if (Math.abs(c[k2]) < 1e-9) delete c[k2];
      const d = lost ? null : change(x.name, c);
      if (d && !d.noData && !noData) {
        const shift = d.shift - own;
        rows.push({ k: x.k, name: x.name, logK: x.logK, shift, to: x.logK + shift });
      } else uncorrected.push({ name: x.name, why: !lost && (noData || (d && d.noData)) ? "data" : "database" });
    }
    return { ok: true, t, tRef, rows, uncorrected };
  }

  const api = { shifts, clear: () => cache.clear() };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else global.TempCorr = api;
})(typeof window !== "undefined" ? window : globalThis);
