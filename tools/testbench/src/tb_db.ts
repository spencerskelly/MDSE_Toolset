/* The Testbench database (D-0170): this computer's index of test runs, in `.mdse/testbench.db` (never committed).
 * Rebuilt from the report notes; only `drafts` (runs being worked on and not yet saved) is kept. Evidence files are
 * indexed here by path and hash, never stored. */
import { documentSafeRelative } from "../../core/src/document_identity.ts";
import { sha256Text } from "../../importer/src/sha256.ts";
import { MdseDb } from "../../core/src/mdse_db.ts";
import type { SqlStatic, DbSchema } from "../../core/src/mdse_db.ts";
import type { RunRecord } from "./tb_run.ts";
import * as R from "./tb_run.ts";

export const TB_DB_PATH = ".mdse/testbench.db";
export const TB_DB_SCHEMA: DbSchema = {
  name: "mdse-testbench", version: 1,
  tables: [
    { name: "runs", columns: ["guid TEXT PRIMARY KEY", "run_id TEXT", "case_path TEXT", "case_title TEXT", "case_id TEXT", "method TEXT", "status TEXT", "result TEXT",
      "unit_serial TEXT", "hw TEXT", "fw TEXT", "test_date TEXT", "tested_by TEXT", "report_path TEXT", "created TEXT", "submitted_at TEXT", "steps INTEGER",
      "steps_pass INTEGER", "steps_fail INTEGER", "attachments INTEGER"] },
    { name: "run_requirements", columns: ["guid TEXT", "req_path TEXT", "req_id TEXT"], constraints: ["PRIMARY KEY (guid, req_path)"] },
    { name: "steps", columns: ["guid TEXT", "n INTEGER", "action TEXT", "expected TEXT", "measured TEXT", "unit TEXT", "result TEXT"], constraints: ["PRIMARY KEY (guid, n)"] },
    { name: "attachments", columns: ["guid TEXT", "file TEXT", "step INTEGER", "kind TEXT", "caption TEXT", "sha256 TEXT", "bytes INTEGER", "source TEXT", "added TEXT"], constraints: ["PRIMARY KEY (guid, file)"] },
    { name: "equipment", columns: ["guid TEXT", "name TEXT", "id TEXT", "cal_due TEXT"] },
    { name: "drafts", kept: true, columns: ["guid TEXT PRIMARY KEY", "run_id TEXT", "case_title TEXT", "saved_at TEXT", "json TEXT"] },
  ],
  indexes: ["CREATE INDEX IF NOT EXISTS runs_case ON runs (case_path)", "CREATE INDEX IF NOT EXISTS runs_unit ON runs (unit_serial)", "CREATE INDEX IF NOT EXISTS att_sha ON attachments (sha256)"],
};
export function openTestbenchDb(SQL: SqlStatic, bytes?: Uint8Array | null): MdseDb { return new MdseDb(SQL, TB_DB_SCHEMA, bytes, true); }

/** Rebuild the derived tables from the reports. Skipped (nothing written) when no report changed since this
 * database's last rebuild. */
