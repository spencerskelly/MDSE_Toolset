/* The Flow view (D-0169, WKB-076): one scrollable form per flow, drawn inside the Workbench panel. Plain DOM; vault
 * strings are set as text. The logic is in flows.ts. Saving goes through the host's applyPlan (compare-before-write, Undo). */
import {validationCoverage,validationGapReview,validationBasisHash,validationSetupIssue,captureValidationBasis,compareValidationBases,validationRelatedChanges,validationTargetMatches,validationDefinitionCatalog,validationDefinitionSelect,validationDefinitionSourceIssue,isDefinitionDraftFlow,validationRepeatCase,validationSelectPlanSetup,validationWithdrawSetup,validationOccurrenceKey} from "./validation_planning.ts";
import type {ValidationBasis,ValidationPin,ValidationLink,ValidationElementDelta} from "./validation_planning.ts";
import {captureSpecBasis,specProposalRow,SPC_ROWS,SPC_REFS,specifyProposalIssues} from "./specify.ts";
import {readNativeDefinition,nativeProcedureReferences,nextNativeStepId} from "./native_definition.ts";
import {procedureLineageStatus,procedureReferenceReviews,matchReferenceCopy,planProcedureRecovery,parseProcedureWitness,witnessedProposal} from "./native_lineage.ts";
import type {LineageRecoveryPin} from "./native_lineage.ts";
import {buildIndex} from "./index.ts";
import {captureChangeContext} from "./change_context.ts";
import type {ChangeIdentity,ChangeOccurrence} from "./change_context.ts";
import {captureChangeBasis,changeImpactRows,changeReference,changeProposalIssues,CHG_ROUTES,CHG_COMPAT,CHG_SOURCE_KINDS,CHG_IMPACT,CHG_REFS} from "./change_proposal.ts";
import { h } from "./ui.ts";
import type { Child } from "./ui.ts";
import type { ModelIndex } from "./index.ts";
import type { EditPlan,EdClasses } from "./edit.ts";
import {edDiff} from "./edit.ts";
import {NEW_CARRY,NEW_SPECS,captureNewReuse,initializeNewReuse,planNewChildRequest,planNewReuseDraft,newNumberState,planNewNumberRequest} from "./new_reuse.ts";
import {preliminaryPartReference} from "./numbering.ts";
import * as F from "./flows.ts";
import * as WR from "./work_requests.ts";
import * as X from "./ext_files.ts";
import * as V from "./views.ts";
import {outgoing} from "./index.ts";
import {redlineSourceChoices,redlineOpenPath,redlineCompletedRef,redlineWorkingCopies} from "./redlines.ts";

/** This computer's flow database (D-0170), when the host has one. Drafts are unsaved edits between submits. */
export interface FlowStore {
  saveDraft(rec: F.FlowRecord,baseline?:string|null): void;
  flush?(): Promise<void>;
  loadDraft(guid: string): { rec: F.FlowRecord; savedAt: string; baseline?:string|null } | null;
  draftReview?(guid:string):{state:string;detail:string}|null;
  removeDraft(guid: string): void;
  unsaved(): Array<{ guid: string; label: string; savedAt: string }>;
  openOn(element: string, exceptGuid: string): Array<{ flow_id: string; name: string; pick_title: string; record_path: string; author: string }>;
}
export interface FlowHost {
  files(): Map<string, string>;
  classes?():EdClasses;
  reviewedRequirementDraft?:boolean; // guarded desktop host only
  store?: FlowStore;
  /** registered 13-character author code, "" when none */
  author(): string;
  applyPlan(plan: EditPlan): Promise<{ message: string; undo: () => Promise<string> }>;
  /** open the flow's guide note (written from flow_guide.ts if missing or out of date) at a section heading */
  openGuide?(def: F.FlowDef, heading?: string): Promise<void>;
  /** D-0173: search this computer's folders for a drawing or datasheet and add it to the note (preview, Apply, Undo).
   * Resolves to the reference added, or null when the person closed the search. Desktop only. */
  attachExternal?(notePath: string, kind: X.ExtKind, o: { flowId: string; rev: string }): Promise<X.ExtRef | null>;
  /** open a referenced external file in the computer's default app */
  openExternal?(ref: X.ExtRef): Promise<void>;
  createRedlineCopy?(rec:F.FlowRecord,ref:X.ExtRef,expectedNote:string):Promise<{path:string;reused:boolean}>;
  openRedlineCopy?(rec:F.FlowRecord):Promise<void>;
  exportRedline?(rec:F.FlowRecord):Promise<{file:string;ref:X.ExtRef;removed:boolean}>;
  reconcileRedlineExport?(rec:F.FlowRecord):Promise<{file:string;ref:X.ExtRef;removed:boolean}>;
}
export interface FlowCtx {
  getIx(): ModelIndex | null;
  host: FlowHost;
  open(path: string): void;
  onRetarget?(path:string):void;
  /** report a message (and an undo) in the panel's status line */
  done(message: string, undo: (() => Promise<string>) | null): void;
}

interface Current { def: F.FlowDef; rec: F.FlowRecord; baseline:string|null }
let flowSubmitting=false;
let CUR: Current | null = null;
export const currentFlow = (): Current | null => CUR;
export const closeFlow = (): void => { if(!flowSubmitting)CUR = null; };

/** Start a new flow on the selected note. Returns an error message, or "" when started. */
export function beginFlow(defId: string, ix: ModelIndex | null, sel: string, host: FlowHost, now = new Date(), requestPath?:string): string {
  if(flowSubmitting)return "A flow submission is active; wait for its result.";
  RESTORED = "";
  const def = F.flowDef(defId); if (!def) return `Unknown flow ${defId}.`;
  const author = host.author();
  if (!author) return "Register your author code first (Bootstrap, or 99_System vault settings): a flow is signed with it.";
  const records = F.listFlows(host.files()).map((x) => x.rec);
  const raw=requestPath?host.files().get(requestPath):undefined, request=raw?WR.parseWorkRequest(raw):null;
  if(requestPath&&(!raw||!request||WR.requestPath(request)!==requestPath||request.flow!==defId))return "Request missing, changed or incompatible.";
  if(requestPath&&!host.store)return "Local draft storage is unavailable; request retained.";
  if(requestPath&&records.some(r=>r.requestRef?.path===requestPath))return "Work already exists for this request; reopen it from My work.";
  if(request&&defId==="REV"&&request.recipient&&request.recipient!==author)return "Review request is assigned to another local reviewer.";
  if(request&&defId!=="NEW"&&defId!=="REV"&&!ix?.notes.has(sel))return "Select the engineering target before starting this request.";
  const rec = F.startFlow(def, ix, defId!=="REV"&&ix?.notes.has(sel) ? sel : "", author, now, records), who = F.authorName(host.files(), author);
  if(defId==="SPC"){
    const basis=captureSpecBasis(buildIndex(host.files()),host.files(),rec.pick);
    if(!basis)return "Select an exact, uniquely identified engineering element before starting Specify.";
    rec.specBasis=basis;
  }
  if(isDefinitionDraftFlow(defId)){
    const issue=F.captureDefinitionContext(rec,host.files(),now);if(issue)return issue;
  }
  if(defId==="TPL"){
    // Fresh exact scope, not cached model labels. No implicit selection of candidate cases.
    rec.rows.reqs=[];rec.rows.cases=[];
    const issue=F.captureTestPlanContext(rec,host.files(),now);
    if(issue)return issue;
  }
  if(defId==="RDL")F.pinRedlineTarget(rec,host.files());
  for (const k of ["rs.by", "u.by","r.by"]) if (k in rec.vals && !rec.vals[k]) rec.vals[k] = who;            // Raised by, Tested by
  // Include private draft IDs so two local unfinished flows do not claim the same number.
  const local=(host.store?.unsaved()??[]).map(d=>host.store?.loadDraft(d.guid)?.rec).filter((x):x is F.FlowRecord=>!!x);
  if(requestPath&&local.some(r=>r.requestRef?.path===requestPath))return "A local draft already exists for this request; resume it from My work.";
  if(request&&requestPath&&raw)WR.seedRequestWork(rec,request,WR.requestReference(requestPath,raw));
  if(defId==="NEW"&&rec.pick&&ix)initializeNewReuse(rec,ix,host.files());
  rec.flowId=F.nextFlowId(def.id,now,[...records,...local]);
  if(local.some(d=>d.guid===rec.guid))return "Local flow GUID collision; start again.";
  try{host.store?.saveDraft(rec,null);}catch(e){return "Could not retain new local draft: "+(e instanceof Error?e.message:String(e));}
  CUR = { def, rec, baseline:null };
  return "";
}
/** Reopen a saved flow record; unsaved edits kept on this computer since its last save are restored. Returns an error message, or "". */
export function openFlowRecord(path: string, host: FlowHost): string {
  if(flowSubmitting)return "A flow submission is active; wait for its result.";
  const text = host.files().get(path); if (text === undefined) return `${path} is not in the vault.`;
  const rec = F.parseFlowNote(text), def = rec ? F.flowDef(rec.flow) : undefined;
  if (!rec || !def) return `${path} is not a flow record this Workbench can read.`;
  const d=host.store?.loadDraft(rec.guid),baseline=F.flowDraftBaseline(text);
  if(d){const review=host.store?.draftReview?.(rec.guid);if(d.baseline!==baseline||d.rec.flowId!==rec.flowId||d.rec.author!==host.author()||review?.state==="review")return "Local draft requires review in Workspace → Local drafts. Existing work preserved.";
    CUR={def,rec:d.rec,baseline};RESTORED=d.savedAt;
  }else {CUR={def,rec,baseline};RESTORED="";}
  return "";
}
/** Reopen a flow that was never submitted, from this computer's drafts. */
export function openDraft(guid: string, host: FlowHost): string {
  if(flowSubmitting)return "A flow submission is active; wait for its result.";
  const d = host.store?.loadDraft(guid), def = d ? F.flowDef(d.rec.flow) : undefined;
  if (!d || !def) return "That draft is no longer on this computer.";
  const review=host.store?.draftReview?.(guid),raw=host.files().get(F.flowPath(d.rec.flowId))??null,baseline=F.flowDraftBaseline(raw);
  if(review?.state==="review"||d.rec.author!==host.author()||(raw!==null?d.baseline!==baseline:d.baseline!==undefined&&d.baseline!==null))return review?.detail??"Draft baseline or author differs; preserve for review.";
  CUR = { def, rec: d.rec, baseline }; RESTORED = d.savedAt; return "";
}
let RESTORED = "";
/** The entries of the Flow drop-down: flows to start, by group, and saved flows to reopen. */
export function flowMenu(files: Map<string, string> | null, store?: FlowStore): { start: Array<{ group: string; items: Array<{ id: string; label: string }> }>; open: Array<{ path: string; label: string }>; drafts: Array<{ guid: string; label: string }> } {
  const start = F.FLOW_GROUPS.map((g) => ({ group: g, items: F.flowDefs().filter((d) => d.group === g).map((d) => ({ id: d.id, label: d.name })) }));
  const open = files ? F.listFlows(files).slice(0, 25).map(({ path, rec }) => ({ path, label: `${rec.flowId} · ${F.flowDef(rec.flow)?.name ?? rec.flow}${rec.pickTitle ? " · " + rec.pickTitle : ""}${rec.reviewRecommendation?" (recommendation; authorization held)":rec.changeProposal?" (submitted for review)":rec.status === "complete" ? (["RDL","CHG","REV"].includes(rec.flow)?" (historical completion; review)":" (complete)") : ""}` })) : [];
  const drafts = store ? store.unsaved().slice(0, 15).map((d) => ({ guid: d.guid, label: d.label })) : [];
  return { start, open, drafts };
}

/** Point-of-need inspection tied to the flow's own element, never global selection. */
export function flowElementTools(ix:ModelIndex|null,path:string,openNote:(p:string)=>void):HTMLElement{
 const n=ix?.notes.get(path);if(!ix||!n)return h("div",{class:"mut"},"Element unavailable");
 const link=(p:string,label:string)=>h("button",{class:"sm",type:"button",title:"Open note in editor tab",onclick:()=>openNote(p)},label);
 // Direct relationships only; this is a read-only model projection, not a released BOM assertion.
 const bom=V.bom(ix,path,1),unresolved=outgoing(ix,path).filter(e=>e.kind==="hasPart"&&!e.to);
 const used=V.whereUsed(ix,path,1);
 const section=(name:string,children:Child[])=>h("details",{},h("summary",{},name),...children);
 const clipped=(n:number)=>n>100?h("p",{class:"hint"},"First 100 shown; use the full model view for the remaining "+(n-100)+"."):null;
 return h("div",{class:"grp"},link(path,"Open note in tab"),
   section("Where used ("+used.tree.children.length+")",[
    ...used.tree.children.slice(0,100).map(r=>h("div",{class:"cnt"},r.path?link(r.path,r.label):r.label," · "+r.kind+(r.detail?" · "+r.detail:""))),
    clipped(used.tree.children.length),!used.tree.children.length?h("div",{class:"hint"},"No direct parent relationship observed."):null]),
   bom.length||unresolved.length?section("BOM ("+(bom.length+unresolved.length)+")",[
    h("div",{class:"hint"},"Direct model members; not proof of released BOM."),
    ...bom.slice(0,100).map(r=>h("div",{class:"cnt"},link(r.path,r.title)," · "+r.qty+" "+(r.unit||"EA"))),
    ...unresolved.slice(0,Math.max(0,100-bom.length)).map(r=>h("div",{class:"err"},"Unresolved member: "+r.toSymbol+" "+r.label)),
    clipped(bom.length+unresolved.length)]):null);
}
export const FLOW_STYLE = `
.mdfl .fhd{position:relative;border:1px solid var(--line);border-radius:8px;padding:8px 40px 8px 8px;margin:0 0 8px;background:var(--bg2)}
.mdfl .fhelp{position:absolute;top:6px;right:6px;width:26px;height:26px;border-radius:50%;border:1px solid var(--acc,#2557d6);background:var(--background-primary,#fff);color:var(--acc,#2557d6);font-weight:700;font-size:14px;line-height:22px;padding:0;cursor:pointer}
.mdfl .fhd .ids{font-size:11px;color:var(--mut);word-break:break-all}.mdfl .fhd .cnt{font-size:12px;margin-top:4px}
.mdfl details.fs{border:1px solid var(--line);border-radius:8px;margin:0 0 8px;padding:0 8px 8px}
.mdfl details.fs>summary{cursor:pointer;padding:6px 0;font-weight:600;display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.mdfl .chip{font-size:11px;font-weight:500;border-radius:999px;padding:1px 7px;border:1px solid var(--line)}
.mdfl .chip.ok{background:#e7f5ec;color:#1b7a3a;border-color:#9fd3b1}.mdfl .chip.st{background:#fff4e0;color:#8a5300;border-color:#f0c27a}
.mdfl .who{font-size:11.5px;color:var(--mut)}.mdfl .intro{font-size:12.5px;margin:4px 0 6px}
.mdfl .grp{margin:8px 0}.mdfl .grp>b{font-size:12px}.mdfl .grp.crit>b{color:var(--acc)}.mdfl .grp .cap{font-size:11.5px;color:var(--mut)}
.mdfl label.fl{display:block;font-size:12px;color:var(--mut);margin:6px 0 2px}.mdfl label.fl .req{color:#b3261e}
.mdfl input[type=text],.mdfl input[type=date],.mdfl select,.mdfl textarea{width:100%;box-sizing:border-box}.mdfl textarea{min-height:56px}
.mdfl .chg input,.mdfl .chg select,.mdfl .chg textarea{outline:2px solid #2557d6;outline-offset:-1px}.mdfl .was{font-size:11px;color:#2557d6}
.mdfl .ro{font-size:12.5px;padding:2px 0}.mdfl .hint{font-size:11px;color:var(--mut)}.mdfl .tag{font-size:10.5px;color:var(--mut);margin-left:4px}
.mdfl .tbl{overflow-x:auto;margin:6px 0}.mdfl table{border-collapse:collapse;font-size:12px;width:100%}.mdfl th,.mdfl td{border-top:1px solid var(--line);padding:2px 3px;text-align:left;vertical-align:top}
.mdfl td input,.mdfl td select{min-width:70px}.mdfl .yaml{font-family:var(--font-monospace,monospace);font-size:11.5px;border:1px solid var(--line);border-radius:6px;padding:4px 6px}
.mdfl .yaml .c{background:#e8efff}.mdfl .subrow{display:flex;gap:8px;align-items:center;margin-top:8px;padding-top:6px;border-top:1px dashed var(--line);font-size:12.5px}
.mdfl .err{color:#b3261e;font-size:12px}
.mdfl .fnote{position:sticky;top:0;z-index:5;display:flex;gap:8px;align-items:flex-start;justify-content:space-between;font-size:12.5px;padding:6px 8px;margin:0 0 8px;border:1px solid var(--line);border-left:3px solid var(--acc,#2557d6);border-radius:6px;background:var(--background-primary,#fff);color:var(--text-normal,inherit)}
.mdfl .bad input,.mdfl .bad select,.mdfl .bad textarea{outline:2px solid #b3261e;outline-offset:-1px}.mdfl .ctx>summary{cursor:pointer;font-size:12.5px;padding:4px 0}
`;

