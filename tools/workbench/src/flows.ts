/* PLM flows (D-0169, WKB-076): guided, section-by-section forms an engineer follows to change, create, redline, review,
 * specify, release and verify. Plain logic, no DOM; flows_ui.ts draws it.
 *
 * - A flow works on the note selected in the Workbench when it starts (its pick). Fields marked `from` are filled from
 *   that note and keep their starting value, so a change shows what it was.
 * - Each section ends with Submitted. A section with an empty required field cannot be submitted. Changing a value in a
 *   submitted section makes it "edited since submitted" until it is submitted again.
 * - Submitting a section saves the whole flow, unsubmitted edits included, as one record note in `_ops/Flows/`. The
 *   note has no `type` or `uid`, so it is not a model note: the index skips it and no SysML is written. Its YAML header
 *   names the flow; its body is the evidence of work (submitted sections only); a fenced `mdse-flow` block holds the
 *   state the Workbench reads back to reopen the flow.
 * - Flow IDs are PREFIX-yymm-nnnn, numbered from the flow records in this working tree; the GUID is a 30-character
 *   time-and-author token in the model UID format, so it is unique across people and branches. */
import {captureValidationBasis,validationBasisHash,validationBasisIssue,validationDraftProblems,isValidationBasis,validationTargetMatches,validationDefinitionProblems,validationDefinitionSourceIssue,validationDefinitionHistoryIssue,validationDefinitionCatalog,isDefinitionDraftFlow,validationPlanHistoryIssue,validationPlanSourceIssue,validationCoverage,validationOccurrenceKey} from "./validation_planning.ts";
import {previewNativeAdditive,previewNativeProcedureRevision,readNativeDefinition,nativeProcedureReferences,nativeStepNumber,procedureNewMemberIssue} from "./native_definition.ts";
import type {NativeProcedure,NativeDefinition} from "./native_definition.ts";
import {procedureLineageStatus,highestProcedureMember,planProcedureWitness,witnessedProposal} from "./native_lineage.ts";
import type {ValidationBasis} from "./validation_planning.ts";
import {specifyBasisIssue,specifyProposalIssues,specifyRequirementIssues} from "./specify.ts";
import type {SpecBasis} from "./specify.ts";
import {changeBasisIssue,changeProposalIssues,changeProposalHash,CHG_REFS,CHG_IMPACT} from "./change_proposal.ts";
import type {ChangeBasis,ChangeProposal} from "./change_proposal.ts";
import {preliminaryPartReference} from "./numbering.ts";
import {Sha256} from "../../importer/src/sha256.ts";
import type { ModelIndex, Note } from "./index.ts";
import { incoming, outgoing, buildIndex } from "./index.ts";
import * as V from "./views.ts";
import { edUid, planSetReviewedRequirementText } from "./edit.ts";
import type { EditPlan } from "./edit.ts";
import { REASON_BLOCKS, FLOW_DEFS } from "./flow_defs.ts";
import {redlineTarget,redlineDraftAssociation,redlineWorkingCopies,redlineCompletedRef} from "./redlines.ts";
import type {RedlineDraftEvidence} from "./redlines.ts";
import type {ExtRef} from "./ext_files.ts";
import {extRefsOf,manufacturerPartsOf} from "./ext_files.ts";

export interface FlowField {
  id: string; label: string; kind?: "text" | "area" | "read" | "select" | "date"; v?: string; req?: boolean; ph?: string; opts?: string[];
  tag?: string; hint?: string; dyn?: string; y?: string; ylist?: boolean;
  /** note property (or @-derived value) that fills the field when the flow starts */
  from?: string;
  /** `table:column`: more options taken from the rows of a table in this flow */
  optsFrom?: string;
}
export interface FlowCol { k: string; label: string; edit?: boolean; opts?: string[] }
export type FlowRow = Record<string, string>;
export interface FlowBlock {
  t: "head" | "group" | "table" | "yaml" | "canvas" | "evidence" | "ext"; n?: number; title?: string; codes?: string; who?: string; intro?: string;
  label?: string; crit?: boolean; caption?: string; fields?: FlowField[]; id?: string; note?: string; cols?: FlowCol[]; rows?: FlowRow[];
  /** mech | fw | asm | copy: shown only when that applies */
  show?: string;
  /** computed table: whereUsed | children | requirements | issues | ecoFlows | verifications */
  src?: string;
  from?: string; include?: string; group?: string; item?: string; file?: string;
}
export interface FlowFile { f: string; a: string; fmt: string; loc: string }
export interface FlowDef {
  id: string; name: string; group: string; pick: string; copy: boolean; wasLabel: string; files: FlowFile[];
  subtypeId?: string; typeId?: string; blocks: FlowBlock[];
}
export interface FlowSection { key: string; title: string; head: FlowBlock; blocks: FlowBlock[] }
export interface FlowSubmit { at: string; by: string; hash: string }
export interface FlowEvent { at: string; by: string; ev: "created" | "section_submitted" | "reopened" | "completed"; section?: string }
export interface FlowRecord {
  schema: 1; flow: string; flowId: string; guid: string; author: string; created: string;
  /** vault path of the note the flow works on ("" when it started blank) */
  pick: string; pickTitle: string;
  vals: Record<string, string>; base: Record<string, string>; rows: Record<string, FlowRow[]>;
  sub: Record<string, FlowSubmit>; events: FlowEvent[]; status: "open" | "complete";
  reviewBasis?: ReviewBasis; // exact saved CHG bytes and target; not authority
  reviewRecommendation?: ReviewRecommendation; // immutable local advisory evidence
  changeBasis?: ChangeBasis; // exact working-tree proposal evidence
  changeProposal?: ChangeProposal; // submitted for review only; no approval
  validationBases?: ValidationBasis[]; // additive TPL working-tree snapshots; earlier captures retained
  validationCaptureInfo?: {at:string;by:string;hash:string}[];
  specBasis?: SpecBasis; // pinned proposal context, not authoritative model metadata
  requestRef?: {path:string;hash:string}; // immutable source request pointer; no engineering authority
  rdlTarget?: {uid:string;revision:string;pn:string}; // pinned when a valid note is selected, not requester assertions
  rdlRetargets?: {from:string;to:string;at:string;by:string;fromTarget?:{uid:string;revision:string;pn:string};toTarget:{uid:string;revision:string;pn:string}}[];
  rdlSource?: {root:string;file:string;rev:string;sha256:string;size:number;kind:string}; // selected source pinned before first copy attempt
  rdlAttempted?: true; // retain before first copy request; avoid retarget after uncertain binary side effect
  rdlDraft?: RedlineDraftEvidence; // verified draft artifact, not permission or disposition
  review?: Record<string, true>; // deferred required fields, not actual field values
}

export const FLOWS_DIR = "_ops/Flows";
export const FLOW_GROUPS = ["Change", "Define", "Verify"] as const;
export const flowDefs = (): FlowDef[] => FLOW_DEFS;
export const flowDef = (id: string): FlowDef | undefined => FLOW_DEFS.find((d) => d.id === id);

const FILES_BLOCKS = (def: FlowDef): FlowBlock[] => [
  { t: "head", title: "Files and evidence", codes: "Evidence of work", who: "The tool writes the flow record when you submit a section.",
    intro: `Submitted sections are saved as the evidence of work in ${FLOWS_DIR}. The files below are what this flow is for; in this version the tool writes only the flow record, and you make the other changes with the Edit lens or by hand.` },
  { t: "table", id: "files", title: "Files this flow creates or edits", note: "CAD files stay in PDM", src: "files",
    cols: [{ k: "f", label: "File" }, { k: "a", label: "Action" }, { k: "fmt", label: "Format" }, { k: "loc", label: "Location" }],
    rows: def.files.map((f) => ({ f: f.f, a: f.a, fmt: f.fmt, loc: f.loc })) },
];

/** The flow's sections in order: Driving reason, the flow's own sections, Files and evidence. Built once per definition. */
const SECTIONS_CACHE = new WeakMap<FlowDef, FlowSection[]>();
export function flowSections(def: FlowDef): FlowSection[] {
  const hit = SECTIONS_CACHE.get(def); if (hit) return hit;
  const all = [...REASON_BLOCKS, ...def.blocks, ...FILES_BLOCKS(def)];
  const out: FlowSection[] = [];
  for (const b of all) {
    if (b.t === "head") { out.push({ key: flSlug(b.title ?? "section", out.map((s) => s.key)), title: b.title ?? "", head: b, blocks: [] }); continue; }
    if (!out.length) throw new Error(`Flow ${def.id} has a block before its first heading.`);
    out[out.length - 1]!.blocks.push(b);
  }
  SECTIONS_CACHE.set(def, out);
  return out;
}
function flSlug(s: string, taken: string[]): string {
  const b = s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "section";
  let k = b, i = 2; while (taken.includes(k)) k = `${b}-${i++}`; return k;
}
export const allFields = (def: FlowDef): FlowField[] => flowSections(def).flatMap((s) => s.blocks.flatMap((b) => b.fields ?? []));

/* ---- values from the selected note ------------------------------------------------------------------------ */
const flCap = (s: string): string => (s ? s[0]!.toUpperCase() + s.slice(1) : s);
const flChildren = (ix: ModelIndex, p: string) => V.bom(ix, p, 1);
/** The value of a `from` key for a note. Keys starting with @ are derived; others are YAML properties. */
export function noteValue(ix: ModelIndex, n: Note, key: string): string {
  const m = n.meta as Record<string, unknown>, s = (k: string): string => String(m[k] ?? "").trim();
  switch (key) {
    case "@label": return [s("partNumber") || n.id, n.title].filter(Boolean).join(" ");
    case "@description": return s("description") || n.title;
    case "@partType": return flChildren(ix, n.path).length ? "Assembly" : "Part";
    case "@newObjectType": { const role=String(n.meta.objectType??""); const masters=n.meta.partNumber?[...ix.notes.values()].filter(x=>x.type==="Object"&&x.meta.partNumber===n.meta.partNumber&&!x.meta.revision):[]; const inherited=String(masters.length===1?masters[0]?.meta.objectType??"":""); return ["Part","Assembly","Product"].includes(role)?role:["Part","Assembly","Product"].includes(inherited)?inherited:flChildren(ix,n.path).length?"Assembly":"Part"; }
    case "@makeBuy": { const v = s("makeBuy").toLowerCase(); return v === "make" || v === "buy" ? flCap(v) : ""; }
    case "@life": { const lc = V.viewPartLifecycle(n); return lc === "obsolete" ? "Obsolete" : lc === "proposed" ? "In design" : "Released"; }
    default: return s(key);
  }
}

/** Read-only values computed for the flow. "—" when the vault does not hold it. */
export function dynValue(key: string, ix: ModelIndex | null, rec: FlowRecord, def: FlowDef): string {
  const n = ix && rec.pick ? ix.notes.get(rec.pick) ?? null : null;
  const m = (k: string): string => String((n?.meta as Record<string, unknown> | undefined)?.[k] ?? "").trim() || "—";
  const parents = (): string[] => (ix && n ? V.whereUsed(ix, n.path, 1).tree.children.map((c) => c.path).filter((p): p is string => !!p) : []);
  const reqs = (): Note[] => (ix && n ? linkedRequirements(ix, n.path) : []);
  switch (key) {
    case "subCount": { const secs = flowSections(def).filter((s) => submittable(s)); return `${secs.filter((s) => sectionState(def, rec, s) === "submitted").length} of ${secs.length}`; }
    case "flowId": return rec.flowId;
    case "ecoNo": return rec.vals["rs.econo"] || "Set in Driving reason";
    case "newPn": return "Not assigned by this form; use governed part creation / numbering";
    case "pn": return m("partNumber");
    case "rev": case "srcRev": case "dRev": return m("revision");
    case "model": return n ? `${n.type}${n.subtype ? "/" + n.subtype : ""} ${n.id}`.trim() : "—";
    case "cls": case "srcType": case "dType": return n ? `${n.type}${n.subtype ? "/" + n.subtype : ""}` : "—";
    case "name": case "title": case "dPart": return n?.title ?? "—";
    case "life": case "dStatus": case "rel": return n ? `${noteValue(ix!, n, "@life")} (note ${n.status || "no status"})` : "—";
    case "used": case "srcUsed": case "dUsed": { const p = parents(); return n ? (p.length ? `${p.length} parent${p.length === 1 ? "" : "s"}` : "Not used in an assembly") : "—"; }
    case "lines": { const set = new Set(parents().map((p) => String(ix!.notes.get(p)?.meta.businessLine ?? "")).filter(Boolean)); const own = m("businessLine"); if (own !== "—") set.add(own); return set.size ? [...set].join(", ") : "—"; }
    case "reqs": { const r = reqs(); const unver = r.filter((q) => !incoming(ix!, q.path).some((e) => e.kind === "verifies")).length; return n ? `${r.length} linked, ${unver} with no test` : "—"; }
    case "openEco": { if (!ix || !n) return "—"; const o = openEcosFor(ix, n.path); return o.length ? o.join(", ") : "None"; }
    case "owner": return m("owner");
    case "reason": return m("reason");
    case "opened": return m("ecrDate");
    case "parent": { const p = parents(); return p.length ? p.map((x) => ix!.notes.get(x)?.title ?? x).join(", ") : "—"; }
    case "alts": return m("manufacturer2") !== "—" ? `${m("manufacturer2")} ${m("mfgPn2")}`.trim() : "None on record";
    case "items": { if (!ix || !n) return "—"; const d = n.links.filter((l) => l.field === "drives").length; return d ? `${d} item${d === 1 ? "" : "s"}` : "—"; }
    case "hw": case "repo": case "req": case "setup": case "unit": case "plan": case "method": case "phase": case "flows": case "cases":
    case "dCopy": return rec.vals["m.link"] || "No working copy linked";
    case "found": {
      if(def.id!=="DOC"||!n||!ix)return m(key);
      const scope=[n,...outgoing(ix,n.path).filter(e=>e.kind==="drives"&&e.to).map(e=>ix.notes.get(e.to!)!).filter(Boolean)];
      const links=[...new Map(scope.flatMap(note=>extRefsOf(note.body).map(({ref})=>[JSON.stringify([ref.root,ref.file,ref.sha256]),ref] as const))).values()];
      return links.length?links.length+" recorded source link(s): "+links.slice(0,12).map(r=>r.root+":"+r.file+(r.rev?" ("+r.rev+")":"")).join("; ")+(links.length>12?"; additional links in element context":"")+" — recorded, not verified current/released":"No recorded source links in selected/explicitly linked scope; search mapped sources.";
    }
    case "need": return def.id==="DOC"?String((rec.rows.existing??[]).filter(r=>r.act==="Update"||r.act==="Retire").length)+" planned update/retirement row(s); not automatic impact assessment":m(key);
    case "gaps": case "designs": default: return m(key);
  }
}

