/* Host-independent synchronization monitor. No Git mutations or implicit release.
 * The same gate must be used by all cooperating writers before a host enables
 * synchronization. It does not lock external editors, processes or machines. */
export type SyncPhase = "idle" | "checking" | "current" | "deferred" | "offline" | "review" | "error" | "stopped";
export interface SyncLocal {
  branch: string | null; head: string | null; upstream: string | null;
  upstreamHead: string | null; ahead: number | null; behind: number | null;
  dirty: boolean; unmerged: boolean; operations: readonly string[]; blockers: readonly string[];
}
export type SyncRemote = { kind: "observed"; head: string } | { kind: "unreachable" | "review"; reason: string };
export interface SyncStatus {
  phase: SyncPhase; detail: string; checkedAt: string | null;
  localHead: string | null; remoteHead: string | null; intervalMs: number;
}
export interface SyncHost {
  inspect(): Promise<SyncLocal>;
  observe(local: SyncLocal): Promise<SyncRemote>;
  now(): Date;
  schedule(callback: () => void, ms: number): () => void;
  changed?(status: SyncStatus): void;
  coordinate?(work:()=>Promise<SyncStatus>):Promise<SyncStatus>;
}
/** Shared non-blocking in-process exclusion: never wait with a stale write plan. */
export class SyncGate {
  private owner: "transaction" | "sync" | null = null;
  tryAcquire(owner: "transaction" | "sync"): (() => void) | null {
    if (this.owner !== null) return null;
    this.owner = owner;
    let released = false;
    return () => { if (!released) { released = true; this.owner = null; } };
  }
  get active(): "transaction" | "sync" | null { return this.owner; }
}
const DEFAULT_SYNC_INTERVAL = 60_000;
function syncInterval(ms: number): number {
  if (!Number.isSafeInteger(ms) || ms < 5_000 || ms > 3_600_000) throw Error("Synchronization interval must be 5 seconds to 1 hour");
  return ms;
}
function syncProblems(local: SyncLocal): string[] {
  const issues = [...local.blockers];
  if (!local.branch || !local.head || !local.upstream || !local.upstreamHead) issues.push("Branch or upstream unavailable");
  if (local.dirty) issues.push("Local changes require review");
  if (local.unmerged) issues.push("Unmerged index");
  if (local.operations.length) issues.push("Git operation in progress");
  if (local.behind === null || local.ahead === null || local.behind < 0 || local.ahead < 0 || !Number.isSafeInteger(local.behind) || !Number.isSafeInteger(local.ahead)) issues.push("Upstream comparison unavailable");
  if ((local.behind ?? 0) > 0) issues.push("Behind or divergent cached upstream");
  return [...new Set(issues)];
}
export class SyncController {
  private state: SyncStatus;
  private timer: (() => void) | null = null;
  private enabled = false;
  private generation = 0;
  private flight: Promise<SyncStatus> | null = null;
  private readonly host: SyncHost;
  private readonly gate: SyncGate;
  constructor(host: SyncHost, gate: SyncGate, interval = DEFAULT_SYNC_INTERVAL) {
    this.host = host; this.gate = gate;
    this.state = {phase:"idle",detail:"Not checked",checkedAt:null,localHead:null,remoteHead:null,intervalMs:syncInterval(interval)};
  }
  get status(): SyncStatus { return {...this.state}; }
  private publish(patch: Partial<SyncStatus>): SyncStatus {
    this.state = {...this.state,...patch};
    // Status observers are presentation only and cannot interfere with exclusion.
    try { this.host.changed?.(this.status); } catch { /* presentation failure */ }
    return this.status;
  }
  private cancelTimer(): void { this.timer?.(); this.timer = null; }
  private arm(): void {
    this.cancelTimer();
    if (!this.enabled || this.flight) return;
    this.timer = this.host.schedule(() => { this.timer = null; void this.checkNow(); }, this.state.intervalMs);
  }
  configure(interval: number): void { this.publish({intervalMs:syncInterval(interval)}); this.arm(); }
  start(): void { if (!this.enabled) { this.enabled = true; this.publish({phase:"idle",detail:"Monitoring enabled; awaiting check",checkedAt:null,localHead:null,remoteHead:null}); this.arm(); } }
  stop(): void {
    this.enabled = false; this.generation++; this.cancelTimer();
    this.publish({phase:"stopped",detail:"Monitoring stopped",checkedAt:null,localHead:null,remoteHead:null});
  }
  /** Manual checks work while periodic monitoring is disabled. Concurrent checks share one flight. */
  checkNow(): Promise<SyncStatus> {
    if (this.flight) return this.flight;
    this.cancelTimer();
    const generation = this.generation;
    const release = this.gate.tryAcquire("sync");
    if (!release) {
      const result = this.publish({phase:"deferred",detail:"A transaction or another synchronization check is active",checkedAt:null,localHead:null,remoteHead:null});
      this.arm(); return Promise.resolve(result);
    }
    const finish = (patch: Partial<SyncStatus>): SyncStatus => generation === this.generation ? this.publish(patch) : this.status;
    // Set the flight before running host code or notifying observers.
    this.flight = Promise.resolve().then(async () => {
      try {
        const inspect=async()=>{
        finish({phase:"checking",detail:"Inspecting local and remote state",checkedAt:null,localHead:null,remoteHead:null});
        const local = await this.host.inspect();
        if (generation !== this.generation) return this.status;
        const problems = syncProblems(local);
        if (problems.length) return finish({phase:"review",detail:problems.join("; "),checkedAt:this.host.now().toISOString(),localHead:local.head});
        const remote = await this.host.observe(local);
        if (generation !== this.generation) return this.status;
        if (remote.kind !== "observed") return finish({phase:remote.kind === "unreachable" ? "offline" : "review",detail:remote.reason,checkedAt:this.host.now().toISOString(),localHead:local.head});
        if (!/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/i.test(remote.head)) throw Error("Invalid observed remote commit");
        // Detect edits/branch switches during the remote observation; equality is only a point-in-time observation.
        const again = await this.host.inspect();
        const changed = again.branch !== local.branch || again.head !== local.head || again.upstream !== local.upstream || again.upstreamHead !== local.upstreamHead || again.ahead !== local.ahead || again.behind !== local.behind;
        const newProblems = syncProblems(again);
        if (changed || newProblems.length) return finish({phase:"review",detail:"Local state changed during remote observation; review and check again",checkedAt:this.host.now().toISOString(),localHead:again.head,remoteHead:null});
        return finish({phase:remote.head === local.head ? "current" : "review",
          detail:remote.head === local.head ? "Local and observed remote HEAD match; no mutation performed" : "Remote and local HEAD differ; review required; no automatic merge or push",
          checkedAt:this.host.now().toISOString(),localHead:local.head,remoteHead:remote.head});
        };
        return await (this.host.coordinate?this.host.coordinate(inspect):inspect());
      } catch (e) {
        return finish({phase:"error",detail:e instanceof Error ? e.message : String(e),checkedAt:null,localHead:null,remoteHead:null});
      } finally {
        release(); this.flight = null; this.arm();
      }
    });
    return this.flight;
  }
}