/** The view. It keeps its own element and redraws in place, so typing never loses focus. */
export function flowView(ctx: FlowCtx): HTMLElement {
  const root = h("div", { class: "mdfl" });
  const open = new Set<string>();
  let changeView:{guid:string;at:string;context:ReturnType<typeof captureChangeContext>}|null=null;
  // Exact snapshot references keep repeated UI redraws cheap without assuming a host Map is immutable.
  let validationView:{guid:string;target:string;files:Map<string,string>;ix:ModelIndex;live:ValidationBasis|null;selectedBasis:number}|null=null;
  let planningOpen = false, renderedGuid = "";
  let planningElement:HTMLDetailsElement|null=null;
  const sectionElements=new Map<string,HTMLDetailsElement>();
  /** The last refused Submitted tick: shown beside that tick and on the fields it names, not at the top of the form. */
  let refused: { guid: string; key: string; error: string; fields: Map<string, string> } | null = null;
  let contextOpen: boolean | null = null;
  let note = "", busy = false, rdlStage="", rdlGuid="", targetSearch="", newSearch="", newSearchGuid="",spSearch="";
  const scrollBox = (): HTMLElement | null => { let e: HTMLElement | null = root.parentElement; while (e && e.scrollHeight <= e.clientHeight) e = e.parentElement; return e; };
  const redraw = (): void => {
    // Read actual disclosure state before replacement: native toggle events are
    // queued and can arrive after a host refresh has detached the old nodes.
    const guid=CUR?.rec.guid??"";
    if(guid!==renderedGuid){open.clear();planningOpen=false;refused=null;contextOpen=null;renderedGuid=guid;
      if(CUR){const secs=F.flowSections(CUR.def),first=secs.find(s=>F.submittable(s)&&F.sectionState(CUR!.def,CUR!.rec,s)!=="submitted")??secs[0];if(first)open.add(first.key);}
    }else{
      if(planningElement)planningOpen=planningElement.open;
      for(const [key,d] of sectionElements){if(d.open)open.add(key);else open.delete(key);}
    }
    planningElement=null;sectionElements.clear();
    const sb=scrollBox(),top=sb?.scrollTop??0;const body=draw().filter((c):c is Node|string=>!!c);
    // The message stays in view wherever the engineer is in a long form.
    if(note&&CUR)body.unshift(h("div",{class:"fnote",role:"status"},h("span",{},note),h("button",{class:"sm","aria-label":"Dismiss message",onclick:()=>{note="";redraw();}},"×")));
    root.replaceChildren(...body);if(sb)sb.scrollTop=top;
  };
  // Typing never rebuilds the form: a rebuild while focus moves to the next field or a button would lose the focus
  // or swallow the click. Text fields update their own "changed" mark; the rest of the form catches up on the next
  // button or menu action, all of which redraw.

  function draw(): Child[] {
    if (!CUR) return [h("div", { class: "mut" }, "Choose a flow from the Flow menu beside the work areas. It starts on the note selected here.")];
    const { def, rec } = CUR, ix = ctx.getIx(), secs = F.flowSections(def);
    if(def.id==="RDL")return redlineTask(def,rec,ix);
    if(def.id==="REV")return reviewTask(def,rec,ix);
    const subs = secs.filter(F.submittable), done = subs.filter((s) => F.sectionState(def, rec, s) === "submitted").length;
    const changed = Object.keys(rec.base).filter((k) => (rec.vals[k] ?? "") !== rec.base[k]).length;
    const missing = subs.reduce((a, s) => a + F.missingRequired(def, rec, s).length, 0), review=F.flowReviewFields(def,rec);
    const saved = ctx.host.files().has(F.flowPath(rec.flowId));
    const help = ctx.host.openGuide ? h("button", { class: "fhelp", "aria-label": "How to complete this flow", title: "How to complete this flow: the guide for each section",
      onclick: () => { const first = subs.find((s) => F.sectionState(def, rec, s) !== "submitted"), i = first ? secs.indexOf(first) : -1;
        ctx.host.openGuide!(def, i >= 0 ? `${i + 1}. ${first!.title}` : undefined).catch((e) => { note = "Could not open the guide: " + String((e as Error)?.message ?? e); redraw(); }); } }, "?") : null;
    const planTarget=(def.id==="TPL"||isDefinitionDraftFlow(def.id))?rec.validationBases?.at(-1)?.pins.find(p=>p.path===rec.pick):undefined;
    const observedTarget=rec.pick?ix?.notes.get(rec.pick):undefined;
    const targetMismatch=!!planTarget&&(!observedTarget||observedTarget.uid!==planTarget.uid||[...ix!.notes.values()].filter(n=>n.uid===planTarget.uid).length!==1);
    const liveTarget=targetMismatch?undefined:observedTarget;
    const original=rec.requestRef?WR.readRequestReference(rec.requestRef,ctx.host.files()):null;
    const head = h("div", { class: "fhd" }, help,
      h("div", {}, h("b", {}, `${def.name} flow`), " ", h("span", { class: "chip" + (rec.status === "complete" ? " ok" : "") }, rec.flow==="CHG"&&rec.changeProposal?"Submitted for review":rec.flow==="CHG"&&rec.status==="complete"?"Historical form completion":rec.status === "complete" ? "All sections submitted" : "Open")),
      h("div", { class: "ids" }, rec.flowId),
      h("div", { class: "cnt" }, "Works on: ", rec.pick ? (targetMismatch?h("span",{},rec.pickTitle||rec.pick," · exact current target unavailable"):h("a", { href: "#", onclick: (e: Event) => { e.preventDefault(); ctx.open(rec.pick); } }, liveTarget?.title || rec.pickTitle || rec.pick)) : h("i", {}, "nothing selected"), h("span", { class: "mut" }, ` (${def.pick})`)),
      liveTarget?h("div",{class:"cnt"},"Current model target: "+[liveTarget.meta.partNumber,liveTarget.meta.revision,liveTarget.meta.description].filter(Boolean).join(" · ")):null,
      liveTarget?flowElementTools(ix,rec.pick,ctx.open):null,
      h("div", { class: "cnt" }, "Next: "+(rec.flow==="CHG"?(rec.changeProposal?"Review & approve (separate)":rec.status==="complete"?"Inspect historical evidence":rec.changeBasis?"Prepare and submit exact proposal":"Capture exact target"):subs.find(s=>F.sectionState(def,rec,s)!=="submitted")?.title??"Review completed work")),
      h("div", { class: "cnt mut" }, `${done} of ${subs.length} sections submitted`+(saved?" · Saved record":ctx.host.store?" · Local draft":" · Unsaved")),
      h("details",{},h("summary",{},"Record details & navigation"),
      h("div", { class: "ids" },"GUID "+rec.guid),
      h("div", { class: "cnt" }, `${changed} fields changed · ${missing} required fields empty · ${review.length} deferred for review`),
      h("div", { class: "cnt mut" }, (saved ? `Saved as ${F.flowPath(rec.flowId)}. Each submit saves it again.` : "Not saved yet. The first submitted section saves the flow.") + (ctx.host.store ? " Edits in between are kept on this computer." : "")),
      h("div", { class: "acts2" },
        saved ? h("button", { class: "sm", onclick: () => ctx.open(F.flowPath(rec.flowId)) }, "Open the record note") : null,
        h("button", { class: "sm", onclick: () => { for (const d of sectionElements.values())d.open=true; redraw(); } }, "Expand all"),
        h("button", { class: "sm", onclick: () => { for (const d of sectionElements.values())d.open=false; redraw(); } }, "Collapse all"),
        h("button", { class: "sm", onclick: () => { if(flowSubmitting)return;closeFlow(); ctx.done("Flow closed. Reopen your saved record or local draft from My work.", null); } }, "Close flow"))),
      RESTORED ? h("div", { class: "cnt" }, `Restored unsaved edits from this computer (${RESTORED.slice(0, 16).replace("T", " ")}).`) : null,
      review.length ? h("div",{class:"err"},"Outstanding review: "+review.map(f=>f.label).join("; ")+". The flow cannot complete until resolved.") : null,
      rec.requestRef?h("details",{},h("summary",{},"Original request · "+(original?.urgency??"review required")),original?h("div",{},h("p",{style:"white-space:pre-wrap"},original.description),h("p",{},"Requested target: "+[original.pn,original.revision,original.partWording].filter(Boolean).join(" · ")),h("p",{},"Requested by "+F.authorName(ctx.host.files(),original.requester)+(original.recipient?" · For "+F.authorName(ctx.host.files(),original.recipient):"")),h("p",{},[original.urgencyReason,original.neededBy?"Needed by "+original.neededBy:""].filter(Boolean).join(" · ")),...WR.requestFields(def).filter(f=>original.values[f.id]).map(f=>h("p",{style:"white-space:pre-wrap"},f.label+": "+original.values[f.id])),h("div",{class:"ids"},rec.requestRef!.path)):h("div",{class:"err"},"Original request unavailable or changed. Submission is held.")):null,
      ...others(rec),
      !rec.pick && def.id !== "NEW" ? h("div", { class: "err" }, `No note was selected when this flow started. It expects: ${def.pick}.`) : null);
    if((def.id==="SPC"||def.id==="CHG")&&liveTarget&&["Requirement","Verification","Procedure","Setup","Failure Mode"].includes(liveTarget.type)&&!liveTarget.meta.partNumber){
      const handoffs=F.nativeNonpartHandoffs(ctx.host.files(),rec.pick,def.id);
      return [head,h("div",{class:"grp"},h("b",{},"Native nonpart scope · proposal inspection"),h("p",{class:"hint"},"No PN or CL1/CL2 assigned. Inspect current checked handoffs from the definition flow. Controlled submission/release remains held pending versioning and authenticated role qualification."),...handoffs.map(p=>h("details",{},h("summary",{},p.path),h("button",{class:"sm",onclick:()=>ctx.open(p.path)},"Open checked proposal"),h("pre",{style:"white-space:pre-wrap"},JSON.stringify(p,null,2)))),!handoffs.length?h("p",{},"No current checked definition proposal with this handoff route. Prepare it in Requirements, FMEA or Verification definition first."):null)];
    }
    if(def.id==="SPC"&&rec.status==="complete"&&!rec.specBasis)return [head,h("p",{class:"hint"},"Historical completed Specify record retained read-only. Start a fresh Specify review if needed."),h("button",{class:"sm",onclick:()=>ctx.open(F.flowPath(rec.flowId))},"Open historical record")];
    if(def.id==="SPC"&&rec.author!==ctx.host.author())return [head,h("p",{class:"hint"},"Other-author specification record is read-only."),h("button",{class:"sm",onclick:()=>ctx.open(F.flowPath(rec.flowId))},"Open saved record")];
    if(isDefinitionDraftFlow(def.id)){
      const ro=rec.status!=="open"||rec.author!==ctx.host.author()||rec.flow==="FME"&&!!rec.vals["fme.ratingMode"]&&rec.vals["fme.ratingMode"]!=="Unrated — review pending";
      return [head,h("p",{class:"hint"},"Reusable definition proposal; checked existing Draft Requirement wording, a Procedure version or a first Setup / Failure Mode section can be explicitly applied on guarded desktop. No approval, result or plan is created."),contextFold(rec,validationCard(rec,ro)),ro?h("div",{},h("p",{class:"hint"},"Other-author or historical draft is read-only."),saved?h("button",{class:"sm",onclick:()=>ctx.open(F.flowPath(rec.flowId))},"Open retained record"):null):null,...(ro?[definitionCatalog(rec,true)]:secs.map((s,i)=>section(def,rec,s,i,ix)))];
    }
    if(def.id==="TPL"){
      if(rec.status==="complete"||rec.vals["is.status"]==="Issued"||rec.sub["issue-the-plan"]||rec.author!==ctx.host.author())return [head,h("p",{class:"hint"},"Historical, issued or other-author plan is read-only. Open the retained record; no issue authorization is inferred. An owner-approved amendment must preserve the prior version, delta, reason, affected occurrences and fresh pins; no amendment write or delegation is enabled."),saved?h("button",{class:"sm",onclick:()=>ctx.open(F.flowPath(rec.flowId))},"Open retained record"):null,validationCard(rec,true)];
      return [head,contextFold(rec,validationCard(rec)),...secs.map((s,i)=>section(def,rec,s,i,ix))];
    }
    if(def.id==="CHG"){
      if(rec.status==="complete"||rec.changeProposal||rec.author!==ctx.host.author())return [head,h("p",{class:"hint"},rec.changeProposal?"Submitted proposal is retained read-only. Open the saved note for review; no actual ECO approval or publication.": "Historical or other-author form retained read-only."),saved?h("button",{class:"sm",onclick:()=>ctx.open(F.flowPath(rec.flowId))},"Open saved record"):null,
        saved&&rec.changeProposal&&rec.author!==ctx.host.author()?h("button",{class:"sm",onclick:()=>{
          const result=F.reviewSource(ctx.host.files(),F.flowPath(rec.flowId));if("error" in result){note=result.error;redraw();return;}
          const draft=beginFlow("REV",ix,"",ctx.host);if(draft||!CUR){note=draft||"Unable to create review draft";redraw();return;}
          CUR.rec.reviewBasis=result.basis;CUR.rec.pick=result.basis.target;CUR.rec.pickTitle=result.rec.pickTitle;touched();redraw();
        }},"Start review of this exact proposal"):null,changeContextCard(rec)];
      const planning=h("details",{class:"change-planning"},h("summary",{},"Existing planning sections (optional detail; original gates retained)"),...secs.map((sec,i)=>section(def,rec,sec,i,ix))) as HTMLDetailsElement;
      planning.open=planningOpen;planningElement=planning;
      return [head,changePreparationCard(def,rec,ix),changeContextCard(rec),planning];
    }
    return [head, def.id==="NEW"?newPartSearch(rec,ix,original):null,def.id==="NEW"?newRapidDefinition(rec,ix):null,...secs.map((s, i) => section(def, rec, s, i, ix))];
  }

  /** The linked-context comparison, folded to one line while nothing differs, so the first field stays in view. */
  function contextFold(rec:F.FlowRecord,card:HTMLElement):HTMLElement{
    const b=rec.validationBases?.at(-1),live=validationView?.guid===rec.guid?validationView.live:null;
    if(!b)return card;
    const same=!!live&&validationBasisHash(b)===validationBasisHash(live),findings=b.issues.length;
    const d=h("details",{class:"ctx"},h("summary",{},(same?"Linked items unchanged since this draft started":"Linked items changed or unavailable — review")+" · "+b.pins.length+" item(s)"+(findings?" · "+findings+" finding(s) to review":"")),card) as HTMLDetailsElement;
    d.open=contextOpen??!same;
    d.addEventListener("toggle",()=>{if(d.isConnected)contextOpen=d.open;});
    return d;
  }
  function validationCard(rec:F.FlowRecord,readOnly=false):HTMLElement{
    const isDef=isDefinitionDraftFlow(rec.flow),capture=isDef?F.captureDefinitionContext:F.captureTestPlanContext;
    const b=rec.validationBases?.at(-1),box=h("div",{class:"fhd"},h("b",{},readOnly?"Validation context · retained record":"Validation context · draft"),h("p",{class:"hint"},"Compare retained context with the current model. Review evidence; the draft changes only when you explicitly capture and select."));
    if(!b){
      box.append(h("p",{class:"hint"},"No retained scope capture in this record."));
      if(!readOnly)box.append(h("button",{class:"sm",onclick:()=>{const err=capture(rec,ctx.host.files());note=err||"Captured scope.";if(!err)touched();redraw();}},"Capture exact scope"));
      return box;
    }
    const files=ctx.host.files();
    const prior=validationView, samePlan=prior?.guid===rec.guid&&prior.target===rec.pick;
    if(!prior||!samePlan||prior.files.size!==files.size||[...files].some(([path,raw])=>prior.files.get(path)!==raw)){
      const index=buildIndex(files);
      validationView={guid:rec.guid,target:rec.pick,files:new Map(files),ix:index,live:captureValidationBasis(files,rec.pick,index),selectedBasis:samePlan&&prior?prior.selectedBasis:rec.validationBases!.length-1};
    }
    const {ix,live}=validationView!;
    const changes=validationRelatedChanges([...rec.validationBases!,...(live&&validationTargetMatches(b,live)?[live]:[])],F.listFlows(files));
    const cover=validationCoverage(b,rec.rows.cases??[]),pin=(p:string)=>b.pins.find(n=>n.path===p);
    const counts=new Map<string,number>();for(const n of ix.notes.values())counts.set(n.uid,(counts.get(n.uid)??0)+1);
    const pinLink=(p:ValidationPin|undefined,fallback:string)=>{
      const label=p?[p.id,p.title,p.revision].filter(Boolean).join(" · "):fallback;
      const n=p?ix.notes.get(p.path):null;
      return p&&n?.uid===p.uid&&counts.get(p.uid)===1?h("a",{href:"#",title:"Open current note; not historical source bytes",onclick:(e:Event)=>{e.preventDefault();ctx.open(p.path);}},label):h("span",{},label," · current exact path/UID unavailable");
    };
    const link=(p:string)=>pinLink(pin(p),p);
    const compare=h("div",{}),basisChoice=h("select",{"aria-label":"Compare from retained scope capture"},...rec.validationBases!.map((x,i)=>h("option",{value:String(i),selected:i===Math.min(validationView!.selectedBasis,rec.validationBases!.length-1)},(i===rec.validationBases!.length-1?(isDef?"Latest captured basis":"Latest plan basis"):i===0?"Original basis":"Basis "+(i+1))+" · "+(rec.validationCaptureInfo?.[i]?.at??"")))) as HTMLSelectElement;
    const liveLink=(basis:ValidationBasis,p:string)=>pinLink(basis.pins.find(n=>n.path===p),p);
    const renderTrace=(basis:ValidationBasis,l:ValidationLink)=>h("div",{},liveLink(basis,l.from)," → "+l.kind+" → ",liveLink(basis,l.to)," ",h("span",{class:"hint"},l.via+" · source "),liveLink(basis,l.owner));
    const drawComparison=()=>{
      const before=rec.validationBases![Number(basisChoice.value)]??b;
      const delta=live?compareValidationBases(before,live):null;
      if(!live||!delta){compare.replaceChildren(h("p",{class:"err"},"Current exact target is missing, ambiguous or has a different UID. Historical context is retained; do not substitute another target."));return;}
      const changed=delta.elements.filter(x=>x.status!=="Unchanged");
      const hasDelta=validationBasisHash(before)!==validationBasisHash(live);
      const fields=(x:ValidationElementDelta)=>x.fields.map(f=>h("div",{class:"grp"},h("b",{},f.label),h("div",{class:"hint",style:"white-space:pre-wrap"},"Plan: "+(f.before||"(not recorded)")),h("div",{style:"white-space:pre-wrap"},"Current: "+(f.current||"(not recorded)"))));
      const row=(x:ValidationElementDelta)=>{
        const p=x.current??x.before!,old=x.before,now=x.current;
        const neighbours=(basis:ValidationBasis,path:string)=>basis.links.filter(l=>l.from===path||l.to===path||l.owner===path);
        return h("details",{class:"grp"},h("summary",{},x.status+" · "+p.type+" · "+p.id+" "+p.title+(p.revision?" · "+p.revision:"")),
          pinLink(p,p.path),h("div",{class:"hint"},"UID "+p.uid),
          old?h("div",{class:"hint"},"Plan source: "+old.path+" · SHA-256 "+old.hash):null,
          now?h("div",{class:"hint"},"Current source: "+now.path+" · SHA-256 "+now.hash):null,
          ...fields(x),x.status==="Source changed"&&!x.fields.length?h("p",{class:"hint"},"Source bytes changed outside the displayed parameter headings; inspect current note. No impact is inferred."):null,
          ...(!x.fields.length?Object.entries(p.details).filter(([,v])=>v).map(([k,v])=>h("p",{style:"white-space:pre-wrap"},k+": "+v)):[]),
          old?h("details",{},h("summary",{},"Plan relationships"),...neighbours(before,old.path).map(l=>renderTrace(before,l))):null,
          now?h("details",{},h("summary",{},"Current relationships"),...neighbours(live,now.path).map(l=>renderTrace(live,l))):null);
      };
      const statusFilter=h("select",{"aria-label":"Filter comparison by change"},...["Changes only","All elements","Newly related","Source changed","Path changed","No longer in trace","Unchanged"].map(v=>h("option",{value:v,selected:v===(changed.length?"Changes only":"All elements")},v))) as HTMLSelectElement;
      const typeFilter=h("select",{"aria-label":"Filter comparison by element type"},...["All types",...new Set(delta.elements.map(e=>(e.current??e.before!).type))].map(v=>h("option",{value:v},v))) as HTMLSelectElement;
      const list=h("div",{}),resultCount=h("p",{class:"hint"});let page=0;
      const prev=h("button",{class:"sm",onclick:()=>{page--;filter();}},"Previous"),next=h("button",{class:"sm",onclick:()=>{page++;filter();}},"Next");
      const filter=()=>{const filtered=delta.elements.filter(e=>(statusFilter.value==="All elements"||statusFilter.value==="Changes only"&&e.status!=="Unchanged"||e.status===statusFilter.value)&&(typeFilter.value==="All types"||(e.current??e.before!).type===typeFilter.value));page=Math.max(0,Math.min(page,Math.ceil(filtered.length/40)-1));const start=page*40,end=Math.min(start+40,filtered.length);resultCount.textContent=(filtered.length?(start+1)+"–"+end+" of "+filtered.length:"No")+" matching element(s). Expand one to inspect parameters and related elements.";list.replaceChildren(...filtered.slice(start,end).map(row));(prev as HTMLButtonElement).disabled=page===0;(next as HTMLButtonElement).disabled=end>=filtered.length;};
      const reset=()=>{page=0;filter();};statusFilter.addEventListener("change",reset);typeFilter.addEventListener("change",reset);filter();
      compare.replaceChildren(h("p",{class:hasDelta?"err":"hint"},hasDelta?"Current bounded trace differs from the selected retained basis. Review before using the draft.":"Current bounded trace matches the selected basis."),
        h("p",{},changed.length+" changed/new/removed element(s) · "+delta.addedLinks.length+" new relationship witness(es) · "+delta.removedLinks.length+" removed witness(es)"),
        h("div",{class:"acts2"},statusFilter,typeFilter),resultCount,list,h("div",{class:"acts2"},prev,next),
        h("details",{},h("summary",{},"Added relationships ("+delta.addedLinks.length+")"),...delta.addedLinks.map(l=>renderTrace(live,l))),
        h("details",{},h("summary",{},"Removed relationships ("+delta.removedLinks.length+")"),...delta.removedLinks.map(l=>renderTrace(before,l))),
        ...delta.newIssues.map(x=>h("p",{class:"err"},"New review finding: "+x)),
        ...delta.resolvedIssues.map(x=>h("p",{class:"hint"},"Previous finding no longer emitted (not a resolution decision): "+x)));
    };
    basisChoice.addEventListener("change",()=>{validationView!.selectedBasis=Number(basisChoice.value);drawComparison();});drawComparison();
    box.append(h("b",{},isDef?"Changes since capture":"Changes since planning"),h("label",{},"Compare from ",basisChoice),compare,
      h("button",{class:"sm",onclick:()=>{if(validationView)validationView.files=new Map();redraw();}},"Refresh comparison (no write)"));
    if(!readOnly)box.append(h("button",{class:"sm",onclick:()=>{
        const before=rec.validationBases?.length??0,err=capture(rec,ctx.host.files());
        if(err)note=err;else{if(validationView)validationView.selectedBasis=rec.validationBases!.length-1;note=(rec.validationBases?.length??0)>before?"Captured a new working-tree basis; previous captures and selections retained. Review and resubmit affected sections.":"Captured basis is current.";touched();}
        redraw();
      }},"Capture current scope"));
    box.append(h("details",{},h("summary",{},"Documented change records ("+changes.length+")"),
        h("p",{class:"hint"},"Saved Change records with a recorded target or scope UID overlapping the plan's retained/current trace. These are candidates to review, not confirmed impact, approval or implementation. Linked ECO and Issue model notes are included in the comparison above."),
        ...changes.map(c=>h("div",{class:"grp"},h("a",{href:"#",onclick:(e:Event)=>{e.preventDefault();ctx.open(c.path);}},c.id+" · "+c.title),
          h("p",{class:"hint"},c.recordState),c.reason?h("p",{style:"white-space:pre-wrap"},c.reason):null,c.verification?h("p",{style:"white-space:pre-wrap"},"Recorded verification intent: "+c.verification):null,
          ...c.matches.map(m=>h("div",{class:"hint"},m.kind+": "+m.path+" · "+m.revision+" · UID "+m.uid))))));
    if(isDef){
      box.append(h("details",{},h("summary",{},"Retained native relationship evidence"),...b.links.map(l=>renderTrace(b,l))),...b.issues.map(x=>h("p",{class:"err"},x)));
      return box;
    }
    const reqCards=cover.requirements.map(r=>h("div",{class:"grp"},link(r.path),h("div",{class:"hint"},r.planned.length?"Selected case(s):":r.candidates.length?"Review: no selected case. Candidates:":"Gap: no explicitly linked case."),...(r.planned.length?r.planned:r.candidates).map(p=>h("div",{},link(p)))));
    const assets=[...b.risks,...b.cases,...b.procedures,...b.setups].map(p=>h("div",{class:"grp"},h("div",{},pin(p)?.type??""," · ",link(p)),...Object.entries(pin(p)?.details??{}).filter(([,v])=>v).map(([k,v])=>h("div",{class:"hint",style:"white-space:pre-wrap"},k+": "+v))));
    box.append(h("p",{class:"hint"},"Retained latest planning basis · "+(rec.validationCaptureInfo?.at(-1)?.at??"") +" · SHA-256 "+validationBasisHash(b)),
      h("p",{},cover.requirements.filter(r=>r.planned.length).length+" of "+cover.requirements.length+" retained requirements have a selected linked case (applicability and execution NOT established)."),
      h("details",{},h("summary",{},"Planned requirements and coverage"),...reqCards),
      h("details",{},h("summary",{},"Planned failure modes, cases, procedures and setups"),...assets),
      h("details",{},h("summary",{},"Retained relationship evidence"),...b.links.map(l=>renderTrace(b,l))),
      ...b.issues.map(x=>h("p",{class:"err"},x)),
      ...cover.unresolved.map(r=>h("p",{class:"err"},"Selected row needs exact current case identity: "+(r.test||r.caseUid||"(unnamed)"))),
      ...cover.selected.filter(r=>validationSetupIssue(b,r)).map(r=>h("p",{class:"err"},r.caseUid+": "+validationSetupIssue(b,r))),
      h("details",{},h("summary",{},"Setup and operational state sequence review"),
        ...cover.selected.map((r,i)=>h("p",{},String(i+1)+". "+validationOccurrenceKey(r)+" · "+(r.setup||"Unknown setup")+" · ",link(r.casePath!)," · "+(r.initial||"missing initial state")+" → "+(r.final||"missing final state"))),
        ...validationGapReview(rec.rows.cases??[]).map(g=>h("p",{class:"hint"},g.after+" → "+g.before+": "+g.reason)),
        h("p",{class:"hint"},"Reorder case rows in Choose the test cases. Record reviewed gap steps under Set up the canvas. Grouping is a planning aid, not an executable or qualified sequence.")));
    return box;
  }
  function reviewTask(def:F.FlowDef,rec:F.FlowRecord,ix:ModelIndex|null):Child[]{
    const files=ctx.host.files(), mine=rec.author===ctx.host.author(),saved=files.has(F.flowPath(rec.flowId)),b=rec.reviewBasis;
    const link=(p:string,label:string)=>h("button",{class:"sm",type:"button",onclick:()=>ctx.open(p)},label);
    const action=(label:string,fn:()=>void,disabled=false)=>h("button",{class:"sm",type:"button",disabled:disabled||busy||!mine||saved||undefined,onclick:fn},label);
    const original=rec.requestRef?WR.readRequestReference(rec.requestRef,files):null;
    const requestCard=(r:WR.WorkRequest|null,path:string)=>h("details",{},h("summary",{},"Original request"),r?h("div",{},h("p",{style:"white-space:pre-wrap"},r.description),h("p",{},[r.requester,r.recipient,r.pn,r.revision,r.partWording,r.urgency,r.urgencyReason,r.neededBy].filter(Boolean).join(" · ")),...Object.entries(r.values).map(([k,v])=>h("p",{},k+": "+v))):h("p",{class:"err"},"Original request unavailable or changed."),link(path,"Open original request"));
    const header=h("div",{class:"fhd"},ctx.host.openGuide?h("button",{class:"fhelp",onclick:()=>ctx.host.openGuide!(def).catch(e=>{note=String(e);redraw();})},"?"):null,h("b",{},"Review and approve"),h("div",{class:"ids"},rec.flowId),h("p",{class:"hint"},rec.reviewRecommendation?"Local recommendation recorded · AUTHORIZATION HELD":saved?"Historical Review record — not authenticated approval":"Local review preparation only. No ECO, approval, release or publication."),rec.requestRef?requestCard(original,rec.requestRef.path):null,h("button",{class:"sm",onclick:()=>{closeFlow();ctx.done("Review closed; retained draft or evidence remains.",null);}},"Close flow"));
    if(saved&&!rec.reviewRecommendation)return [header,link(F.flowPath(rec.flowId),"Open historical record")];
    if(!b){
      const rawPath=h("input",{type:"text",placeholder:"Exact CHG record path", "aria-label":"Exact Change proposal path"}) as HTMLInputElement;
      const choose=(path:string)=>{const result=F.reviewSource(files,path);if("error" in result){note=result.error;redraw();return;}if(result.basis.author===rec.author){note="You cannot review your own proposal.";redraw();return;}rec.reviewBasis=result.basis;rec.pick=result.basis.target;rec.pickTitle=result.rec.pickTitle;rec.vals["rev.role"]="";rec.vals["rev.read"]="";rec.vals["rev.decision"]="";rec.vals["rev.rationale"]="";touched();redraw();};
      const proposals=F.listFlows(files).filter(x=>x.rec.flow==="CHG"&&x.rec.changeProposal);
      return [header,h("b",{},"Select exact submitted Change proposal"),h("p",{class:"hint"},"A selected part or an ECO is not proposal evidence. Select the exact record; stale/ambiguous proposals hold."),...proposals.slice(0,25).map(x=>h("div",{class:"cnt"},x.rec.flowId+" · "+x.rec.pickTitle,link(x.path,"Open proposal"),action("Select proposal",()=>choose(x.path),x.rec.author===rec.author))),rawPath,action("Select exact path",()=>choose(rawPath.value.trim()))];
    }
    const result=F.reviewSource(files,b.path),source="rec" in result?result.rec:null,exact=source&&"basis" in result&&JSON.stringify(result.basis)===JSON.stringify(b);
    const choice=(label:string,key:string,opts:string[])=>h("label",{class:"fl"},label,h("select",{"aria-label":label,disabled:saved||!mine||undefined,onchange:(e:Event)=>{rec.vals[key]=(e.target as HTMLSelectElement).value;touched();redraw();}},...["",...opts].map(o=>h("option",{value:o,selected:o===(rec.vals[key]??"")||undefined},o||"Choose…"))));
    const rationale=h("textarea",{"aria-label":"Review rationale and findings",disabled:saved||!mine||undefined}) as HTMLTextAreaElement;rationale.value=rec.vals["rev.rationale"]??"";rationale.oninput=()=>{rec.vals["rev.rationale"]=rationale.value;touched();};
    const context=h("div",{class:"grp"},h("b",{},"Exact proposal and target"),h("p",{},b.flowId+" · "+b.pn+" · "+(b.revision||"master")+" · "+b.route),h("p",{class:"ids"},"UID "+b.uid+" · proposal SHA-256 "+b.proposalHash),h("p",{class:"ids"},b.path+" · "+b.guid+" · SHA-256 "+b.recordHash),link(b.path,"Open pinned proposal"),link(b.target,"Open target note in tab"),flowElementTools(ix,b.target,ctx.open),
      !exact?h("p",{class:"err"},"Review held: "+("error" in result?result.error:"Pinned bytes or scope differ.")):null,
      exact&&source?h("div",{},h("p",{},"Author "+source.author+" · Proposed owner "+b.owner),
        source.requestRef?requestCard(WR.readRequestReference(source.requestRef,files),source.requestRef.path):null,
        ...[["Original change intent","rs.stmt"],["Scope","eco.scope"],["Route rationale","chg.routeReason"],["Compatibility","chg.compat"],["Compatibility rationale","chg.compatReason"],["FFF","eco.fff"],["Effectivity","chg.effectivity"],["Previous revision","chg.priorLabel"],["Revision evidence","chg.priorEvidence"],["Proposed revision","p.new"],["Model and interface impact","chg.impactReason"],["Verification plan","chg.verify"],["Operations / ERP","chg.operations"],["Documents","chg.documents"],["Concurrency","chg.concurrent"]].map(([label,k])=>h("p",{style:"white-space:pre-wrap"},label+": "+(source.vals[k!]||"Not recorded"))),
        h("details",{},h("summary",{},"Pinned scope and linked context"),...(source.changeBasis?.scope??[]).map(row=>h("div",{},row.path+" · "+row.pn+" "+row.revision+" · SHA-256 "+row.hash,link(row.path,"Open note")))),
        h("details",{},h("summary",{},"Native occurrence dispositions"),...(source.rows[CHG_IMPACT]??[]).map(row=>{const o=source.changeBasis?.occurrences.find(x=>x.key===row.key);return h("div",{},h("p",{},row.owner+" / "+row.member+" · "+row.decision+" · "+row.reason+" · pin "+row.pin+" · Qty "+o?.quantity+" "+o?.unit+" · Ref des "+o?.refDes+" · effectivity "+o?.effectiveFrom+" to "+o?.effectiveTo),link(row.owner!,"Open owner"),link(row.target!,"Open member"));})),
        h("details",{},h("summary",{},"Source evidence and applicability"),...(source.rows[CHG_REFS]??[]).map(r=>h("div",{},h("p",{},r.kind+" · "+r.decision+" · "+r.purpose+" · "+r.applicability+" · SHA-256 "+r.hash),link(r.path!,"Open exact source")))),
        h("details",{},h("summary",{},"Proposed reviewer assignments (local hints)"),...(source.rows.appr??[]).map(r=>h("p",{},r.d+" · "+(r.a||"Unassigned")+" · Needed "+r.n))),
        h("details",{},h("summary",{},"Other recorded recommendations — not approvals"),...F.listFlows(files).filter(x=>x.rec.flow==="REV"&&x.rec.reviewBasis?.guid===b.guid&&x.rec.reviewBasis.proposalHash===b.proposalHash&&x.rec.reviewRecommendation&&x.rec.guid!==rec.guid).map(x=>h("div",{},h("p",{},[x.rec.author,x.rec.vals["rev.role"],x.rec.vals["rev.decision"],F.reviewFlowIssue(x.rec,files)||"Authorization held"].join(" · ")),link(x.path,"Open recommendation"))))):

        null);
    if(saved||!mine)return [header,context,h("p",{},[rec.vals["rev.role"],rec.vals["rev.read"],rec.vals["rev.decision"],rec.vals["rev.rationale"]].filter(Boolean).join(" · ")),saved?link(F.flowPath(rec.flowId),"Open recommendation record"):null];
    return [header,context,h("div",{class:"grp"},h("b",{},"Record a local recommendation"),h("p",{class:"hint"},"An explicitly assigned local author-code role may recommend authorization after full review. Independent critique can only hold, return or reject as advice. Provider identity and final authority remain held."),
      choice("Reviewing as","rev.role",source?F.reviewRoles(source,rec.author):[]),choice("Evidence reviewed","rev.read",F.REV_READ),choice("Recommendation","rev.decision",F.REV_DECISIONS),h("label",{class:"fl"},"Review rationale and findings",rationale),
      action("Save local draft",()=>void(async()=>{try{if(!ctx.host.store)throw Error("No local draft store.");ctx.host.store.saveDraft(rec,CUR!.baseline);await ctx.host.store.flush?.();note=ctx.host.store.flush?"Local draft saved.":"Local draft captured; disk durability not confirmed.";}catch(e){note=String(e);}redraw();})()),
      action("Record pinned recommendation",()=>void submitReview(),!exact))];
  }
  async function submitReview():Promise<void>{
    if(!CUR||busy||flowSubmitting||CUR.rec.flow!=="REV")return;
    const {def,rec,baseline}=CUR,files=ctx.host.files();
    if(baseline!==null||files.has(F.flowPath(rec.flowId))){note="Review record already exists; retain draft for review.";redraw();return;}
    const r=F.prepareReviewRecommendation(rec,ctx.host.author(),new Date(),files);
    if("error" in r){note=r.error;redraw();return;}
    const issue=WR.validateRequestFlowRecord(r.rec,files);if(issue){note=issue;redraw();return;}
    const plan=F.planSaveFlow(def,r.rec,files);if(plan.problems.length){note=plan.problems.join(" ");redraw();return;}
    busy=true;flowSubmitting=true;root.inert=true;
    try{await ctx.host.applyPlan(plan);CUR={def,rec:r.rec,baseline:F.flowDraftBaseline(plan.writes[0]!.after)};ctx.host.store?.removeDraft(rec.guid);note="Recommendation saved in working tree; authenticated authorization held.";ctx.done(note,null);}
    catch(e){note="Recommendation not saved: "+String(e);}
    finally{busy=false;flowSubmitting=false;root.inert=false;redraw();}
  }

  function changePreparationCard(def:F.FlowDef,rec:F.FlowRecord,ix:ModelIndex|null):HTMLElement {
    const b=rec.changeBasis,files=ctx.host.files(),mine=rec.author===ctx.host.author();
    const action=(label:string,fn:()=>void,disabled=false)=>h("button",{class:"sm",type:"button",disabled:disabled||busy||!mine||undefined,onclick:fn},label);
    const edit=(id:string)=>field(def,rec,F.allFields(def).find(f=>f.id===id)!,ix);
    const text=(label:string,key:string,area=true)=>field(def,rec,{id:key,label,kind:area?"area":"text",v:""},ix);
    const choice=(label:string,key:string,opts:string[])=>field(def,rec,{id:key,label,kind:"select",opts,...(opts[0]!==undefined?{v:opts[0]}:{})},ix);
    const rowText=(r:F.FlowRow,k:string,label:string)=>{const v=h("textarea",{"aria-label":label}) as HTMLTextAreaElement;v.value=r[k]??"";v.addEventListener("input",()=>{r[k]=v.value;touched();});return h("label",{class:"fl"},label,v);};
    const rowChoose=(r:F.FlowRow,k:string,label:string,opts:string[])=>h("label",{class:"fl"},label,h("select",{"aria-label":label,onchange:(e:Event)=>{r[k]=(e.target as HTMLSelectElement).value;touched();redraw();}},...opts.map(o=>h("option",{value:o,selected:o===r[k]||undefined},o))));
    if(!b)return h("div",{class:"grp"},h("b",{},"1. Confirm exact affected element"),h("p",{class:"hint"},"Capture the working-tree source, exact UID, PN, revision/control method, direct occurrences, all observed parents and related context. A permanent PN and unambiguous native identity are needed. This does not change the note."),
      action("Capture exact target",()=>{const basis=captureChangeBasis(ctx.host.files(),rec.pick);if(!basis){changeSearch??="";note="This item cannot be changed here: it needs a part number and one exact match in the vault. Find the part below.";redraw();return;}rec.changeBasis=basis;rec.rows[CHG_IMPACT]=changeImpactRows(basis);rec.rows[CHG_REFS]??=[];rec.vals["chg.route"]??="Review required";rec.vals["chg.compat"]??="Review required";rec.vals["chg.owner"]??=rec.author;rec.vals["chg.priorLabel"]??=/^[A-Z]\d{2}$/.test(basis.revision)?basis.revision:"";touched();redraw();}),changeTargetSearch(rec,ix));
    const route=rec.vals["chg.route"],revRoute=["Same PN — CL1","Same PN — CL2"].includes(route??"");
    const refs=rec.rows[CHG_REFS]??=[],impact=rec.rows[CHG_IMPACT]??=[];
    const sourcePath=h("input",{type:"text","aria-label":"Exact source note path",placeholder:"Exact vault-relative source note path"}) as HTMLInputElement;
    const sourceKind=h("select",{"aria-label":"Source kind"},...CHG_SOURCE_KINDS.map(k=>h("option",{value:k},k))) as HTMLSelectElement;
    const pin=(path:string,kind:string)=>{if(refs.some(r=>r.path===path)){note="Source already selected.";redraw();return;}const r=changeReference(ctx.host.files(),path,kind);if(!r){note="Select an available exact vault note path and source kind.";redraw();return;}refs.push(r);touched();redraw();};
    const candidates=F.listFlows(files).filter(x=>x.rec.pick===rec.pick&&["SPC","RDL","ISS","TPL","TRP","DOC","RQD","FME","VCS"].includes(x.rec.flow));
    const candidateKinds:Record<string,string>={SPC:"Specify",RDL:"Redline",RQD:"Requirements",FME:"FMEA",VCS:"Verification definition",ISS:"Issue",TPL:"Test",TRP:"Test",DOC:"Document"};
    const issues=changeProposalIssues(rec); // exact fresh check at submission, not on every input redraw
    return h("div",{class:"grp"},
      h("b",{},"2. Prepare change proposal"),h("p",{},"Pinned: "+b.pn+" · "+(b.revision||"specification master")+" · "+b.control+" · UID "+b.uid),
      h("p",{class:"hint"},"Work inputs only. Choose explicit route; no number, revision, approval, or release is issued. The existing planning sections below remain available."),
      edit("rs.type"),edit("rs.stmt"),edit("eco.scope"),choice("Proposed route","chg.route",CHG_ROUTES),text("Route rationale","chg.routeReason"),
      choice("Interchangeability","chg.compat",CHG_COMPAT),text("Compatibility justification / scope","chg.compatReason"),
      !["Document only","No change"].includes(route??"")?h("div",{},edit("eco.fff"),text("Proposed effectivity (date, build, serial/lot and rationale)","chg.effectivity")):null,
      revRoute?h("div",{},text("Prior full CL1/CL2 revision","chg.priorLabel",false),text("Prior revision evidence","chg.priorEvidence"),edit("p.new")):null,
      text("Responsible owner (proposed) — use exact registered author code for local review","chg.owner",false),
      h("details",{},h("summary",{},"Proposed review roles (only impacted disciplines)"),h("p",{class:"hint"},"Select Needed Yes/No explicitly and enter each intended reviewer’s exact registered local author code. Names are retained as planning hints but do not establish reviewer role or authority. Unassigned roles hold authenticated authorization."),...(rec.rows.appr??[]).map(r=>h("div",{},h("b",{},r.d),rowChoose(r,"n","Needed",["Yes","No"]),rowText(r,"a","Proposed reviewer author code")))),

      text("Model, function, interface, requirement and manufacturer impact","chg.impactReason"),
      h("details",{open:true},h("summary",{},"Occurrence dispositions ("+impact.length+")"),...impact.map(r=>h("details",{},h("summary",{},r.owner+" / "+r.member+" · "+(r.pin||"no explicit pin")+" · "+r.decision),action("Open owner note",()=>ctx.open(r.owner!)),r.target?action("Open child note",()=>ctx.open(r.target!)):null,h("p",{class:"hint"},(()=>{const o=b.occurrences.find(x=>x.key===r.key);return o?["Line "+(o.line||"not recorded"),"Qty "+o.quantity+" "+o.unit,"Ref des "+(o.refDes||"not recorded"),"Effectivity "+[o.effectiveFrom,o.effectiveTo].filter(Boolean).join(" to ")].join(" · "):"Occurrence not resolved";})()),rowChoose(r,"decision","Impact",["Review required","In scope","Excluded"]),rowText(r,"reason","Impact/exclusion rationale")))),
      b.relations.some(r=>r.kind==="drives")?text("Competing ECOs / owner coordination","chg.concurrent"):null,
      text("Verification plan / applicability and rationale","chg.verify"),text("Operations, supply, certification and service impact / rationale","chg.operations"),text("Document actions and applicability / rationale","chg.documents"),
      h("details",{},h("summary",{},"Pin source evidence ("+refs.length+")"),h("p",{class:"hint"},"Sources are exact existing vault notes, not copied documents or prior approvals. Select explicit applicability and disposition; source changes hold the proposal."),
        ...candidates.map(c=>h("div",{class:"cnt"},c.rec.flowId+" · "+c.rec.flow,action("Open source",()=>ctx.open(c.path)),action("Pin source",()=>pin(c.path,candidateKinds[c.rec.flow]!)))),
        sourcePath,sourceKind,action("Pin exact source note",()=>pin(sourcePath.value.trim(),sourceKind.value)),
        ...refs.map(r=>h("details",{open:true},h("summary",{},r.kind+" · "+r.path),h("p",{class:"ids"},"SHA-256 "+r.hash),action("Open source",()=>ctx.open(r.path!)),rowChoose(r,"decision","Source disposition",["Review required","Use as evidence","Do not incorporate"]),rowText(r,"purpose","Rationale / selected changes"),rowText(r,"applicability","Applicable configuration, revision or manufacturer scope"),action("Remove from working proposal",()=>{refs.splice(refs.indexOf(r),1);touched();redraw();})))),
      h("details",{},h("summary",{},"Review items ("+issues.length+")"),...issues.map(e=>h("p",{class:"err"},e))),
      action("Save local draft",()=>void (async()=>{try{if(!ctx.host.store)throw Error("No local draft store.");ctx.host.store.saveDraft(rec,CUR!.baseline);await ctx.host.store.flush?.();note=ctx.host.store.flush?"Local draft saved.":"Local draft captured; disk durability not confirmed.";redraw();}catch(e){note=String(e);redraw();}})()),
      action("Submit pinned proposal for review",()=>void submitChange()));
  }
  /** Find a numbered part when the selected item cannot be changed. Starts a separate Change; this draft is kept. */
  let changeSearch:string|null=null;
  function changeTargetSearch(rec:F.FlowRecord,ix:ModelIndex|null):HTMLElement|null{
    const current=ix?.notes.get(rec.pick);
    if(!ix||rec.author!==ctx.host.author()||changeSearch===null&&current?.meta.partNumber)return null;
    const input=h("input",{type:"text","aria-label":"Find the part to change",placeholder:"PN, revision or description"}) as HTMLInputElement,list=h("div",{});input.value=changeSearch??"";
    const show=()=>{changeSearch=input.value;const q=input.value.trim().toLowerCase();list.replaceChildren();if(!q)return;
      const hits=[...ix.notes.values()].filter(n=>n.meta.partNumber&&[n.title,n.meta.partNumber,n.meta.revision,n.meta.description].filter(Boolean).join(" ").toLowerCase().includes(q)).slice(0,20);
      for(const n of hits)list.append(h("div",{class:"cnt"},[n.meta.partNumber,n.meta.revision,n.meta.description||n.title].filter(Boolean).join(" · ")," ",h("button",{class:"sm",type:"button",onclick:()=>{
        const kept={"rs.type":rec.vals["rs.type"]??"","rs.stmt":rec.vals["rs.stmt"]??""},error=beginFlow("CHG",ix,n.path,ctx.host);
        if(error||!CUR){note=error||"Could not start the Change.";redraw();return;}
        Object.assign(CUR.rec.vals,kept);changeSearch=null;note="Started a Change on "+n.title+". The earlier draft is kept in My work.";touched();ctx.onRetarget?.(n.path);redraw();
      }},"Change this part")));
      if(!hits.length)list.append(h("div",{class:"hint"},"No numbered part matches."));};
    input.addEventListener("input",show);show();
    return h("div",{class:"grp"},h("b",{},"Find the part to change"),input,list);
  }
  async function submitChange():Promise<void>{
    if(!CUR||busy||flowSubmitting||CUR.rec.flow!=="CHG")return;
    const {def,rec,baseline}=CUR;
    if(F.flowDraftBaseline(ctx.host.files().get(F.flowPath(rec.flowId))??null)!==baseline){note="Shared record changed; retain draft for review.";redraw();return;}
    const r=F.prepareChangeProposal(rec,ctx.host.author(),new Date(),ctx.host.files());
    if("error" in r){note=r.error;redraw();return;}
    const plan=F.planSaveFlow(def,r.rec,ctx.host.files());if(plan.problems.length){note=plan.problems.join(" ");redraw();return;}
    busy=true;flowSubmitting=true;root.inert=true;
    try{await ctx.host.applyPlan(plan);CUR={def,rec:r.rec,baseline:F.flowDraftBaseline(plan.writes[0]!.after)};ctx.host.store?.removeDraft(rec.guid);note="Saved proposal for review in this working tree. No approval or protected publication.";RESTORED="";ctx.done(note,null);}
    catch(e){note="Proposal not saved: "+String(e);}
    finally{busy=false;flowSubmitting=false;root.inert=false;redraw();}
  }

  function changeContextCard(rec:F.FlowRecord):HTMLElement {
    const snapshot=changeView?.guid===rec.guid?changeView:null,c=snapshot?.context;
    const link=(p:string,label:string)=>h("button",{class:"sm",type:"button",onclick:()=>ctx.open(p)},label);
    const ident=(n:ChangeIdentity)=>[n.pn||"No PN",n.revision||"Master/unpinned",n.title].join(" · ");
    const facts=(n:ChangeIdentity)=>h("details",{},h("summary",{},ident(n)),link(n.path,"Open note in tab"),h("p",{class:"ids"},n.path+" · UID "+n.uid+" · SHA-256 "+n.hash));
    const occ=(r:ChangeOccurrence)=>h("details",{},h("summary",{},r.member+" · "+(r.target?ident(r.target):"Unresolved target")),facts(r.owner),r.target?facts(r.target):null,h("p",{}, "Line: "+(r.line||"not recorded")+" · Explicit pin: "+(r.pin||"not recorded")+" · Qty: "+(r.quantity||"unresolved")+" "+r.unit+" · Ref des: "+(r.refDes||"not recorded")),r.issues.length?h("p",{class:"hint"},r.issues.join(" ")):null);
    const group=(label:string,items:Child[])=>h("details",{},h("summary",{},label+" ("+items.length+")"),...items);
    return h("div",{class:"grp"},h("b",{},"Inspect current change context"),
      h("p",{class:"hint"},"This form records work inputs only. Even all sections submitted does not approve an ECO, release a part, publish a change, or update ERP. Inspect exact context before selecting a route; no automatic PN or revision choice."),
      h("button",{class:"sm",onclick:()=>{changeView={guid:rec.guid,at:new Date().toISOString(),context:captureChangeContext(ctx.host.files(),rec.pick)};redraw();}},snapshot?"Refresh current context":"Inspect current context"),
      snapshot?h("p",{class:"hint"},"Working-tree observation at "+snapshot.at+". Refresh after changes. This read-only inspection does not save a pinned proposal, verify external bytes, or establish approved scope."):null,
      snapshot&&!c?h("p",{class:"err"},"Select an available concrete engineering Object note."):null,
      c?h("div",{},facts(c.target),h("p",{},"Observed control method: "+c.control),
        h("p",{class:"hint"},"Specification control: incompatible specification change → NEW. Revision control: review CL1 versus CL2 and interchangeability. Independent document changes use Document. No change needs disposition rationale. No value delta selects a route."),
        group("Review findings",c.issues.map(x=>h("p",{class:"err"},x))),
        group("Same PN family (not automatically equivalent)",c.family.map(facts)),
        group("Native direct occurrences",c.direct.map(occ)),
        group("Observed parent assemblies (all indexed levels)",c.parents.map(facts)),
        group("Exact observed where-used occurrences",c.uses.map(occ)),
        group("Related model links",c.related.map(r=>h("div",{class:"cnt"},r.kind+" · ",link(r.from,r.from)," → ",r.to?link(r.to,r.to):"Unresolved: "+r.symbol," · "+r.via))),
        group("Verification candidates — no results reused",c.testCandidates.map(r=>h("div",{class:"cnt"},link(r.casePath??"",r.test??"Case")," · "+(r.review??"Review applicability")))),
        group("Existing ECO references — no authority inferred",c.ecos.map(e=>h("div",{},facts(e.identity),h("p",{class:"hint"},e.approvalMarker?"Historical approval marker: "+e.approvalMarker+" (not authenticated)":"No local approval marker; review pending work.")))),
        group("Related flow records — candidates, not incorporated",c.candidates.map(r=>h("details",{},h("summary",{},r.flowId+" · "+r.relationship),link(r.path,"Open source record"),h("p",{class:"ids"},r.path+" · "+r.guid+" · SHA-256 "+r.hash),h("p",{class:"hint"},"Recorded form status: "+r.status+"; no approval or test-result reuse.")))),
        group("Manufacturer / MPN pairs",c.manufacturers.map(r=>h("div",{},r.manufacturer+" · "+r.mpn))),
        group("Recorded mapped documents",c.documents.map(r=>h("details",{},h("summary",{},r.root+":"+r.file+" · "+r.rev),h("p",{class:"ids"},"SHA-256 "+r.sha256),h("p",{},"Applicability: "+(r.manufacturerParts?.map(p=>p.manufacturer+" · "+p.mpn).join("; ")||"No manufacturer pair recorded")))))):null);
  }

  function newPartSearch(rec:F.FlowRecord,ix:ModelIndex|null,original:WR.WorkRequest|null):HTMLElement {
    if(newSearchGuid!==rec.guid){newSearchGuid=rec.guid;newSearch="";}
    const hints=[original?.pn,original?.partWording,rec.vals["n.desc"],rec.vals["n.mpn"]].filter((v):v is string=>!!v?.trim());
    const input=h("input",{type:"text","aria-label":"Search existing parts and manufacturer codes",placeholder:"PN, manufacturer code, description or alias"}) as HTMLInputElement;
    input.value=newSearch;
    const search=(q:string)=>{newSearch=q.trim();redraw();};
    input.addEventListener("keydown",e=>{if((e as KeyboardEvent).key==="Enter"){e.preventDefault();search(input.value);}});
    const result=F.newPartReuseCandidates(ix,ctx.host.files(),newSearch);
    return h("div",{class:"grp"},
      h("b",{},"Check for existing parts before assigning a PN"),
      h("p",{class:"hint"},"Read-only working-vault search. Includes proposed, retired and historical revisions. No match is not proof of uniqueness; verify the current authoritative registry before numbering."),
      input,h("button",{class:"sm",type:"button",onclick:()=>search(input.value)},"Search"),
      ...[...new Set(hints)].map(v=>h("button",{class:"sm",type:"button",onclick:()=>search(v)},"Search: "+v)),
      !ix?h("div",{class:"err"},"Model index unavailable. Do not infer that no duplicate exists."):newSearch?h("div",{},result.total+" candidate note(s)"+(result.total>result.hits.length?" · first "+result.hits.length+" shown; narrow the query":""),
        ...result.hits.map(({note:n,match})=>h("details",{},h("summary",{},[n.meta.partNumber||preliminaryPartReference(n.uid)||"Unnumbered",n.meta.revision,n.title,n.meta.partLifecycle||n.status].filter(Boolean).join(" · ")),h("p",{class:"hint"},match+" · "+n.path),flowElementTools(ix,n.path,ctx.open),!rec.pick&&!rec.vals["new.draftPath"]&&rec.author===ctx.host.author()?h("button",{class:"sm",type:"button",onclick:()=>{const c=captureNewReuse(ix,ctx.host.files(),n.path);if(!c.sourceHash){note=c.issues.join("; ");redraw();return;}rec.pick=n.path;rec.pickTitle=n.title;rec.vals["start.mode"]="Existing part or assembly";const role=F.noteValue(ix,n,"@newObjectType");if(["Product","Assembly","Part"].includes(role)&&!rec.vals["n.type"])rec.vals["n.type"]=role;note=initializeNewReuse(rec,ix,ctx.host.files());touched();redraw();}},"Use as definition source"):null)),
        !result.total?h("p",{class:"hint"},"No indexed match for this query. Try alternative wording and all known manufacturer codes."):null):null,
      h("p",{class:"hint"},"If an existing part is suitable, use it; do not create another PN. If the same PN needs a controlled revision, start Change. If specifications require a distinct permanent identity, use NEW. Search does not save or modify the model."));
  }

  let newPreview:{guid:string;when:Date;plan:EditPlan;rec:F.FlowRecord}|null=null;
  async function saveNewRapid(result:{plan:EditPlan;rec?:F.FlowRecord}) {
    if(!CUR||!result.rec||result.plan.problems.length)throw Error(result.plan.problems[0]??"No valid NEW plan.");
    if(F.flowDraftBaseline(ctx.host.files().get(F.flowPath(CUR.rec.flowId))??null)!==CUR.baseline)throw Error("Shared NEW record changed; local work retained.");
    await ctx.host.applyPlan(result.plan);
    const saved=result.plan.writes.find(w=>w.path===F.flowPath(result.rec!.flowId));
    if(!saved)throw Error("NEW record save missing.");
    CUR={def:CUR.def,rec:result.rec,baseline:F.flowDraftBaseline(saved.after)};
    ctx.host.store?.removeDraft(result.rec.guid);newPreview=null;
    note=result.plan.summary;
  }
  function newRapidDefinition(rec:F.FlowRecord,ix:ModelIndex|null):HTMLElement {
    const mine=rec.author===ctx.host.author(),locked=!!rec.vals["new.draftPath"];
    const btn=(label:string,fn:()=>void,disabled=false)=>h("button",{class:"sm",type:"button",onclick:fn,disabled:disabled||busy||undefined},label);
    const editText=(label:string,value:string,change:(v:string)=>void,area=false)=>{const inp=h(area?"textarea":"input",{type:area?undefined:"text","aria-label":label,disabled:!mine||locked||undefined}) as HTMLInputElement;inp.value=value;inp.addEventListener("input",()=>{change(inp.value);touched();});return h("label",{class:"fl"},label,inp);};
    const choice=(label:string,options:string[],value:string,change:(v:string)=>void)=>h("label",{class:"fl"},label,h("select",{"aria-label":label,disabled:!mine||locked||undefined,onchange:(e:Event)=>{change((e.target as HTMLSelectElement).value);touched();redraw();}},...options.map(v=>h("option",{value:v,selected:v===value||undefined},v||"Select…"))));
    if(locked){
      const state=ix?newNumberState(rec,ix,ctx.host.files()):null;
      return h("div",{class:"grp"},h("b",{},"Created governed draft"),h("div",{},state?.reference||preliminaryPartReference(rec.vals["new.draftUid"]??"")),h("p",{class:"hint"},state?.detail??"Refresh model index to confirm concept and PN state."),state?.draft?flowElementTools(ix,state.draft.path,ctx.open):null,
        state&&["concept","stale"].includes(state.status)?btn(state.status==="stale"?"Refresh permanent PN request":"Request permanent PN",()=>void redlineJob(async()=>{const live=ctx.getIx();if(!live)throw Error("Index unavailable.");await saveNewRapid(planNewNumberRequest(rec,live,ctx.host.files(),ctx.host.author()));}),!mine):null,
        h("p",{class:"hint"},"Preliminary reference is stable; do not enter it as a PN in ERP/PDM. The request does not reserve a number, authorize release, or prove online publication."));
    }
    const lines=rec.rows[NEW_CARRY]??[],specs=rec.rows[NEW_SPECS]??[];
    const rowUi=(r:F.FlowRow)=>h("details",{},h("summary",{},[r.line||r.key,r.pn||r.target,r.revision,r.quantity,r.unit,r.refDes,r.action].filter(Boolean).join(" · ")),ix?.notes.has(r.target??"")?flowElementTools(ix,r.target!,ctx.open):null,
      choice("Occurrence action",["Keep","Remove","Replace existing","Request new PN"],r.action??"Keep",v=>{r.action=v;}),
      r.action==="Replace existing"?editText("Replacement exact note path, UID or unique PN",r.replacement??"",v=>r.replacement=v):null,
      r.action==="Replace existing"||r.action==="Request new PN"?editText("Specification changes / reason (one or more)",r.change??"",v=>r.change=v,true):null,
      r.request?btn("Open submitted child request",()=>ctx.open(r.request!)):r.action==="Request new PN"?btn("Submit child NEW PN request",()=>void redlineJob(async()=>{if(!ix)throw Error("Index unavailable.");await saveNewRapid(planNewChildRequest(rec,ix,ctx.host.files(),r.key!,ctx.host.author()));}),!mine):null);
    const preview=newPreview?.guid===rec.guid?newPreview:null;
    return h("details",{class:"grp",open:true},h("summary",{},"Rapid definition — product, assembly or part"),
      h("p",{class:"hint"},"Create one new unnumbered governed draft. Carry exact existing child usages by reference; retained subassemblies keep their own hierarchy. No source change, PN reservation or released evidence is copied."),
      rec.pick&&!rec.vals["new.sourceHash"]?btn("Capture source definition",()=>{if(ix){note=initializeNewReuse(rec,ix,ctx.host.files());touched();redraw();}},!mine||!ix):null,
      editText("New description",rec.vals["n.desc"]??"",v=>rec.vals["n.desc"]=v),
      choice("Object role",["","Product","Assembly","Part"],rec.vals["n.type"]??"",v=>rec.vals["n.type"]=v),
      choice("Make or buy",["","Make","Buy"],rec.vals["n.mb"]??"",v=>rec.vals["n.mb"]=v),
      editText("Why this is a new definition",rec.vals["rs.stmt"]??"",v=>rec.vals["rs.stmt"]=v,true),
      choice("Duplicate / reuse review completed",["","Yes"],rec.vals["new.review"]??"",v=>rec.vals["new.review"]=v),
      rec.pick?h("details",{open:true},h("summary",{},lines.length+" direct BOM occurrences (all initially Keep)"),h("p",{class:"hint"},"One row per occurrence, including repeated parts and exact revision pins. Keep, Remove, Replace existing, or Request new PN. Requested lines remain held until an actual replacement is selected."),...lines.map(rowUi)):null,
      rec.pick?h("details",{},h("summary",{},specs.length+" reusable direct scalar specifications"),h("p",{class:"hint"},"Keep, Remove or Change a supported direct literal (number, boolean or quoted text). Inherited or complex specifications and approval evidence require separate Specify review."),...specs.map(r=>h("details",{},h("summary",{},r.key+" = "+r.old),choice("Specification action",["Keep","Remove","Change"],r.action??"Keep",v=>r.action=v),
      r.action==="Change"?editText("New literal",r.value??"",v=>r.value=v):null,r.action==="Change"?editText("Rationale",r.change??"",v=>r.change=v):null))):null,
      h("p",{class:"hint"},"Draft location: Structure Review. Existing classification, control method and release evidence require separate review. No permanent PN is issued here."),
      btn("Preview governed draft",()=>{if(!ix||!ctx.host.classes){note="Governed creation unavailable.";redraw();return;}const when=new Date();const res=planNewReuseDraft(rec,ix,ctx.host.files(),ctx.host.classes(),ctx.host.author(),when);newPreview=res.rec?{guid:rec.guid,when,plan:res.plan,rec:res.rec}:null;note=res.plan.problems.join("; ");redraw();},!mine||!ix),
      preview?h("div",{},h("pre",{style:"white-space:pre-wrap;max-height:280px;overflow:auto"},preview.plan.writes[0]!.after),btn("Create unnumbered draft",()=>void redlineJob(async()=>{const live=ctx.getIx();if(!live||!ctx.host.classes)throw Error("Index unavailable.");const result=planNewReuseDraft(rec,live,ctx.host.files(),ctx.host.classes(),ctx.host.author(),preview.when);if(JSON.stringify(result.plan)!==JSON.stringify(preview.plan))throw Error("Draft or source changed after preview; preview again.");await saveNewRapid(result);}),!mine),btn("Cancel preview",()=>{newPreview=null;redraw();})):null);
  }

  function others(rec: F.FlowRecord): Child[] {
    const o = rec.pick && ctx.host.store ? ctx.host.store.openOn(rec.pick, rec.guid) : [];
    if (!o.length) return [];
    return [h("div", { class: "err" }, `Other open flows on this element: `, ...o.slice(0, 5).flatMap((x, i) => [i ? ", " : "",
      h("a", { href: "#", onclick: (e: Event) => { e.preventDefault(); ctx.open(x.record_path); } }, `${x.flow_id} ${x.name} (${x.author})`)]), ". Changes may collide at merge.")];
  }
  /** Keep unsaved edits on this computer (debounced), so nothing typed between submits is lost. */
  function touched(): void {
    newPreview=null;
    if(CUR?.def.id==="SPC"&&CUR.rec.status==="complete")CUR.rec.status="open";
    const st=ctx.host.store;if(!st||!CUR||flowSubmitting)return;
    // Capture each edit in the in-memory SQLite DB immediately; disk saves remain coalesced by the host.
    try{st.saveDraft(CUR.rec,CUR.baseline);}catch(e){note="Local draft capture failed: "+(e instanceof Error?e.message:String(e));console.error(e);}
  }
  function section(def: F.FlowDef, rec: F.FlowRecord, s: F.FlowSection, i: number, ix: ModelIndex | null): HTMLElement {
    const st = F.sectionState(def, rec, s), can = F.submittable(s), review=F.flowReviewFields(def,rec,s);
    const chip = !can ? null : st === "submitted" ? h("span", { class: review.length?"chip st":"chip ok" }, review.length?"Submitted — Review":"Submitted") : st === "stale" ? h("span", { class: "chip st" }, "Edited since submitted") : h("span", { class: "chip" }, "Not submitted");
    const d = h("details", { class: "fs", "data-section-key":s.key }, h("summary", {}, `${i + 1}. ${s.title}`, chip)) as HTMLDetailsElement;
    d.open = open.has(s.key);sectionElements.set(s.key,d);
    const hd = s.head;
    d.append(h("div", { class: "who" }, [hd.codes, hd.who].filter(Boolean).join(" · ")), hd.intro ? h("div", { class: "intro" }, hd.intro) : "");
    if(def.id==="SPC"&&s.key==="propose-specifications")d.append(specifyCard(rec,ix));
    if(def.id==="TPL"&&s.key==="issue-the-plan"){const preview=F.planOwnerIssueReview(rec,ctx.host.files());d.append(h("p",{class:"hint"},"Engineering owner only: issuance and all baseline amendments are held until authenticated role and member/evidence qualification. Test lead records deviations and holds affected work; no delegated approval."),h("b",{},"Draft issue preparation · NOT issued"),...preview.holds.map(reason=>h("p",{class:"err"},reason)),h("details",{},h("summary",{},"Exact draft basis and selected occurrences"),h("pre",{style:"white-space:pre-wrap"},JSON.stringify(preview,null,2))));return d;}
    if(def.id==="CHG"&&s.key==="release-and-close-the-loop"){d.append(h("p",{class:"hint"},"Historical fields retained in the record. Review & approve owns authorization; release, ERP acceptance and publication are separate. This section cannot be submitted."));return d;}
    for (const b of s.blocks) { if (!F.flowShown(def, rec, b)) continue; d.append(block(def, rec, b, ix)); }
    if((def.id==="RQD"||def.id==="FME"||def.id==="VCS"&&["Procedure","Setup"].includes(rec.vals["vcs.kind"]??""))&&s.key==="record-review-handoff"){
      const wording=def.id==="RQD"?"wording":def.id==="FME"?"Failure Mode section":rec.vals["vcs.kind"]+" section";
      const preview=h("div",{},h("p",{class:"hint"},"Preview the exact native Draft content. Apply only after reviewing matching source and proposal; not a release or approval."));
      d.append(h("button",{class:"sm",onclick:()=>{
        const r=F.nativeDraftPreview(rec,ctx.host.files());
        if("error" in r){preview.replaceChildren(h("p",{class:"err"},r.error));return;}
        const pin={proposalPath:r.proposalPath,proposalHash:r.proposalHash,sourceHash:r.sourceHash,afterHash:F.flowDraftBaseline(r.after)!};
        const check=h("input",{type:"checkbox","aria-label":"I reviewed the exact draft wording and source"}) as HTMLInputElement;
        const apply=h("button",{class:"sm",disabled:true,onclick:()=>void(async()=>{
          if(!check.checked||busy||flowSubmitting)return;
          const plan=F.planReviewedRequirementDraft(ctx.host.files(),ctx.host.author(),pin);
          if(plan.problems.length){note=plan.problems.join("; ");redraw();return;}
          busy=true;flowSubmitting=true;root.inert=true;
          try{const result=await ctx.host.applyPlan(plan);note="Native Draft content applied; proposal history retained. Current source now differs; no release.";ctx.done(note,result.undo);}
          catch(e){note="Draft edit held: "+String(e);}
          finally{busy=false;flowSubmitting=false;root.inert=false;redraw();}
        })()},"Apply reviewed Draft "+wording) as HTMLButtonElement;
        check.addEventListener("change",()=>{apply.disabled=!check.checked;});
        preview.replaceChildren(h("details",{open:true},h("summary",{},"Exact native content diff · NOT applied"),h("p",{class:"ids"},r.path+" · Source "+r.sourceHash+" · Proposal "+r.proposalHash),r.history?h("p",{class:"ids"},"Apply also records version "+r.history.sequence+" · "+r.history.path+" · SHA-256 "+r.history.hash):null,...(r.kind==="Procedure"?competingProcedureDrafts(rec):[]),h("b",{},"Before"),h("pre",{style:"white-space:pre-wrap"},r.before),h("b",{},"After"),h("pre",{style:"white-space:pre-wrap"},r.after)),
         r.previewOnly?h("p",{class:"hint"},"Preview only: this draft predates retained version history. Start a fresh revision draft to apply."):ctx.host.reviewedRequirementDraft&&rec.vals["vcs.next"]==="Review native draft definition"?h("div",{},h("label",{},check," I reviewed the exact content, source and scope; this is a local Draft edit only. For Failure Mode, no prior rating assertion is being superseded."),apply):h("p",{class:"hint"},"Apply requires guarded desktop host and Review native draft definition handoff."));
      }},"Preview native Draft "+wording),preview);
    }
    if (can) {
      const miss = F.missingRequired(def, rec, s);
      const box = h("input", { type: "checkbox", checked: st === "submitted" || undefined, disabled: (st === "submitted" || busy) || undefined,
        title: miss.length ? "Fill in: " + miss.join(", ") : "Records this section, including any outstanding review items, and saves the flow" }) as HTMLInputElement;
      box.addEventListener("change", () => { if (box.checked) void submit(s.key); });
      if (refused && refused.guid === rec.guid && refused.key === s.key) d.append(h("div", { class: "err", role: "alert" }, "Not submitted. " + refused.error));
      d.append(h("label", { class: "subrow" }, box,
        h("span", {}, h("b", {}, "Submitted"), review.length?" — record progress with outstanding review items; not final acceptance.":" — I checked this section and the values are correct.",
          st === "stale" ? h("span", { class: "err" }, " Edited since it was submitted; submit it again.") : "",
          miss.length && st !== "submitted" ? h("span", { class: "hint" }, ` Required: ${miss.join(", ")}.`) : "",
          st === "submitted" ? h("span", { class: "hint" }, ` ${rec.sub[s.key]!.at.slice(0, 16).replace("T", " ")} by ${rec.sub[s.key]!.by}. Change a value to reopen it.`) : "")));
    }
    return d;
  }

  function specifyCard(rec:F.FlowRecord,ix:ModelIndex|null):HTMLElement {
    const card=h("div",{class:"grp"},h("b",{},"Specification context · proposal only"));
    const basis=rec.specBasis;
    if(!basis){
      card.append(h("p",{class:"hint"},"Earlier open record: confirm its exact current target before recording new proposal evidence. Earlier fields and submissions are retained."),
        h("button",{class:"sm",onclick:()=>{const files=ctx.host.files(),b=captureSpecBasis(buildIndex(files),files,rec.pick);if(!b){note="Target is missing or ambiguous.";redraw();return;}rec.specBasis=b;touched();redraw();}},"Capture current target"));
      return card;
    }
    const add=(p:typeof basis.properties[number],reference?:string)=>{
      const rows=rec.rows[SPC_ROWS]??=[];if(rows.some(r=>r.name===p.name)){note="Property already selected; edit its existing proposal row.";redraw();return;}
      const row=specProposalRow(p);
      if(reference&&p.state==="assigned"){row.action="Propose value";row.value=String(p.value);row.evidence="Reuse reference (not approval): "+reference;row.reusePath=reference;}
      rows.push(row);rec.status="open";touched();redraw();
    };
    const view=(b:typeof basis,reference=false)=>h("details",{},h("summary",{},reference?"Reference properties · "+b.path:"Current effective properties ("+b.properties.length+")"),
      ...b.issues.map(i=>h("div",{class:"err"},i)),
      ...b.sources.map(s=>h("div",{class:"cnt"},s.path,h("button",{class:"sm",onclick:()=>ctx.open(s.path)},"Open note in tab"))),
      ...b.properties.map(p=>h("div",{class:"grp"},h("b",{},p.name),h("div",{class:"cnt"},p.state+" · "+(p.value===null?"—":String(p.value))+" "+p.unit+" · "+p.type),h("div",{class:"hint"},"Declared: "+(p.declaration||"unresolved")+" · Assigned: "+(p.assignment||"none")+(p.detail?" · "+p.detail:"")),
        h("button",{class:"sm",onclick:()=>add(p,reference?b.path:undefined)},"Select property"))));
    function evidence(b:NonNullable<typeof basis>):HTMLElement{
      return h("details",{},h("summary",{},"Recorded manufacturer, document and model evidence"),
        h("p",{class:"hint"},"Recorded context only; source access, revision, applicability and verification still need review."),
        ...(b.manufacturers??[]).map(m=>h("div",{class:"cnt"},m.manufacturer+" · "+m.mpn)),
        ...(b.documents??[]).map(ref=>h("div",{class:"cnt"},ref.root+":"+ref.file+" · "+(ref.rev||"revision unspecified")+" · "+(ref.sha256||"no fingerprint"),...(ref.manufacturerParts??[]).map(m=>h("div",{class:"hint"},m.manufacturer+" · "+m.mpn)))),
        ...(b.related??[]).map(l=>h("div",{class:"cnt"},l.kind+" · "+l.path,h("button",{class:"sm",onclick:()=>ctx.open(l.path)},"Open note in tab"))));
    }
    card.append(h("div",{class:"cnt"},[basis.pn||"No permanent PN",basis.revision||"No revision",basis.lifecycle,basis.abstract?"Abstract definition":""].filter(Boolean).join(" · ")),view(basis),evidence(basis));
    const refs=rec.rows[SPC_REFS]??=[];
    for(const r of refs){try{const b=JSON.parse(r.snapshot??"") as typeof basis;card.append(view(b,true),evidence(b));}catch{card.append(h("div",{class:"err"},"Unreadable reference snapshot; remove and review."));}}
    const search=h("input",{type:"search","aria-label":"Find abstract or existing definition",placeholder:"Find abstract / existing definition"}) as HTMLInputElement;search.value=spSearch;
    const results=h("div",{});const find=()=>{spSearch=search.value;results.replaceChildren();const q=spSearch.trim().toLowerCase();if(!q||!ix)return;
      const hits=[...ix.notes.values()].filter(n=>n.path!==rec.pick&&n.def?.keyword==="part def"&&[n.title,n.meta.partNumber,n.meta.description,n.path,n.uid].filter(Boolean).join(" ").toLowerCase().includes(q)).slice(0,20);
      for(const n of hits)results.append(h("div",{class:"cnt"},n.title+" · "+n.path,h("button",{class:"sm",onclick:()=>ctx.open(n.path)},"Open note in tab"),h("button",{class:"sm",onclick:()=>{
        if(refs.some(r=>r.path===n.path)){note="Reference already selected.";redraw();return;}
        const files=ctx.host.files(),b=captureSpecBasis(buildIndex(files),files,n.path);if(!b){note="Reference unavailable or ambiguous.";redraw();return;}
        refs.push({path:b.path,uid:b.uid,purpose:"Reuse reference",reason:"",snapshot:JSON.stringify(b)});rec.status="open";touched();redraw();
      }},"Pin reference")));
    };search.addEventListener("input",find);find();card.append(h("details",{},h("summary",{},"Find definition to reuse or propose as abstract parent"),search,results));
    const issues=specifyProposalIssues(rec);if(issues.length)card.append(h("details",{},h("summary",{},"Review items ("+issues.length+")"),...issues.map(i=>h("div",{class:"hint"},i))));
    return card;
  }

  function block(def: F.FlowDef, rec: F.FlowRecord, b: F.FlowBlock, ix: ModelIndex | null): HTMLElement {
    if (b.t === "group") return h("div", { class: "grp" + (b.crit ? " crit" : "") }, h("b", {}, b.label ?? ""), b.caption ? h("div", { class: "cap" }, b.caption) : "", ...(b.fields ?? []).map((f) => field(def, rec, f, ix)));
    if(b.id==="vcsRefs")return definitionCatalog(rec);
    if (b.t === "table") return b.id===SPC_ROWS?specRows(rec,b):table(rec, b);
    if (b.t === "yaml") return h("div", { class: "grp" }, h("b", {}, b.title ?? "YAML"), b.note ? h("div", { class: "cap" }, b.note) : "",
      h("div", { class: "yaml" }, ...F.firmwareYaml(def, rec).map((l) => h("div", { class: l.changed ? "c" : "" }, l.line, l.changed && l.was ? h("span", { class: "was" }, `   # was ${l.was}`) : ""))));
    if (b.t === "ext") return extBlock(rec, b);
    if (b.t === "canvas") { const g = F.planGroups(rec, b); return h("div", { class: "grp" }, h("b", {}, b.title ?? "Plan"), b.note ? h("div", { class: "cap" }, b.note) : "",
      g.length ? h("ul", {}, ...g.map((x) => h("li", {}, h("b", {}, x.group + ": "), x.items.join(", ")))) : h("div", { class: "hint" }, "No test cases included yet."),
      h("div", { class: "hint" }, "The canvas file itself is not written in this version; the grouping is saved in the flow record.")); }
    return h("div", {});
  }

  function field(def: F.FlowDef, rec: F.FlowRecord, f: F.FlowField, ix: ModelIndex | null): HTMLElement {
    const lab = h("label", { class: "fl" }, f.label, f.req ? h("span", { class: "req" }, " *") : "", f.tag ? h("span", { class: "tag" }, f.tag) : "");
    if (f.kind === "read") { const v = f.dyn ? F.dynValue(f.dyn, ix, rec, def) : f.v ?? ""; return h("div", {}, lab, h("div", { class: "ro" }, v || "—")); }
    const cur = rec.vals[f.id] ?? "", base = rec.base[f.id], chg = base !== undefined && cur !== base;
    let inp: HTMLElement;
    if (f.kind === "select") inp = h("select", { "aria-label": f.label }, ...F.fieldOptions(f, rec).map((o) => h("option", { value: o, selected: o === cur || undefined }, o || "—")));
    else if (f.kind === "area") inp = h("textarea", { "aria-label": f.label, placeholder: f.ph ?? "" });
    // An older record may hold a date in other words: keep it visible and editable as text.
    else if (f.kind === "date" && (!cur || F.isFlowDate(cur))) inp = h("input", { type: "date", "aria-label": f.label });
    else inp = h("input", { type: "text", "aria-label": f.label, placeholder: f.ph ?? "" });
    if (f.kind !== "select") (inp as HTMLInputElement).value = cur;
    const was = h("div", { class: "was" }, `${def.wasLabel} ${base || "—"}`), box = h("div", { class: chg ? "chg" : "" }, lab, inp, chg ? was : "", f.hint ? h("div", { class: "hint" }, f.hint) : "");
    const wrong = refused?.guid === rec.guid ? refused.fields.get(f.id) : undefined, warn = wrong ? h("div", { class: "err" }, wrong) : null;
    if (warn) { inp.setAttribute("aria-invalid", "true"); inp.after(warn); }
    const settle = (): void => { if (!warn || !refused) return; refused.fields.delete(f.id); if (!refused.fields.size) refused = null; inp.removeAttribute("aria-invalid"); warn.remove(); };
    const mark = (): void => { const c = base !== undefined && (rec.vals[f.id] ?? "") !== base; box.className = (c ? "chg" : "") + (warn?.isConnected ? " bad" : ""); if (c && !was.isConnected) inp.after(was); else if (!c) was.remove(); };
    if (warn) box.className += " bad";
    inp.addEventListener("input", () => { settle(); rec.vals[f.id] = (inp as HTMLInputElement).value; if(rec.vals[f.id]!.trim())F.setFlowReview(rec,f,false); touched(); if (f.kind !== "select") mark(); });
    inp.addEventListener("change", () => { rec.vals[f.id] = (inp as HTMLInputElement).value; if(rec.vals[f.id]!.trim())F.setFlowReview(rec,f,false); note = ""; touched(); if (f.kind === "select") redraw(); else mark(); });
    if(def.id==="VCS"&&f.id==="vcs.kind"){
      const raw=ctx.host.files().get(F.flowPath(rec.flowId)),prior=raw?F.parseFlowNote(raw):null;
      if(prior?.vals["vcs.kind"]){(inp as HTMLSelectElement).disabled=true;box.append(h("p",{class:"hint"},"Saved definition type is fixed; start a new draft for another type."));}
    }
    if(f.req&&!cur.trim()&&!isDefinitionDraftFlow(def.id))box.append(h("button",{class:"sm",onclick:()=>{F.setFlowReview(rec,f,!F.flowNeedsReview(rec,f));touched();redraw();}},F.flowNeedsReview(rec,f)?"Review — clear deferral":"Defer for review"));
    return box;
  }

  function redlineTask(def:F.FlowDef,rec:F.FlowRecord,ix:ModelIndex|null):Child[]{
    const files=ctx.host.files(),text=files.get(rec.pick)??"",identity=F.redlineIdentity(rec),n=ix?.notes.get(rec.pick),pin=rec.rdlTarget;
    const linked=redlineOpenPath(text,identity,rec.vals["m.link"]??""),exported=redlineCompletedRef(text,rec.guid),recover=redlineWorkingCopies(text).filter(w=>w.guid===rec.guid&&redlineOpenPath(text,identity,w.copyPath));
    const prepared=!!rec.rdlDraft&&!F.redlinePreparedIssue(rec,files),legacyClosed=rec.status==="complete",mine=rec.author===ctx.host.author();
    const hold=WR.validateRequestFlowRecord(rec,files)||F.redlineTargetIssue(rec,files);
    const original=rec.requestRef?WR.readRequestReference(rec.requestRef,files):null;
    if(rdlGuid!==rec.guid){rdlGuid=rec.guid;rdlStage=prepared||legacyClosed?"follow":exported?"review":linked||recover.length?"markup":"source";targetSearch="";}
    const go=(stage:string)=>{rdlStage=stage;note="";redraw();};
    const btn=(label:string,fn:()=>void,disabled=false)=>h("button",{class:"sm",type:"button",disabled:disabled||busy||undefined,onclick:fn},label);
    const edit=(id:string,optional=false)=>{const f=F.allFields(def).find(f=>f.id===id)!;return field(def,rec,optional?{...f,req:false}:f,ix);};
    const more=(label:string,...children:Child[])=>h("details",{},h("summary",{},label),...children);
    const controls=h("div",{class:"acts2",style:"display:flex;flex-wrap:wrap;gap:4px"},...([["source","Source"],["markup","Markup"],["review","Review"],["follow","Follow-up"]] as const).map(([key,label])=>h("button",{class:"sm",type:"button","aria-pressed":rdlStage===key?"true":"false",disabled:busy||undefined,onclick:()=>go(key)},label)));
    const header=h("div",{class:"fhd"},h("b",{},"Redline")," ",ctx.host.openGuide?btn("?",()=>void ctx.host.openGuide!(def).catch(e=>{note=String(e);redraw();})):null,h("span",{class:"chip"+(prepared?" ok":"")},legacyClosed?"Historical complete · review":prepared?"Draft prepared":exported?"Export recorded · verify":linked?"Markup copy":"Open draft"),
      h("div",{class:"ids"},rec.flowId),h("div",{class:"cnt"},n?[n.meta.partNumber,n.meta.revision,n.meta.description||n.title].filter(Boolean).join(" · "):rec.pickTitle||"No element selected"),
      pin?h("div",{class:"hint"},"Pinned target: "+pin.pn+" · "+(pin.revision||"document source revision")):h("div",{class:"hint"},"Target not yet pinned; verify source before copying."),
      n?flowElementTools(ix,rec.pick,ctx.open):null,
      rec.requestRef?more("Original request",original?h("div",{},h("p",{style:"white-space:pre-wrap"},original.description),h("p",{},[original.pn,original.revision,original.partWording,original.urgency,original.urgencyReason,original.neededBy].filter(Boolean).join(" · ")),h("p",{},"Requested by "+F.authorName(files,original.requester)),...WR.requestFields(def).filter(f=>original.values[f.id]).map(f=>h("div",{},f.label+": "+original.values[f.id])),btn("Open original request note",()=>ctx.open(rec.requestRef!.path))):h("div",{class:"err"},"Original request missing or changed.")):null,
      hold?h("div",{class:"err"},hold):null,
      !mine?h("div",{class:"hint"},"Read-only: this work belongs to "+F.authorName(files,rec.author)+"."):null);
    const historical=more("Record details & history",h("div",{class:"ids"},rec.guid),files.has(F.flowPath(rec.flowId))?btn("Open saved flow note",()=>ctx.open(F.flowPath(rec.flowId))):null,
      h("div",{class:"hint"},"Stored section keys, original fields and historical evidence are retained."),
      h("pre",{style:"white-space:pre-wrap;overflow-wrap:anywhere"},JSON.stringify({values:rec.vals,rows:rec.rows,submitted:rec.sub,targetHistory:rec.rdlRetargets??[]},null,2)));
    if(legacyClosed||!mine)return [header,exported&&ctx.host.openExternal?btn("Open linked exported redline",()=>void ctx.host.openExternal!(exported).catch(e=>{note=String(e);redraw();})):null,h("p",{class:"hint"},"Historical and other-author work is retained read-only. No approval, delivery or disposition is inferred."),historical,btn("Back to My work",()=>{closeFlow();ctx.done("Record retained.",null);})];
    const lock=!!rec.rdlAttempted||!!rec.vals["m.link"]||!!rec.rdlDraft||!!Object.keys(rec.sub).length||files.has(F.flowPath(rec.flowId))||!!recover.length||!!exported;
    const searchbox=h("input",{type:"search","aria-label":"Find another engineering element",placeholder:"Find PN, revision or description"}) as HTMLInputElement;searchbox.value=targetSearch;
    const searchResults=h("div",{});
    const targetResults=()=>{targetSearch=searchbox.value;searchResults.replaceChildren();const q=targetSearch.trim().toLowerCase();if(!q||!ix)return;
     const hits=[...ix.notes.values()].filter(x=>[x.title,x.meta.partNumber,x.meta.revision,x.meta.description,x.id].filter(Boolean).join(" ").toLowerCase().includes(q)).slice(0,20);
     for(const x of hits)searchResults.append(h("div",{class:"cnt"},[x.meta.partNumber,x.meta.revision,x.title].filter(Boolean).join(" · "),btn("Open note",()=>ctx.open(x.path)),btn("Use this target",()=>{
      if(!root.ownerDocument.defaultView?.confirm("Change the work target to "+x.title+"? The original request is not changed."))return;
      const next:F.FlowRecord=JSON.parse(JSON.stringify(rec));const result=F.retargetRedline(next,files,ix,x.path,ctx.host.author(),new Date());if(result){note=result;redraw();return;}try{if(!ctx.host.store)throw Error("Local draft storage unavailable");ctx.host.store.saveDraft(next,CUR!.baseline);Object.assign(rec,next);targetSearch="";go("source");ctx.onRetarget?.(rec.pick);}catch(e){note="Target not changed: "+String(e);redraw();}
     })));if(!hits.length)searchResults.append(h("div",{class:"hint"},"No matching element."));
    };searchbox.oninput=targetResults;targetResults();
    const choices=redlineSourceChoices(text),existing=X.extRefsOf(text).map(x=>x.ref).filter(r=>r.drawingRole==="redline"||X.isRedlineName(r.file));
    const originalActions=(ref:X.ExtRef)=>ctx.host.openExternal?btn("View linked original",()=>void ctx.host.openExternal!(ref).catch(e=>{note=String(e);redraw();})):null;
    const sourceRows=choices.map(ref=>h("div",{class:"grp"},h("div",{},ref.file+" · "+(ref.rev||"revision not recorded")),originalActions(ref),
      btn("Create working copy",()=>void redlineJob(async()=>{
       if(hold||!rec.vals["rs.stmt"]?.trim())throw Error(hold||"Enter the reason first.");
       if(!ctx.host.store||!ctx.host.createRedlineCopy)throw Error("Desktop local draft storage and guarded writer required.");
       F.pinRedlineTarget(rec,ctx.host.files());
       const pin={root:ref.root,file:ref.file,rev:ref.rev,sha256:ref.sha256,size:ref.size,kind:ref.kind};
       if(rec.rdlSource&&JSON.stringify(rec.rdlSource)!==JSON.stringify(pin))throw Error("A previous copy attempt pins another source. Preserve it for review.");
       rec.rdlSource=pin;rec.rdlAttempted=true;
       ctx.host.store.saveDraft(rec,CUR!.baseline); // retain attempt before side effects
       if(!ctx.host.store.flush)throw Error("Durable local checkpoint unavailable.");
       await ctx.host.store.flush();
       const r=await ctx.host.createRedlineCopy(rec,ref,text);rec.vals["m.link"]=r.path;rec.vals["m.fmt"]=/\.pdf$/i.test(r.path)?"PDF":/\.png$/i.test(r.path)?"PNG":"JPEG";ctx.host.store.saveDraft(rec,CUR!.baseline);await ctx.host.store.flush();
       rdlStage="markup";note="Working copy linked. Open, annotate and save it.";
      }),!!hold||linked||!!exported||!!recover.length||!!rec.vals["m.link"]||!ctx.host.createRedlineCopy||!!rec.rdlSource&&JSON.stringify(rec.rdlSource)!==JSON.stringify({root:ref.root,file:ref.file,rev:ref.rev,sha256:ref.sha256,size:ref.size,kind:ref.kind}))));
    const prior=more("Previous redlines ("+existing.length+")",...existing.slice(0,100).map(ref=>h("div",{class:"cnt"},ref.file+" · "+ref.rev,ctx.host.openExternal?btn("Open",()=>void ctx.host.openExternal!(ref).catch(e=>{note=String(e);redraw();})):null)),!existing.length?h("div",{class:"hint"},"No linked exported redlines observed."):null);
    const recoverBtn=!linked&&!exported&&recover.length===1?btn("Restore working-copy link",()=>{rec.vals["m.link"]=recover[0]!.copyPath;touched();go("markup");}):null;
    const source=h("div",{},h("h3",{},"Select source and reason"),!lock?more("Change selected element",searchbox,searchResults):null,edit("rs.stmt"),
      more("Additional details",edit("rs.type",true),edit("r.reason",true),edit("rs.src"),edit("r.urg"),edit("rs.eco"),edit("rs.econo")),prior,
      !lock&&ctx.host.attachExternal?btn("Find and link drawing",()=>void redlineJob(async()=>{if(hold)throw Error(hold);const found=await ctx.host.attachExternal!(rec.pick,"drawing",{flowId:rec.flowId,rev:rec.rdlTarget?.revision??""});if(found)note="Drawing reference linked. Select the exact source."; }),!!hold):null,
      linked||exported?h("div",{class:"hint"},"Source pinned to existing redline association."):(choices.length?h("div",{},...sourceRows):h("p",{class:"hint"},"Link a fingerprinted PDF, PNG or JPEG to the selected note first. The source revision must match.")),recoverBtn,
      (linked||exported)?btn("Continue",()=>go(exported?"review":"markup")):null);
    const markup=h("div",{},h("h3",{},"Mark up working copy"),
      linked?btn("Open working copy in Obsidian (Inkling)",()=>void ctx.host.openRedlineCopy?.(rec).catch(e=>{note=String(e);redraw();}),!ctx.host.openRedlineCopy):recoverBtn||h("p",{class:"hint"},exported?"Export already recorded; review its evidence.":"Create or restore the verified working copy first."),
      linked?h("p",{class:"hint"},"Save your changes in the editor. The controlled original is not modified."):null,
      more("Markup details",edit("m.sheets"),edit("m.tool")),btn("Review markup",()=>go("review"),!linked&&!exported));
    const review=h("div",{},h("h3",{},"Review and prepare draft"),edit("d.summary"),
      exported?h("div",{class:"cnt"},"Linked export: "+exported.file,ctx.host.openExternal?btn("Open exported file",()=>void ctx.host.openExternal!(exported).catch(e=>{note=String(e);redraw();})):null):null,
      h("p",{class:"hint"},"Verify saved markup, exact baseline and destination. Export is draft evidence only, not production approval."),
      btn(exported?"Verify export and record draft":"Export and record draft",()=>void redlineJob(async()=>{
       if(hold||!rec.vals["rs.stmt"]?.trim()||!rec.vals["d.summary"]?.trim())throw Error(hold||"Enter the reason and marked-change summary.");
       const action=exported?ctx.host.reconcileRedlineExport:ctx.host.exportRedline;if(!action)throw Error("Guarded export verification is unavailable.");
       const result=await action(rec);rec.vals["m.link"]="redlines:"+result.file;ctx.host.store?.saveDraft(rec,CUR!.baseline);await ctx.host.store?.flush?.();
       const completed=F.recordPreparedRedline(rec,result.ref,ctx.host.files(),ctx.host.author(),new Date());if("error" in completed)throw Error(completed.error);
       await saveRedlineRecord(completed.rec);rdlStage="follow";note="Draft evidence recorded. Distribution and disposition remain unapproved.";
      }),!!hold||!ctx.host.store||(!linked&&!exported)||(exported?!ctx.host.reconcileRedlineExport:!ctx.host.exportRedline)));
    const follow=h("div",{},h("h3",{},"Follow-up and disposition"),
      h("p",{class:"hint"},prepared?"Draft evidence recorded. Share only according to approved policy; no manufacturing authorization.":"Complete or re-verify the reviewed draft first. Planning inputs can be kept in the local draft."),
      edit("l.owner",true),edit("l.review",true),edit("l.plan"),more("Conditional deviation details",edit("d.fff"),edit("d.applies"),edit("d.eff"),...def.blocks.filter(b=>b.t==="table"&&b.id==="items").map(b=>table(rec,b))),
      h("p",{class:"hint"},"Controlled issue and item disposition are held until authenticated approval, delivery and closure evidence are qualified. No automatic notification or deviation-list write."),
      btn("Record follow-up plan",()=>void redlineJob(async()=>{
       if(!rec.vals["l.owner"]?.trim()||!/^\d{4}-\d{2}-\d{2}$/.test(rec.vals["l.review"]??"")||!Number.isFinite(Date.parse(rec.vals["l.review"]!)))throw Error("Provide a responsible owner and review date (YYYY-MM-DD).");
       if(F.redlinePreparedIssue(rec,ctx.host.files()))throw Error("Verify and record the draft again before handoff.");
       await saveRedlineRecord(rec);note="Follow-up plan recorded; not an assignment, delivery or closure.";
      }),!prepared||!!hold));
    return [header,controls,rdlStage==="source"?source:rdlStage==="markup"?markup:rdlStage==="review"?review:follow,
      h("div",{class:"acts2",style:"display:flex;gap:4px;flex-wrap:wrap"},btn("Save local draft",()=>void redlineJob(async()=>{if(!ctx.host.store?.flush)throw Error("Durable local checkpoint unavailable.");ctx.host.store.saveDraft(rec,CUR!.baseline);await ctx.host.store.flush();note="Draft saved on this computer (not submitted or published).";}),!ctx.host.store?.flush),btn("Back to My work",()=>{closeFlow();ctx.done("Flow retained. Resume from My work.",null);})),historical];
  }
  async function redlineJob(job:()=>Promise<void>){
    if(busy||flowSubmitting)return;busy=true;flowSubmitting=true;root.inert=true;
    try{await job();}catch(e){note="Held: "+String((e as Error)?.message??e);}finally{busy=false;flowSubmitting=false;root.inert=false;redraw();}
  }
  async function saveRedlineRecord(rec:F.FlowRecord){
    if(!CUR||F.flowDraftBaseline(ctx.host.files().get(F.flowPath(rec.flowId))??null)!==CUR.baseline)throw Error("Shared record changed; local draft retained for review.");
    const plan=F.planSaveFlow(CUR.def,rec,ctx.host.files());if(plan.problems.length)throw Error(plan.problems[0]);
    await ctx.host.applyPlan(plan);CUR={def:CUR.def,rec,baseline:F.flowDraftBaseline(plan.writes[0]!.after)};ctx.host.store?.removeDraft(rec.guid);
  }

  /** D-0173: the drawings or datasheets on the flow's note, and the search that adds one. */
  function extBlock(rec: F.FlowRecord, b: F.FlowBlock): HTMLElement {
    const kind = (b.item === "datasheet" ? "datasheet" : "drawing") as X.ExtKind, text = rec.pick ? ctx.host.files().get(rec.pick) : undefined;
    const refs = text ? X.extRefsOf(text).map((x) => x.ref).filter((r) => r.kind === kind) : [];
    const target = text ? X.extTargetOf(rec.pick, text) : { pn: "", rev: "" }, rev = rec.vals["p.new"] || rec.vals["cr.rev"] || target.rev;   // the change's new revision, else the affected one
    const list = refs.length ? h("ul", {}, ...refs.map((r) => h("li", {}, `${r.root}: ${r.file}`, r.rev ? ` · revision ${r.rev}` : "", r.rev && rev && r.rev.toUpperCase() !== rev.toUpperCase() ? h("span", { class: "err" }, ` (differs from ${rev})`) : "",
      ctx.host.openExternal ? h("button", { class: "sm", onclick: () => { ctx.host.openExternal!(r).catch((e) => { note = String((e as Error)?.message ?? e); redraw(); }); } }, "Open") : null)))
      : h("div", { class: "hint" }, rec.pick ? `No ${kind} on ${rec.pickTitle || rec.pick} yet.` : "No note was selected when this flow started.");
    const btn = rec.pick && ctx.host.attachExternal && !(rec.flow==="CHG"&&rec.changeBasis) ? h("button", { class: "sm", disabled: busy || undefined, onclick: () => {
      ctx.host.attachExternal!(rec.pick, kind, { flowId: rec.flowId, rev }).then((r) => {
        if (r && kind === "drawing") { rec.vals["dw.state"] = "Added to the note"; touched(); }
        redraw();
      }, (e) => { note = "Could not add the file: " + String((e as Error)?.message ?? e); redraw(); });
    } }, `Find and add ${kind === "drawing" ? "the drawing" : "a datasheet"}…`) : h("div", { class: "hint" }, "Adding a file needs the desktop app.");
    return h("div", { class: "grp" }, h("b", {}, b.title ?? (kind === "drawing" ? "Drawing" : "Datasheets")), h("div", { class: "cap" }, `Searched by part number ${target.pn || "—"}${rev ? `, revision ${rev} first` : ""}. The file stays where it is.`), list, btn);
  }

  /** A narrow-sidebar property editor: identity and applicability first, numeric details only when relevant. */
  function specRows(rec:F.FlowRecord,b:F.FlowBlock):HTMLElement {
    const rows=rec.rows[SPC_ROWS]??=[],cols=b.cols??[];
    const box=h("div",{class:"grp"},h("b",{},b.title??"Specification proposals"),h("div",{class:"hint"},"Only selected properties are proposed. Current values remain read-only."));
    const input=(r:F.FlowRow,key:string,locked=false):HTMLElement=>{
      const c=cols.find(x=>x.k===key)!,cur=r[key]??"";
      if(locked)return h("div",{},h("label",{class:"fl"},c.label),h("div",{class:"ro"},cur));
      const el=c.opts?h("select",{"aria-label":c.label},...[...new Set([...c.opts,cur])].map(o=>h("option",{value:o,selected:o===cur||undefined},o||"—"))):key==="reason"||key==="evidence"||key==="condition"?h("textarea",{"aria-label":c.label}):h("input",{type:"text","aria-label":c.label});
      if(!c.opts)(el as HTMLInputElement).value=cur;
      el.addEventListener("input",()=>{r[key]=(el as HTMLInputElement).value;touched();});
      el.addEventListener("change",()=>{r[key]=(el as HTMLInputElement).value;touched();if(c.opts)redraw();});
      return h("div",{},h("label",{class:"fl"},c.label),el);
    };
    for(const [i,r] of rows.entries()){
      const current=rec.specBasis?.properties.find(p=>p.name===r.name),numeric=["Real","Integer"].includes((r.type??"").split("::").at(-1)??"");
      box.append(h("div",{class:"grp"},h("b",{},r.name||"New technical property"),input(r,"name",!!r.selectedName),
        current?h("div",{class:"hint"},"Current: "+(current.value===null?current.state:String(current.value))+" "+current.unit+" · "+current.declaration):h("div",{class:"hint"},"No current property with this name."),
        r.reusePath?h("div",{class:"hint"},"Reference: "+r.reusePath):null,
        input(r,"applicability"),r.applicability==="Conditional"?input(r,"condition"):null,input(r,"action"),
        r.action==="Propose value"?h("div",{},input(r,"type"),input(r,"value"),numeric?input(r,"unit"):null,
          numeric?h("details",{},h("summary",{},"Limits and absolute tolerance"),input(r,"min"),input(r,"max"),input(r,"tolerance")):null,input(r,"evidence")):null,
        input(r,"reason"),h("button",{class:"sm",onclick:()=>{rows.splice(i,1);touched();redraw();}},"Remove proposal")));
    }
    box.append(h("button",{class:"sm",onclick:()=>{rows.push({name:"",type:"",applicability:"",action:"",condition:"",unit:"",value:"",min:"",max:"",tolerance:"",reason:"",evidence:""});touched();redraw();}},"Add row"));
    return box;
  }

  /** Other open drafts for the same Procedure. The first one applied makes the rest stale; nothing is merged. */
  function competingProcedureDrafts(rec:F.FlowRecord):HTMLElement[]{
    const files=ctx.host.files();
    return F.listFlows(files).filter(x=>x.rec.flow==="VCS"&&x.rec.pick===rec.pick&&x.rec.guid!==rec.guid&&x.rec.vals["vcs.kind"]==="Procedure"&&x.rec.vals["vcs.intent"]==="Revise existing definition"&&!witnessedProposal(files,x.path))
      .map(x=>h("p",{class:"err"},"Another draft revises this Procedure: "+x.rec.flowId+" · "+x.rec.author+". Applying this one makes it stale."));
  }
  /** One review per changed reference: exact earlier note beside the current one, a reason, then one new version. */
  function changedReferences(path:string,headHash:string,ro:boolean):HTMLElement[]{
    return procedureReferenceReviews(ctx.host.files(),path).map(r=>{
      const name=r.after?.path??r.before.path,box=h("div",{class:"grp"},h("p",{class:"err"},r.issue||"A note this Procedure refers to has changed: "+name+". Review the change before you revise the Procedure."),h("p",{class:"hint"},"Purpose of this reference: "+r.purpose));
      if(r.issue||ro||!ctx.host.reviewedRequirementDraft)return box;
      let prior=r.before.content;
      const view=h("div",{}),reason=h("textarea",{"aria-label":"Why the Procedure still applies",rows:"2",maxlength:"2000"}) as HTMLTextAreaElement;
      reason.addEventListener("input",()=>view.replaceChildren());
      if(prior===null){
        const file=h("input",{type:"file",accept:".md","aria-label":"Earlier copy of the changed note"}) as HTMLInputElement,result=h("p",{class:"hint"},"The earlier text was not retained by MDSE. Choose the same note from your backup.");
        file.addEventListener("change",()=>void(async()=>{
          const chosen=file.files?.[0];view.replaceChildren();if(!chosen)return;
          // Decode without dropping a byte-order mark, so the exact recorded hash can match.
          prior=matchReferenceCopy(new TextDecoder("utf-8",{ignoreBOM:true}).decode(await chosen.arrayBuffer()),r.before.sha256);
          result.textContent=prior===null?"This file is not the version the Procedure recorded. Choose another copy.":"This is the exact version the Procedure recorded.";
        })());
        box.append(h("label",{},"Earlier copy of the changed note ",file),result);
      }
      box.append(h("label",{},"Why the Procedure still applies ",reason),h("button",{class:"sm",onclick:()=>{
        const plan=planProcedureRecovery(ctx.host.files(),ctx.host.author(),{path,action:"replace-reference",headHash,at:new Date().toISOString(),reason:reason.value.trim(),refUid:r.ownerUid,...(r.before.content===null&&prior!==null?{priorText:prior}:{})});
        if(plan.problems.length){view.replaceChildren(h("p",{class:"err"},plan.problems.join("; ")));return;}
        const reference=parseProcedureWitness(plan.writes[0]!.after)!.reference!;
        const check=h("input",{type:"checkbox","aria-label":"I compared both versions of the referenced note"}) as HTMLInputElement;
        const apply=h("button",{class:"sm",disabled:true,onclick:()=>void(async()=>{
          if(!check.checked||busy||flowSubmitting)return;
          busy=true;flowSubmitting=true;root.inert=true;
          try{const result=await ctx.host.applyPlan(plan);note=plan.summary;ctx.done(note,result.undo);}
          catch(e){note="Reference update held: "+String(e);}
          finally{busy=false;flowSubmitting=false;root.inert=false;redraw();}
        })()},"Update reviewed reference") as HTMLButtonElement;
        check.addEventListener("change",()=>{apply.disabled=!check.checked;});
        const lf=(s:string)=>s.replace(/\r\n/g,"\n"),d=edDiff(lf(reference.before.content),lf(reference.after.content)),shown=(x:string[])=>x.join("\n").trim()||"(none)";
        view.replaceChildren(h("p",{},plan.summary),h("p",{class:"ids"},reference.before.path===reference.after.path?reference.after.path:reference.before.path+" → "+reference.after.path),
          h("b",{},"Changed part, earlier note"),h("pre",{style:"white-space:pre-wrap"},shown(d.removed)),h("b",{},"Changed part, current note"),h("pre",{style:"white-space:pre-wrap"},shown(d.added)),
          h("details",{},h("summary",{},"Full earlier note"),h("pre",{style:"white-space:pre-wrap"},reference.before.content)),h("details",{},h("summary",{},"Full current note"),h("pre",{style:"white-space:pre-wrap"},reference.after.content)),
          h("label",{},check," I compared both versions and the Procedure steps still apply. This records a version in my name; it is not an approval or release."),apply);
      }},"Review updating this reference"),view);
      return box;
    });
  }
  /** Retained versions and explicit recovery. Read-only unless the guarded desktop host applies a reviewed recovery. */
  function procedureHistory(path:string,ro:boolean):HTMLElement{
    const s=procedureLineageStatus(ctx.host.files(),path),l=s.lineage;
    if(s.state==="none"){
      const hint=h("p",{class:"hint"},"No retained Procedure versions. History starts with the next applied version; earlier edits are not reconstructed."),refs=changedReferences(path,"unwitnessed",ro);
      return refs.length?h("div",{},hint,...refs):hint;
    }
    const box=h("details",{class:"grp",open:s.state!=="current"||procedureReferenceReviews(ctx.host.files(),path).length>0||undefined},h("summary",{},"Procedure version history · "+(l.state==="valid"?l.entries.length+" retained":"held")));
    if(s.reason)box.append(h("p",{class:"err"},s.reason));
    for(const p of s.proposals)box.append(h("p",{class:p.issue==="changed"?"err":"hint"},"Applied proposal "+p.issue+": "+p.path+". The exact original is retained in the version record."));
    if(l.state!=="valid")return box;
    if(s.state==="current")box.append(...changedReferences(path,l.head.hash,ro));
    for(const e of [...l.entries].reverse()){
      const w=e.witness;
      box.append(h("details",{},h("summary",{},"Version "+w.sequence+" · "+w.event+" · "+w.author+" · "+w.at.slice(0,16).replace("T"," ")),
        h("button",{class:"sm",onclick:()=>ctx.open(e.file)},"Open version record"),h("p",{class:"ids"},"Witness SHA-256 "+e.hash+(w.proposal?" · proposal "+w.proposal.path:"")),w.reason===undefined?null:h("p",{class:"hint"},w.reference?"Reference to "+w.reference.after.path+" updated by "+w.author+". Reason: "+w.reason:"Edit made outside MDSE, adopted by "+w.author+". Reason: "+w.reason),
        h("pre",{style:"white-space:pre-wrap"},e.afterSection??"No typed section at this version.")));
    }
    if(ro||!ctx.host.reviewedRequirementDraft)return box;
    const at=new Date().toISOString(),act=(label:string,action:LineageRecoveryPin["action"],proposalPath?:string)=>{
      const pin:LineageRecoveryPin={path,action,headHash:l.head.hash,at,...(proposalPath?{proposalPath}:{})},view=h("div",{});
      box.append(h("button",{class:"sm",onclick:()=>{
        const plan=planProcedureRecovery(ctx.host.files(),ctx.host.author(),pin);
        if(plan.problems.length){view.replaceChildren(h("p",{class:"err"},plan.problems.join("; ")));return;}
        const w=plan.writes[0]!;
        view.replaceChildren(h("p",{},plan.summary),h("p",{class:"ids"},w.path),h("b",{},"Before"),h("pre",{style:"white-space:pre-wrap"},w.before??"(no file)"),h("b",{},"After"),h("pre",{style:"white-space:pre-wrap"},w.after),
          h("button",{class:"sm",onclick:()=>void(async()=>{
            if(busy||flowSubmitting)return;
            busy=true;flowSubmitting=true;root.inert=true;
            try{await ctx.host.applyPlan(plan);note=plan.summary;ctx.done(note,null);}
            catch(e){note="Procedure recovery held: "+String(e);}
            finally{busy=false;flowSubmitting=false;root.inert=false;redraw();}
          })()},"Apply reviewed recovery"));
      }},label),view);
    };
    if(s.state==="interrupted"){act("Review completing this version","complete");if(l.head.witness.event!=="Undo")act("Review withdrawing this version","withdraw");}
    if(s.state==="modified")act("Review restoring the retained section","restore-section");
    if(s.state==="modified"&&l.head.afterSection!==null){
      // Adoption adds a version record only; the note already holds the edit.
      const reason=h("textarea",{"aria-label":"Reason for adopting this edit",rows:"2",maxlength:"2000"}) as HTMLTextAreaElement,view=h("div",{});
      reason.addEventListener("input",()=>view.replaceChildren());
      box.append(h("label",{},"Reason for adopting this edit ",reason),h("button",{class:"sm",onclick:()=>{
        const files=ctx.host.files(),plan=planProcedureRecovery(files,ctx.host.author(),{path,action:"adopt-edit",headHash:l.head.hash,at:new Date().toISOString(),reason:reason.value.trim()});
        if(plan.problems.length){view.replaceChildren(h("p",{class:"err"},plan.problems.join("; ")));return;}
        const n=buildIndex(files).notes.get(path)!,raw=files.get(path)!,live=readNativeDefinition(raw,n);
        const check=h("input",{type:"checkbox","aria-label":"I reviewed the exact outside edit"}) as HTMLInputElement;
        const apply=h("button",{class:"sm",disabled:true,onclick:()=>void(async()=>{
          if(!check.checked||busy||flowSubmitting)return;
          busy=true;flowSubmitting=true;root.inert=true;
          try{await ctx.host.applyPlan(plan);note=plan.summary;ctx.done(note,null);}
          catch(e){note="Procedure adoption held: "+String(e);}
          finally{busy=false;flowSubmitting=false;root.inert=false;redraw();}
        })()},"Adopt reviewed edit") as HTMLButtonElement;
        check.addEventListener("change",()=>{apply.disabled=!check.checked;});
        view.replaceChildren(h("p",{},plan.summary),h("p",{class:"ids"},"Adds "+plan.writes[0]!.path+". The note is not changed."),h("b",{},"Last recorded section"),h("pre",{style:"white-space:pre-wrap"},l.head.afterSection!),h("b",{},"Edited section now in the note"),h("pre",{style:"white-space:pre-wrap"},live.state==="valid"?raw.slice(live.start,live.end):""),
          h("label",{},check," I reviewed the exact edit. Adopting it records a version in my name; it is not an approval or release."),apply);
      }},"Review adopting this edit"),view);
    }
    for(const p of s.proposals)act("Review restoring "+p.path,"restore-proposal",p.path);
    return box;
  }

  function definitionCatalog(rec:F.FlowRecord,ro=false):HTMLElement{
    const files=ctx.host.files(),catalog=validationDefinitionCatalog(files),rows=rec.rows.vcsRefs??[],active=rows.filter(r=>r.state==="Active");
    const nativeIndex=buildIndex(files);
    const nativeRead=(path:string)=>{const n=nativeIndex.notes.get(path),raw=files.get(path);if(!n||raw===undefined||!["Procedure","Setup","Failure Mode"].includes(n.type))return null;if([...nativeIndex.notes.values()].filter(x=>x.uid===n.uid||!!n.id&&x.id===n.id).length!==1||n.status==="Retired")return h("p",{class:"err"},"Ambiguous or retired native owner; hold.");const r=readNativeDefinition(raw,n);return r.state==="valid"?h("details",{},h("summary",{},"Native section · current source only"),h("pre",{style:"white-space:pre-wrap"},JSON.stringify(r.value,null,2)),h("p",{class:"hint"},nativeProcedureReferences(r.value,files)||"Exact note references current; no compatibility or execution authorization.")):h("p",{class:"hint"},r.state==="held"?r.reason:"No recognized typed section; legacy content retained.");};
    const basis=rec.validationBases?.at(-1),inScope=(p:string)=>!!basis?.pins.some(x=>x.path===p);
    const box=h("div",{class:"grp"},h("b",{},"Exact definition references"),h("p",{class:"hint"},"Select references deliberately. Scope overlap is context only; other catalog items need explicit applicability rationale. Unknown capabilities remain unknown."));
    const currentNative=nativeRead(rec.pick);if(currentNative)box.append(currentNative);
    if(rec.flow==="VCS"&&rec.vals["vcs.kind"]==="Procedure"&&rec.vals["vcs.intent"]==="Revise existing definition"){
      if(rec.vals["vcs.nativeProcedureSeed"])box.append(h("p",{class:"hint"},"Existing Procedure seeded · SHA-256 "+rec.vals["vcs.nativeProcedureSeed"]+" · history basis "+(rec.vals["vcs.nativeLineageHead"]||"not recorded (preview only)")+(rec.vals["vcs.nativeLineageMember"]?" · new steps follow "+rec.vals["vcs.nativeLineageMember"]:"")));
      else if(rec.vals["vcs.nativeLineageHead"])box.append(h("p",{class:"hint"},"Undone Procedure history loaded · new steps follow "+rec.vals["vcs.nativeLineageMember"]));
      else if(!ro&&nativeIndex.notes.has(rec.pick)&&(readNativeDefinition(files.get(rec.pick)??"",nativeIndex.notes.get(rec.pick)!).state==="valid"||procedureLineageStatus(files,rec.pick).state==="current"))box.append(h("button",{class:"sm",onclick:()=>{note=F.seedNativeProcedureRevision(rec,ctx.host.files())||"Exact Procedure and history basis loaded; prior IDs/order and withdrawn steps retained.";touched();redraw();}},"Load exact Procedure for revision"));
    }
    if(nativeIndex.notes.get(rec.pick)?.type==="Procedure")box.append(procedureHistory(rec.pick,ro));
    if(rec.flow==="FME"){
      const selected=rec.vals["fme.subjectUid"]??"",choices=[{value:"",label:"— choose explicitly —"},...active.filter(r=>r.uid&&r.path!==rec.pick).map(r=>({value:r.uid!,label:r.type+" · "+r.title+" · "+r.path}))];
      if(selected&&!choices.some(o=>o.value===selected))choices.push({value:selected,label:"Withdrawn / unresolved subject · "+selected});
      const select=h("select",{"aria-label":"Exact Failure Mode subject",disabled:ro||undefined},...choices.map(o=>h("option",{value:o.value,selected:o.value===selected},o.label))) as HTMLSelectElement;
      select.addEventListener("change",()=>{rec.vals["fme.subjectUid"]=select.value;touched();redraw();});
      box.append(h("label",{},"Exact Failure Mode subject",select),h("p",{class:"hint"},"Choose from active exact references. Required for first native encoding; no subject or relationship is inferred."));
    }
    const details=(raw:string)=>{try{return JSON.parse(raw) as Record<string,string>;}catch{return {};}};
    const live=(r:F.FlowRow)=>catalog.find(p=>p.path===r.path&&p.uid===r.uid);
    for(const r of rows){
      const p=live(r),isCurrent=p?.hash===r.hash,reason=h("textarea",{"aria-label":"Reference applicability / purpose",disabled:ro||r.state==="Withdrawn"||undefined}) as HTMLTextAreaElement;reason.value=r.reason??"";
      reason.addEventListener("input",()=>{r.reason=reason.value;touched();});
      box.append(h("details",{class:"grp",open:r.state==="Active"||undefined},h("summary",{},r.state+" · "+r.type+" · "+r.title),
        p?h("button",{class:"sm",onclick:()=>ctx.open(p.path)},"Open current note"):null,p?nativeRead(p.path):null,h("p",{class:isCurrent?"hint":"err"},(isCurrent?"Exact source current":"Source changed or unavailable")+" · "+(inScope(r.path??"")?"in captured trace":"outside captured trace")),
        h("div",{class:"hint"},r.path+" · UID "+r.uid+" · "+(r.revision||"unrevisioned")+" · SHA-256 "+r.hash),
        ...Object.entries(details(r.details??"")).map(([k,v])=>h("p",{style:"white-space:pre-wrap"},k+": "+v)),
        p&&!isCurrent?h("details",{},h("summary",{},"Current source details (not selected)"),...Object.entries(details(p.details)).map(([k,v])=>h("p",{style:"white-space:pre-wrap"},k+": "+v))):null,
        h("label",{},"Applicability / purpose",reason),
        !ro&&r.state==="Active"?h("button",{class:"sm",onclick:()=>{r.state="Withdrawn";touched();redraw();}},"Withdraw reference (retain pin)"):null));
    }
    const comparison=active.filter(r=>["Verification","Procedure","Setup"].includes(r.type??""));
    if(comparison.length){
      const keys=[...new Set(["capabilities","equipment","connections","calibration","applicability","preconditions","initial","final","safety","acceptance","measurements","native attribute source lines",...comparison.flatMap(r=>Object.keys(details(r.details??"")))])];
      const head=h("thead",{},h("tr",{},h("th",{},"Source detail"),...comparison.map(r=>h("th",{},r.type+" · "+r.title))));
      const body=h("tbody",{},...keys.map(k=>h("tr",{},h("th",{},k),...comparison.map(r=>h("td",{style:"white-space:pre-wrap"},details(r.details??"")[k]||"Unknown / not recorded")))));
      box.append(h("details",{},h("summary",{},"Compare selected case / procedure / setup source details"),h("p",{class:"hint"},"Retained literal source descriptions, not normalized ranges or compatibility results. Inspect current notes and decide manually."),h("div",{class:"tbl"},h("table",{},head,body))));

    }
    if(ro)return box;
    const search=h("input",{type:"search","aria-label":"Search native definition catalog",placeholder:"Name, path, UID or type"}) as HTMLInputElement;
    const type=h("select",{"aria-label":"Catalog note type"},...["All types",...new Set(catalog.map(p=>p.type))].map(x=>h("option",{value:x},x))) as HTMLSelectElement;
    const list=h("div",{}),count=h("p",{class:"hint"});let page=0;
    const prev=h("button",{class:"sm",onclick:()=>{page--;draw();}},"Previous") as HTMLButtonElement,next=h("button",{class:"sm",onclick:()=>{page++;draw();}},"Next") as HTMLButtonElement;
    const draw=()=>{const q=search.value.trim().toLowerCase(),hits=catalog.filter(p=>(type.value==="All types"||type.value===p.type)&&[p.path,p.title,p.uid,p.type,p.revision].join(" ").toLowerCase().includes(q));page=Math.max(0,Math.min(page,Math.ceil(hits.length/30)-1));const start=page*30,end=Math.min(start+30,hits.length);count.textContent=hits.length?(start+1)+"–"+end+" of "+hits.length+" exact active notes":"No matching exact active notes";prev.disabled=page===0;next.disabled=end>=hits.length;
      list.replaceChildren(...hits.slice(start,end).map(p=>h("details",{class:"grp"},h("summary",{},p.type+" · "+p.title+" · "+(p.revision||"unrevisioned")),h("div",{class:"hint"},p.path+" · "+(inScope(p.path)?"in captured trace":"outside captured trace")),
        ...Object.entries(details(p.details)).map(([k,v])=>h("p",{style:"white-space:pre-wrap"},k+": "+v)),
        h("button",{class:"sm",onclick:()=>ctx.open(p.path)},"Open note"),h("button",{class:"sm",disabled:active.some(r=>r.uid===p.uid)||undefined,onclick:()=>{const err=validationDefinitionSelect(rec,ctx.host.files(),p.path,p.hash);note=err||"Reference captured; enter its purpose.";if(!err)touched();redraw();}},"Select exact reference"))));};
    search.addEventListener("input",()=>{page=0;draw();});type.addEventListener("change",()=>{page=0;draw();});draw();
    box.append(h("details",{},h("summary",{},"Browse native catalog"),h("p",{class:"hint"},"Retired and missing/duplicate UID notes cannot be selected. No capability matching or relationship creation."),search,type,count,list,h("div",{class:"acts2"},prev,next)),
      h("p",{class:"hint"},validationDefinitionSourceIssue(rec,files)||"Current target and active reference pins match."));return box;
  }
  function table(rec: F.FlowRecord, b: F.FlowBlock): HTMLElement {
    const cols = b.cols ?? [], id = b.id ?? "", fixed = id === "files", rows = fixed ? (b.rows ?? []) : (rec.rows[id] ??= []);
    const t = h("table", {}, h("thead", {}, h("tr", {}, ...cols.map((c) => h("th", {}, c.label)), fixed ? null : h("th", {}, ""))));
    const tb = h("tbody", {});
    rows.forEach((r, ri) => {
      tb.append(h("tr", {}, ...cols.map((c) => {
        if (fixed || !c.edit || id==="vcsSteps"&&r.state==="Withdrawn") return h("td", {}, r[c.k] ?? "");
        if(rec.flow==="VCS"&&id==="vcsCriteria"&&c.k==="requirementUid"){
          const target=rec.validationBases?.at(-1)?.pins.find(p=>p.path===rec.pick);
          const candidates=[...(target?.type==="Requirement"?[target]:[]),...(rec.rows.vcsRefs??[]).filter(x=>x.state==="Active"&&x.type==="Requirement")];
          const choices=[{value:"",label:"—"},...candidates.filter((p,i)=>candidates.findIndex(q=>q.uid===p.uid)===i).map(p=>({value:p.uid!,label:p.title+" · "+p.path}))];
          if(r.requirementUid&&!choices.some(x=>x.value===r.requirementUid))choices.push({value:r.requirementUid,label:"Withdrawn / unresolved: "+r.requirementUid});
          const input=h("select",{"aria-label":c.label},...choices.map(x=>h("option",{value:x.value,selected:x.value===(r.requirementUid??"")},x.label))) as HTMLSelectElement;
          input.addEventListener("change",()=>{r.requirementUid=input.value;touched();});return h("td",{},input);
        }
        if(rec.flow==="TPL"&&id==="cases"&&c.k==="setup"&&rec.validationBases?.length){
          const basis=rec.validationBases.at(-1)!;
          const setups=basis.pins.filter(p=>basis.setups.includes(p.path)&&p.type==="Setup"&&p.status!=="Retired");
          const current=r.setupPath?"model:"+r.setupPath:"text:"+(r.setup??"");
          const options=[...new Set([...(c.opts??[]),r.setup??""])].map(v=>({value:"text:"+v,label:v||"—"}));
          for(const p of setups)options.push({value:"model:"+p.path,label:"Setup: "+p.id+" · "+p.title+" · "+(p.revision||"unrevisioned")});
          if(!options.some(o=>o.value===current))options.push({value:current,label:(r.setupPin?"Selected exact Setup: ":"Stale Setup: ")+r.setup});
          const select=h("select",{"aria-label":"Setup or reusable definition"},...options.map(o=>h("option",{value:o.value,selected:o.value===current||undefined},o.label))) as HTMLSelectElement;
          select.addEventListener("change",()=>{const val=select.value;
            if(val.startsWith("model:")){const p=setups.find(p=>p.path===val.slice(6));const err=p?validationSelectPlanSetup(rec,r,ctx.host.files(),p.path,p.hash):"Select via catalog.";if(err)note=err;}
            else{const err=validationWithdrawSetup(rec,r);if(err)note=err;else r.setup=val.slice(5);}
            touched();redraw();
          });
          const list=h("div",{}),search=h("input",{type:"search","aria-label":"Search exact Setup catalog",placeholder:"Search name, path or UID"}) as HTMLInputElement;
          const draw=()=>{const q=search.value.trim().toLowerCase();if(q.length<2){list.replaceChildren(h("p",{class:"hint"},"Enter at least two characters to search exact Setup definitions."));return;}const hits=validationDefinitionCatalog(ctx.host.files(),validationView?.ix).filter(p=>p.type==="Setup"&&[p.title,p.path,p.uid].join(" ").toLowerCase().includes(q));
            list.replaceChildren(h("p",{class:"hint"},hits.length+" exact match(es); showing first 25. Narrow search if needed."),...hits.slice(0,25).map(p=>h("div",{},p.title+" · "+p.path+" · "+(basis.setups.includes(p.path)?"linked":"outside captured trace"),h("button",{class:"sm",onclick:()=>{const err=validationSelectPlanSetup(rec,r,ctx.host.files(),p.path,p.hash);note=err||"Exact setup captured; assess manually.";if(!err)touched();redraw();}},"Select exact Setup"))));};
          search.addEventListener("input",draw);draw();
          const detail=h("details",{},h("summary",{},"Manual Setup catalog"),search,list);
          const manual=h("div",{});
          if(r.setupPin){
            const setting=(k:string,label:string,choices?:string[])=>{const input=choices?h("select",{"aria-label":label},...choices.map(v=>h("option",{value:v,selected:v===r[k]},v))):h("textarea",{"aria-label":label});(input as HTMLInputElement).value=r[k]??"";input.addEventListener("input",()=>{r[k]=(input as HTMLInputElement).value;touched();});input.addEventListener("change",()=>{r[k]=(input as HTMLInputElement).value;touched();});return h("label",{},label,input);};
            let setup:{details?:string}={};try{setup=JSON.parse(r.setupPin);}catch{}const casePin=basis.pins.find(p=>p.path===r.casePath&&p.uid===r.caseUid&&p.hash===r.caseHash);
            manual.append(h("details",{},h("summary",{},"Compare captured case needs and Setup source (literal)"),h("p",{},"Case: "+JSON.stringify(casePin?.details??{})),h("p",{},"Setup: "+setup.details)),
             setting("setupAssessment","Manual capability/applicability assessment",["Unknown / review needed","Reviewed compatible","Reviewed incompatible"]),setting("setupRationale","Assessment rationale / applicable condition"),setting("setupPrerequisites","Prerequisites / dependencies or explicit unknown"),
             h("button",{class:"sm",onclick:()=>{note=validationWithdrawSetup(rec,r)||"Setup withdrawn; history retained.";touched();redraw();}},"Withdraw exact setup"));
          }
          return h("td",{},select,h("div",{class:"hint"},r.setupPath?"Pinned definition; review fit": "Planning label only"),detail,manual);
        }
        let inp: HTMLElement;
        if (c.opts) inp = h("select", { "aria-label": c.label }, ...[...new Set([...(c.opts), r[c.k] ?? ""])].map((o) => h("option", { value: o, selected: o === (r[c.k] ?? "") || undefined }, o || "—")));
        else { inp = h("input", { type: "text", "aria-label": c.label }); (inp as HTMLInputElement).value = r[c.k] ?? ""; }
        inp.addEventListener("input", () => { r[c.k] = (inp as HTMLInputElement).value; touched(); });
        inp.addEventListener("change", () => { r[c.k] = (inp as HTMLInputElement).value; touched(); if (c.opts) redraw(); });
        return h("td", {}, inp);
      }), fixed ? null : h("td", {}, rec.flow==="TPL"&&id==="cases"?h("div",{},
        h("button",{class:"sm",onclick:()=>{note=validationRepeatCase(rec,r)||"Repeat added unselected; enter distinct sample/configuration and review setup. Existing checks may need new occurrence keys.";touched();redraw();}},"Repeat case"),
        h("button",{class:"sm",disabled:ri===0||undefined,"aria-label":"Move case earlier",onclick:()=>{if(ri>0){[rows[ri-1],rows[ri]]=[rows[ri]!,rows[ri-1]!];touched();redraw();}}},"↑"),
        h("button",{class:"sm",disabled:ri===rows.length-1||undefined,"aria-label":"Move case later",onclick:()=>{if(ri<rows.length-1){[rows[ri],rows[ri+1]]=[rows[ri+1]!,rows[ri]!];touched();redraw();}}},"↓")):null,
        id==="vcsSteps"||rec.flow==="TPL"&&id==="cases"&&(r.occurrenceId||r.setupPin||r.setupHistory||r.setupPath)?null:h("button", { class: "sm", title: "Remove this row", onclick: () => { rows.splice(ri, 1); touched(); redraw(); } }, "×"))));
    });
    if (!rows.length) tb.append(h("tr", {}, h("td", { colspan: String(cols.length + 1), class: "hint" }, b.src && b.src !== "files" ? "Nothing found in the vault for the selected note. Add rows by hand if needed." : "No rows yet.")));
    t.append(tb);
    return h("div", { class: "grp" }, h("b", {}, b.title ?? ""), b.note ? h("div", { class: "cap" }, b.note) : "", h("div", { class: "tbl" }, t),
      fixed || id===SPC_REFS ? null : h("button", { class: "sm", onclick: () => { const row=Object.fromEntries(cols.map((c) => [c.k, c.opts ? c.opts[0] ?? "" : ""]));if(id==="vcsSteps"){row.stepId=nextNativeStepId([...rows.map(r=>r.stepId??""),...(rec.vals["vcs.nativeLineageMember"]?[rec.vals["vcs.nativeLineageMember"]]:[])]);if(!row.stepId){note="Step identity held; existing IDs require review.";redraw();return;}}rows.push(row); touched(); redraw(); } }, "Add row"));
  }

  async function submit(key: string): Promise<void> {
    if (!CUR || busy || flowSubmitting) return;
    const { def,baseline } = CUR, before = CUR.rec;
    if(["SPC","TPL"].includes(def.id)&&before.author!==ctx.host.author()){note="Other-author work is read-only.";redraw();return;}
    if(F.flowDraftBaseline(ctx.host.files().get(F.flowPath(before.flowId))??null)!==baseline){note="Shared flow changed since this editing session began. Local draft retained; review before submitting.";redraw();return;}
    const r = F.submitSection(def, before, key, ctx.host.author() || before.author, new Date());
    const refuse = (error: string): void => { const s = F.flowSections(def).find((x) => x.key === key); note = ""; refused = { guid: before.guid, key, error, fields: s ? F.fieldProblems(def, before, s, new Date()) : new Map() }; redraw(); };
    refused = null;
    if ("error" in r) { refuse(r.error); return; }
    const plan = F.planSaveFlow(def, r.rec, ctx.host.files());
    if (plan.problems.length) { refuse(plan.problems.join(" ")); return; }
    busy = true;flowSubmitting=true;redraw();root.inert=true;
    try {
      const res = await ctx.host.applyPlan(plan);
      CUR = { def, rec: r.rec,baseline:F.flowDraftBaseline(plan.writes[0]!.after) }; note = ""; RESTORED = "";
      ctx.host.store?.removeDraft(r.rec.guid);                                // the record now holds everything
      const flowId = r.rec.flowId;
      ctx.done(`${res.message} Section submitted.`, async () => {
        const m = await res.undo();
        const back = ctx.host.files().get(F.flowPath(flowId));
        const prev = back ? F.parseFlowNote(back) : null;
        if (CUR && CUR.rec.flowId === flowId) CUR = prev ? { def, rec: prev,baseline:F.flowDraftBaseline(back??null) } : { def, rec: before,baseline };
        return m;
      });
    } catch (e) { note = "Could not save: " + String((e as Error)?.message ?? e); }
    finally { busy = false;flowSubmitting=false;root.inert=false;redraw(); }
  }

  redraw();
  (root as HTMLElement & { refresh?: () => void }).refresh = redraw;
  return root;
}