const BUILT = new WeakMap<MdseDb, number>();
export function indexRuns(db: MdseDb, files: Map<string, string>, force = false): number {
  const runs = R.listRuns(files), v = R.runListVersion();
  if (!force && BUILT.get(db) === v) return runs.length;
  db.tx(() => {
    db.clearDerived();
    for (const { path, run } of runs) indexRun(db, run, path);
  });
  BUILT.set(db, v);   // ADP-009: only after the rebuild committed, so a failed rebuild is retried
  return runs.length;
}
function indexRun(db: MdseDb, run: RunRecord, path: string): void {
  const c = R.stepCounts(run), sub = [...run.events].reverse().find((e) => e.ev === "submitted")?.at ?? "";
  db.put("runs", { guid: run.guid, run_id: run.runId, case_path: run.casePath, case_title: run.caseTitle, case_id: run.caseId, method: run.method, status: run.status, result: run.overall,
    unit_serial: run.unit.serial, hw: run.unit.hw, fw: run.unit.fw, test_date: run.date, tested_by: run.testedBy, report_path: path, created: run.created, submitted_at: sub,
    steps: run.steps.length, steps_pass: c.pass, steps_fail: c.fail, attachments: run.attachments.length });
  for (const q of run.requirements) db.put("run_requirements", { guid: run.guid, req_path: q.path, req_id: q.id });
  for (const s of run.steps) db.put("steps", { guid: run.guid, n: s.n, action: s.action, expected: s.expected, measured: s.measured, unit: s.unit, result: s.result });
  for (const a of run.attachments) db.put("attachments", { guid: run.guid, file: a.file, step: a.step, kind: a.kind, caption: a.caption, sha256: a.sha256, bytes: a.bytes, source: a.source, added: a.added });
  for (const e of run.equipment) db.put("equipment", { guid: run.guid, name: e.name, id: e.id, cal_due: e.calDue });
}

export function saveRunDraft(db: MdseDb, run: RunRecord, now = new Date(), baseline?:string|null): void {
  db.put("drafts", { guid: run.guid, run_id: run.runId, case_title: run.caseTitle, saved_at: now.toISOString(), json: JSON.stringify(baseline===undefined?run:{...run,localRunBaseline:baseline}) });
}
export function loadRunDraft(db: MdseDb, guid: string): { run: RunRecord; savedAt: string; baseline?:string|null } | null {
  const r = db.one<{ json: string; saved_at: string }>("SELECT json, saved_at FROM drafts WHERE guid = ?", [guid]);
  if (!r) return null; try { const {localRunBaseline,...run}=JSON.parse(r.json);return {run:run as RunRecord,savedAt:r.saved_at,baseline:localRunBaseline}; } catch { return null; }
}
export function removeRunDraft(db: MdseDb, guid: string): void { db.run("DELETE FROM drafts WHERE guid = ?", [guid]); }
export function draftRuns(db: MdseDb): Array<{ guid: string; run_id: string; case_title: string; saved_at: string; saved: number }> {
  return db.all("SELECT d.guid, d.run_id, d.case_title, d.saved_at, CASE WHEN r.guid IS NULL THEN 0 ELSE 1 END AS saved FROM drafts d LEFT JOIN runs r ON r.guid = d.guid ORDER BY d.saved_at DESC");
}

