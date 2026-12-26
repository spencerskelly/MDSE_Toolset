/** Specify is a work-record proposal, never a second model authority. */
import {buildIndex,incoming,outgoing} from "./index.ts";
import type {ModelIndex} from "./index.ts";
import {buildEffectiveParameterIndex,epIsAbstract} from "./effective_parameters.ts";
import type {EPValue} from "./effective_parameters.ts";
import {extRefsOf,manufacturerPartsOf} from "./ext_files.ts";
import type {ExtRef,ManufacturerPart} from "./ext_files.ts";
import {sha256Text} from "../../importer/src/sha256.ts";
import type {FlowRecord,FlowRow} from "./flows.ts";

export const SPC_ROWS="sp.specs";
export const SPC_REFS="sp.references";
export const SPC_ROUTES=["Draft definition","Change — same PN or controlled element","NEW — distinct permanent PN","No definition change","Review required"];
export const SPC_ACTIONS=["Keep","Propose value","Propose removal","Review required"];
export const SPC_APPLICABILITY=["Required","Conditional","Optional","Review required"];
export interface SpecBasis {
 path:string; uid:string; pn:string; revision:string; lifecycle:string; status:string; abstract:boolean;
 sources:{path:string;uid:string;hash:string}[]; ancestors:string[]; properties:EPValue[]; issues:string[];
 manufacturers:ManufacturerPart[]; documents:ExtRef[]; related:{path:string;kind:string}[];
}
export function captureSpecBasis(ix:ModelIndex,files:Map<string,string>,path:string):SpecBasis|null {
 const n=ix.notes.get(path),raw=files.get(path);
 if(!n||!raw||!n.uid||[...ix.notes.values()].filter(x=>x.uid===n.uid).length!==1)return null;
 const part=n.def?.keyword==="part def", e=part?buildEffectiveParameterIndex(ix).all.get(path):undefined;
 const links=outgoing(ix,path).filter(e=>["satisfies","derivedFrom","refines","verifies","performs","hasRequirement","hasPort"].includes(e.kind)&&!!e.to).map(e=>({path:e.to!,kind:e.kind}));
 for(const p of [path,...links.filter(e=>["satisfies","hasRequirement","derivedFrom","refines"].includes(e.kind)).map(e=>e.path)])
  for(const e of incoming(ix,p))if(e.kind==="verifies")links.push({path:e.from,kind:"verification candidate"});
 const related=[...new Map(links.map(l=>[JSON.stringify(l),l])).values()].sort((a,b)=>a.path.localeCompare(b.path)||a.kind.localeCompare(b.kind));
 const ancestors=[...(e?.ancestors??[])].sort();
 const sources=[path,...[...new Set([...ancestors,...related.map(l=>l.path)])].filter(p=>p!==path).sort()].map(p=>({path:p,uid:ix.notes.get(p)?.uid??"",hash:files.has(p)?sha256Text(files.get(p)!):""}));
 if(sources.some(s=>!s.uid||!s.hash))return null;
 const issues=[...(e?.issues??[])];
 if(n.warnings.length)issues.push("Target contains unsupported model syntax; inspect the native note.");
 const lifecycle=String(n.meta.partLifecycle??n.status??"").trim().toLowerCase();
 return {path,uid:n.uid,pn:n.meta.partNumber??"",revision:n.meta.revision??"",lifecycle,status:n.status.toLowerCase(),abstract:epIsAbstract(n),sources,ancestors,manufacturers:manufacturerPartsOf(raw),documents:extRefsOf(raw).map(x=>x.ref),related,properties:[...(e?.values.values()??[])].sort((a,b)=>a.name.localeCompare(b.name)),issues};
}
export function specProposalRow(p:EPValue):FlowRow {
 return {name:p.name,selectedName:p.name,type:p.type,unit:p.unit,applicability:"Review required",action:"Review required",condition:"",value:"",min:"",max:"",tolerance:"",reason:"",evidence:""};
}
export function specDraftRouteAllowed(b:SpecBasis):boolean {
 // An explicit proposed lifecycle or unnumbered draft only; unknown/current/retired hold.
 return !b.abstract&&!["released","approved","obsolete","retired","superseded"].includes(b.status)&&(b.lifecycle==="proposed"||(!b.pn&&["draft","development","proposed"].includes(b.lifecycle)));
}
function spNumber(s:string):number|null {
 if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(s))return null;
 const n=Number(s);return Number.isFinite(n)?n:null;
}
export function specifyProposalIssues(rec:FlowRecord):string[] {
 const b=rec.specBasis;if(!b)return ["Capture and confirm the specification target."];
 const out:string[]=[];
 const route=rec.vals["sp.route"]??"";
 if(!SPC_ROUTES.includes(route)||route==="Review required")out.push("Choose a resolved follow-up route.");
 if(route==="Draft definition"&&!specDraftRouteAllowed(b))out.push("Draft route is not available for this lifecycle; review Change or NEW.");
 if(route==="NEW — distinct permanent PN"&&b.abstract)out.push("Abstract definitions do not receive a permanent PN; review catalog change.");
 if(!rec.vals["sp.routeReason"]?.trim())out.push("Record the rationale for the selected identity/change route.");
 if(b.issues.length||b.properties.some(p=>p.state==="conflict"||p.state==="unsupported"))out.push("Resolve unsupported or conflicting native definition before completing; retain draft evidence.");
 const rows=rec.rows[SPC_ROWS]??[],seen=new Set<string>();
 for(const r of rows){
  const name=(r.name??"").trim(),prefix=name||"Unnamed property",p=b.properties.find(v=>v.name===name);
  const fail=(m:string)=>out.push(prefix+": "+m);
  if(!/^[A-Za-z_]\w*$/.test(name)||seen.has(name)||/^(partNumber|revision|uid|id|cl1|status|partLifecycle|numberingStatus|source|drawingLocation)$/i.test(name))fail("use a unique technical property name, not identity metadata.");
  if(r.selectedName&&r.selectedName!==name)fail("selected property name changed; remove and reselect.");
  seen.add(name);
  if(!SPC_APPLICABILITY.includes(r.applicability??"")||r.applicability==="Review required")fail("resolve applicability.");
  if(r.applicability==="Conditional"&&!r.condition?.trim())fail("state the applicability condition.");
  if(!SPC_ACTIONS.includes(r.action??"")||r.action==="Review required")fail("resolve proposed action.");
  if(!r.reason?.trim())fail("record rationale.");
  if(r.action==="Keep"&&(!p||p.state!=="assigned"))fail("Keep needs an assigned current property.");
  if(r.action==="Propose removal"&&(!p||r.applicability==="Required"))fail("removal requires an existing non-required property.");
  if(r.action==="Propose value"){
   const val=(r.value??"").trim(),type=r.type??"",kind=type.split("::").at(-1),numeric=kind==="Real"||kind==="Integer";
   if(!val||!["Real","Integer","Boolean","String"].includes(kind??"")||!r.evidence?.trim())fail("provide value, type and supporting evidence.");
   if(p?.type&&p.type!==type)fail("type differs from current definition; review native schema separately.");
   if(p?.unit&&p.unit!==r.unit)fail("unit differs from current definition; explicit conversion/schema review needed.");
   if(numeric){
    const n=spNumber(val);if(n===null||(kind==="Integer"&&!Number.isSafeInteger(n)))fail("valid numeric literal required.");
    if(!r.unit?.trim())fail("provide unit or explicitly state dimensionless.");
    const min=r.min?.trim()?spNumber(r.min):null,max=r.max?.trim()?spNumber(r.max):null,tol=r.tolerance?.trim()?spNumber(r.tolerance):null;
    if((r.min?.trim()&&min===null)||(r.max?.trim()&&max===null)||(r.tolerance?.trim()&&(tol===null||tol<0)))fail("limits and absolute tolerance must be finite numeric values; tolerance nonnegative.");
    if((min!==null&&max!==null&&min>max)||(n!==null&&((min!==null&&n<min)||(max!==null&&n>max))))fail("nominal value outside ordered limits.");
   }else{
    if(kind==="Boolean"&&!["true","false"].includes(val))fail("Boolean must be true or false.");
    if(r.min?.trim()||r.max?.trim()||r.tolerance?.trim())fail("numeric bounds require scalar numeric type.");
   }
  }
  if(r.reusePath){
   const ref=rec.rows[SPC_REFS]?.find(ref=>ref.path===r.reusePath);
   try{const refBasis=JSON.parse(ref?.snapshot??"") as SpecBasis;if(!refBasis.properties.some(v=>v.name===name&&v.state==="assigned"))fail("reused property has no assigned reference value.");}
   catch{fail("reused property needs its pinned reference; restore reference or remove and reselect row.");}
  }
  if(route==="No definition change"&&r.action!=="Keep")fail("select a change route for a proposed change.");
 }
 for(const r of rec.rows[SPC_REFS]??[]){
  if(!["Reuse reference","Proposed abstract parent"].includes(r.purpose??"")||!r.reason?.trim())out.push("Reference needs purpose and rationale.");
  if(r.purpose==="Proposed abstract parent"&&route==="No definition change")out.push("Proposing a new abstract parent requires a change route.");
 }
 return out;
}
export function specifyRequirementIssues(rec:FlowRecord):string[] {
 const out:string[]=[];
 for(const k of ["q.one","q.ver","q.trace"])if(rec.vals[k]!=="Yes")out.push("All three requirement quality checks must be Yes.");
 const rows=rec.rows.reqs??[],ids=new Set<string>();
 if(!rows.length)out.push("Record at least one testable requirement; applicability exception requires owner review.");
 for(const r of rows){
  const id=(r.id??"").trim();if(!id||ids.has(id)||!r.st?.trim()||!["functional","design","standard","stakeholder","engineering"].includes(r.sub??"")||!["test","analysis","inspection","demonstration"].includes(r.vm??"")||!r.src?.trim())out.push("Requirement rows need unique ID, statement, subtype, verification method and trace source.");
  ids.add(id);
 }
 return [...new Set(out)];
}
/** Recompute on fresh working tree, not cached UI. Reference snapshots are evidence only. */
export function specifyBasisIssue(rec:FlowRecord,files:Map<string,string>):string {
 if(rec.flow!=="SPC")return "";
 if(!rec.specBasis||rec.specBasis.path!==rec.pick)return "Capture and confirm the exact target; existing work stays local.";
 const ix=buildIndex(files),live=captureSpecBasis(ix,files,rec.pick);
 if(!live||JSON.stringify(live)!==JSON.stringify(rec.specBasis))return "Specification target or inherited definition changed; retain work and start a fresh review.";
 for(const r of rec.rows[SPC_REFS]??[]){
  const basis=captureSpecBasis(ix,files,r.path??"");
  if(!basis||basis.uid!==r.uid||JSON.stringify(basis)!==r.snapshot||basis.path===rec.pick||r.purpose==="Proposed abstract parent"&&(!basis.abstract||basis.issues.length>0||basis.properties.some(p=>p.state==="conflict"||p.state==="unsupported")||basis.ancestors.includes(rec.pick)))return "Referenced definition is missing, stale, cyclic or not an abstract parent; review the reference.";
 }
 return "";
}