export function linkedRequirements(ix: ModelIndex, path: string): Note[] {
  const out = new Set<string>();
  for (const e of outgoing(ix, path)) if ((e.kind === "satisfies" || e.kind === "derivedFrom" || e.kind === "refines") && e.to) out.add(e.to);
  return [...out].map((p) => ix.notes.get(p)).filter((x): x is Note => !!x && V.isRequirement(x));
}
/** Direct traced requirements, including explicit ECO drives targets. */
export function verificationRequirements(ix:ModelIndex,path:string):Note[]{
 const n=ix.notes.get(path);if(!n)return [];
 const scope=new Set([path]), found=new Map<string,Note>();
 if(n.type==="Info"&&n.subtype==="change")for(const l of n.links)if(l.field==="drives"){const p=ix.byName.get(l.target.toLowerCase());if(p)scope.add(p);}
 for(const p of scope){const q=ix.notes.get(p);if(q&&V.isRequirement(q))found.set(p,q);for(const q of linkedRequirements(ix,p))found.set(q.path,q);for(const e of outgoing(ix,p))if(e.kind==="verifies"&&e.to){const q=ix.notes.get(e.to);if(q&&V.isRequirement(q))found.set(q.path,q);}}
 return [...found.values()];
}
export function verificationContext(note:Note):Record<string,string>{
 const result:Record<string,string>={setup:"",initial:"",final:"",equipment:"",applicability:""};
 const keys:Record<string,string>={"test setup":"setup","initial state":"initial","final state":"final","equipment":"equipment","applicable configurations":"applicability"};
 let key="", fence=false;
 for(const line of note.body.split(/\r?\n/)){if(/^\s*(?:~~~|\x60{3})/.test(line)){fence=!fence;continue;}if(fence)continue;const h=/^#{1,6}\s+(.+?)\s*$/.exec(line);if(h){key=keys[h[1]!.toLowerCase()]??"";continue;}if(key)result[key]=(result[key]??"")+"\n"+line;}
 for(const k of Object.keys(result))result[k]=result[k]!.trim();return result;
}
export function verificationRows(ix:ModelIndex,path:string):FlowRow[]{
 const byCase=new Map<string,Note[]>();for(const q of verificationRequirements(ix,path))for(const e of incoming(ix,q.path))if(e.kind==="verifies"&&ix.notes.get(e.from)?.type==="Verification"){const list=byCase.get(e.from)??[];if(!list.some(n=>n.path===q.path))list.push(q);byCase.set(e.from,list);}
 return [...byCase].map(([p,qs])=>{const n=ix.notes.get(p)!,ctx=verificationContext(n);return {inc:"No",test:n.title,caseUid:n.uid,casePath:p,why:"Candidate for "+qs.map(q=>q.id).join(", "),vt:n.subtype,...ctx,review:[...(n.status==="Retired"?["Retired"]:[]),...(!n.uid?["Missing UID"]:[]),...Object.keys(ctx).filter(k=>!ctx[k]||/^review$/i.test(ctx[k]!)).map(k=>"Review "+k),"Confirm applicability"].join("; ")};});
}
function openEcosFor(ix: ModelIndex, path: string): string[] {
  return [...ix.notes.values()].filter((e) => e.type === "Info" && e.subtype === "change" && !e.meta.approvedOn)
    .filter((e) => e.links.some((l) => l.field === "drives" && ix.byName.get(l.target.toLowerCase()) === path)).map((e) => e.title);
}

/** Validate capture history before displaying, recovering or writing it. A local author is not authenticated approval. */
export function validationCaptureIssue(rec:FlowRecord):string{
 const bases=rec.validationBases,info=rec.validationCaptureInfo;
 if(bases===undefined&&info===undefined)return "";
 if(!(rec.flow==="TPL"||isDefinitionDraftFlow(rec.flow))||!Array.isArray(bases)||!bases.length||bases.some(b=>!isValidationBasis(b)||b.target!==rec.pick)||!Array.isArray(info)||info.length!==bases.length||
   info.some((x,i)=>!x||typeof x.at!=="string"||!Number.isFinite(Date.parse(x.at))||x.by!==rec.author||x.hash!==validationBasisHash(bases[i]!)))return "Missing or malformed scope snapshots; preserve for review.";
 return "";
}
export function validationHistoryChanged(prior:FlowRecord,next:FlowRecord):boolean{
 return (prior.validationBases??[]).some((b,i)=>JSON.stringify(b)!==JSON.stringify(next.validationBases?.[i]))||
   (prior.validationCaptureInfo??[]).some((b,i)=>JSON.stringify(b)!==JSON.stringify(next.validationCaptureInfo?.[i]));
}
/** Append exact source context; do not silently update explicit catalog references. */
export function captureDefinitionContext(rec:FlowRecord,files:ReadonlyMap<string,string>,now=new Date()):string{
 if(!isDefinitionDraftFlow(rec.flow)||rec.status!=="open")return "Definition draft is read-only.";
 const b=captureValidationBasis(files,rec.pick),prior=rec.validationBases?.at(-1);
 if(!b||b.pins.find(p=>p.path===rec.pick)?.status==="Retired")return "Select an exact non-retired model target.";
 if(prior&&!validationTargetMatches(prior,b))return "Target UID changed; start a new draft.";
 if(prior&&validationBasisHash(prior)===validationBasisHash(b))return "";
 (rec.validationBases??=[]).push(b);
 (rec.validationCaptureInfo??=[]).push({at:now.toISOString(),by:rec.author,hash:validationBasisHash(b)});
 return "";
}
/** Explicitly capture or rebase a draft. Never replace an existing row or guess a matching case.
 * Coverage is projected from the latest basis, not from editable labels or manually added table rows. */
export function captureTestPlanContext(rec:FlowRecord,files:ReadonlyMap<string,string>,now=new Date()):string{
 if(rec.flow!=="TPL"||rec.status==="complete"||rec.vals["is.status"]==="Issued"||rec.sub["issue-the-plan"])return "Historical plan retained read-only.";
 const basis=captureValidationBasis(files,rec.pick);if(!basis)return "Select a unique model target before capturing validation context.";
 const older=rec.validationBases?.at(-1);
 if(older&&!validationTargetMatches(older,basis))return "The selected path now has a different target UID. Retain this plan and start a new plan for the other element.";
 if(older&&validationBasisHash(older)===validationBasisHash(basis))return "";
 (rec.validationBases??=[]).push(basis);
 (rec.validationCaptureInfo??=[]).push({at:now.toISOString(),by:rec.author,hash:validationBasisHash(basis)});
 const pins=new Map(basis.pins.map(p=>[p.path,p]));
 for(const path of basis.requirements){
  const q=pins.get(path)!;
  if(!(rec.rows.reqs??=[]).some(r=>r.reqUid===q.uid&&r.reqPath===path&&r.reqHash===q.hash)){
   rec.rows.reqs.push({id:q.id,req:q.details.requirement||q.title,reqUid:q.uid,reqPath:path,reqHash:q.hash,ver:basis.links.some(l=>l.kind==="verifies"&&l.to===path)?"Linked case(s); not verified":"Missing linked case"});
  }
 }
 for(const path of basis.cases){
  const c=pins.get(path)!;
  if(!(rec.rows.cases??=[]).some(r=>r.caseUid===c.uid&&r.casePath===path&&r.caseHash===c.hash)){
   rec.rows.cases.push({inc:"No",test:c.title,caseUid:c.uid,casePath:path,caseHash:c.hash,caseRev:c.revision,why:"Explicit verification trace; confirm applicability",vt:({test:"Test",analysis:"Analysis",inspection:"Inspection",demonstration:"Demonstration"} as Record<string,string>)[c.subtype]??c.subtype,
    setup:c.details.setup??"",initial:c.details.initial??"",final:c.details.final??"",equipment:c.details.equipment??"",applicability:c.details.applicability??"",review:"Confirm applicability, exact revision and conditions"});
  }
 }
 return "";
}
/** Rows of a computed table when the flow starts. */
export function flowTableRows(src: string, ix: ModelIndex | null, n: Note | null, def: FlowDef, cols: FlowCol[], records: FlowRecord[]): FlowRow[] {
  const keys = cols.map((c) => c.k), row = (vals: string[]): FlowRow => Object.fromEntries(keys.map((k, i) => [k, vals[i] ?? ""]));
  const pn = (x: Note | undefined): string => String(x?.meta.partNumber ?? "") || x?.id || "";
  if (!ix || !n) return [];
  switch (src) {
    case "whereUsed": return V.whereUsed(ix, n.path, 1).tree.children.filter((c) => c.path).map((c) => { const p = ix.notes.get(c.path!); return row([pn(p), p?.title ?? c.path!, String(p?.meta.revision ?? ""), String(p?.meta.businessLine ?? ""), "Yes", "Yes"]); });
    case "children": return flChildren(ix, n.path).map((c, i) => { const p = ix.notes.get(c.path); return row([String((i + 1) * 10), pn(p), p?.title ?? c.title, String(p?.meta.revision ?? ""), String(c.qty), c.unit || "EA", "", noteValue(ix, p ?? n, "@makeBuy"), p ? noteValue(ix, p, "@life") : ""]); });
    case "requirements": if(def.id==="SPC")return verificationRequirements(ix,n.path).map(q=>({id:q.id,st:V.requirementText(q)||q.title,sub:q.subtype,vm:"",src:""})); return (def.id==="TPL"?verificationRequirements(ix,n.path):linkedRequirements(ix,n.path)).map((q) => { const ver = incoming(ix, q.path).some((e) => e.kind === "verifies") ? "Linked case; not verification evidence" : "No linked test"; return row([q.id, V.requirementText(q) || q.title, ver, q.subtype, ver]); });
    case "issues": return [...ix.notes.values()].filter((x) => x.type === "Issue" && x.status !== "Retired" && x.links.some((l) => ix.byName.get(l.target.toLowerCase()) === n.path)).map((x) => row([x.id, x.title, String(x.meta.severity ?? ""), String(x.meta.status ?? x.status)]));
    case "verifications": if(def.id==="TPL")return verificationRows(ix,n.path); return incoming(ix, n.path).filter((e) => e.kind === "verifies").map((e) => ix.notes.get(e.from)).filter((x): x is Note => !!x).map((x) => row(["Yes", x.title, "Verifies " + n.title, "", x.subtype]));
    case "ecoFlows": return records.filter((r) => r.vals["rs.econo"] && (r.vals["rs.econo"] === n.title || r.vals["rs.econo"] === n.id)).map((r) => row([flowDef(r.flow)?.name ?? r.flow, r.flowId, r.status, `${Object.keys(r.sub).length}`]));
    default: return [];
  }
}

/** NEW reuse inspection: current indexed concrete objects only. Never a uniqueness or release decision.
 * Retain all revisions, retired/proposed parts and exact ordering-code matches; no punctuation folding. */
export function newPartReuseCandidates(ix:ModelIndex|null,files:ReadonlyMap<string,string>,query:string,limit=25){
 const q=query.trim().toLowerCase(),hits:{note:Note;match:string;rank:number}[]=[];
 if(!ix||!q)return {total:0,hits:[]};
 const words=q.split(/\s+/);
 for(const n of ix.notes.values()){
  if(n.type!=="Object"||String(n.meta.abstract).toLowerCase()==="true"||!(n.meta.partNumber||n.subtype==="part"||n.def?.keyword==="part def"))continue;
  const pn=String(n.meta.partNumber??"").trim().toLowerCase();
  const pairs=manufacturerPartsOf(files.get(n.path)??"");
  const exact=pairs.filter(p=>p.mpn.trim().toLowerCase()===q);
  const preliminary=preliminaryPartReference(n.uid).toLowerCase();
  const name=[n.title,n.name,n.id,n.meta.description,n.meta.aliases].filter(Boolean).join(" ").toLowerCase();
  const source=pairs.map(p=>p.manufacturer+" "+p.mpn).join(" ").toLowerCase();
  if(pn===q)hits.push({note:n,rank:0,match:"Exact internal PN"});
  else if(preliminary&&preliminary===q)hits.push({note:n,rank:0,match:"Exact preliminary reference (UID alias)"});
  else if(exact.length)hits.push({note:n,rank:1,match:"Exact MPN: "+exact.map(p=>[p.manufacturer||"(manufacturer unknown)",p.mpn].join(" / ")).join("; ")});
  else if(words.every(w=>(pn+" "+name+" "+source).includes(w)))hits.push({note:n,rank:2,match:"Possible match (identity, description, alias or manufacturer)"});
 }
 hits.sort((a,b)=>a.rank-b.rank||a.note.path.localeCompare(b.note.path));
 return {total:hits.length,hits:hits.slice(0,limit)};
}

/* ---- identity --------------------------------------------------------------------------------------------- */
/** The person's name from their person note (Bootstrap writes `name` and `authorCode`); the code itself when there is none. */
export function authorName(files: Map<string, string>, code: string): string {
  if (!code) return "";
  const re = new RegExp(`^authorCode:\\s*${code.replace(/[^\w-]/g, "")}\\s*$`, "m");
  for (const t of files.values()) {
    if (!t.startsWith("---") || !re.test(t.slice(0, 600))) continue;
    const m = /^name:\s*(.+)$/m.exec(t.slice(0, 600)); if (!m) continue;
    const v = m[1]!.trim(); try { return v.startsWith('"') ? String(JSON.parse(v)) : v; } catch { return v; }
  }
  return code;
}
const flP2 = (x: number): string => String(x).padStart(2, "0");
/** Next PREFIX-yymm-nnnn after the highest one in these records. */
export function nextFlowId(prefix: string, now: Date, records: Array<{ flowId: string }>): string {
  const stem = `${prefix}-${flP2(now.getFullYear() % 100)}${flP2(now.getMonth() + 1)}-`;
  const max = records.map((r) => r.flowId).filter((id) => id.startsWith(stem)).map((id) => Number(id.slice(stem.length)) || 0).reduce((a, b) => Math.max(a, b), 0);
  return stem + String(max + 1).padStart(4, "0");
}
export const flowPath = (flowId: string): string => `${FLOWS_DIR}/${flowId}.md`;
export const flowDraftBaseline=(text:string|null):string|null=>text===null?null:new Sha256().update(new TextEncoder().encode(text)).hex();

/** Start a flow on the selected note. `author` is the 13-character author code; a blank code is refused by the caller. */
export function startFlow(def: FlowDef, ix: ModelIndex | null, pick: string, author: string, now: Date, records: FlowRecord[]): FlowRecord {
  const selected = ix && pick ? ix.notes.get(pick) ?? null : null;
  // An unrelated or abstract note is not a source part. Do not seed fields or BOM from it.
  const n = def.id==="NEW"&&selected&&(selected.type!=="Object"||String(selected.meta.abstract).toLowerCase()==="true"||!(selected.meta.partNumber||selected.subtype==="part"||selected.def?.keyword==="part def"))?null:selected;
  const vals: Record<string, string> = {}, base: Record<string, string> = {}, rows: Record<string, FlowRow[]> = {};
  for (const s of flowSections(def)) for (const b of s.blocks) {
    for (const f of b.fields ?? []) {
      if (f.kind === "read") continue;
      let v = f.v ?? "";
      if (f.from && n && ix) { const nv = noteValue(ix, n, f.from); if (nv && (f.kind !== "select" || (f.opts ?? []).includes(nv))) { v = nv; base[f.id] = nv; } }
      vals[f.id] = v;
    }
    if (b.t === "table" && b.id && b.id !== "files") rows[b.id] = b.src ? flowTableRows(b.src, ix, n, def, b.cols ?? [], records) : (b.rows ?? []).map((r) => ({ ...r }));
  }
  if(def.id==="RDL"||def.id==="DOC"||def.id==="TPL"||isDefinitionDraftFlow(def.id))vals["rs.eco"]="Standalone (no ECO)";
  if (def.copy) vals["start.mode"] = n ? "Existing part or assembly" : "Blank part";
  const at = now.toISOString(), guid = edUid(author, now, new Set(records.map((r) => r.guid)));
  return { schema: 1, flow: def.id, flowId: nextFlowId(def.id, now, records), guid, author, created: at, pick: n?.path ?? "", pickTitle: n?.title ?? "",
    vals, base, rows, sub: {}, events: [{ at, by: author, ev: "created" }], status: "open" };
}

/* ---- what is shown ------------------------------------------------------------------------------------------- */
const FW_SUBTYPES = ["electrical", "circuit", "firmware", "software"];
/** Whether a block with a `show` condition applies to this flow's current values. */
export function flowShown(def: FlowDef, rec: FlowRecord, b: FlowBlock): boolean {
  if (!b.show) return true;
  const sub = (def.subtypeId ? rec.vals[def.subtypeId] : "") ?? "", type = (def.typeId ? rec.vals[def.typeId] : "") ?? "";
  if (b.show === "mech") return sub === "mechanical";
  if (b.show === "fw") return FW_SUBTYPES.includes(sub);
  if (b.show === "asm") return type === "Assembly" || (def.id==="NEW"&&type==="Product");
  if(b.show==="fme.rated")return ["AIAG-VDA DFMEA","AIAG-VDA PFMEA"].includes(rec.vals["fme.ratingMode"]??"");
  if(b.show.startsWith("vcs."))return rec.vals["vcs.kind"]===({"vcs.case":"Verification case","vcs.procedure":"Procedure","vcs.setup":"Setup"} as Record<string,string>)[b.show];
  if (b.show === "copy") return !!rec.pick && rec.vals["start.mode"] === "Existing part or assembly";
  return true;
}
const RDL_DRAFT_SECTIONS=["driving-reason","identify-the-drawing","make-the-markup-copy","describe-the-deviations"];
export const submittable = (s: FlowSection): boolean => s.key !== "files-and-evidence";
export function fieldOptions(f: FlowField, rec: FlowRecord): string[] {
  const base = [...(f.opts ?? [])];
  if (f.optsFrom) { const [t, c] = f.optsFrom.split(":"); for (const r of rec.rows[t!] ?? []) { const v = (r[c!] ?? "").trim(); if (v && !base.includes(v)) base.splice(Math.max(1, base.length - 1), 0, v); } }
  const cur = rec.vals[f.id] ?? ""; if (cur && !base.includes(cur)) base.push(cur);
  return base;
}

/* ---- submit ----------------------------------------------------------------------------------------------- */
/** The values a section's Submitted box vouches for: its visible editable fields and table rows. */
export function sectionContent(def: FlowDef, rec: FlowRecord, s: FlowSection): Record<string, unknown> {
  const o: Record<string, unknown> = {};
  for (const b of s.blocks) {
    if (!flowShown(def, rec, b)) continue;
    for (const f of b.fields ?? []) if (f.kind !== "read") {o[f.id] = rec.vals[f.id] ?? ""; if(flowNeedsReview(rec,f))o["review:"+f.id]=true;}
    if (b.t === "table" && b.id && b.id !== "files") o["table:" + b.id] = rec.rows[b.id] ?? [];
  }
  if(def.id==="TPL"&&["what-is-changing","choose-the-test-cases","set-up-the-canvas"].includes(s.key)&&rec.validationBases?.length)o["validationBasis"]=validationBasisHash(rec.validationBases.at(-1)!);
  if(def.id==="TPL"&&s.key==="set-up-the-canvas"&&rec.validationBases?.length)o["caseSequence"]=rec.rows.cases??[];
  if(isDefinitionDraftFlow(def.id)&&s.key!=="driving-reason"){
    o["definitionBasis"]=rec.validationBases?.length?validationBasisHash(rec.validationBases.at(-1)!):null;
    o["definitionType"]=rec.vals["vcs.kind"]??"";
    o["definitionReferences"]=rec.rows.vcsRefs??[];
    // Optional new evidence keys do not invalidate pre-0.20.170 records.
    if(rec.vals["fme.subjectUid"])o["failureSubject"]=rec.vals["fme.subjectUid"];
    if(rec.vals["vcs.nativeProcedureSeed"])o["procedureSeed"]=rec.vals["vcs.nativeProcedureSeed"];
    if(rec.vals["vcs.nativeLineageHead"])o["procedureLineage"]=[rec.vals["vcs.nativeLineageHead"],rec.vals["vcs.nativeLineageMember"]??""];
    if(s.key==="define-reusable-content")o["scope"]=sectionContent(def,rec,flowSections(def).find(x=>x.key==="define-scope")!);
    if(s.key==="record-review-handoff"){o["reason"]=sectionContent(def,rec,flowSections(def).find(x=>x.key==="driving-reason")!);o["scope"]=sectionContent(def,rec,flowSections(def).find(x=>x.key==="define-scope")!);o["content"]=sectionContent(def,rec,flowSections(def).find(x=>x.key==="define-reusable-content")!);}
  }
  if(def.id==="SPC"&&s.key==="propose-specifications")o["specBasis"]=rec.specBasis??null;
  return o;
}
/** FNV-1a over a stable JSON form; enough to tell an edited section from a submitted one. */
export function flowHash(o: unknown): string {
  const s = flStable(o); let x = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 0x01000193) >>> 0; }
  return x.toString(16).padStart(8, "0");
}
function flStable(o: unknown): string {
  if (Array.isArray(o)) return "[" + o.map(flStable).join(",") + "]";
  if (o && typeof o === "object") return "{" + Object.keys(o).sort().map((k) => JSON.stringify(k) + ":" + flStable((o as Record<string, unknown>)[k])).join(",") + "}";
  return JSON.stringify(o ?? null);
}
export function sectionState(def: FlowDef, rec: FlowRecord, s: FlowSection): "submitted" | "stale" | "open" {
  const sub = rec.sub[s.key]; if (!sub) return "open";
  return sub.hash === flowHash(sectionContent(def, rec, s)) ? "submitted" : "stale";
}
/** A review marker is valid only for a required, unanswered, editable field. */
export function flowNeedsReview(rec:FlowRecord,f:FlowField):boolean {
 return !!f.req&&f.kind!=="read"&&!(rec.vals[f.id]??"").trim()&&rec.review?.[f.id]===true;
}
export function flowReviewFields(def:FlowDef,rec:FlowRecord,s?:FlowSection):FlowField[]{
 return (s?[s]:flowSections(def)).flatMap(sec=>sec.blocks.filter(b=>flowShown(def,rec,b)).flatMap(b=>(b.fields??[]).filter(f=>flowNeedsReview(rec,f))));
}
export function setFlowReview(rec:FlowRecord,f:FlowField,enabled:boolean):boolean{
 if(enabled&&(!f.req||f.kind==="read"||(rec.vals[f.id]??"").trim()))return false;
 if(enabled){(rec.review??={})[f.id]=true;rec.status="open";}
 else if(rec.review)delete rec.review[f.id];
 return true;
}
/** Labels of required visible fields that are empty and not explicitly deferred. */
export function missingRequired(def: FlowDef, rec: FlowRecord, s: FlowSection): string[] {
  const out: string[] = [];
  for (const b of s.blocks) { if (!flowShown(def, rec, b)) continue; for (const f of b.fields ?? []) if (f.req && !(def.id==="RDL"&&["rs.type","r.reason"].includes(f.id)) && f.kind !== "read" && !(rec.vals[f.id] ?? "").trim() && !flowNeedsReview(rec,f)) out.push(f.label); }
  return out;
}
/** A real calendar date written as YYYY-MM-DD. */
export function isFlowDate(v: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v); if (!m || Number(m[1]) < 1900) return false;
  const d = new Date(v + "T00:00:00Z"); return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}
