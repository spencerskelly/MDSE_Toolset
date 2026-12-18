/* IMP-142, D-0200: one import pipeline, Direct and Staged. A run is a plan (every target with its scanned
 * content and planned content) kept outside the vault in a local work area, so a stopped run can resume.
 * The state of each target is derived from the vault itself, not from a progress journal:
 *   vault == planned -> done; vault == scanned -> pending; anything else -> changed (re-plan from a new scan).
 * Writes go children before parents; a failed or changed target holds the notes that refer to it.
 * The run's own notes (changelog, report) and the import record are written last, by the caller. */
export interface PipelineOp { path: string; before: Uint8Array | null; after: Uint8Array }
export interface PipelineRun { id: string; ops: PipelineOp[]; createdAt: string; staged: boolean }
export interface PipelineEnv {
  read(path: string): Promise<Uint8Array | null>;
  /** Writes one file with retries and returns only after the bytes read back equal. `expected` is what the
   * target must still hold (null: absent); a retry after a transient error re-checks it and never overwrites
   * a different file. Omitted: no expectation is given (the caller has already compared). */
  write(path: string, bytes: Uint8Array, expected?: Uint8Array | null): Promise<void>;
  progress?(done: number, total: number): void | Promise<void>;
}
export interface PipelineResult { done: string[]; written: string[]; pending: string[]; changed: string[]; failed: Array<{ path: string; error: string }>; held: string[] }
import { noteReferences } from "../../core/src/note_refs.ts";
const ipSame = (a: Uint8Array | null, b: Uint8Array | null): boolean => a === null || b === null ? a === b : a.length === b.length && a.every((v, i) => v === b[i]);
const ipText = (b: Uint8Array): string | null => { try { return new TextDecoder("utf-8", { fatal: true }).decode(b); } catch { return null; } };
/** Notes a note refers to, among the run's own targets: by note id (BOM parents) or wiki-link (linear time). */
export function pipelineDependencies(ops: readonly PipelineOp[]): Map<string, string[]> {
  return noteReferences(ops.map((o) => ({ path: o.path, text: /\.md$/i.test(o.path) ? ipText(o.after) : null })));
}
/** Children before parents; cycles keep their input order. Iterative, so deep assemblies cannot overflow the stack. */
export function orderChildrenFirst(ops: readonly PipelineOp[]): PipelineOp[] {
  const deps = pipelineDependencies(ops), byPath = new Map(ops.map((o) => [o.path, o])), out: PipelineOp[] = [], state = new Map<string, 1 | 2>();
  for (const o of ops) {
    if (state.has(o.path)) continue;
    const stack: Array<[string, number]> = [[o.path, 0]]; state.set(o.path, 1);
    while (stack.length) {
      const top = stack[stack.length - 1]!, list = deps.get(top[0]) ?? [];
      if (top[1] < list.length) { const d = list[top[1]++]!; if (!state.has(d)) { state.set(d, 1); stack.push([d, 0]); } continue; }
      stack.pop(); state.set(top[0], 2); out.push(byPath.get(top[0])!);
    }
  }
  return out;
}
/** Current state of each target, from the vault. */
export async function pipelineState(env: PipelineEnv, run: PipelineRun): Promise<Map<string, "done" | "pending" | "changed">> {
  const m = new Map<string, "done" | "pending" | "changed">();
  for (const o of run.ops) { const cur = await env.read(o.path); m.set(o.path, ipSame(cur, o.after) ? "done" : ipSame(cur, o.before) ? "pending" : "changed"); }
  return m;
}
/** Writes every pending target it may; never stops the run for one file. Also used to resume. */
export async function runPipeline(env: PipelineEnv, run: PipelineRun, holds: ReadonlySet<string> = new Set()): Promise<PipelineResult> {
  const ordered = orderChildrenFirst(run.ops), deps = pipelineDependencies(run.ops), state = await pipelineState(env, run);
  const res: PipelineResult = { done: [], written: [], pending: [], changed: [], failed: [], held: [] };
  const blocked = new Set<string>([...holds]);
  for (const [p, s] of state) if (s === "changed") { res.changed.push(p); blocked.add(p); }
  let n = 0;
  for (const o of ordered) {
    const s = state.get(o.path)!;
    if (s === "changed") continue;
    if (s === "done") { res.done.push(o.path); await env.progress?.(++n, ordered.length); continue; }
    if (blocked.has(o.path) || (deps.get(o.path) ?? []).some((d) => blocked.has(d))) { blocked.add(o.path); res.held.push(o.path); continue; }
    try {
      const cur = await env.read(o.path);   // compare immediately before the write
      if (!ipSame(cur, o.before)) { res.changed.push(o.path); blocked.add(o.path); continue; }
      await env.write(o.path, o.after, o.before);
      res.done.push(o.path); res.written.push(o.path);
    } catch (e) { res.failed.push({ path: o.path, error: e instanceof Error ? e.message : String(e) }); blocked.add(o.path); }
    await env.progress?.(++n, ordered.length);
  }
  res.pending = ordered.filter((o) => !res.done.includes(o.path) && !res.changed.includes(o.path)).map((o) => o.path);
  return res;
}
/** A run is complete when every target is done. */
export const pipelineComplete = (run: PipelineRun, r: PipelineResult): boolean => r.done.length === run.ops.length;
/* ---- the local work area (a folder the user picks once per PC, outside the synced vault) ---- */
export interface WorkStore {
  put(path: string, bytes: Uint8Array): Promise<void>;
  get(path: string): Promise<Uint8Array | null>;
  list(dir: string): Promise<string[]>;
  remove(path: string): Promise<void>;
}
const ipEnc = (s: string): Uint8Array => new TextEncoder().encode(s);
const ipSafe = (p: string): string => { if (!p || p.startsWith("/") || p.split("/").some((x) => !x || x === "." || x === "..")) throw Error("Unsafe run path: " + p); return p; };
/** Saves a run: plan.json, then every planned and scanned file under after/ and before/. */
export async function saveRun(store: WorkStore, run: PipelineRun): Promise<void> {
  const dir = "runs/" + ipSafe(run.id);
  for (const o of run.ops) { await store.put(dir + "/after/" + ipSafe(o.path), o.after); if (o.before !== null) await store.put(dir + "/before/" + o.path, o.before); }
  await store.put(dir + "/plan.json", ipEnc(JSON.stringify({ schema: 1, id: run.id, createdAt: run.createdAt, staged: run.staged, ops: run.ops.map((o) => ({ path: o.path, before: o.before !== null })) })));   // last: a run without plan.json is ignored
}
export async function loadRun(store: WorkStore, id: string): Promise<PipelineRun | null> {
  const dir = "runs/" + ipSafe(id), plan = await store.get(dir + "/plan.json");
  if (!plan) return null;
  const p = JSON.parse(new TextDecoder().decode(plan));
  if (p?.schema !== 1 || p.id !== id || !Array.isArray(p.ops)) throw Error("Unreadable import run: " + id);
  const ops: PipelineOp[] = [];
  for (const o of p.ops) {
    const after = await store.get(dir + "/after/" + ipSafe(o.path)), before = o.before ? await store.get(dir + "/before/" + o.path) : null;
    if (!after || (o.before && !before)) throw Error("Import run " + id + " is missing saved content for " + o.path);
    ops.push({ path: o.path, before, after });
  }
  return { id, ops, createdAt: String(p.createdAt), staged: !!p.staged };
}
export async function listRuns(store: WorkStore): Promise<string[]> { return (await store.list("runs")).sort(); }
export async function removeRun(store: WorkStore, id: string): Promise<void> { await store.remove("runs/" + ipSafe(id)); }
/** Staged runs overlay the vault for the next plan, in order: the vault as it will be once they are promoted. */
export function overlayStaged(files: ReadonlyArray<[string, string]>, runs: readonly PipelineRun[]): Array<[string, string]> {
  const m = new Map(files);
  for (const r of runs) if (r.staged) for (const o of r.ops) if (/\.md$/i.test(o.path)) m.set(o.path, new TextDecoder().decode(o.after));
  return [...m];
}
