// Client for the eq-diagr engine running in a Web Worker (engine-worker.js).
// All methods return promises; calls are handled one at a time, in order.
//
//   const engine = new EqDiagrEngine();
//   await engine.writeFiles({ "/work/Fe.dat": datText });
//   const r = await engine.run("sed", ["-d=/work/Fe.dat", "-tbl"], { outputs: ["/work/Fe.plt", "/work/Fe.csv"] });
//   r.ok, r.log, r.info, r.files["/work/Fe.plt"]
//
// stop() ends a long calculation by restarting the worker; files written with
// {persist: true} (databases, for example) are written again to the new worker.
//
// runShared() makes a Predom diagram with several workers, each with an engine
// of its own and a part of the columns of the diagram; the plot file and the
// messages are those of run().
//
// Failures: every method resolves (never rejects) to an answer with ok: false
// and an error text. An operation that needs an input file is not started when
// the file could not be written. When the worker itself fails (an error that
// is not an answer of the engine), the operations waiting for an answer are
// answered with the error and the worker is replaced by a new one, with the
// persistent files; if the new one fails at once as well, the engine is given
// up and every later operation is answered with the error, without waiting.
(function (global) {
  function toBase64(data) {
    const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
    let s = "";
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }

  // runShared: the line of the messages of Predom where those of the calculations
  // begin and end (PredomWeb.MARK, with its end of line), the most engines used,
  // the blocks of columns for each of them, and how long idle engines are kept
  const MARK = "#predom-columns#\n", MAX_WORKERS = 8, BLOCKS_EACH = 6, HELPERS_IDLE_MS = 120000;
  // a time as Predom writes it: hh:mm:ss.mmm
  const clock = ms => { const p = (v, w) => String(v).padStart(w, "0"); return `${p(Math.floor(ms / 3600000), 2)}:${p(Math.floor(ms / 60000) % 60, 2)}:${p(Math.floor(ms / 1000) % 60, 2)}.${p(ms % 1000, 3)}`; };

  class EqDiagrEngine {
    constructor(workerUrl) {
      this.workerUrl = workerUrl || "engine-worker.js";
      this.persistent = new Map();   // path -> {text} or {base64}
      this.queue = Promise.resolve();
      this.helpers = [];             // the other engines of runShared
      this.stops = 0;                // how many times stop() was called
      this._start();
    }

    _start() {
      const worker = this.worker = new Worker(this.workerUrl);
      this.pending = new Map();
      this.nextId = 1;
      worker.onmessage = e => {
        if (worker !== this.worker) return;                    // (an answer of a worker that was replaced)
        const p = this.pending.get(e.data.id);
        // (how far a calculation has come: not an answer, the operation goes on)
        if (e.data.progress) { if (p && p.onProgress) { try { p.onProgress(e.data.progress); } catch (x) {} } return; }
        if (p) { this.pending.delete(e.data.id); p.resolve(e.data.result); }
        this.answered = true;
      };
      worker.onerror = e => { if (worker === this.worker) this._failed((e && e.message) || "worker error"); };
      worker.onmessageerror = () => { if (worker === this.worker) this._failed("an answer of the engine could not be read"); };
    }

    // The worker failed: the waiting operations are answered with the error
    // and the worker is replaced. A worker that fails before it has answered
    // anything (engine.js does not load, for example) is not replaced again.
    _failed(msg) {
      const error = "The calculation engine failed: " + msg;
      for (const p of this.pending.values()) p.resolve({ ok: false, error, log: "", engineFailed: true });
      this.pending.clear();
      try { this.worker.terminate(); } catch (e) {}
      if (!this.answered) { this.dead = error + " (it could not be started again; reload the page)"; return; }
      this.answered = false;
      this._start();
      if (this.persistent.size) this._writeMap(this.persistent);
    }

    /** One engine operation (see WebEngine.java); resolves to the engine's answer.
     * onProgress, if given, is called with {done, total} while SED or Predom calculates. */
    call(op, args, onProgress) {
      if (this.dead) return Promise.resolve({ ok: false, error: this.dead, log: "", engineFailed: true });
      const id = this.nextId++;
      return new Promise(resolve => {
        this.pending.set(id, { resolve, onProgress });
        try { this.worker.postMessage({ id, op, args: args || {} }); }
        catch (e) { this.pending.delete(id); resolve({ ok: false, error: "The operation could not be sent to the engine: " + (e && e.message || e), log: "" }); }
      });
    }

    /** Stops whatever the engine is doing: the worker is replaced by a new one,
     * and the persistent files are written to it again. */
    async stop() {
      this.stops++;
      for (const h of this.helpers) h.stop();
      this.worker.terminate();
      for (const p of this.pending.values()) p.resolve({ ok: false, stopped: true, error: "stopped", log: "" });
      this.dead = null;
      this._start();
      if (this.persistent.size) await this._writeMap(this.persistent);
    }

    /** files: {path: string | ArrayBuffer | Uint8Array}. Strings are written as UTF-8. */
    writeFiles(files, opts) {
      const m = new Map();
      for (const [path, data] of Object.entries(files)) {
        m.set(path, typeof data === "string" ? { text: data } : { base64: toBase64(data) });
      }
      if (opts && opts.persist) for (const [k, v] of m) this.persistent.set(k, v);
      return this._writeMap(m);
    }

    // (both writes are sent at once, so that no other operation comes between
    // them; the answer is the first failure, or the last answer)
    async _writeMap(m) {
      const text = [...m].filter(([, v]) => "text" in v), bin = [...m].filter(([, v]) => "base64" in v);
      const a = text.length ? this.call("write", { paths: text.map(x => x[0]), texts: text.map(x => x[1].text) }) : null;
      const b = bin.length ? this.call("write", { paths: bin.map(x => x[0]), base64: bin.map(x => x[1].base64) }) : null;
      const ra = a ? await a : { ok: true }, rb = b ? await b : ra;
      return ra.ok ? rb : ra;
    }

    // The answer for an operation that was not started because its input
    // files could not be written (w: the answer of the write).
    _notWritten(w) {
      return Object.assign({}, w, { ok: false, log: w.log || "", error: "The input files could not be written to the engine: " + (w.error || "unknown error") });
    }

    /** Resolves to {path: text (or base64 if binary) or null if missing}. */
    async readFiles(paths, opts) {
      const r = await this.call("read", { paths, binary: !!(opts && opts.binary) });
      return r.files || {};
    }

    list(dir) { return this.call("list", { dir }); }
    remove(paths) { return this.call("remove", { paths }); }

    /** Runs a program (ec, sed, predom, plotpdf, plotps, modchemsyst, modreaction)
     * with its command-line arguments. opts.files: input files to write first;
     * opts.outputs / opts.binaryOutputs: files to read afterwards (and to delete
     * before the run, so that stale results are not returned). opts.onProgress:
     * called with {done, total} while SED or Predom calculates (the points of
     * SED, the steps along the X-axis of Predom), at most about 12 times a second. */
    async run(program, args, opts) {
      opts = opts || {};
      const outs = (opts.outputs || []).concat(opts.binaryOutputs || []);
      if (opts.files) {
        const w = await this.writeFiles(opts.files);
        if (!w.ok) return Object.assign(this._notWritten(w), { files: {} });
      }
      // (an old result that could not be removed must not be returned as the new one)
      if (outs.length) {
        const d = await this.remove(outs);
        if (!d.ok) return Object.assign({}, d, { ok: false, log: d.log || "", files: {}, error: "The earlier results could not be removed in the engine: " + (d.error || "unknown error") });
      }
      const r = await this.call("run", { program, args }, opts.onProgress);
      r.files = {};
      if (opts.outputs && opts.outputs.length) Object.assign(r.files, await this.readFiles(opts.outputs));
      if (opts.binaryOutputs && opts.binaryOutputs.length) Object.assign(r.files, await this.readFiles(opts.binaryOutputs, { binary: true }));
      return r;
    }

    /** A Predom diagram whose equilibrium calculations are shared among several
     * workers. Every column of a predominance diagram is calculated from a
     * fresh start, so the columns can be made in any order and by different
     * engines: the workers take blocks of columns until none is left
     * (-cols, -colsOut), and this engine then finds the area limits and
     * writes the plot file from their results (-colsIn), as after a
     * calculation of its own. The plot file and the messages are those of
     * run("predom", args, opts); info.workers tells how many engines calculated,
     * and info.calcMillis is the time of it all.
     *   opts: as for run(), and
     *     steps    the number of steps of the diagram (the -n of args)
     *     workers  the number of engines to use, this one included
     *     share    paths of persistent files of this engine that the
     *              calculation reads (the SIT coefficients)
     * With fewer than two workers, and when a worker fails, the diagram is made
     * by run(). The other engines are kept for the next diagram, and ended
     * when none has been made for HELPERS_IDLE_MS. */
    async runShared(args, opts) {
      opts = opts || {};
      const steps = opts.steps | 0, n = Math.min(opts.workers | 0, steps + 1, MAX_WORKERS);
      const alone = () => this.run("predom", args, opts);
      if (!(n > 1) || this.dead || typeof Worker === "undefined") return alone();
      const t0 = Date.now(), epoch = this.stops;
      const stopped = () => ({ ok: false, stopped: true, error: "stopped", log: "", files: {} });
      clearTimeout(this.helpersTimer);
      try {
        while (this.helpers.length < n - 1) this.helpers.push(new EqDiagrEngine(this.workerUrl));
      } catch (e) { this.endHelpers(); return alone(); }
      const engines = [this].concat(this.helpers.slice(0, n - 1));
      const inputs = Object.assign({}, opts.files);
      // the columns are handed out in blocks, a few for each worker: the columns
      // of a diagram do not take the same time, so equal shares would not end together
      const block = Math.max(1, Math.ceil((steps + 1) / (n * BLOCKS_EACH)));
      const parts = [], going = engines.map(() => 0);
      let next = 0, done = 0, failed = false;
      const tell = () => { if (opts.onProgress) { try { opts.onProgress({ done: Math.min(steps + 1, done + going.reduce((a, b) => a + b, 0)), total: steps + 1, workers: n }); } catch (x) {} } };
      const work = async (eng, k) => {
        if (k > 0) {
          // (what the calculation reads besides the data file)
          const more = new Map();
          for (const path of opts.share || []) { const f = this.persistent.get(path); if (f && eng.persistent.get(path) !== f) { eng.persistent.set(path, f); more.set(path, f); } }
          if (more.size && !(await eng._writeMap(more)).ok) { failed = true; return; }
        }
        if (Object.keys(inputs).length && !(await eng.writeFiles(inputs)).ok) { failed = true; return; }
        const out = "/work/_columns.txt";
        while (!failed && this.stops === epoch && next <= steps) {
          const first = next, last = Math.min(steps, first + block - 1);
          next = last + 1;
          const r = await eng.run("predom", args.concat([`-cols=${first}:${last}`, `-colsOut=${out}`]),
            { outputs: [out], onProgress: p => { going[k] = p.done; tell(); } });
          going[k] = 0;
          if (this.stops !== epoch) return;
          const text = r.files && r.files[out], log = r.log || "", a = log.indexOf(MARK), b = log.lastIndexOf(MARK);
          // (also when Predom makes another number of steps than the one given here)
          if (!r.ok || !text || a < 0 || b <= a || !r.info || r.info.steps !== steps) { failed = true; return; }
          parts.push({ first, text, said: log.slice(a + MARK.length, b) });
          done += last - first + 1;
          tell();
        }
      };
      await Promise.all(engines.map(work));
      this.helpersTimer = setTimeout(() => this.endHelpers(), HELPERS_IDLE_MS);
      if (this.helpersTimer && this.helpersTimer.unref) this.helpersTimer.unref();
      if (this.stops !== epoch) return stopped();
      // (a worker that could not do its part: the diagram is made here, with the messages of that)
      if (failed) { this.endHelpers(); return alone(); }
      parts.sort((p, q) => p.first - q.first);
      const all = "/work/_columns_all.txt";
      const r = await this.run("predom", args.concat([`-colsIn=${all}`]),
        { files: Object.assign({}, inputs, { [all]: parts.map(p => p.text).join("") }), outputs: opts.outputs, binaryOutputs: opts.binaryOutputs });
      if (this.stops !== epoch) return stopped();
      const ms = Date.now() - t0;
      // the messages of the calculations where they belong, and the time of all of it
      if (typeof r.log === "string") {
        r.log = r.log.replace(MARK, () => parts.map(p => p.said).join(""))
                     .replace(/wall-clock time=[0-9:.]+/g, "wall-clock time=" + clock(ms));
      }
      r.info = Object.assign({}, r.info, { calcMillis: ms, workers: n });
      return r;
    }

    /** Ends the other engines of runShared (they are started again when needed). */
    endHelpers() {
      clearTimeout(this.helpersTimer);
      for (const h of this.helpers) { try { h.worker.terminate(); } catch (e) {} }
      this.helpers = [];
    }

    /** Components of the databases: resolves to {ok, elements: [[element, formula, name], ...]}. */
    elements(databases) { return this.call("elements", { databases }); }

    /** Database search; opts: {databases, components, t, p, allSolids, redoxN, redoxS, redoxP, includeH2O}.
     * Resolves to {ok, dat, species, missing, warnings, log}. */
    search(opts) {
      const o = Object.assign({ t: 25, p: 1, allSolids: 0, redoxN: true, redoxS: true, redoxP: true, includeH2O: false }, opts);
      return this.call("search", o);
    }

    /** Converts a binary database (paths of the .db and .elb files in the engine) to the
     * text format; resolves to {ok, reactions, files: {txt, elt}} with the new files' text. */
    async dbToText(db, elb) {
      const txt = db.replace(/\.db$/i, ".txt"), elt = elb.replace(/\.elb$/i, ".elt");
      const r = await this.call("dbToText", { db, elb, txt, elt });
      if (r.ok) r.files = await this.readFiles([txt, elt]);
      return r;
    }

    /** The chemical system and diagram of a data file (path in the engine, or {text}). */
    async datRead(src) {
      const path = typeof src === "string" ? src : "/work/_model.dat";
      if (typeof src !== "string") {
        const w = await this.writeFiles({ [path]: src.text });
        if (!w.ok) return this._notWritten(w);
      }
      return this.call("datRead", { path });
    }

    /** A default diagram and concentrations for a data file without them (as Spana);
     * resolves to {ok, dat, defaulted, log}. */
    async datDefaults(text) {
      const w = await this.writeFiles({ "/work/_in.dat": text });
      if (!w.ok) return this._notWritten(w);
      const r = await this.call("datDefaults", { path: "/work/_in.dat", out: "/work/_out.dat" });
      if (r.ok) r.dat = (await this.readFiles(["/work/_out.dat"]))["/work/_out.dat"];
      return r;
    }

    /** Changes a data file with "key=value" assignments; resolves to {ok, dat, log}. */
    async datSet(text, assignments) {
      const w = await this.writeFiles({ "/work/_in.dat": text });
      if (!w.ok) return this._notWritten(w);
      const r = await this.call("datSet", { path: "/work/_in.dat", out: "/work/_out.dat", set: assignments });
      if (r.ok) r.dat = (await this.readFiles(["/work/_out.dat"]))["/work/_out.dat"];
      return r;
    }

    /** The database maintenance tools (DataMaintenance; see webec.DbMaint):
     * op is dbMerge, dbStats, dbSingleChoices, dbSingle, or one of the add-data
     * operations addCheck, addShow, addSaveReaction,
     * addDeleteReaction, addRemoveComponents, addSaveComponent, addDeleteComponent.
     * params has the database paths in the engine (databases[]) and the
     * operation's own fields. */
    maint(op, params) { return this.call(op, params); }

    /** Moves component number comp (from 0) one place up or down, as Spana's
     * "Modify chemical system"; resolves to {ok, dat, log}. */
    async datMove(text, comp, up) {
      const w = await this.writeFiles({ "/work/_in.dat": text });
      if (!w.ok) return this._notWritten(w);
      const r = await this.call("datMove", { path: "/work/_in.dat", out: "/work/_out.dat", comp, up: !!up });
      if (r.ok) r.dat = (await this.readFiles(["/work/_out.dat"]))["/work/_out.dat"];
      return r;
    }

    /** Merges the chemical system of text2 into that of text, as Spana's
     * "Modify chemical system"; resolves to {ok, dat, warnings, log}. */
    async datMerge(text, text2) {
      const w = await this.writeFiles({ "/work/_in.dat": text, "/work/_in2.dat": text2 });
      if (!w.ok) return this._notWritten(w);
      const r = await this.call("datMerge", { path: "/work/_in.dat", path2: "/work/_in2.dat", out: "/work/_out.dat" });
      if (r.ok) r.dat = (await this.readFiles(["/work/_out.dat"]))["/work/_out.dat"];
      return r;
    }
  }

  global.EqDiagrEngine = EqDiagrEngine;
})(typeof window !== "undefined" ? window : globalThis);