/* Local draft classification and selective restore. No report writes. */
export interface RunDraftRow {guid:string;run_id:string;case_title:string;saved_at:string;json:string}
export interface RunDraftReview {guid:string;runId:string;title:string;savedAt:string;state:"new"|"resume"|"review";detail:string;raw:string;progress:string;caseChanged:boolean;run:RunRecord|null;baseline:string|null}
export const runDraftBaseline=(raw:string|null):string|null=>raw===null?null:sha256Text(raw);
const tbDraftStrings=(o:unknown,keys:string[]):boolean=>!!o&&typeof o==="object"&&!Array.isArray(o)&&keys.every(k=>typeof (o as Record<string,unknown>)[k]==="string");
export function inspectRunDraft(row:RunDraftRow,files:Map<string,string>,author:string):RunDraftReview{
 const result:RunDraftReview={guid:String(row.guid??""),runId:String(row.run_id??""),title:String(row.case_title??""),savedAt:String(row.saved_at??""),state:"review",detail:"",raw:typeof row.json==="string"?row.json:"",progress:"",caseChanged:false,run:null,baseline:null};
 try{
  const {localRunBaseline:baseline,...r}=JSON.parse(row.json);
  const textKeys=["guid","runId","author","created","folder","casePath","caseTitle","caseId","method","plan","setup","date","testedBy","overall","deviations","issue","reviewedBy"];
  if(!tbDraftStrings(r,textKeys)||r.schema!==1||r.guid!==row.guid||r.runId!==row.run_id||r.caseTitle!==row.case_title||!/^\d{17}[a-z-]{13}$/.test(r.guid)||!/^TRP-\d{4}-\d{4,}$/.test(r.runId)||!documentSafeRelative(r.folder)||!documentSafeRelative(r.casePath)||!r.casePath.endsWith(".md")||!Number.isFinite(Date.parse(r.created))||!Number.isFinite(Date.parse(row.saved_at))||!tbDraftStrings(r.unit,["serial","hw","fw"])||!R.OVERALL.includes(r.overall)||r.status!=="in progress")throw Error("Invalid or terminal run draft");
  if(!Array.isArray(r.steps)||!r.steps.length||r.steps.length>10000||r.steps.some((s:any,i:number)=>!tbDraftStrings(s,["action","expected","measured","unit","result","note"])||s.n!==i+1||!R.STEP_RESULTS.includes(s.result)))throw Error("Invalid test step data");
  if(!Array.isArray(r.requirements)||r.requirements.some((q:any)=>!tbDraftStrings(q,["id","title","path"])||!documentSafeRelative(q.path))||!Array.isArray(r.equipment)||r.equipment.some((e:any)=>!tbDraftStrings(e,["name","id","calDue"])))throw Error("Invalid requirements or equipment");
  if(!Array.isArray(r.events)||!r.events.length||r.events.some((e:any)=>!tbDraftStrings(e,["at","by","ev"])||!Number.isFinite(Date.parse(e.at))||!["created","saved"].includes(e.ev)))throw Error("Invalid or submitted run history");
  const seen=new Set<string>();
  if(!Array.isArray(r.attachments)||r.attachments.some((a:any)=>{
   if(!tbDraftStrings(a,["file","name","kind","caption","sha256","added","by","source"])||!documentSafeRelative(a.file)||!a.file.startsWith(R.runDir(r)+"/")||a.file===R.runReportPath(r)||!/^[a-f0-9]{64}$/.test(a.sha256)||!Number.isSafeInteger(a.bytes)||a.bytes<=0||!Number.isInteger(a.step)||a.step<0||a.step>r.steps.length||!["image","csv","file"].includes(a.kind)||!["drop","inbox","phone","pick"].includes(a.source)||!Number.isFinite(Date.parse(a.added)))return true;
   const key=a.file.normalize("NFKC").toLowerCase();if(seen.has(key))return true;seen.add(key);
   return a.summary!=null&&(!Array.isArray(a.summary.columns)||typeof a.summary.rows!=="number");
  }))throw Error("Invalid or aliased evidence reference");
  if(baseline!==undefined&&baseline!==null&&(typeof baseline!=="string"||!/^[a-f0-9]{64}$/.test(baseline)))throw Error("Invalid report baseline");
  result.run=r as RunRecord;
  const c=R.stepCounts(r);result.progress=c.pass+" pass · "+c.fail+" fail · "+c.na+" N/A · "+c.open+" remaining";
  if(!author||r.author!==author)throw Error("Run belongs to another or unregistered author");
  const caseText=files.get(r.casePath);
  if(caseText===undefined)throw Error("Original test case is unavailable");
  if(r.caseSnapshot&&(!tbDraftStrings(r.caseSnapshot,["uid","revision","sha256"])||!/^[a-f0-9]{64}$/.test(r.caseSnapshot.sha256)||!r.caseSnapshot.context||typeof r.caseSnapshot.context!=="object"||Object.values(r.caseSnapshot.context).some(x=>typeof x!=="string")))throw Error("Invalid test case source snapshot");
  result.caseChanged=!r.caseSnapshot||sha256Text(caseText)!==r.caseSnapshot.sha256;
  const path=R.runReportPath(r),raw=files.get(path)??null,existing=raw===null?null:R.parseReport(raw);
  const matching=R.listRuns(files).filter(x=>x.run.guid===r.guid||x.run.runId===r.runId);
  if(raw===null){
   if(matching.length||baseline!==undefined&&baseline!==null||r.events.length!==1||r.events[0]?.ev!=="created")throw Error("Shared run is missing, moved or collides with another report");
   result.state="new";result.detail="Local run, not yet saved to vault.";
  }else{
   if(!existing||existing.guid!==r.guid||existing.status!=="in progress"||matching.length!==1||matching[0]?.path!==path)throw Error("Shared report is submitted, unreadable or has a conflicting identity");
   if(baseline===undefined||baseline===null||baseline!==runDraftBaseline(raw))throw Error("Shared report baseline changed or was not recorded");
   for(const k of ["author","created","folder","casePath","caseId","caseSnapshot","requirements","events"] as const)
    if(JSON.stringify(r[k])!==JSON.stringify(existing[k]))throw Error("Retained run identity or submitted history differs: "+k);
   result.state="resume";result.detail="Local run against the exact saved in-progress report.";
  }
  result.baseline=runDraftBaseline(raw);
  if(result.caseChanged)result.detail+=" Original case snapshot is missing or differs from the current case; retained steps are not refreshed.";
  return result;
 }catch(e){result.detail=e instanceof Error?e.message:String(e);return result;}
}
export function reviewRunDrafts(db:MdseDb,files:Map<string,string>,author:string):RunDraftReview[]{
 return db.all<RunDraftRow>("SELECT * FROM drafts ORDER BY saved_at DESC,guid").map(row=>inspectRunDraft(row,files,author));
}
export function restoreRunDraft(db:MdseDb,row:RunDraftRow,files:Map<string,string>,author:string){
 const review=inspectRunDraft(row,files,author);
 if(review.state==="review")throw Error(review.detail);
 db.tx(()=>{if(db.one("SELECT guid FROM drafts WHERE guid = ?",[row.guid]))throw Error("Current local run already exists; preserve both versions");db.put("drafts",{guid:row.guid,run_id:row.run_id,case_title:row.case_title,saved_at:row.saved_at,json:row.json});});
 return review;
}