/** Dates that record something already done, so they cannot lie ahead. */
export const PAST_DATES = ["u.date", "c.date", "s.date", "x.date"];
/** What is wrong in one section, by field id: required fields left empty and values that cannot be right. Free wording
 * is not judged. Checked when the section is submitted, so earlier submitted records are not reopened. */
export function fieldProblems(def: FlowDef, rec: FlowRecord, s: FlowSection, now: Date): Map<string, string> {
  const out = new Map<string, string>(), val = (id: string): string => (rec.vals[id] ?? "").trim();
  const last = new Date(now.getTime() + 86400000).toISOString().slice(0, 10);             // one day of slack for time zones
  for (const b of s.blocks) { if (!flowShown(def, rec, b)) continue; for (const f of b.fields ?? []) {
    if (f.kind === "read") continue;
    const v = val(f.id);
    if (!v) { if (f.req && !(def.id === "RDL" && ["rs.type", "r.reason"].includes(f.id)) && !flowNeedsReview(rec, f)) out.set(f.id, "Required"); continue; }
    if (f.kind === "date" && !isFlowDate(v)) out.set(f.id, "Enter a real date as YYYY-MM-DD");
    else if (f.kind === "date" && PAST_DATES.includes(f.id) && v > last) out.set(f.id, "This date is in the future");
    if (f.id === "rs.eco" && v === "Add to an existing ECO" && !val("rs.econo")) out.set("rs.econo", "Enter the ECO number, or change Part of ECO");
    if (f.id === "pl.end" && isFlowDate(v) && isFlowDate(val("pl.start")) && v < val("pl.start")) out.set(f.id, "Planned end is before planned start");
  } }
  return out;
}
/** Submit one section. Returns the new record, or the reason it cannot be submitted. */
export function submitSection(def: FlowDef, rec: FlowRecord, key: string, by: string, now: Date): { rec: FlowRecord } | { error: string } {
  if(def.id!==rec.flow)return {error:"Flow definition does not match record."};
  const secs = flowSections(def), s = secs.find((x) => x.key === key);
  if (!s || !submittable(s)) return { error: "That section cannot be submitted." };
  if(def.id==="RDL"){
    if(rec.status==="complete")return {error:"Historical completed redline is read-only; review evidence without rewriting it."};
    if(!RDL_DRAFT_SECTIONS.includes(key))return {error:"Controlled issue/disposition is not qualified; retain follow-up inputs without claiming approval, delivery or closure."};
    if(["make-the-markup-copy","describe-the-deviations"].includes(key)&&!rec.rdlDraft)return {error:"Verify exported markup before recording draft evidence."};
  }
  if(isDefinitionDraftFlow(def.id)){
    if(rec.status!=="open"||by!==rec.author||!rec.validationBases?.length)return {error:"Exact draft target and original local author required."};
    const issues=[...validationDefinitionProblems(rec,key),...flowReviewFields(def,rec,s).map(f=>"Resolve "+f.label)];
    if(issues.length)return {error:issues.join(" ")};
    if(key==="record-review-handoff"&&secs.filter(x=>["driving-reason","define-scope","define-reusable-content"].includes(x.key)).some(x=>sectionState(def,rec,x)!=="submitted"))return {error:"Check driving reason, scope and reusable content before recording the handoff."};
  }
  if(def.id==="TPL"){
    if(rec.status==="complete"||rec.vals["is.status"]==="Issued")return {error:"Historical Test Plan retained read-only."};
    if(key==="issue-the-plan")return {error:"Plan issue and execution authorization remain held; record draft planning only."};
    if(!rec.validationBases?.length)return {error:"Capture exact validation context first."};
    if(key==="set-up-the-canvas"){
      const issues=validationDraftProblems(rec.validationBases.at(-1)!,rec.rows.cases??[],rec.rows.validationGapSteps??[],rec.rows.validationChecks??[]);
      if(issues.length)return {error:issues.join(" ")};
    }
  }
  if(def.id==="REV")return {error:"Review uses the pinned recommendation action; legacy approval fields are historical only."};
  if(def.id==="CHG"){
    if(rec.status==="complete"||rec.changeProposal)return {error:"Historical or submitted Change record is read-only; start a fresh review."};
    if(key==="release-and-close-the-loop")return {error:"Review and approve owns authorization; release and publication are separate. Historical fields retained, submission disabled."};
  }
  if(def.id==="SPC"){
    if(!rec.specBasis)return {error:"Capture the exact specification target before submitting."};
    if(key==="propose-specifications"){const issues=specifyProposalIssues(rec);if(issues.length)return {error:issues.join(" ")};}
    if(key==="write-the-requirements"){const issues=specifyRequirementIssues(rec);if(issues.length)return {error:issues.join(" ")};}
  }
  const miss = missingRequired(def, rec, s);
  if (miss.length) return { error: `Fill in ${miss.join(", ")} first.` };
  const wrong = fieldProblems(def, rec, s, now);
  if (wrong.size) return { error: [...wrong].map(([id, m]) => `${allFields(def).find((f) => f.id === id)?.label ?? id}: ${m}.`).join(" ") };
  const at = now.toISOString(), wasSubmitted = !!rec.sub[key];
  const next: FlowRecord = { ...rec, sub: { ...rec.sub, [key]: { at, by, hash: flowHash(sectionContent(def, rec, s)) } }, events: [...rec.events, { at, by, ev: wasSubmitted ? "reopened" : "section_submitted", section: key }] };
  if (wasSubmitted) next.events.push({ at, by, ev: "section_submitted", section: key });
  const done = def.id!=="RDL" && def.id!=="CHG" && def.id!=="TPL" && !isDefinitionDraftFlow(def.id) && secs.filter(submittable).every((x) => sectionState(def, next, x) === "submitted") && !flowReviewFields(def,next).length && (def.id!=="SPC"||(!specifyProposalIssues(next).length&&!specifyRequirementIssues(next).length));
  if (done && next.status !== "complete") { next.status = "complete"; next.events.push({ at, by, ev: "completed" }); }
  else if (!done) next.status = "open";
  return { rec: next };
}

