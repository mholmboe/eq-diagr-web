// Tests of engine-client.js alone, with a stand-in for the Web Worker that
// answers as it is told: a failed write, a worker that fails, a worker that
// does not start. (The engine itself is not used here.)
// Usage: await require("./client/tests.js")(record)   (from test-engine.js)
module.exports = async function (record) {
  const realWorker = globalThis.Worker;
  const workers = [];
  // answer(op, args, worker): the result of an operation; "error" or
  // "messageerror": the worker fails; "hang": no answer
  let answer = () => ({ ok: true });
  class FakeWorker {
    constructor() { this.ops = []; this.terminated = false; workers.push(this); }
    postMessage(msg) {
      this.ops.push(msg.op + (msg.args && msg.args.paths ? ":" + msg.args.paths.join("+") : msg.args && msg.args.program ? ":" + msg.args.program : ""));
      const a = answer(msg.op, msg.args, this);
      setImmediate(() => {
        if (this.terminated) return;
        if (a === "error") { if (this.onerror) this.onerror({ message: "out of memory" }); }
        else if (a === "messageerror") { if (this.onmessageerror) this.onmessageerror({}); }
        else if (a !== "hang" && this.onmessage) {
          // (a.progress: messages on how far the calculation has come, before the answer)
          for (const p of a.progress || []) this.onmessage({ data: { id: msg.id, progress: p } });
          this.onmessage({ data: { id: msg.id, result: a.progress ? a.result : a } });
        }
      });
    }
    terminate() { this.terminated = true; }
  }
  const fresh = () => { workers.length = 0; answer = () => ({ ok: true }); return new globalThis.EqDiagrEngine(); };
  const tick = () => new Promise(r => setImmediate(r));
  const test = async (name, fn) => { try { const note = await fn(); record("Client", name, !note, note || ""); } catch (e) { record("Client", name, false, String(e && e.stack || e).split("\n")[0]); } };
  globalThis.Worker = FakeWorker;
  try {
    await test("a run with all answers in order: write, remove, run, read", async () => {
      const e = fresh();
      answer = op => op === "read" ? { ok: true, files: { "/w/a.plt": "plot" } } : op === "run" ? { ok: true, log: "done" } : { ok: true };
      const r = await e.run("sed", ["-d=/w/a.dat"], { files: { "/w/a.dat": "x" }, outputs: ["/w/a.plt"] });
      const ops = workers[0].ops.join(" ");
      return r.ok && r.files["/w/a.plt"] === "plot" && ops === "write:/w/a.dat remove:/w/a.plt run:sed read:/w/a.plt" ? "" : ops + " " + JSON.stringify(r);
    });
    await test("an input file that cannot be written: the program is not run", async () => {
      const e = fresh();
      answer = op => op === "write" ? { ok: false, error: "no room", log: "" } : { ok: true };
      const r = await e.run("sed", ["-d=/w/a.dat"], { files: { "/w/a.dat": "x" }, outputs: ["/w/a.plt"] });
      const ops = workers[0].ops.join(" ");
      return !r.ok && /could not be written.*no room/.test(r.error) && r.files && !Object.keys(r.files).length && ops === "write:/w/a.dat" ? "" : ops + " " + JSON.stringify(r);
    });
    await test("an old result that cannot be removed: the program is not run", async () => {
      const e = fresh();
      answer = op => op === "remove" ? { ok: false, error: "locked", log: "" } : { ok: true };
      const r = await e.run("sed", [], { outputs: ["/w/a.plt"] });
      const ops = workers[0].ops.join(" ");
      return !r.ok && /could not be removed.*locked/.test(r.error) && ops === "remove:/w/a.plt" ? "" : ops + " " + JSON.stringify(r);
    });
    await test("datRead, datDefaults, datSet, datMove, datMerge: not started without their input file", async () => {
      const bad = [];
      for (const [name, call] of [["datRead", e => e.datRead({ text: "x" })], ["datDefaults", e => e.datDefaults("x")], ["datSet", e => e.datSet("x", ["a=1"])],
                                  ["datMove", e => e.datMove("x", 0, true)], ["datMerge", e => e.datMerge("x", "y")]]) {
        const e = fresh();
        answer = op => op === "write" ? { ok: false, error: "no room", log: "" } : { ok: true, dat: "wrong" };
        const r = await call(e);
        if (r.ok || !/could not be written/.test(r.error) || r.dat !== undefined || workers[0].ops.some(o => !o.startsWith("write"))) bad.push(name + ": " + workers[0].ops.join(" ") + " " + JSON.stringify(r));
      }
      return bad.join("; ");
    });
    await test("Stop while the input file is written: answered as stopped, the program is not run", async () => {
      const e = fresh();
      answer = () => "hang";
      const run = e.run("sed", [], { files: { "/w/a.dat": "x" }, outputs: ["/w/a.plt"] });
      await tick();
      answer = () => ({ ok: true });
      await e.stop();
      const r = await run;
      return !r.ok && r.stopped === true && workers.length === 2 && workers[0].terminated && !workers[1].ops.length ? "" : workers.map(w => w.ops.join(" ")).join(" | ") + " " + JSON.stringify(r);
    });
    await test("the worker fails during a run: the run is answered, a new worker has the persistent files and works", async () => {
      const e = fresh();
      await e.writeFiles({ "/db/R.db": new Uint8Array([1, 2, 3]), "/db/R.txt": "text" }, { persist: true });
      answer = op => op === "run" ? "error" : { ok: true };
      const r = await e.run("predom", [], {});
      await tick(); await tick();
      answer = op => op === "list" ? { ok: true, names: ["R.db"] } : { ok: true };
      const l = await e.list("/db");
      const w2 = workers[1] && workers[1].ops.join(" ");
      return !r.ok && r.engineFailed && /engine failed: out of memory/.test(r.error) && workers.length === 2 && workers[0].terminated &&
        w2 === "write:/db/R.txt write:/db/R.db list" && l.ok ? "" : JSON.stringify(r) + " | " + w2 + " | " + JSON.stringify(l);
    });
    await test("an answer that cannot be read is handled as a failed worker", async () => {
      const e = fresh();
      await e.list("/");
      answer = () => "messageerror";
      const r = await e.list("/");
      return !r.ok && r.engineFailed && /could not be read/.test(r.error) && workers.length === 2 ? "" : JSON.stringify(r);
    });
    await test("a worker that never starts: every operation is answered at once, with the reason; Stop starts a new one", async () => {
      const e = fresh();
      answer = () => "error";
      const r1 = await e.list("/");
      const n = workers.length, sent = workers[0].ops.length;
      const r2 = await e.run("sed", [], { files: { "/w/a.dat": "x" } });
      const r3 = await e.datRead({ text: "x" });
      const quiet = workers.length === n && workers[0].ops.length === sent;
      answer = () => ({ ok: true });
      await e.stop();
      const r4 = await e.list("/");
      return !r1.ok && n === 1 && !r2.ok && !r3.ok && /reload the page/.test(r2.error) && /reload the page/.test(r3.error) && quiet && r4.ok && workers.length === 2 ? ""
        : JSON.stringify([r1, r2, r3, r4, n, workers.length]);
    });
    await test("progress of a run: given to onProgress, and the run ends with its answer only", async () => {
      const e = fresh(), got = [];
      answer = op => op === "run" ? { progress: [{ done: 0, total: 51 }, { done: 30, total: 51 }], result: { ok: true, log: "done" } }
        : op === "read" ? { ok: true, files: { "/w/a.plt": "plot" } } : { ok: true };
      const r = await e.run("sed", ["-d=/w/a.dat"], { files: { "/w/a.dat": "x" }, outputs: ["/w/a.plt"], onProgress: p => got.push(p.done + "/" + p.total) });
      // without onProgress, and with one that fails, the run is as before
      const r2 = await e.run("sed", ["-d=/w/a.dat"], { outputs: ["/w/a.plt"] });
      const r3 = await e.run("sed", ["-d=/w/a.dat"], { outputs: ["/w/a.plt"], onProgress: () => { throw new Error("no"); } });
      return r.ok && r.log === "done" && r.files["/w/a.plt"] === "plot" && got.join(" ") === "0/51 30/51" && r2.ok && r2.log === "done" && r3.ok && r3.log === "done" ? ""
        : JSON.stringify([r, got, r2, r3]);
    });
  } finally { globalThis.Worker = realWorker; }
};
