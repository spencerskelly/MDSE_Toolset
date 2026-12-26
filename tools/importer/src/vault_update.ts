/* Vault update: bring the configuration of an existing vault up to the shipped Base Vault without a data source.
 * Pure: takes the base payload and a reader for the vault's files, returns the files to write and a row per file saying
 * what happens and why. Never deletes. Notes, attachments, plugin settings (data.json) and anything not in the base are
 * never touched (D-0024). */
import type { OutFile } from "./merge.ts";
import {txExecute} from "../../core/src/transaction.ts";
import type {TxMeta,TxReceipt} from "../../core/src/transaction.ts";
import {deploymentJournalPath,DEPLOYMENT_RECORD_LIMIT,deploymentTextHash,deploymentReleaseFingerprint} from "../../core/src/deployment_journal.ts";
import type {DeploymentReleasePin} from "../../core/src/deployment_journal.ts";

/** How each kind of base file is brought up to date. */
export type UpdateKind =
  | "controlled"      // generated, schema-bound content: replaced when different; the old copy is saved first
  | "plugin"          // plugin build: replaced when different
  | "json-union"      // JSON list: the base entries are added, the user's entries stay
  | "json-governed"   // JSON object: the base's keys are set, the user's other keys stay
  | "lines-union"     // line list: missing base lines are appended, nothing removed
  | "vault-yaml"      // identity and schema stay; only mdse_release is updated
  | "seed";           // written only when missing; the user may edit it