/* ---- queries for the Plan view and for searching evidence ---- */
export interface CaseStats { case_path: string; runs: number; last_result: string; last_date: string; last_run: string; last_report: string }
export function caseStats(db: MdseDb): Map<string, CaseStats> {
  // one pass: the newest run of each case, with the case's run count (window functions, SQLite 3.25+)
  const rows = db.all<CaseStats>(`SELECT case_path, runs, result AS last_result, test_date AS last_date, run_id AS last_run, report_path AS last_report
    FROM (SELECT case_path, result, test_date, run_id, report_path, count(*) OVER (PARTITION BY case_path) AS runs,
                 row_number() OVER (PARTITION BY case_path ORDER BY created DESC) AS n FROM runs) WHERE n = 1`);
  return new Map(rows.map((r) => [r.case_path, r]));
}
export function runsOfUnit(db: MdseDb, serial: string): Array<{ run_id: string; case_title: string; result: string; test_date: string; report_path: string }> {
  return db.all("SELECT run_id, case_title, result, test_date, report_path FROM runs WHERE unit_serial = ? ORDER BY created DESC", [serial]);
}
export function findEvidence(db: MdseDb, text: string, kind = ""): Array<{ file: string; caption: string; kind: string; run_id: string; step: number; report_path: string }> {
  const q = `%${text}%`;
  return db.all(`SELECT a.file, a.caption, a.kind, r.run_id, a.step, r.report_path FROM attachments a JOIN runs r ON r.guid = a.guid
    WHERE (a.caption LIKE ? OR a.file LIKE ? OR r.case_title LIKE ? OR r.unit_serial LIKE ?) AND (? = '' OR a.kind = ?) ORDER BY r.created DESC LIMIT 200`, [q, q, q, q, kind, kind]);
}