/** Validate explicitly selected Change evidence against actual flow type and exact target. */
export function changeFlowIssue(rec:FlowRecord,files:Map<string,string>):string{
 if(rec.flow!=="CHG")return "";
 if(rec.status==="complete")return "Historical completed Change record retained; no controlled approval inferred.";
 if(!rec.changeBasis&&!rec.changeProposal)return ""; // legacy draft planning may be retained, not submitted as proposal
 const issue=changeBasisIssue(rec,files);if(issue)return issue;
 for(const r of rec.rows[CHG_REFS]??[]){
  const flowKind:Record<string,string>={"Specify":"SPC","Redline":"RDL","Requirements":"RQD","FMEA":"FME","Verification definition":"VCS"};
  if(!flowKind[r.kind??""])continue;
  const raw=files.get(r.path??""),source=raw?parseFlowNote(raw):null,b=rec.changeBasis!;
  if(!source||r.path!==flowPath(source.flowId)||source.pick!==b.path||source.flow!==flowKind[r.kind??""])return "Selected source does not match its declared flow or exact target.";
  if(r.decision==="Do not incorporate")continue;
  if(isDefinitionDraftFlow(source.flow)){
   const t=source.validationBases?.at(-1)?.pins.find(p=>p.path===source.pick),d=flowDef(source.flow)!;
   if(raw!==renderFlowNote(d,source)||!t||t.uid!==b.uid||t.pn!==b.pn||t.revision!==b.revision||definitionFlowIssue(source,files)||!flowSections(d).filter(submittable).every(s=>sectionState(d,source,s)==="submitted"))return "Reusable definition proposal is not current, checked and pinned to this exact target.";
   if(source.vals["vcs.intent"]!=="Review existing definition"&&["Document only","No change"].includes(rec.vals["chg.route"]??""))return "Proposed native definition work requires explicit definition-change route or exclusion.";
  }
  if(source.flow==="SPC"&&(!source.specBasis||source.specBasis.uid!==b.uid||source.specBasis.pn!==b.pn||source.specBasis.revision!==b.revision||specifyBasisIssue(source,files)||specifyProposalIssues(source).length||specifyRequirementIssues(source).length||!flowSections(flowDef("SPC")!).filter(submittable).every(s=>sectionState(flowDef("SPC")!,source,s)==="submitted")||source.status!=="complete"))return "Specify proposal is not current, complete and pinned to this target; retain as excluded evidence or review separately.";
  if(source.flow==="SPC"&&source.vals["sp.route"]==="NEW — distinct permanent PN"&&rec.vals["chg.route"]!=="NEW — distinct PN")return "Incorporated Specify route requires NEW; resolve route mismatch before review.";
  if(source.flow==="SPC"&&source.vals["sp.route"]!=="No definition change"&&["Document only","No change"].includes(rec.vals["chg.route"]??""))return "A proposed definition change cannot be incorporated as document-only or no change; disposition source explicitly.";
  if(source.flow==="RDL"&&(!source.rdlTarget||source.rdlTarget.uid!==b.uid||source.rdlTarget.pn!==b.pn||source.rdlTarget.revision!==b.revision||!source.rdlDraft||redlinePreparedIssue(source,files)))return "Redline is not verified draft evidence for this exact target; retain separately.";
 }
 if(rec.changeProposal){
  const problems=changeProposalIssues(rec);if(problems.length)return problems.join(" ");
  if(rec.changeProposal.by!==rec.author||!Number.isFinite(Date.parse(rec.changeProposal.at))||rec.changeProposal.hash!==changeProposalHash(rec))return "Submitted Change proposal evidence hash or author differs.";
 }
 return "";
}
export function prepareChangeProposal(rec:FlowRecord,by:string,now:Date,files:Map<string,string>):{rec:FlowRecord}|{error:string}{
 if(rec.flow!=="CHG"||rec.status!=="open"||rec.changeProposal||rec.author!==by)return {error:"Only the task author can submit a new open Change proposal."};
 const issues=changeProposalIssues(rec);if(issues.length)return {error:issues.join(" ")};
 const next={...rec,changeProposal:{at:now.toISOString(),by,hash:changeProposalHash(rec)}};
 const issue=changeFlowIssue(next,files);return issue?{error:issue}:{rec:next};
}

