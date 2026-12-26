import {validationDefinitionHistoryIssue,isDefinitionDraftFlow,validationPlanHistoryIssue} from "./validation_planning.ts";
/* The Workbench database (D-0170): flow tracking for this user, in `.mdse/workbench.db` (never committed).
 * Everything except `drafts` is rebuilt from the flow records in `_ops/Flows` (WKB-077); drafts are this computer's
 * unsaved edits between submits. Dates are derived from the recorded events: started = first submit, completed = the
 * flow's last `completed` event (decisions record of 2026-11-26). */
import { MdseDb } from "../../core/src/mdse_db.ts";
import type { SqlStatic } from "../../core/src/mdse_db.ts";
import type { DbSchema } from "../../core/src/mdse_db.ts";
import type { FlowRecord } from "./flows.ts";
import * as F from "./flows.ts";

export const WB_DB_PATH = ".mdse/workbench.db";
export const WB_DB_SCHEMA: DbSchema = {
  name: "mdse-workbench", version: 1,
  tables: [
    { name: "flows", columns: ["guid TEXT PRIMARY KEY", "flow_id TEXT", "flow TEXT", "name TEXT", "status TEXT", "pick TEXT", "pick_title TEXT", "author TEXT",
      "created TEXT", "started TEXT", "completed TEXT", "eco TEXT", "reason_type TEXT", "record_path TEXT", "sections_total INTEGER", "sections_submitted INTEGER", "schema_version INTEGER"] },
    { name: "sections", columns: ["guid TEXT", "key TEXT", "title TEXT", "state TEXT", "submitted_at TEXT", "submitted_by TEXT", "hash TEXT"], constraints: ["PRIMARY KEY (guid, key)"] },
    { name: "events", columns: ["guid TEXT", "seq INTEGER", "at TEXT", "by_user TEXT", "ev TEXT", "section TEXT"], constraints: ["PRIMARY KEY (guid, seq)"] },
    { name: "approvals", columns: ["guid TEXT", "seq INTEGER", "role TEXT", "who TEXT", "needed TEXT", "decision TEXT", "note TEXT"], constraints: ["PRIMARY KEY (guid, seq)"] },
    { name: "claims", columns: ["guid TEXT", "element TEXT", "why TEXT"], constraints: ["PRIMARY KEY (guid, element)"] },
    { name: "drafts", kept: true, columns: ["guid TEXT PRIMARY KEY", "flow_id TEXT", "flow TEXT", "pick_title TEXT", "saved_at TEXT", "author TEXT", "json TEXT"] },
  ],
  indexes: ["CREATE INDEX IF NOT EXISTS claims_element ON claims (element)", "CREATE INDEX IF NOT EXISTS approvals_who ON approvals (who)"],
};

export function openWorkbenchDb(SQL: SqlStatic, bytes?: Uint8Array | null): MdseDb { return new MdseDb(SQL, WB_DB_SCHEMA, bytes, true); }

/** Rebuild every derived table from the flow records in the working tree. Returns the number of flows indexed.
 * Skipped (nothing written, the file not marked for saving) when no record changed since this database's last rebuild. */
