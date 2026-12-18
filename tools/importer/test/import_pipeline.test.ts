import test from "node:test";
import assert from "node:assert/strict";
import { orderChildrenFirst, runPipeline, pipelineState, saveRun, loadRun, listRuns, removeRun, overlayStaged, pipelineComplete } from "../src/import_pipeline.ts";
const e = (s: string) => new TextEncoder().encode(s), d = (b: Uint8Array | null) => b === null ? null : new TextDecoder().decode(b);
const vault = (m: Record<string, string>) => { const files = new Map(Object.entries(m).map(([k, v]) => [k, e(v)])); const writes: string[] = []; let fail = new Set<string>();
  return { files, writes, failOn: (p: string) => fail.add(p), env: { read: async (p: string) => files.get(p) ?? null, write: async (p: string, b: Uint8Array) => { if (fail.has(p)) throw Error("locked by sync"); writes.push(p); files.set(p, b); } } }; };
const ops = [{ path: "BOM/P/11110000.md", before: e("parent v1"), after: e("parent v2 uses [[22220000]] and [[33330000]]") }, { path: "BOM/P/22220000.md", before: null, after: e("child new") }, { path: "BOM/P/33330000.md", before: e("other v1"), after: e("other v2") }];
test("children are written before the parents that name them", () => {
  assert.deepEqual(orderChildrenFirst(ops).map((o) => o.path), ["BOM/P/22220000.md", "BOM/P/33330000.md", "BOM/P/11110000.md"]);
});
test("a failed file does not stop the run: it is pending, its parent is held, the rest is written; resume finishes it", async () => {
  const v = vault({ "BOM/P/11110000.md": "parent v1", "BOM/P/33330000.md": "other v1" }); v.failOn("BOM/P/22220000.md");
  const run = { id: "IMP-1", ops, createdAt: "t", staged: false };
  const r1 = await runPipeline(v.env, run);
  assert.deepEqual(r1.failed.map((f) => f.path), ["BOM/P/22220000.md"]); assert.deepEqual(r1.held, ["BOM/P/11110000.md"]); assert.deepEqual(r1.written, ["BOM/P/33330000.md"]);
  assert.equal(pipelineComplete(run, r1), false);
  const v2 = { read: v.env.read, write: async (p: string, b: Uint8Array) => { v.files.set(p, b); } };
  const r2 = await runPipeline(v2, run);
  assert.deepEqual(r2.written.sort(), ["BOM/P/11110000.md", "BOM/P/22220000.md"]); assert.equal(pipelineComplete(run, r2), true);
  assert.deepEqual([...(await pipelineState(v2, run)).values()], ["done", "done", "done"]);
});
test("a target changed since the scan is not overwritten; its parent is held; the rest is written", async () => {
  const v = vault({ "BOM/P/11110000.md": "parent v1", "BOM/P/33330000.md": "edited by hand" });
  const r = await runPipeline(v.env, { id: "IMP-2", ops, createdAt: "t", staged: false });
  assert.deepEqual(r.changed, ["BOM/P/33330000.md"]); assert.deepEqual(r.held, ["BOM/P/11110000.md"]); assert.deepEqual(r.written, ["BOM/P/22220000.md"]);
  assert.equal(d(v.files.get("BOM/P/33330000.md")!), "edited by hand");
});
test("runs are saved outside the vault and reload exactly; staged runs overlay the next plan", async () => {
  const m = new Map<string, Uint8Array>();
  const store = { put: async (p: string, b: Uint8Array) => { m.set(p, b); }, get: async (p: string) => m.get(p) ?? null, list: async (dir: string) => [...new Set([...m.keys()].filter((k) => k.startsWith(dir + "/")).map((k) => k.slice(dir.length + 1).split("/")[0]!))], remove: async (p: string) => { for (const k of [...m.keys()]) if (k === p || k.startsWith(p + "/")) m.delete(k); } };
  const run = { id: "IMP-3", ops, createdAt: "t", staged: true };
  await saveRun(store, run); assert.deepEqual(await listRuns(store), ["IMP-3"]);
  const back = (await loadRun(store, "IMP-3"))!;
  assert.deepEqual(back.ops.map((o) => [o.path, d(o.before), d(o.after)]), ops.map((o) => [o.path, d(o.before), d(o.after)]));
  assert.deepEqual(overlayStaged([["BOM/P/33330000.md", "other v1"], ["X.md", "x"]], [back]).find(([p]) => p === "BOM/P/33330000.md")![1], "other v2");
  await removeRun(store, "IMP-3"); assert.deepEqual(await listRuns(store), []);
});
test("BOM parents name children by note id: the child is written first and a failed child holds the parent", async () => {
  const child = { path: "BOM/Parts/Part/Screw/P1 -A.md", before: null, after: e("---\nid: OBJ_00002\n---\n# P1 -A\n") };
  const parent = { path: "BOM/Parts/Assembly/X/TOP-1 -A.md", before: null, after: e("---\nid: OBJ_00012\n---\n```sysml\n        part screw : OBJ_00002::P_P1__A {\n```\n") };
  assert.deepEqual(orderChildrenFirst([parent, child]).map((o) => o.path), [child.path, parent.path]);
  const v = vault({}); v.failOn(child.path);
  const r = await runPipeline(v.env, { id: "IMP-4", ops: [parent, child], createdAt: "t", staged: false });
  assert.deepEqual(r.held, [parent.path]);
});
test("dependency indexing is linear: 20,000 notes in well under a few seconds", () => {
  const many = Array.from({ length: 20000 }, (_, i) => ({ path: `BOM/P/N${i}.md`, before: null, after: e(`---\nid: OBJ_${i}\n---\npart x : OBJ_${(i + 1) % 20000}::P;\n`) }));
  const t = Date.now(); orderChildrenFirst(many); assert.ok(Date.now() - t < 5000, "took " + (Date.now() - t) + " ms");
});
test("each write is told what the target must still hold, so a guarded retry never overwrites a different file", async () => {
  const v = vault({ "BOM/P/11110000.md": "parent v1", "BOM/P/33330000.md": "other v1" }), seen = new Map<string, string | null | undefined>();
  const env = { read: v.env.read, write: async (p: string, b: Uint8Array, expected?: Uint8Array | null) => { seen.set(p, expected === undefined ? undefined : d(expected)); v.files.set(p, b); } };
  await runPipeline(env, { id: "R1", ops, createdAt: "2026-12-10T00:00:00", staged: false });
  assert.equal(seen.get("BOM/P/11110000.md"), "parent v1");
  assert.equal(seen.get("BOM/P/22220000.md"), null, "a new file is expected to be absent");
  assert.equal(seen.get("BOM/P/33330000.md"), "other v1");
});