/** Proposal review is local advice, never authenticated implementation or release authority. */
export const REV_DECISIONS=["Recommend authorization","Return for changes","Reject proposal","Hold"];
export const REV_READ=["Yes","Partly","No"];
export interface ReviewBasis {path:string;guid:string;flowId:string;recordHash:string;proposalHash:string;author:string;target:string;uid:string;pn:string;revision:string;route:string;owner:string}
export interface ReviewRecommendation {at:string;by:string;hash:string}
export function reviewSource(files:Map<string,string>,path:string):{rec:FlowRecord;basis:ReviewBasis}|{error:string}{
 try{
  const raw=files.get(path),r=raw?parseFlowNote(raw):null;
  if(!raw||!r||r.flow!=="CHG"||r.status!=="open"||!r.changeProposal||!r.changeBasis||!/^CHG-\d{4}-\d{4,8}$/.test(r.flowId)||!/^\d{17}[a-z-]{13}$/.test(r.guid)||!(/^[a-z-]{13}$/.test(r.author))||!r.guid.endsWith(r.author)||!Number.isFinite(Date.parse(r.created))||path!==flowPath(r.flowId))return {error:"Select an exact saved pinned Change proposal."};
  if(listFlows(files).filter(x=>x.rec.guid===r.guid||x.rec.flowId===r.flowId).length!==1)return {error:"Ambiguous Change record identity."};
  if(renderFlowNote(flowDef("CHG")!,r)!==raw)return {error:"Change record bytes differ from canonical saved evidence."};
  if(r.requestRef&&(!/^_ops\/Requests\/\d{17}[a-z-]{13}\.md$/.test(r.requestRef.path)||flowDraftBaseline(files.get(r.requestRef.path)??null)!==r.requestRef.hash))return {error:"Original Change request is missing or changed."};
  const issue=changeFlowIssue(r,files);if(issue)return {error:issue};
  const b=r.changeBasis;
  return {rec:r,basis:{path,guid:r.guid,flowId:r.flowId,recordHash:flowDraftBaseline(raw)!,proposalHash:r.changeProposal.hash,author:r.author,target:b.path,uid:b.uid,pn:b.pn,revision:b.revision,route:r.vals["chg.route"]!,owner:r.vals["chg.owner"]!}};
 }catch{return {error:"Unreadable or invalid Change proposal; preserve for review."};}
}
/** Only exact explicitly assigned author codes are local role matches. Unassigned critique cannot represent a required role. */
export function reviewRoles(source:FlowRecord,actor:string):string[]{
 if(!/^[a-z-]{13}$/.test(actor)||actor===source.author)return [];
 const roles=["Independent critique"];
 if(source.vals["chg.owner"]===actor)roles.push("Engineering owner");
 const rows=source.rows.appr??[];
 for(const r of rows)if(r.n==="Yes"&&r.a===actor&&r.d?.trim()&&rows.filter(x=>x.d===r.d).length===1)roles.push("Discipline: "+r.d);
 return [...new Set(roles)];
}
export function reviewRecordHash(rec:FlowRecord,at=rec.reviewRecommendation?.at??"",by=rec.reviewRecommendation?.by??""):string{
 const {reviewRecommendation,...rest}=rec;return flowDraftBaseline(JSON.stringify({record:rest,at,by}))!;
}
export function reviewFlowIssue(rec:FlowRecord,files:Map<string,string>):string{
 if(rec.flow!=="REV")return "";
 if(!rec.reviewBasis||!rec.reviewRecommendation)return "Only a pinned local recommendation may be saved; legacy Review records are read-only.";
 const b=rec.reviewBasis,source=reviewSource(files,b.path);
 if("error" in source)return source.error;
 if(JSON.stringify(source.basis)!==JSON.stringify(b)||rec.pick!==b.target||rec.pickTitle!==source.rec.pickTitle)return "Review proposal or exact target changed; retain draft for review.";
 if(rec.requestRef&&(!/^_ops\/Requests\/\d{17}[a-z-]{13}\.md$/.test(rec.requestRef.path)||flowDraftBaseline(files.get(rec.requestRef.path)??null)!==rec.requestRef.hash))return "Original Review request is missing or changed.";
 if(rec.status!=="open"||Object.keys(rec.sub).length||rec.vals["a.final"]!=="Pending"||rec.vals["a.cond"]||rec.vals["a.date"]||(rec.rows.appr??[]).some(r=>r.who||r.dec!=="Pending")||rec.events.length!==1||rec.events[0]?.ev!=="created"||rec.events[0]?.by!==rec.author||rec.author===b.author)return "Independent reviewer required; no legacy completion or self-review.";
 if(!/^REV-\d{4}-\d{4,8}$/.test(rec.flowId)||!/^\d{17}[a-z-]{13}$/.test(rec.guid)||!rec.guid.endsWith(rec.author)||rec.reviewRecommendation.by!==rec.author||!Number.isFinite(Date.parse(rec.created))||!Number.isFinite(Date.parse(rec.reviewRecommendation.at))||Date.parse(rec.reviewRecommendation.at)<Date.parse(rec.created)||rec.reviewRecommendation.hash!==reviewRecordHash(rec))return "Review record identity, reviewer or evidence hash differs.";
 if(!reviewRoles(source.rec,rec.author).includes(rec.vals["rev.role"]??""))return "Reviewer is not assigned to the selected local role.";
 if(!REV_DECISIONS.includes(rec.vals["rev.decision"]??"")||!REV_READ.includes(rec.vals["rev.read"]??"")||!rec.vals["rev.rationale"]?.trim())return "Select evidence coverage, decision and rationale.";
 if(rec.vals["rev.decision"]==="Recommend authorization"&&(rec.vals["rev.read"]!=="Yes"||rec.vals["rev.role"]==="Independent critique"))return "Positive recommendation requires full review and an explicitly assigned local role.";
 const competing=listFlows(files).filter(x=>x.rec.flow==="REV"&&x.rec.reviewBasis?.guid===b.guid&&x.rec.reviewBasis?.proposalHash===b.proposalHash&&x.rec.reviewRecommendation&&x.rec.guid!==rec.guid&&(x.rec.author===rec.author||x.rec.vals["rev.role"]===rec.vals["rev.role"]&&rec.vals["rev.role"]!=="Independent critique"));
 if(competing.length)return "A competing recommendation exists for this reviewer/role and proposal; preserve both and review a fresh proposal.";
 return "";
}
export function prepareReviewRecommendation(rec:FlowRecord,by:string,now:Date,files:Map<string,string>):{rec:FlowRecord}|{error:string}{
 if(rec.flow!=="REV"||rec.author!==by||rec.status!=="open"||rec.reviewRecommendation)return {error:"Only the independent local draft author can record a new recommendation."};
 const next={...rec,reviewRecommendation:{at:now.toISOString(),by,hash:reviewRecordHash(rec,now.toISOString(),by)}};
 const issue=reviewFlowIssue(next,files);return issue?{error:issue}:{rec:next};
}

export function redlineIdentity(rec:FlowRecord){return {flowId:rec.flowId,guid:rec.guid,author:rec.author,at:rec.created};}
export function redlineTargetIssue(rec:FlowRecord,files:Map<string,string>):string{
 if(rec.flow!=="RDL")return "";
 const raw=files.get(rec.pick);if(!raw)return "Select an available engineering note.";
 try{const t=redlineTarget(raw);if(rec.rdlTarget&&(rec.rdlTarget.uid!==t.uid||rec.rdlTarget.revision!==t.revision||rec.rdlTarget.pn!==t.pn))return "Pinned element identity or revision changed; preserve the redline for review.";
 return "";}catch(e){return String((e as Error).message);}
}
export function pinRedlineTarget(rec:FlowRecord,files:Map<string,string>):void{
 const raw=files.get(rec.pick);if(raw&&!rec.rdlTarget){try{rec.rdlTarget=redlineTarget(raw);}catch{/* unqualified context remains unpinned */}}
}
export function retargetRedline(rec:FlowRecord,files:Map<string,string>,ix:ModelIndex|null,path:string,by:string,now:Date):string{
 if(rec.flow!=="RDL"||rec.author!==by||rec.status!=="open"||rec.rdlAttempted||rec.vals["m.link"]||rec.rdlDraft||Object.keys(rec.sub).length||files.has(flowPath(rec.flowId)))return "Target is locked after work has started; retain the existing association for review.";
 if([...files.values()].some(raw=>raw.includes(rec.guid)&&(redlineWorkingCopies(raw).some(w=>w.guid===rec.guid)||!!redlineCompletedRef(raw,rec.guid))))return "Existing redline evidence must be reviewed before changing target.";
 const n=ix?.notes.get(path),raw=files.get(path);if(!n||!raw)return "Select an available engineering note.";
 try{const to=redlineTarget(raw);if(path===rec.pick)return "";(rec.rdlRetargets??=[]).push({from:rec.pick,to:path,at:now.toISOString(),by,...(rec.rdlTarget?{fromTarget:rec.rdlTarget}:{}),toTarget:to});rec.pick=path;rec.pickTitle=n.title;rec.rdlTarget=to;return "";}catch(e){return String((e as Error).message);}
}
function matchesPinnedSource(rec:FlowRecord,e:Omit<RedlineDraftEvidence,"verifiedAt"|"verifiedBy">):boolean{
 const p=rec.rdlSource;return !p||(p.root===e.sourceRoot&&p.file===e.sourceFile&&p.rev===e.sourceRevision&&p.sha256===e.sourceSha256&&p.size===e.sourceSize&&p.kind===e.sourceKind);
}
export function redlinePreparedIssue(rec:FlowRecord,files:Map<string,string>):string{
 if(rec.flow!=="RDL")return "";
 if(!rec.rdlDraft)return "Draft export not yet verified.";
 const issue=redlineTargetIssue(rec,files);if(issue)return issue;
 const e=redlineDraftAssociation(files.get(rec.pick)!,redlineIdentity(rec));
 const {verifiedAt,verifiedBy,...saved}=rec.rdlDraft;
 if(!e||!matchesPinnedSource(rec,e)||JSON.stringify(e)!==JSON.stringify(saved)||verifiedBy!==rec.author||!Number.isFinite(Date.parse(verifiedAt))||rec.vals["m.link"]!=="redlines:"+e.exportFile)return "Retained redline evidence or association differs; verify again.";
 const def=flowDef("RDL")!;
 if(!rec.vals["rs.stmt"]?.trim()||!rec.vals["d.summary"]?.trim()||flowSections(def).filter(s=>RDL_DRAFT_SECTIONS.includes(s.key)).some(s=>sectionState(def,rec,s)!=="submitted"||flowReviewFields(def,rec,s).length))return "Draft inputs changed or require review; record the draft again.";
 return "";
}
/** Called only with the result of guarded export or reconciliation; the exact association must also be observed. */
export function recordPreparedRedline(rec:FlowRecord,ref:ExtRef,files:Map<string,string>,by:string,now:Date):{rec:FlowRecord}|{error:string}{
 if(rec.flow!=="RDL"||rec.status!=="open"||rec.author!==by)return {error:"Open your own active redline."};
 const issue=redlineTargetIssue(rec,files);if(issue)return {error:issue};
 const e=redlineDraftAssociation(files.get(rec.pick)!,redlineIdentity(rec));
 if(!e||!matchesPinnedSource(rec,e)||ref.root!==e.exportRoot||ref.file!==e.exportFile||ref.sha256!==e.exportSha256||ref.size!==e.exportSize)return {error:"Verified export does not match the retained association; preserve and review."};
 if(!rec.vals["rs.stmt"]?.trim()||!rec.vals["d.summary"]?.trim())return {error:"Record the reason and marked-change summary."};
 let next:FlowRecord=JSON.parse(JSON.stringify(rec));pinRedlineTarget(next,files);
 next.vals["m.link"]="redlines:"+e.exportFile;next.vals["m.fmt"]=/\.pdf$/i.test(e.exportFile)?"PDF":/\.png$/i.test(e.exportFile)?"PNG":"JPEG";
 next.rdlDraft={...e,verifiedBy:by,verifiedAt:now.toISOString()};
 // Do not turn old review deferrals into approvals. Only superseded duplicate reason classifications can be cleared.
 for(const k of ["rs.type","r.reason"])if(next.review)delete next.review[k];
 for(const key of RDL_DRAFT_SECTIONS){const r=submitSection(flowDef("RDL")!,next,key,by,now);if("error" in r)return r;next=r.rec;}
 const hold=redlinePreparedIssue(next,files);return hold?{error:hold}:{rec:next};
}
/* ---- the flow record note --------------------------------------------------------------------------------- */
const flYq = (s: string): string => JSON.stringify(s);
const flCell = (s: string): string => String(s ?? "").replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
/** Firmware: the properties file the fields describe, each line marked when it differs from the starting value. */
export function firmwareYaml(def: FlowDef, rec: FlowRecord): Array<{ line: string; changed: boolean; was: string }> {
  const out: Array<{ line: string; changed: boolean; was: string }> = [];
  for (const f of allFields(def)) {
    if (!f.y) continue;
    const v = (rec.vals[f.id] ?? "").trim(), was = rec.base[f.id] ?? "";
    const fmt = (x: string): string => (f.ylist ? "[" + x.split(",").map((y) => y.trim()).filter(Boolean).join(", ") + "]" : x || '""');
    out.push({ line: `${f.y}: ${fmt(v)}`, changed: (rec.base[f.id] !== undefined ? v !== was : !!v), was });
  }
  return out;
}
/** Test plan: included cases grouped by setup. */
export function planGroups(rec: FlowRecord, b: FlowBlock): Array<{ group: string; items: string[] }> {
  const rows = (rec.rows[b.from ?? ""] ?? []).filter((r) => rec.flow==="TPL"?r[b.include??"inc"]==="Yes":(r[b.include ?? "inc"] ?? "Yes") !== "No");
  const m = new Map<string, string[]>();
  for (const r of rows) { const setup = (r[b.group ?? "setup"] ?? "").trim() || "No setup"; const g=r.initial?setup+" · Initial: "+r.initial:setup; if (!m.has(g)) m.set(g, []); m.get(g)!.push((r[b.item ?? "test"] ?? "").trim() || "(unnamed test)"); }
  return [...m].map(([group, items]) => ({ group, items }));
}