const BUILT = new WeakMap<MdseDb, number>();
export function rebuildFlowIndex(db: MdseDb, files: Map<string, string>, force = false): number {
  const recs = F.listFlows(files), v = F.flowListVersion();
  if (!force && BUILT.get(db) === v) return recs.length;
  db.tx(() => {
    db.clearDerived();
    for (const { path, rec } of recs) indexRecord(db, rec, path);
  });
  BUILT.set(db, v);   // ADP-009: only after the rebuild committed, so a failed rebuild is retried
  db.setMeta("rebuilt_at", new Date().toISOString());
  return recs.length;
}
function indexRecord(db: MdseDb, rec: FlowRecord, path: string): void {
  const def = F.flowDef(rec.flow); if (!def) return;
  const secs = F.flowSections(def).filter(F.submittable), states = secs.map((s) => F.sectionState(def, rec, s));   // each section hashed once
  const started = rec.events.find((e) => e.ev === "section_submitted")?.at ?? "";
  const completed = rec.status === "complete" ? ([...rec.events].reverse().find((e) => e.ev === "completed")?.at ?? "") : "";
  db.put("flows", { guid: rec.guid, flow_id: rec.flowId, flow: rec.flow, name: def.name, status: rec.status, pick: rec.pick, pick_title: rec.pickTitle, author: rec.author,
    created: rec.created, started, completed, eco: rec.vals["rs.econo"] ?? "", reason_type: rec.vals["rs.type"] ?? "", record_path: path,
    sections_total: secs.length, sections_submitted: states.filter((x) => x === "submitted").length, schema_version: rec.schema });
  secs.forEach((s, i) => {
    const sub = rec.sub[s.key];
    db.put("sections", { guid: rec.guid, key: s.key, title: s.title, state: states[i]!, submitted_at: sub?.at ?? null, submitted_by: sub?.by ?? null, hash: sub?.hash ?? null });
  });
  rec.events.forEach((e, i) => db.put("events", { guid: rec.guid, seq: i, at: e.at, by_user: e.by, ev: e.ev, section: e.section ?? null }));
  // Approver tables: Change (d: discipline, a: approver, n: needed) and Review and approve (fn, who, dec, note).
  let seq = 0;
  for (const r of rec.rows["appr"] ?? []) {
    const role = r["d"] ?? r["fn"] ?? "", who = (r["a"] ?? r["who"] ?? "").trim();
    if (!who) continue;
    db.put("approvals", { guid: rec.guid, seq: seq++, role, who, needed: r["n"] ?? "Yes", decision: r["dec"] ?? (rec.vals["rel.dec"] || rec.vals["a.final"] || "Pending"), note: r["note"] ?? "" });
  }
  // Claims: the element the flow works on, and the parents a Change says it includes (advisory, decisions record §3).
  if (rec.pick) db.put("claims", { guid: rec.guid, element: rec.pick, why: "works on" });
}

/* ---- drafts (kept: not in the vault) ---- */
export function saveDraft(db: MdseDb, rec: FlowRecord, now = new Date(), baseline?:string|null): void {
  db.put("drafts", { guid: rec.guid, flow_id: rec.flowId, flow: rec.flow, pick_title: rec.pickTitle, saved_at: now.toISOString(), author: rec.author, json: JSON.stringify(baseline===undefined?rec:{...rec,localDraftBaseline:baseline}) });
}
export function loadDraft(db: MdseDb, guid: string): { rec: FlowRecord; savedAt: string; baseline?:string|null } | null {
  const r = db.one<{ json: string; saved_at: string }>("SELECT json, saved_at FROM drafts WHERE guid = ?", [guid]);
  if (!r) return null;
  try { const {localDraftBaseline,...rec}=JSON.parse(r.json);return {rec:rec as FlowRecord,savedAt:r.saved_at,baseline:localDraftBaseline}; } catch { return null; }
}
export function removeDraft(db: MdseDb, guid: string): void { db.run("DELETE FROM drafts WHERE guid = ?", [guid]); }
/** Drafts of flows that have no record yet (never submitted). */
export function unsavedDrafts(db: MdseDb): Array<{ guid: string; label: string; savedAt: string }> {
  return db.all<{ guid: string; flow_id: string; flow: string; pick_title: string; saved_at: string }>(
    "SELECT d.guid, d.flow_id, d.flow, d.pick_title, d.saved_at FROM drafts d LEFT JOIN flows f ON f.guid = d.guid WHERE f.guid IS NULL ORDER BY d.saved_at DESC")
    .map((r) => ({ guid: r.guid, savedAt: r.saved_at, label: `${r.flow_id} · ${F.flowDef(r.flow)?.name ?? r.flow}${r.pick_title ? " · " + r.pick_title : ""} (draft, not submitted)` }));
}

/* Draft inventory and selective recovery. A local baseline is not an
 * engineering approval; never overwrite another draft or a newer flow. */