export function classifyBasePath(path: string): UpdateKind {
  if (/^99_System\/(02_AI|03_Schemas|04_Language|05_Templates)\//.test(path)) return "controlled";
  if (path === ".obsidian/plugin-lock.yaml") return "controlled";
  if (/^\.obsidian\/plugins\/[^/]+\/(main\.js|manifest\.json|styles\.css)$/.test(path)) return "plugin";
  if (path === ".obsidian/community-plugins.json" || path === ".obsidian/core-plugins.json") return "json-union";
  if (path === ".obsidian/app.json") return "json-governed";
  if (path === ".gitignore") return "lines-union";
  if (path === ".vault.yaml") return "vault-yaml";
  return "seed";
}

export interface UpdateRow { path: string; action: "add" | "replace" | "merge" | "same" | "left"; kind: UpdateKind; reason: string }
export interface UpdateResult {
  status: "WRITE_READY" | "NO_CHANGES"; files: OutFile[]; rows: UpdateRow[];
  /** Exact pre-preview snapshots for every prospective output path, including backup and report files.
   * An update must be rejected if any value differs at Apply time. */
  expected: Record<string, string | null>;
  summary: { add: number; replace: number; merge: number; same: number; left: number; backups: number };
}
export interface UpdateInput {
  base: Record<string, string>;
  /** Text of a file in the vault, or null when it is not there. */
  read: (path: string) => Promise<string | null>;
  runDate: string;                                    // local time "YYYY-MM-DDTHH:MM:SS"
}

const norm = (s: string): string => s.replace(/\r\n/g, "\n");
const label = (iso: string): string => iso.slice(0, 16).replace("T", " ").replace(":", ".");
const json = (v: unknown): string => JSON.stringify(v, null, 2) + "\n";
const tryJson = (s: string): unknown => { try { return JSON.parse(s); } catch { return undefined; } };
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

export async function planVaultUpdate(o: UpdateInput): Promise<UpdateResult> {
  const lab = label(o.runDate), files: OutFile[] = [], rows: UpdateRow[] = [];
  const backupFiles: OutFile[] = [], changes: OutFile[] = [];
  const expected: Record<string, string | null> = {};
  const planned = new Set<string>();
  const write = (path: string, content: string, previous: string | null): void => {
    if (planned.has(path)) throw new Error("Duplicate planned output path: " + path);
    planned.add(path); changes.push({ path, content }); expected[path] = previous;
  };
  const replace = (path: string, kind: UpdateKind, previous: string, content: string): string => {
    const bak = `99_System/11_Import/Update ${lab}/Replaced/${path}`;
    if (planned.has(bak)) throw new Error("Duplicate backup path: " + bak);
    planned.add(bak); backupFiles.push({ path: bak, content: previous }); expected[bak] = null;
    backups.push(bak);
    write(path, content, previous);
    return bak;
  };
  const row = (path: string, action: UpdateRow["action"], kind: UpdateKind, reason: string): void => { rows.push({ path, action, kind, reason }); };
  const backups: string[] = [];
  // Snapshot the marker once. Configuration deployment is not a model migration.
  // Reject missing, malformed, duplicate or different installed schema before planning any writes.
  const schemaOf = (s:string):string|null => {
    const matches = [...s.matchAll(/^schema:[ \t]*(.*?)[ \t]*\r?$/gm)];
    return matches.length===1 && /^mdse-vault\/\d+\.\d+$/.test(matches[0]![1]!) ? matches[0]![1]! : null;
  };
  const marker = Object.prototype.hasOwnProperty.call(o.base,".vault.yaml") ? await o.read(".vault.yaml") : null;
  if(Object.prototype.hasOwnProperty.call(o.base,".vault.yaml")){
    const to=schemaOf(o.base[".vault.yaml"]!);
    if(!to || marker!==null && schemaOf(marker)!==to) throw Error("Vault schema differs or is invalid; explicit migration required before configuration update");
    expected[".vault.yaml"]=marker;
  }
  for (const path of Object.keys(o.base).sort()) {
    const want = norm(o.base[path]!), kind = classifyBasePath(path), have0 = path===".vault.yaml" ? marker : await o.read(path), have = have0 === null ? null : norm(have0);
    // Concepts are model notes, not configuration. Existing vaults need separate identity-safe migration.
    if (marker !== null && path.startsWith("0_Concepts/")) { row(path, have === want ? "same" : "left", kind, "concept migration requires independent UID and ID reconciliation"); continue; }
    if (have === null) { write(path, want, null); row(path, "add", kind, "missing"); continue; }
    if (have === want) { row(path, "same", kind, "already current"); continue; }
    switch (kind) {
      case "controlled":
      case "plugin": {
        const bak = replace(path, kind, have0!, want);
        row(path, "replace", kind, `differs from the release; previous copy saved to ${bak}`); break;
      }
      case "json-union": {
        const a = tryJson(have), b = tryJson(want);
        // Obsidian rewrites core-plugins.json as { id: enabled }. Keep that form; turn on the shipped ids.
        if (path === ".obsidian/core-plugins.json" && Array.isArray(b) && a && typeof a === "object" && !Array.isArray(a) && Object.values(a).every((v) => typeof v === "boolean")) {
          const mine = a as Record<string, boolean>, on = (b as string[]).filter((id) => mine[id] !== true);
          if (!on.length) { row(path, "same", kind, "already has every shipped entry"); break; }
          replace(path, kind, have0!, json({ ...mine, ...Object.fromEntries(on.map((id) => [id, true])) })); row(path, "merge", kind, `turned on ${on.join(", ")}; your other settings kept`); break;
        }
        if (!Array.isArray(a) || !Array.isArray(b)) { row(path, "left", kind, "not a JSON list; left alone"); break; }
        const add = b.filter((x) => !a.includes(x));
        if (!add.length) { row(path, "same", kind, "already has every shipped entry"); break; }
        replace(path, kind, have0!, json([...a, ...add])); row(path, "merge", kind, `added ${add.join(", ")}; your other entries kept`); break;
      }
      case "json-governed": {
        const a = tryJson(have) as Record<string, unknown> | undefined, b = tryJson(want) as Record<string, unknown>;
        if (!a || typeof a !== "object" || Array.isArray(a)) { row(path, "left", kind, "not a JSON object; left alone"); break; }
        const changed = Object.keys(b).filter((k) => !same(a[k], b[k]));
        if (!changed.length) { row(path, "same", kind, "governed settings already current"); break; }
        replace(path, kind, have0!, json({ ...a, ...b })); row(path, "merge", kind, `set ${changed.join(", ")}; your other settings kept`); break;
      }
      case "lines-union": {
        const mine = new Set(have.split("\n").map((l) => l.trim())), add = want.split("\n").filter((l) => l.trim() && !l.trim().startsWith("#") && !mine.has(l.trim()));
        if (!add.length) { row(path, "same", kind, "already has every shipped line"); break; }
        replace(path, kind, have0!, have.replace(/\n*$/, "\n") + `\n# Added by MDSE update ${lab}\n${add.join("\n")}\n`); row(path, "merge", kind, `appended ${add.length} line(s); nothing removed`); break;
      }
      case "vault-yaml": {
        const pick = (s: string, k: string): string | undefined => new RegExp(`^${k}:\\s*(.*)$`, "m").exec(s)?.[1]?.trim();
        let text = have; const changed: string[] = [];
        for (const k of ["mdse_release"]) {
          const w = pick(want, k); if (w === undefined || pick(text, k) === w) continue;
          text = pick(text, k) === undefined ? text.replace(/\n*$/, "\n") + `${k}: ${w}\n` : text.replace(new RegExp(`^${k}:.*$`, "m"), `${k}: ${w}`); changed.push(k);
        }
        if (!changed.length) { row(path, "same", kind, "identity kept; release already current"); break; }
        replace(path, kind, have0!, text); row(path, "merge", kind, `set ${changed.join(", ")}; vault identity kept`); break;
      }
      case "seed": row(path, "left", kind, "exists; yours to edit, not overwritten"); break;
    }
  }
  const count = (a: UpdateRow["action"]): number => rows.filter((r) => r.action === a).length;
  const summary = { add: count("add"), replace: count("replace"), merge: count("merge"), same: count("same"), left: count("left"), backups: backups.length };
  if (!changes.length) return { status: "NO_CHANGES", files, rows, summary, expected };
  const changedRows = rows.filter((r) => r.action === "add" || r.action === "replace" || r.action === "merge");
  const reportPath = `99_System/11_Import/Vault Update ${lab}.md`;
  const reportContent = `# Vault Update ${lab}\n\nConfiguration brought up to the shipped release. Existing model notes were not changed; nothing was deleted.\n\n| File | Action | Why |\n|---|---|---|\n${changedRows.map((r) => `| \`${r.path}\` | ${r.action} | ${r.reason.replace(/\|/g, "/")} |`).join("\n")}\n\n${summary.same} file(s) were already current; ${summary.left} yours were left alone.${backups.length ? ` Replaced copies are under \`99_System/11_Import/Update ${lab}/Replaced/\`; keep them until the update is verified.` : ""}\n`;
  write(reportPath, reportContent, null);
  // Back up *all* replaced or merged files before changing any existing configuration.
  files.push(...backupFiles, ...changes);
  return { status: "WRITE_READY", files, rows, summary, expected };
}

/** Reject any stale preview, including a backup/report path that appeared after preview.
 * Exact bytes matter here: a CRLF-only external edit is still an external edit. */
export async function verifyVaultUpdatePlan(plan: UpdateResult,
  read: (path: string) => Promise<string | null>): Promise<string[]> {
  const conflicts: string[] = [];
  for (const [path, expected] of Object.entries(plan.expected)) {
    const current = await read(path);
    if (current !== expected) conflicts.push(path);
  }
  return conflicts;
}

/* ---- Version check: what the vault has against what this importer ships ------------------------------------------------ */
/** Compare dotted numbers; a `-dev` or other suffix sorts before the plain release. */
export function semverCmp(a: string, b: string): number {
  const parse = (v: string): { n: number[]; pre: string } => { const m = /^(\d+(?:\.\d+)*)(.*)$/.exec(v.trim()); return { n: (m?.[1] ?? "0").split(".").map(Number), pre: (m?.[2] ?? "").trim() }; };
  const x = parse(a), y = parse(b);
  for (let i = 0; i < Math.max(x.n.length, y.n.length); i++) { const d = (x.n[i] ?? 0) - (y.n[i] ?? 0); if (d) return d < 0 ? -1 : 1; }
  return x.pre === y.pre ? 0 : !x.pre ? 1 : !y.pre ? -1 : x.pre < y.pre ? -1 : 1;
}
export interface ToolsetRow { name: string; installed: string | null; shipped: string; state: "same" | "update" | "newer" | "missing" | "differs" }
export interface ToolsetStatus { vaultFound: boolean; verdict: "NEW_VAULT" | "CURRENT" | "UPDATE" | "VAULT_NEWER"; rows: ToolsetRow[]; plan: UpdateResult }
const yamlKey = (s: string | null, k: string): string | null => (s === null ? null : new RegExp(`^${k}:\\s*(.*)$`, "m").exec(s)?.[1]?.trim() ?? null);
const manifestVersion = (s: string | null): string | null => { if (s === null) return null; try { const v = (JSON.parse(s) as { version?: unknown }).version; return typeof v === "string" ? v : null; } catch { return null; } };

/** The MDSE release, schema and every shipped plugin: the version in the vault, the version in this importer, and whether the files agree.
 *  "differs" means the same version number with different files, which is what a development build looks like. Reads only; writes nothing. */
export async function toolsetStatus(o: UpdateInput): Promise<ToolsetStatus> {
  const plan = await planVaultUpdate(o), vy = await o.read(".vault.yaml"), vaultFound = vy !== null;
  const rows: ToolsetRow[] = [];
  const push = (name: string, installed: string | null, shipped: string, files: UpdateRow[]): void => {
    const drift = files.some((r) => r.action === "add" || r.action === "replace" || r.action === "merge");
    const state: ToolsetRow["state"] = installed === null ? "missing" : semverCmp(installed, shipped) < 0 ? "update" : semverCmp(installed, shipped) > 0 ? "newer" : drift ? "differs" : "same";
    rows.push({ name, installed, shipped, state });
  };
  push("MDSE release", yamlKey(vy, "mdse_release"), yamlKey(o.base[".vault.yaml"] ?? null, "mdse_release") ?? "unknown", plan.rows.filter((r) => r.path === ".vault.yaml"));
  for (const path of Object.keys(o.base).sort()) {
    const m = /^\.obsidian\/plugins\/([^/]+)\/manifest\.json$/.exec(path); if (!m) continue;
    push(m[1]!, manifestVersion(await o.read(path)), manifestVersion(o.base[path]!) ?? "unknown", plan.rows.filter((r) => r.path.startsWith(`.obsidian/plugins/${m[1]}/`)));
  }
  const shared = plan.rows.filter((r) => !/^\.obsidian\/plugins\//.test(r.path) && r.path !== ".vault.yaml" && r.kind !== "seed");
  const stale = shared.filter((r) => r.action !== "same").length;
  rows.push({ name: "Schemas, templates, AI instructions, settings", installed: vaultFound ? `${shared.length - stale} of ${shared.length} current` : null, shipped: `${shared.length} files`, state: !vaultFound ? "missing" : stale ? "update" : "same" });
  const verdict: ToolsetStatus["verdict"] = !vaultFound ? "NEW_VAULT" : plan.status === "NO_CHANGES" ? "CURRENT" : rows.some((r) => r.state === "newer") ? "VAULT_NEWER" : "UPDATE";
  return { vaultFound, verdict, rows, plan };
}

/** Deployment is a separate operation from engineering imports. All intended
 * configuration is compared to the bundled release, not just changed files.
 * The host must be quiescent; browser access cannot exclude other writers. */
export async function assertCompatibleVaultUpdate(o:UpdateInput){
 const status=await toolsetStatus(o);
 if(status.rows.some(r=>r.state==="newer"))throw Error("Newer installed release or plugin; downgrade blocked");
 const bad=status.plan.rows.filter(r=>r.action==="left"&&r.kind!=="seed");
 if(bad.length)throw Error("Malformed governed configuration; review before updating: "+bad.map(r=>r.path+" ("+r.reason+")").join("; "));
 return status.plan;
}
export interface VaultDeploymentHost{
 read(path:string):Promise<string|null>;
 compareWrite(path:string,before:string|null,after:string):Promise<void>;
 record(path:string,content:string):Promise<void>;
}
export async function applyVaultDeployment(host:VaultDeploymentHost,base:Record<string,string>,runDate:string,approved:UpdateResult,meta:TxMeta):Promise<TxReceipt>{
 const fresh=await assertCompatibleVaultUpdate({base,read:host.read,runDate});
 if(fresh.status!=="WRITE_READY"||JSON.stringify(fresh)!==JSON.stringify(approved))throw Error("Vault changed since Preview; review again");
 const writes=fresh.files.map(f=>({path:f.path,before:fresh.expected[f.path]!,after:f.content}));
 const planned=new Map(writes.map(w=>[w.path,w])),files:DeploymentReleasePin["files"]=[];
 for(const path of Object.keys(base).sort()){
  // Concept notes are model content, not an installed configuration
  // requirement. Existing vault upgrades intentionally do not migrate them.
  // Fresh deployments still pin the actual newly-created concept notes.
  if(fresh.expected[".vault.yaml"]!==null&&path.startsWith("0_Concepts/"))continue;
  const before=await host.read(path),w=planned.get(path);
  if(w&&before!==w.before)throw Error("Deployment baseline changed: "+path);
  const after=w?w.after:before;
  if(after===null)throw Error("Missing release inventory target: "+path);
  files.push({path,bundledHash:deploymentTextHash(base[path]!)!,beforeHash:deploymentTextHash(before),afterHash:deploymentTextHash(after)!});
 }
 const release:DeploymentReleasePin={schema:1,fingerprint:deploymentReleaseFingerprint(files),files};
 const verifyReleaseState=async(state:"beforeHash"|"afterHash")=>{
  for(const f of release.files)if(deploymentTextHash(await host.read(f.path))!==f[state])throw Error("Release inventory changed: "+f.path);
 };
 const record=async(path:string,value:unknown)=>{
  const text=JSON.stringify(value);
  if(new TextEncoder().encode(text).length>DEPLOYMENT_RECORD_LIMIT)throw Error("Deployment evidence exceeds 64 MiB limit");
  if(await host.read(path)!==null)throw Error("Deployment evidence already exists");
  await host.record(path,text);
  if(await host.read(path)!==text)throw Error("Deployment evidence readback failed");
 };
 return txExecute<string>({
  read:host.read,equal:(a,b)=>a===b,
  compareWrite:async(p,e,n)=>{if(n===null)throw Error("Deployment deletion not permitted");await host.compareWrite(p,e,n);},
  prepare:async(m,operations)=>{await verifyReleaseState("beforeHash");await record(deploymentJournalPath(m.id,"intent"),{schema:1,kind:"vault-update",meta:m,operations,release});},
  finish:async receipt=>{
   const final=await assertCompatibleVaultUpdate({base,read:host.read,runDate});
   if(final.status!=="NO_CHANGES")throw Error("Bundled configuration not fully verified; do not reload or repair");
   await verifyReleaseState("afterHash");
   await record(deploymentJournalPath(meta.id,"receipt"),receipt);
  }
 },meta,writes,"hold");
}


/** Candidate recovery verifier: use exact independently supplied release
 * payload, never whichever importer happens to be open. No recovery writer
 * is wired to browser UI. Caller is responsible for artifact provenance. */
export async function verifyPinnedVaultRelease(base:Record<string,string>,read:(path:string)=>Promise<string|null>,fingerprint:string,runDate:string){
 const files=Object.keys(base).sort().map(path=>({path,bundledHash:deploymentTextHash(base[path]!)!}));
 if(deploymentReleaseFingerprint(files)!==fingerprint&&deploymentReleaseFingerprint(files.filter(f=>!f.path.startsWith("0_Concepts/")))!==fingerprint)throw Error("Pinned release payload differs");
 const plan=await assertCompatibleVaultUpdate({base,read,runDate});
 if(plan.status!=="NO_CHANGES")throw Error("Complete pinned release not verified");
}