/** The record note: YAML header, evidence of the submitted sections, then the state block. */
export function renderFlowNote(def: FlowDef, rec: FlowRecord): string {
  const secs = flowSections(def), sub = secs.filter((s) => submittable(s) && sectionState(def, rec, s) === "submitted");
  const first = rec.events.find((e) => e.ev === "section_submitted")?.at ?? "", done = [...rec.events].reverse().find((e) => e.ev === "completed")?.at ?? "";
  const fm = ["---", `mdseFlow: ${def.id}`, `flow: ${flYq(def.name)}`, `flowId: ${rec.flowId}`, `guid: ${rec.guid}`, `status: ${rec.status}`,
    `reason: ${flYq(rec.vals["rs.type"] ?? "")}`, `eco: ${flYq(rec.vals["rs.econo"] ?? "")}`, `pick: ${flYq(rec.pick ? "[[" + rec.pick.replace(/\.md$/i, "") + "]]" : "")}`,
    `author: ${rec.author}`, `started: ${first}`, `completed: ${rec.status === "complete" ? done : ""}`,
    `sectionsSubmitted: [${sub.map((s) => flYq(s.title)).join(", ")}]`, "---"];
  const body: string[] = [`# ${rec.flowId} ${def.name}${rec.pickTitle ? " — " + rec.pickTitle : ""}`, "",
    "Evidence of work written by the MDSE Workbench. Only submitted sections are listed. Edit the flow in the Workbench (Flow menu), not here: the block at the end is read back.", ""];
  if(rec.flow==="RDL"&&rec.rdlDraft)body.push("## Draft redline evidence","","Verified at "+rec.rdlDraft.verifiedAt+" by "+rec.rdlDraft.verifiedBy+". Draft only; not authorized production use.","Source: "+rec.rdlDraft.sourceRoot+":"+rec.rdlDraft.sourceFile+" · "+rec.rdlDraft.sourceRevision+" · SHA-256 "+rec.rdlDraft.sourceSha256,"Export: "+rec.rdlDraft.exportRoot+":"+rec.rdlDraft.exportFile+" · SHA-256 "+rec.rdlDraft.exportSha256,"");
  if(rec.flow==="RDL"&&rec.rdlDraft&&rec.vals["l.owner"]&&rec.vals["l.review"])body.push("## Follow-up plan (not an assignment or disposition)","","Proposed owner: "+rec.vals["l.owner"],"Review by: "+rec.vals["l.review"],"Planned disposition: "+(rec.vals["l.plan"]||"Undecided"),"");
  if(rec.flow==="NEW"&&rec.vals["new.draftUid"]){
    body.push("## Concept identity and PN request","","Preliminary reference: "+preliminaryPartReference(rec.vals["new.draftUid"])+". This is a UID alias, not a company PN.","");
    for(const r of rec.rows["newNumberRequests"]??[])body.push("- PN requested "+r.at+" by "+r.by+"; exact draft hash "+r.hash+". No number reserved or issued.","");
  }
  if(rec.flow==="REV"&&rec.reviewBasis&&rec.reviewRecommendation){
    const b=rec.reviewBasis;
    body.push("## Local review recommendation — AUTHORIZATION HELD","","Proposal: "+b.path+" · "+b.guid+" · SHA-256 "+b.recordHash,"Proposal evidence SHA-256 "+b.proposalHash,"Target: "+b.target+" · UID "+b.uid+" · PN "+b.pn+" · revision "+(b.revision||"master"),"Proposed route: "+b.route,"Proposed owner: "+b.owner,"Reviewer: "+rec.reviewRecommendation.by+" · "+rec.reviewRecommendation.at,"Review role: "+rec.vals["rev.role"],"Evidence reviewed: "+rec.vals["rev.read"],"Recommendation: "+rec.vals["rev.decision"],"Rationale: "+rec.vals["rev.rationale"],"Recommendation SHA-256 "+rec.reviewRecommendation.hash,"No authenticated approval, implementation, ECO, release or publication.","");
  }
  if(rec.flow==="CHG"){
    body.push("## Change proposal status","",""+(rec.changeProposal?"Submitted for review — NOT approved, released or published.":"Working inputs only — not an approved or released change."),"");
    if(rec.changeBasis)body.push("Pinned target: "+rec.changeBasis.path+" · UID "+rec.changeBasis.uid+" · PN "+rec.changeBasis.pn+" · revision "+(rec.changeBasis.revision||"master")+" · control "+rec.changeBasis.control,"",...rec.changeBasis.scope.map(s=>"- "+s.path+" · SHA-256 "+s.hash),"");
    if(rec.changeProposal){
      body.push("Submitted "+rec.changeProposal.at+" by "+rec.changeProposal.by+" · SHA-256 "+rec.changeProposal.hash,"",
       "Route: "+rec.vals["chg.route"],"Rationale: "+rec.vals["chg.routeReason"],"Compatibility: "+rec.vals["chg.compat"]+" · "+rec.vals["chg.compatReason"],"Effectivity: "+(rec.vals["chg.effectivity"]||"not applicable"),"Responsible owner: "+rec.vals["chg.owner"],"Scope: "+rec.vals["eco.scope"],"Reason: "+rec.vals["rs.stmt"],"Prior label/evidence: "+(rec.vals["chg.priorLabel"]||"not applicable")+" · "+(rec.vals["chg.priorEvidence"]||"—"),"Proposed revision: "+(rec.vals["p.new"]||"not applicable"),"Model/requirement/interface/manufacturer impact: "+rec.vals["chg.impactReason"],"Verification: "+rec.vals["chg.verify"],"Operations: "+rec.vals["chg.operations"],"Documents: "+rec.vals["chg.documents"],"Competing ECO coordination: "+(rec.vals["chg.concurrent"]||"no explicit local reference noted"),"",
       "### Reviewed occurrence scope","",...(rec.rows[CHG_IMPACT]??[]).map(r=>{const o=rec.changeBasis?.occurrences.find(o=>o.key===r.key);return "- "+r.owner+" / "+r.member+" → "+r.target+" · line "+(o?.line||"not recorded")+" · pin "+(r.pin||"not recorded")+" · qty "+(o?.quantity||"")+" "+(o?.unit||"")+" · ref des "+(o?.refDes||"not recorded")+" · "+r.decision+" · "+r.reason;}),"",
       "### Source evidence dispositions","",...(rec.rows[CHG_REFS]??[]).map(r=>"- "+r.kind+" · "+r.path+" · SHA-256 "+r.hash+" · "+r.decision+" · "+r.applicability+" · "+r.purpose),"");
    }
  }
  if(rec.flow==="SPC"&&rec.specBasis){
    body.push("## Specification proposal basis","","Target: "+rec.specBasis.path+" · UID "+rec.specBasis.uid+" · PN "+(rec.specBasis.pn||"not assigned")+" · revision "+(rec.specBasis.revision||"not specified"),"Lifecycle: "+rec.specBasis.lifecycle+". Proposal only; no model mutation, approval or release.","",...rec.specBasis.sources.map(s=>"- "+s.path+" · SHA-256 "+s.hash),"");
    if(rec.specBasis.issues.length)body.push("Native definition review: "+rec.specBasis.issues.join("; "),"");
  }
  if((rec.flow==="TPL"||isDefinitionDraftFlow(rec.flow))&&rec.validationBases?.length){
    const b=rec.validationBases.at(-1)!;
    body.push(isDefinitionDraftFlow(rec.flow)?"## Reusable definition source basis":"## Validation planning basis","","Draft only; not issued, approved, executed or verified. "+rec.validationBases.length+" retained scope capture(s).","Current basis SHA-256 "+validationBasisHash(b),"",...(rec.validationCaptureInfo??[]).map(c=>"- Scope capture "+c.at+" by "+c.by+" · "+c.hash),"",...b.pins.map(p=>"- "+p.type+" · "+p.path+" · UID "+p.uid+" · revision "+(p.revision||"not recorded")+" · SHA-256 "+p.hash),"",
      ...b.links.map(l=>"- "+l.from+" → "+l.kind+" → "+l.to+" ("+l.via+"; owner "+l.owner+")"),"",...b.issues.map(x=>"- Review: "+x),"");
  }
  if(rec.requestRef)body.push("## Originating request","","Source: "+rec.requestRef.path+" (content hash "+rec.requestRef.hash+").","");
  const review=flowReviewFields(def,rec);
  if(review.length)body.push("## Outstanding review items","",...review.map(f=>"- "+f.label+" ("+f.id+"): unanswered"),"");
  for (const s of sub) {
    const at = rec.sub[s.key]!;
    body.push(`## ${s.title}`, "", `Submitted ${at.at} by ${at.by}.`, "");
    if(s.key==="define-scope"&&rec.flow==="FME"&&rec.vals["fme.subjectUid"])body.push("- **Exact proposed subject UID:** "+rec.vals["fme.subjectUid"],"");
    if(s.key==="define-scope"&&rec.flow==="VCS"&&rec.vals["vcs.nativeProcedureSeed"])body.push("- **Existing Procedure seed SHA-256:** "+rec.vals["vcs.nativeProcedureSeed"],"");
    if(s.key==="define-scope"&&rec.flow==="VCS"&&rec.vals["vcs.nativeLineageHead"])body.push("- **Procedure history at draft start:** "+rec.vals["vcs.nativeLineageHead"]+(rec.vals["vcs.nativeLineageMember"]?" · highest recorded member "+rec.vals["vcs.nativeLineageMember"]:""),"");
    for (const b of s.blocks) {
      if (!flowShown(def, rec, b)) continue;
      const fields = (b.fields ?? []).map((f) => {
        const v = f.kind === "read" ? (f.dyn ? dynValue(f.dyn, null, rec, def) : f.v ?? "") : rec.vals[f.id] ?? "";
        const was = rec.base[f.id] !== undefined && rec.base[f.id] !== v ? ` (was: ${rec.base[f.id]})` : "";
        return f.kind === "read" && f.dyn && v === "—" ? null : `- **${f.label}:** ${flowNeedsReview(rec,f) ? "Review — unanswered, deferred" : v || "—"}${was}`;
      }).filter((x): x is string => !!x);
      if (fields.length) body.push(...fields, "");
      if (b.t === "table" && b.id && b.id !== "files") {
        const rows = rec.rows[b.id] ?? [], cols = (b.cols ?? []).filter(c=>b.id!=="vcsCapabilities"||c.k!=="rationale"||rows.some(r=>Object.hasOwn(r,"rationale")));
        body.push(`**${b.title}**`, "");
        if (!rows.length) body.push("None.", "");
        else body.push("| " + cols.map((c) => flCell(c.label)).join(" | ") + " |", "|" + cols.map(() => " --- ").join("|") + "|", ...rows.map((r) => "| " + cols.map((c) => flCell(r[c.k] ?? "")).join(" | ") + " |"), "");
      }
      if (b.t === "yaml") body.push("```yaml", ...firmwareYaml(def, rec).map((l) => l.line + (l.changed ? `  # changed${l.was ? ", was " + l.was : ""}` : "")), "```", "");
      if (b.t === "canvas") for (const g of planGroups(rec, b)) body.push(`- **${g.group}:** ${g.items.join(", ")}`);
    }
  }
  const pending = secs.filter((s) => submittable(s) && sectionState(def, rec, s) !== "submitted");
  if (pending.length) body.push("## Not yet submitted", "", ...pending.map((s) => `- ${s.title}${sectionState(def, rec, s) === "stale" ? " (edited since submitted)" : ""}`), "");
  body.push("## Flow state", "", "```mdse-flow", JSON.stringify(rec, null, 1), "```", "");
  return fm.join("\n") + "\n\n" + body.join("\n");
}

/** Read a record note back. Null when the text is not a flow record. */
export function parseFlowNote(text: string): FlowRecord | null {
  const m = /```mdse-flow\r?\n([\s\S]*?)\r?\n```/.exec(text);
  if (!m) return null;
  try {
    const r = JSON.parse(m[1]!) as FlowRecord;
    if (r.schema !== 1 || !r.flowId || !r.flow || !flowDef(r.flow)) return null;
    if(validationCaptureIssue(r))return null;
    return { ...r, vals: r.vals ?? {}, base: r.base ?? {}, rows: r.rows ?? {}, sub: r.sub ?? {}, events: r.events ?? [] };
  } catch { return null; }
}
/* Each record is parsed once per text: the panel lists flows on every redraw. Records handed out are shared; treat
 * them as read-only (the flow being edited is always a fresh parse, see openFlowRecord). */
const FLOW_CACHE = new Map<string, { text: string; rec: FlowRecord | null }>();
let FLOW_CACHE_VERSION = 0;
/** Changes whenever a flow record was added, changed or removed since the last listFlows. */
export const flowListVersion = (): number => FLOW_CACHE_VERSION;
/** Every flow record in the working tree, newest first. */
export function listFlows(files: Map<string, string>): Array<{ path: string; rec: FlowRecord }> {
  const out: Array<{ path: string; rec: FlowRecord }> = [], seen = new Set<string>();
  for (const [p, t] of files) {
    if (!p.startsWith(FLOWS_DIR + "/") || !/\.md$/i.test(p)) continue;
    seen.add(p);
    let c = FLOW_CACHE.get(p);
    if (!c || c.text !== t) { c = { text: t, rec: parseFlowNote(t) }; FLOW_CACHE.set(p, c); FLOW_CACHE_VERSION++; }
    if (c.rec) out.push({ path: p, rec: c.rec });
  }
  for (const p of [...FLOW_CACHE.keys()]) if (!seen.has(p)) { FLOW_CACHE.delete(p); FLOW_CACHE_VERSION++; }
  return out.sort((a, b) => b.rec.created.localeCompare(a.rec.created));
}