export interface FlowDraftRow {guid:string;flow_id:string;flow:string;pick_title:string;saved_at:string;author:string;json:string}
export interface FlowDraftSummary {guid:string;label:string;savedAt:string;state:"new"|"resume"|"review";detail:string;author:string;flowId:string;pick:string;raw:string}
function draftMap(v:unknown):v is Record<string,string>{return !!v&&typeof v==="object"&&!Array.isArray(v)&&Object.entries(v).every(([k,x])=>!["__proto__","constructor","prototype"].includes(k)&&typeof x==="string");}
export function inspectFlowDraft(row:FlowDraftRow,files:Map<string,string>,author:string):FlowDraftSummary{
 const r:FlowDraftSummary={guid:String(row.guid??""),label:String(row.flow_id??"")+" · "+(F.flowDef(row.flow)?.name??row.flow)+" · "+String(row.pick_title??""),savedAt:String(row.saved_at??""),state:"review",detail:"",author:String(row.author??""),flowId:String(row.flow_id??""),pick:"",raw:typeof row.json==="string"?row.json:""};
 try{
  const {localDraftBaseline:baseline,...rec}=JSON.parse(row.json),def=F.flowDef(rec.flow);
  if(!def||rec.schema!==1||rec.guid!==row.guid||rec.flowId!==row.flow_id||rec.flow!==row.flow||rec.author!==row.author||rec.pickTitle!==row.pick_title||!(/^\d{17}[a-z-]{13}$/.test(rec.guid))||!(/^[A-Z0-9]+-\d{4}-\d{4,}$/.test(rec.flowId))||!rec.flowId.startsWith(rec.flow+"-")||typeof rec.pick!=="string"||typeof rec.pickTitle!=="string"||!Number.isFinite(Date.parse(rec.created))||!Number.isFinite(Date.parse(row.saved_at))||!draftMap(rec.vals)||!draftMap(rec.base)||!rec.rows||typeof rec.rows!=="object"||Array.isArray(rec.rows)||Object.entries(rec.rows).some(([k,v])=>["__proto__","constructor","prototype"].includes(k)||!Array.isArray(v)||!v.every(draftMap))||!rec.sub||typeof rec.sub!=="object"||Array.isArray(rec.sub)||Object.values(rec.sub).some((x:any)=>!x||typeof x.at!=="string"||typeof x.by!=="string"||typeof x.hash!=="string")||!Array.isArray(rec.events)||!rec.events.length||rec.events.some((x:any)=>!x||!Number.isFinite(Date.parse(x.at))||typeof x.by!=="string"||!["created","section_submitted","reopened","completed"].includes(x.ev))||!["open","complete"].includes(rec.status))throw Error("Invalid draft identity or content");
  if(F.validationCaptureIssue(rec))throw Error("Malformed validation scope capture history");
  if(baseline!==undefined&&baseline!==null&&(typeof baseline!=="string"||!/^[a-f0-9]{64}$/.test(baseline)))throw Error("Invalid draft baseline");
  r.pick=rec.pick;
  if(!author||rec.author!==author)throw Error("Draft belongs to a different or unregistered author");
  if(rec.pick&&!files.has(rec.pick))throw Error("Original selected element is not in the current vault");
  const path=F.flowPath(rec.flowId),raw=files.get(path)??null,existing=raw===null?null:F.parseFlowNote(raw);
  const sameGuid=F.listFlows(files).filter(x=>x.rec.guid===rec.guid);
  if(raw===null){
   if(sameGuid.length||baseline!==null&&baseline!==undefined||rec.events.length!==1||rec.events[0]?.ev!=="created"||Object.keys(rec.sub).length||rec.status!=="open")throw Error("Shared flow missing or moved; do not recreate it automatically");
   r.state="new";r.detail="Private flow; never submitted.";return r;
  }
  if(!existing||existing.guid!==rec.guid||existing.flow!==rec.flow||sameGuid.length!==1||sameGuid[0]?.path!==path)throw Error("Shared flow identity or location differs");
  if(baseline===undefined||baseline===null||baseline!==F.flowDraftBaseline(raw))throw Error("Shared flow baseline differs or is not recorded; preserve draft for manual comparison");
  if(JSON.stringify(rec.events)!==JSON.stringify(existing.events)||JSON.stringify(rec.sub)!==JSON.stringify(existing.sub)||rec.status!==existing.status||rec.pick!==existing.pick||rec.created!==existing.created||rec.author!==existing.author||JSON.stringify(rec.base)!==JSON.stringify(existing.base)||JSON.stringify(rec.requestRef??null)!==JSON.stringify(existing.requestRef??null))throw Error("Draft changes submitted history or immutable flow identity");
  if((rec.flow==="TPL"||isDefinitionDraftFlow(rec.flow))&&F.validationHistoryChanged(existing,rec))throw Error("Retained validation scope history differs; preserve the draft for review.");
  if(rec.flow==="TPL"){const issue=validationPlanHistoryIssue(existing,rec);if(issue)throw Error(issue);}
  if(isDefinitionDraftFlow(rec.flow)){const issue=validationDefinitionHistoryIssue(existing,rec);if(issue)throw Error(issue);}
  if(rec.flow==="REV")throw Error("Submitted or historical Review record is immutable; retain local edits for review.");
  if(rec.flow==="CHG"&&(existing.changeProposal||existing.status==="complete"||existing.changeBasis&&JSON.stringify(existing.changeBasis)!==JSON.stringify(rec.changeBasis)))throw Error("Submitted or pinned Change history differs; preserve local edits for review");
  r.state="resume";r.detail="Local edits against the exact current submitted record.";return r;
 }catch(e){r.detail=e instanceof Error?e.message:String(e);return r;}
}
export function allFlowDrafts(db:MdseDb,files:Map<string,string>,author:string):FlowDraftSummary[]{
 return db.all<FlowDraftRow>("SELECT * FROM drafts ORDER BY saved_at DESC,guid").map(r=>inspectFlowDraft(r,files,author));
}
export function restoreFlowDraft(db:MdseDb,row:FlowDraftRow,files:Map<string,string>,author:string){
 const report=inspectFlowDraft(row,files,author);
 if(report.state==="review")throw Error(report.detail);
 db.tx(()=>{if(db.one("SELECT guid FROM drafts WHERE guid = ?",[row.guid]))throw Error("A local draft already exists; preserve both versions for manual comparison");db.put("drafts",{guid:row.guid,flow_id:row.flow_id,flow:row.flow,pick_title:row.pick_title,saved_at:row.saved_at,author:row.author,json:row.json});});
 return report;
}