/** The write that saves the record: refused if the note changed since it was read (applyPlan compares `before`). */
export function definitionFlowIssue(rec:FlowRecord,files:Map<string,string>):string{
 if(!isDefinitionDraftFlow(rec.flow))return "";
 if(rec.flow==="FME"&&["fme.s","fme.o","fme.d","fme.ap","fme.scaleRef","fme.sReason","fme.oReason","fme.dReason","fme.apReason"].some(k=>rec.vals[k]?.trim()))return "Historical rating assertions must remain in their original record; use a new unrated proposal.";
 if(rec.flow==="FME"&&rec.vals["fme.ratingMode"]&&rec.vals["fme.ratingMode"]!=="Unrated — review pending")return "Pilot FMEA is unrated; retain prior rated proposal and start a new unrated draft.";
 if(rec.requestRef&&(!/^_ops\/Requests\/\d{17}[a-z-]{13}\.md$/.test(rec.requestRef.path)||flowDraftBaseline(files.get(rec.requestRef.path)??null)!==rec.requestRef.hash))return "Original request missing or changed.";
 const issue=validationCaptureIssue(rec)||validationDefinitionSourceIssue(rec,files);if(issue)return issue;
 const d=flowDef(rec.flow)!;
 for(const sec of flowSections(d))if(sectionState(d,rec,sec)==="submitted"){
   const errors=[...missingRequired(d,rec,sec),...flowReviewFields(d,rec,sec).map(f=>"Resolve "+f.label),...validationDefinitionProblems(rec,sec.key)];
   if(errors.length)return errors.join("; ");
 }
 const handoff=flowSections(d).find(s=>s.key==="record-review-handoff")!;
 if(sectionState(d,rec,handoff)==="submitted"&&flowSections(d).filter(s=>["driving-reason","define-scope","define-reusable-content"].includes(s.key)).some(s=>sectionState(d,rec,s)!=="submitted"))return "Review handoff requires current checked reason, scope and content.";
 const raw=files.get(flowPath(rec.flowId)),prior=raw?parseFlowNote(raw):null;
 if(raw&&(!prior||prior.flow!==rec.flow||prior.guid!==rec.guid||prior.author!==rec.author||prior.created!==rec.created||prior.pick!==rec.pick||prior.status!=="open"||validationHistoryChanged(prior,rec)))return "Existing definition draft or retained source history differs.";
 if(prior?.flow==="FME"&&prior.vals["fme.ratingMode"]&&prior.vals["fme.ratingMode"]!=="Unrated — review pending")return "Historical rated proposal retained read-only; start a new unrated draft.";
 if(prior?.vals["vcs.nativeProcedureSeed"]&&prior.vals["vcs.nativeProcedureSeed"]!==rec.vals["vcs.nativeProcedureSeed"])return "Retain exact prior Procedure seed; start a fresh draft for changed source.";
 if(prior&&["vcs.nativeLineageHead","vcs.nativeLineageMember"].some(k=>prior.vals[k]&&prior.vals[k]!==rec.vals[k]))return "Retain the exact Procedure history basis; start a fresh draft.";
 return prior?validationDefinitionHistoryIssue(prior,rec):"";
}
export function planSaveFlow(def: FlowDef, rec: FlowRecord, files: Map<string, string>): EditPlan {
  if(def.id!==rec.flow)return {summary:"",writes:[],problems:["Wrong flow definition."]};
  if(rec.requestRef){
    const {path,hash}=rec.requestRef;
    if(!/^_ops\/Requests\/\d{17}[a-z-]{13}\.md$/.test(path)||flowDraftBaseline(files.get(path)??null)!==hash)return {summary:"",writes:[],problems:["Original request is missing or changed. Preserve work for review."]};
    if(listFlows(files).some(x=>x.rec.guid!==rec.guid&&x.rec.requestRef?.path===path))return {summary:"",writes:[],problems:["Another flow references this request. Review before saving."]};
  }
  if(isDefinitionDraftFlow(rec.flow)){
    const applied=witnessedProposal(files,flowPath(rec.flowId));
    if(applied)return {summary:"",writes:[],problems:["This proposal is retained evidence for Procedure version "+applied.sequence+". Start a fresh draft."]};
    const issue=definitionFlowIssue(rec,files);
    if(def.id!==rec.flow||issue)return {summary:"",writes:[],problems:[issue||"Wrong definition flow."]};
  }
  if(rec.flow==="TPL"){
    if(def.id!=="TPL"||rec.status!=="open"||rec.vals["is.status"]==="Issued"||rec.sub["issue-the-plan"])return {summary:"",writes:[],problems:["Plan issue and controlled closure are not authorized. Historical issued/completed records are retained."]};
    const malformed=validationCaptureIssue(rec);if(malformed||!rec.validationBases?.length)return {summary:"",writes:[],problems:[malformed||"Capture exact current validation scope."]};
    const issue=validationBasisIssue(rec.validationBases.at(-1),files,rec.pick);
    if(issue)return {summary:"",writes:[],problems:[issue]};
    const planIssue=validationPlanSourceIssue(rec,files);if(planIssue)return {summary:"",writes:[],problems:[planIssue]};
    const setup=flowSections(def).find(s=>s.key==="set-up-the-canvas")!;
    if(sectionState(def,rec,setup)==="submitted"){
      const problems=validationDraftProblems(rec.validationBases!.at(-1)!,rec.rows.cases??[],rec.rows.validationGapSteps??[],rec.rows.validationChecks??[]);
      if(problems.length)return {summary:"",writes:[],problems};
    }
    const curRaw=files.get(flowPath(rec.flowId)),cur=curRaw?parseFlowNote(curRaw):null;
    if(cur){const history=validationPlanHistoryIssue(cur,rec);if(history)return {summary:"",writes:[],problems:[history]};}
    if(cur&&(cur.author!==rec.author||cur.pick!==rec.pick||cur.status!=="open"||cur.vals["is.status"]==="Issued"||cur.sub["issue-the-plan"]||
      validationHistoryChanged(cur,rec)))
      return {summary:"",writes:[],problems:["Existing plan identity or prior scope history must be retained."]};
  }
  if(rec.flow==="REV"){const issue=reviewFlowIssue(rec,files);if(issue)return {summary:"",writes:[],problems:[issue]};if(files.has(flowPath(rec.flowId))||listFlows(files).some(x=>x.rec.guid===rec.guid))return {summary:"",writes:[],problems:["Submitted or historical Review record is immutable."]};}
  if(rec.flow==="CHG"){const issue=changeFlowIssue(rec,files);if(issue)return {summary:"",writes:[],problems:[issue]};}
  if(rec.flow==="SPC"){
    const issue=specifyBasisIssue(rec,files);
    if(issue)return {summary:"",writes:[],problems:[issue]};
    if(rec.status==="complete"&&(specifyProposalIssues(rec).length||specifyRequirementIssues(rec).length||!flowSections(def).filter(submittable).every(s=>sectionState(def,rec,s)==="submitted")))return {summary:"",writes:[],problems:["Specification proposal evidence is incomplete."]};
  }
  if(rec.flow==="RDL"&&rec.status==="complete")return {summary:"",writes:[],problems:["Historical completed redline is retained read-only; controlled closure is not qualified."]};
  if(rec.flow==="RDL"&&rec.rdlDraft){const issue=redlinePreparedIssue(rec,files);if(issue)return {summary:"",writes:[],problems:[issue]};}
  const path = flowPath(rec.flowId), before = files.get(path) ?? null, after = renderFlowNote(def, rec);
  if (before !== null) { const cur = parseFlowNote(before); if (!cur) return {summary:"",writes:[],problems:["Existing flow record is unreadable; preserve it for review."]}; if(JSON.stringify(cur.requestRef??null)!==JSON.stringify(rec.requestRef??null))return {summary:"",writes:[],problems:["Original request reference must not change."]}; if(rec.flow==="RDL"&&(cur.pick!==rec.pick||cur.status==="complete"||cur.rdlTarget&&JSON.stringify(cur.rdlTarget)!==JSON.stringify(rec.rdlTarget)))return {summary:"",writes:[],problems:["Existing saved redline identity or history differs; preserve for review."]}; if(rec.flow==="CHG"&&(cur.author!==rec.author||cur.created!==rec.created||cur.pick!==rec.pick||cur.status==="complete"||cur.changeBasis&&JSON.stringify(cur.changeBasis)!==JSON.stringify(rec.changeBasis)||cur.changeProposal))return {summary:"",writes:[],problems:["Saved Change target or submitted proposal is immutable; preserve it for review."]}; if(rec.flow==="SPC"&&(cur.pick!==rec.pick||cur.specBasis&&JSON.stringify(cur.specBasis)!==JSON.stringify(rec.specBasis)||cur.status==="complete"&&!cur.specBasis))return {summary:"",writes:[],problems:["Saved specification target or historical completed record is immutable."]};
  if(rec.flow==="NEW"){
    if(cur.vals["new.sourceHash"]&&(cur.pick!==rec.pick||cur.vals["new.sourceHash"]!==rec.vals["new.sourceHash"]))return {summary:"",writes:[],problems:["Saved NEW source is immutable; start a fresh review."]};
    if(cur.vals["new.draftPath"]&&(cur.vals["new.draftPath"]!==rec.vals["new.draftPath"]||cur.vals["new.draftUid"]!==rec.vals["new.draftUid"]))return {summary:"",writes:[],problems:["Created NEW draft reference is immutable."]};
    const priorRequests=cur.rows["newNumberRequests"]??[],nextRequests=rec.rows["newNumberRequests"]??[];
    if(priorRequests.length>nextRequests.length||priorRequests.some((r,i)=>JSON.stringify(r)!==JSON.stringify(nextRequests[i])))return {summary:"",writes:[],problems:["Submitted PN request history is immutable."]};
    for(const row of cur.rows["newCarry"]??[]){if(!row.request)continue;const next=rec.rows["newCarry"]?.find(x=>x.key===row.key);if(!next||next.request!==row.request||next.requestHash!==row.requestHash)return {summary:"",writes:[],problems:["Submitted child NEW request reference is immutable."]};}
  } if (cur.guid !== rec.guid) return { summary: "", writes: [], problems: [`${path} belongs to another flow (${cur.guid}). Start the flow again to take the next number.`] }; }
  if (before === after) return { summary: "", writes: [], problems: ["Nothing changed since the last save."] };
  return { summary: `Save ${rec.flowId} (${def.name}) to ${path}.`, writes: [{ path, before, after }], problems: [] };
}

/** Narrow, non-applying native preview. Only existing Draft requirement wording has a qualified native editor contract.
 * Local handoff is author attestation, NOT independently authenticated engineering approval. Do not return an EditPlan. */
export function requirementDraftPreview(rec:FlowRecord,files:Map<string,string>):{error:string}|{path:string;before:string;after:string;sourceHash:string;proposalPath:string;proposalHash:string;previewOnly?:boolean;kind?:string;history?:{path:string;before:null;after:string;hash:string;sequence:number}}{
 if(rec.flow!=="RQD"||rec.vals["vcs.intent"]!=="Revise existing definition")return {error:"Only revision of existing draft requirement wording can be previewed here."};
 const def=flowDef("RQD")!,path=flowPath(rec.flowId),raw=files.get(path);
 if(!raw||raw!==renderFlowNote(def,rec)||definitionFlowIssue(rec,files)||flowSections(def).filter(submittable).some(s=>sectionState(def,rec,s)!=="submitted"))return {error:"Save and check all sections against current exact sources first."};
 const ix=buildIndex(files),n=ix.notes.get(rec.pick);
 if(!n||n.status!=="Draft"||n.type!=="Requirement"||n.def?.keyword!=="requirement def"||n.meta.partNumber||n.meta.revision||n.warnings.length)return {error:"Existing unrevisioned native Draft Requirement only; controlled or unresolved definitions require separate review."};
 if(n.subtype!==rec.vals["rqd.subtype"]||n.title!==rec.vals["vcs.name"])return {error:"Name or subtype changes require a separate native edit/Change review."};
 const plan=planSetReviewedRequirementText(ix,files,n.path,rec.vals["rqd.statement"]??"");
 if(plan.problems.length||plan.writes.length!==1||plan.writes[0]!.before===null)return {error:plan.problems.join("; ")||"No supported wording edit."};
 return {path:n.path,before:plan.writes[0]!.before!,after:plan.writes[0]!.after,sourceHash:rec.validationBases!.at(-1)!.pins.find(p=>p.path===n.path)!.hash,proposalPath:path,proposalHash:flowDraftBaseline(raw)!};
}

/** Explicit Procedure seed from exact current typed source. No inferred relationships
 * or replacement of entered steps/reference pins. Existing scope is already captured. */
export function seedNativeProcedureRevision(rec:FlowRecord,files:Map<string,string>):string{
 if(rec.flow!=="VCS"||rec.status!=="open"||rec.vals["vcs.kind"]!=="Procedure"||rec.vals["vcs.intent"]!=="Revise existing definition"||rec.vals["vcs.nativeProcedureSeed"]||rec.vals["vcs.nativeLineageHead"]||(rec.rows.vcsSteps??[]).length||(rec.rows.vcsRefs??[]).length)return "Start a fresh Procedure revision draft with no entered steps or references.";
 const n=buildIndex(files).notes.get(rec.pick),raw=files.get(rec.pick);
 if(!n||raw===undefined||validationDefinitionSourceIssue(rec,files))return "Capture exact current Procedure source first.";
 const lineage=procedureLineageStatus(files,n.path);
 if(!["none","current"].includes(lineage.state))return lineage.reason;
 const basis={"vcs.nativeLineageHead":lineage.lineage.state==="valid"?lineage.lineage.head.hash:"unwitnessed","vcs.nativeLineageMember":highestProcedureMember(lineage.lineage)};
 const old=readNativeDefinition(raw,n);
 // An undone first encoding leaves a plain note whose recorded member IDs stay reserved.
 if(old.state==="absent"&&lineage.state==="current"){Object.assign(rec.vals,basis);return "";}
 if(old.state!=="valid"||old.value.kind!=="Procedure")return "No supported typed Procedure to load.";
 const value=old.value;
 if(value.steps.some(r=>!nativeStepNumber(r.id)))return "Unsupported prior member IDs; retain source for separate review.";
 const issue=nativeProcedureReferences(value,files);if(issue)return issue+". Review and update the changed reference first.";
 const catalog=validationDefinitionCatalog(files),refs:FlowRow[]=[];
 for(const ref of value.refs){const p=catalog.find(p=>p.uid===ref.ownerUid&&p.path===ref.path&&p.type===ref.kind&&p.hash===ref.sha256);if(!p)return "Existing reference is not in the exact current catalog.";refs.push({...p,state:"Active",reason:ref.purpose});}
 const steps=[...value.order.map(id=>value.steps.find(r=>r.id===id)!),...value.steps.filter(r=>r.state==="Withdrawn")];
 const fields={"vcs.name":n.title,"vcs.source":value.purpose,"vcs.applicability":value.applicability,"vcs.entry":value.entry,"vcs.exit":value.exit,"vcs.safety":value.safety};
 for(const [key,val] of Object.entries(fields))if(rec.vals[key]?.trim()&&rec.vals[key]!==val)return "Entered "+key+" differs from source; retain work and start a fresh draft to seed.";
 Object.assign(rec.vals,fields,{"vcs.nativeProcedureSeed":flowDraftBaseline(raw)!},basis);
 rec.rows.vcsSteps=steps.map(r=>({stepId:r.id,state:r.state,action:r.action,expected:r.expected,dependency:r.prerequisite,evidence:r.evidence}));
 rec.rows.vcsRefs=refs;
 return "";
}