/* ---- queries the folder of notes cannot answer quickly ---- */
export interface FlowRow { guid: string; flow_id: string; name: string; status: string; pick: string; pick_title: string; record_path: string; sections_submitted: number; sections_total: number; author: string }
export function openFlowsOn(db: MdseDb, element: string, exceptGuid = ""): FlowRow[] {
  return db.all<FlowRow>("SELECT f.* FROM flows f JOIN claims c ON c.guid = f.guid WHERE c.element = ? AND f.status <> 'complete' AND f.guid <> ? ORDER BY f.created DESC", [element, exceptGuid]);
}
export function awaitingApproval(db: MdseDb, who: string): FlowRow[] {
  return db.all<FlowRow>("SELECT DISTINCT f.* FROM flows f JOIN approvals a ON a.guid = f.guid WHERE lower(a.who) = lower(?) AND a.decision = 'Pending' AND a.needed <> 'No' ORDER BY f.created", [who]);
}
export function flowsInEco(db: MdseDb, eco: string): FlowRow[] { return db.all<FlowRow>("SELECT * FROM flows WHERE eco = ? ORDER BY created", [eco]); }
export function recentFlows(db: MdseDb, limit = 25): FlowRow[] { return db.all<FlowRow>("SELECT * FROM flows ORDER BY created DESC LIMIT ?", [limit]); }
/** Start and end of each flow, from its events (for later reporting; not shown per person by default). */
export function flowDates(db: MdseDb, guid: string): { started: string; completed: string } | null {
  return db.one<{ started: string; completed: string }>("SELECT started, completed FROM flows WHERE guid = ?", [guid]);
}