/** First additive encoding, or a subsequent Procedure revision bound to retained version history.
 * Setup and Failure Mode stay first-additive only. A Procedure draft seeded before version history
 * existed (no recorded history basis) remains preview-only. */
export function plainNativeDraftPreview(rec:FlowRecord,files:Map<string,string>):ReturnType<typeof requirementDraftPreview>{
 const kind=rec.flow==="FME"?"Failure Mode":rec.flow==="VCS"?rec.vals["vcs.kind"]:"";
 if(!["Procedure","Setup","Failure Mode"].includes(kind??"")||rec.vals["vcs.intent"]!=="Revise existing definition")return {error:"Select an existing plain Draft Procedure, Setup or Failure Mode."};
 const def=flowDef(rec.flow)!,path=flowPath(rec.flowId),raw=files.get(path);
 if(!raw||raw!==renderFlowNote(def,rec)||definitionFlowIssue(rec,files)||flowSections(def).filter(submittable).some(s=>sectionState(def,rec,s)!=="submitted"))return {error:"Save and check all sections against current exact sources first."};
 const n=buildIndex(files).notes.get(rec.pick);
 if(!n||n.title!==rec.vals["vcs.name"]||n.type!==kind)return {error:"Renaming or changing definition identity needs separate review."};
 const v=rec.vals,refs=(rec.rows.vcsRefs??[]).filter(r=>r.state==="Active").map(r=>({ownerUid:r.uid!,kind:r.type!,path:r.path!,sha256:r.hash!,purpose:r.reason!}));
 const common={schema:1 as const,ownerUid:n.uid,applicability:v["vcs.applicability"]??"",refs};
 let value:NativeDefinition;
 if(kind==="Procedure"){
  const steps=(rec.rows.vcsSteps??[]).map(r=>({id:r.stepId??"",state:r.state as "Active"|"Withdrawn",action:r.action??"",expected:r.expected??"",prerequisite:r.dependency??"",evidence:r.evidence??""}));
  value={...common,kind:"Procedure",purpose:v["vcs.source"]??"",entry:v["vcs.entry"]??"",exit:v["vcs.exit"]??"",safety:v["vcs.safety"]??"",order:steps.filter(r=>r.state==="Active").map(r=>r.id),steps};
 }else if(kind==="Setup"){
  const rows=rec.rows.vcsCapabilities??[];
  if(rows.some(r=>r.state!=="Unknown"||[r.unit,r.min,r.max,r.precision].some(x=>x?.trim())||!r.rationale?.trim()))return {error:"Native Setup supports explicitly Unknown only; enter literal source and separate unknown rationale. Declared ranges/units remain proposal-only."};
  value={...common,kind:"Setup",equipment:v["vcs.equipment"]??"",connections:v["vcs.connections"]??"",calibration:v["vcs.calibration"]??"",preconditions:v["vcs.states"]??"",safety:v["vcs.safety"]??"",capabilities:rows.map((r,i)=>({id:"cap-"+String(i+1).padStart(4,"0"),quantity:r.quantity??"",state:"Unknown",source:r.source??"",rationale:r.rationale??""}))};
 }else{
  const subject=v["fme.subjectUid"]??"";
  if(v["fme.ratingMode"]!=="Unrated — review pending"||!refs.some(r=>r.ownerUid===subject))return {error:"Select one exact active reference explicitly as the Failure Mode subject. Unrated only."};
  value={...common,kind:"Failure Mode",subjectUid:subject,function:v["fme.function"]??"",mode:v["fme.mode"]??"",cause:v["fme.cause"]??"",effects:v["fme.effect"]??"",prevention:v["fme.prevention"]??"",detection:v["fme.detection"]??"",evidence:v["fme.evidence"]??"",mitigation:v["fme.mitigation"]??"",rating:"Unrated"};
 }
 const base={path:n.path,proposalPath:path,proposalHash:flowDraftBaseline(raw)!,kind:value.kind};
 if(value.kind!=="Procedure"){
  const result=previewNativeAdditive(files,n.path,value);
  return "error" in result?result:{...base,...result,sourceHash:flowDraftBaseline(result.before)!};
 }
 const seed=v["vcs.nativeProcedureSeed"],basis=v["vcs.nativeLineageHead"]??"",status=procedureLineageStatus(files,n.path),lineage=status.lineage;
 if(!["none","current"].includes(status.state))return {error:status.reason};
 if(lineage.state==="valid"?basis!==lineage.head.hash:!!basis&&basis!=="unwitnessed")return {error:"Procedure history changed since this draft was started, or this proposal was already applied. Start a fresh draft."};
 const recorded=lineage.state==="valid"?lineage.allocated:[];
 if(!seed&&recorded.length){const issue=procedureNewMemberIssue(value.steps,recorded);if(issue)return {error:issue+" Undone members stay reserved."};}
 const result=seed?previewNativeProcedureRevision(files,n.path,value,seed,recorded):previewNativeAdditive(files,n.path,value);
 if("error" in result)return result;
 const preview={...base,...result,sourceHash:flowDraftBaseline(result.before)!};
 if(seed&&!basis)return {...preview,previewOnly:true};
 const witness=planProcedureWitness(files,n,rec.author,rec.sub["record-review-handoff"]!.at,{path,flowId:rec.flowId,guid:rec.guid,content:raw},result.before,result.after);
 if("error" in witness)return witness;
 return {...preview,history:{path:witness.write.path,before:null,after:witness.write.after,hash:witness.hash,sequence:witness.sequence}};
}
export function procedureDraftPreview(rec:FlowRecord,files:Map<string,string>):ReturnType<typeof requirementDraftPreview>{
 if(rec.flow!=="VCS"||rec.vals["vcs.kind"]!=="Procedure")return {error:"Select Procedure."};
 return plainNativeDraftPreview(rec,files);
}
export function nativeDraftPreview(rec:FlowRecord,files:Map<string,string>):ReturnType<typeof requirementDraftPreview>{
 return rec.flow==="RQD"?requirementDraftPreview(rec,files):plainNativeDraftPreview(rec,files);
}

/** A separate, explicit local draft edit (not lifecycle approval). Recomputed again by the guarded desktop host. */
export function planReviewedRequirementDraft(files:Map<string,string>,by:string,pin:{proposalPath:string;proposalHash:string;sourceHash:string;afterHash:string}):EditPlan{
 const hold=(m:string):EditPlan=>({summary:"",writes:[],problems:[m]});
 const raw=files.get(pin.proposalPath),rec=raw?parseFlowNote(raw):null;
 if(!raw||!rec||rec.author!==by||!by||flowPath(rec.flowId)!==pin.proposalPath||flowDraftBaseline(raw)!==pin.proposalHash||rec.vals["vcs.next"]!=="Review native draft definition")return hold("Exact saved author-reviewed proposal and native draft review route required.");
 const p=nativeDraftPreview(rec,files);
 if("error" in p)return hold(p.error);
 if(p.previewOnly)return hold("This Procedure draft is preview-only: it predates retained version history. Start a fresh revision draft.");
 if(p.sourceHash!==pin.sourceHash||flowDraftBaseline(p.after)!==pin.afterHash)return hold("Source or preview changed; review again.");
 return {summary:"Apply reviewed local Draft "+(p.kind?p.kind+" section":"Requirement wording")+" (no lifecycle approval). Proposal "+pin.proposalPath,writes:[...(p.history?[{path:p.history.path,before:null,after:p.history.after}]:[]),{path:p.path,before:p.before,after:p.after}],problems:[],reviewedRequirementDraft:pin};
}

/** Exact nonpart handoff observation for the existing Specify/Change panels.
 * No fabricated part identity or controlled proposal/approval write. */
export function nativeNonpartHandoffs(files:Map<string,string>,target:string,route:"SPC"|"CHG"){
 const ix=buildIndex(files),n=ix.notes.get(target);
 if(!n||!["Requirement","Verification","Procedure","Setup","Failure Mode"].includes(n.type)||n.meta.partNumber||n.meta.revision||n.status==="Retired"||n.warnings.length||[...ix.notes.values()].filter(x=>x.uid===n.uid||!!n.id&&x.id===n.id).length!==1)return [];
 return listFlows(files).flatMap(({rec})=>{
  if(!isDefinitionDraftFlow(rec.flow)||rec.pick!==target||rec.vals["vcs.next"]!==(route==="SPC"?"Prepare Specify proposal":"Prepare Change proposal"))return [];
  const path=flowPath(rec.flowId),raw=files.get(path),def=flowDef(rec.flow)!;
  if(!raw||raw!==renderFlowNote(def,rec)||definitionFlowIssue(rec,files)||flowSections(def).filter(submittable).some(sec=>sectionState(def,rec,sec)!=="submitted"))return [];
  const partRefs=(rec.rows.vcsRefs??[]).filter(r=>r.state==="Active"&&r.type==="Object").map(r=>{const part=ix.notes.get(r.path!);return {uid:r.uid,path:r.path,sha256:r.hash,pn:part?.meta.partNumber??"",cl1:part?.meta.revision??"",effectReview:r.reason};});
  return [{path,proposalHash:flowDraftBaseline(raw),target:{uid:n.uid,type:n.type,status:n.status,symbol:n.def?.symbol??"",path:target,sourceHash:flowDraftBaseline(files.get(target)??null)},owner:rec.vals["vcs.owner"],applicability:rec.vals["vcs.applicability"],proposedMeaning:{...rec.vals},impactReview:rec.vals["vcs.gaps"],partRefs,authorization:"Held — exact nonpart versioning and authenticated release authority not qualified"}];
 });
}
/** Owner-controlled issue preparation, never an issued baseline. */
export function planOwnerIssueReview(rec:FlowRecord,files:Map<string,string>){
 const holds=["Authenticated engineering owner issue/amendment authority is not qualified.","Exact criterion/step member binding, actual configuration and calibration evidence require owner review."];
 const basis=rec.validationBases?.at(-1),path=flowPath(rec.flowId),raw=files.get(path),d=flowDef("TPL")!;
 if(rec.flow!=="TPL"||rec.status!=="open"||rec.vals["is.status"]==="Issued"||rec.sub["issue-the-plan"])holds.push("Historical or non-draft record; do not overwrite the baseline.");
 if(!raw||raw!==renderFlowNote(d,rec))holds.push("Save the current plan draft first.");
 if(!basis)return {holds:[...holds,"Capture exact scope first."],path,recordHash:flowDraftBaseline(raw??null),occurrences:[]};
 const source=validationBasisIssue(basis,files,rec.pick)||validationPlanSourceIssue(rec,files);
 if(source)holds.push(source);
 const rows=rec.rows.cases??[],coverage=validationCoverage(basis,rows);
 holds.push(...validationDraftProblems(basis,rows,rec.rows.validationGapSteps??[],rec.rows.validationChecks??[]));
 if(!coverage.selected.length)holds.push("No selected exact case occurrence.");
 const occurrences=coverage.selected.map(r=>{
  const key=validationOccurrenceKey(r);
  if(!r.occurrenceId||!r.sampleContext?.trim()||!r.applicability?.trim()||!r.initial?.trim()||!r.final?.trim()||!r.setupPin||r.setupAssessment!=="Reviewed compatible"||!r.setupPrerequisites?.trim())holds.push(key+": exact occurrence, sample/configuration, conditions and compatible pinned setup with prerequisites required.");
  return {key,caseUid:r.caseUid,caseHash:r.caseHash,casePath:r.casePath,setupPin:r.setupPin??"",sample:r.sampleContext??"",applicability:r.applicability??"",initial:r.initial??"",final:r.final??""};
 });
 return {holds:[...new Set(holds)],path,recordHash:flowDraftBaseline(raw??null),scopeHash:validationBasisHash(basis),occurrences};
}
