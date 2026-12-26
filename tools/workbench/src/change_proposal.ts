/** Change preparation contract. Exact working-tree proposal; no authorization or engineering writer. */
import {buildIndex,incoming,outgoing} from "./index.ts";
import {captureSpecBasis} from "./specify.ts";
import type {SpecBasis} from "./specify.ts";
import {noteDocumentControl} from "./ext_files.ts";
import {sha256Text} from "../../importer/src/sha256.ts";
import type {FlowRecord,FlowRow} from "./flows.ts";
import {epIsAbstract} from "./effective_parameters.ts";

export const CHG_ROUTES=["Review required","NEW — distinct PN","Same PN — CL1","Same PN — CL2","Document only","No change"];
export const CHG_COMPAT=["Review required","Interchangeable in applicable contexts","Not interchangeable","Not applicable — document/disposition only"];
export const CHG_SOURCE_KINDS=["Specify","Redline","Requirements","FMEA","Verification definition","BOM","Issue","Test","Document","Other"];
export const CHG_REFS="chg.refs";
export const CHG_IMPACT="chg.impact";
export interface ChangeBasis {
 path:string;uid:string;pn:string;revision:string;label:string;control:string;status:string;
 scope:{path:string;uid:string;pn:string;revision:string;hash:string;depth:number}[];
 occurrences:{key:string;owner:string;target:string;symbol:string;member:string;line:string;pin:string;quantity:string;unit:string;refDes:string;effectiveFrom:string;effectiveTo:string;direction:string}[];
 relations:{from:string;to:string;kind:string;symbol:string;member:string;detail:string}[];
 specification:SpecBasis|null;issues:string[];
}
export interface ChangeProposal {at:string;by:string;hash:string}
const chpSort=(a:{path:string},b:{path:string})=>a.path.localeCompare(b.path);
export function captureChangeBasis(files:Map<string,string>,path:string):ChangeBasis|null {
 const ix=buildIndex(files),n=ix.notes.get(path),raw=files.get(path);
 if(!n||!raw||n.type!=="Object"||epIsAbstract(n)||!n.uid||!n.meta.partNumber)return null;
 const all=[...ix.notes.values()],uidCounts=new Map<string,number>(),symbolCounts=new Map<string,number>();
 for(const x of all){uidCounts.set(x.uid,(uidCounts.get(x.uid)??0)+1);if(x.def)symbolCounts.set(x.def.symbol,(symbolCounts.get(x.def.symbol)??0)+1);}
 const pn=n.meta.partNumber,rev=n.meta.revision??"",family=all.filter(x=>x.type==="Object"&&x.meta.partNumber===pn);
 if(uidCounts.get(n.uid)!==1||family.filter(x=>(x.meta.revision??"")===rev).length!==1||!n.def||symbolCounts.get(n.def.symbol)!==1)return null;
 const masters=family.filter(x=>!x.meta.revision),own=noteDocumentControl(raw),master=masters.length===1?noteDocumentControl(files.get(masters[0]!.path)!):"";
 const methods=[...new Set([own,master].filter(Boolean))],control=masters.length<=1&&methods.length===1&&["revision","specification"].includes(methods[0]!)?methods[0]!:"review";
 const issues:string[]=[];
 if(control==="review")issues.push("Resolve missing or conflicting control method.");
 if(control==="revision"&&!rev)issues.push("Select an exact affected revision, not the revision-controlled master.");
 if(control==="specification"&&rev)issues.push("Select the specification-controlled master; historic revisions stay evidence.");
 const depth=new Map([[path,0]]),queue=[path];
 for(let i=0;i<queue.length;i++){const child=queue[i]!;for(const e of incoming(ix,child).filter(e=>e.kind==="hasPart")){
  if(e.from===path)issues.push("Cyclic where-used returns to the target.");
  if(!depth.has(e.from)){depth.set(e.from,depth.get(child)!+1);queue.push(e.from);}
 }}
 const occurrenceOwners=new Set(queue),occurrences:ChangeBasis["occurrences"]=[],sources=new Set<string>([...queue,...family.map(x=>x.path)]);
 for(const owner of occurrenceOwners){
  const o=ix.notes.get(owner)!;
  if(o.warnings.length||o.def?.raw.some(x=>/^part\b/.test(x))||!o.def||symbolCounts.get(o.def.symbol)!==1||uidCounts.get(o.uid)!==1)issues.push("Unresolved native definition: "+owner);
  const seen=new Set<string>();
  for(const u of o.def?.usages.filter(u=>u.kind==="part"&&!u.ref)??[]){
   const p=u.type?ix.bySymbol.get(u.type):undefined,t=p?ix.notes.get(p):undefined;
   if(owner!==path&&(!p||!depth.has(p))){if(!p)issues.push("Unresolved parent structure member: "+owner+" / "+u.name);continue;}
   const key=JSON.stringify([owner,u.name]);if(seen.has(key))issues.push("Ambiguous occurrence: "+owner+" / "+u.name);seen.add(key);
   if(!t||!u.type||symbolCounts.get(u.type)!==1||uidCounts.get(t.uid)!==1)issues.push("Unresolved or ambiguous occurrence: "+owner+" / "+u.name);
   const prop=(k:string)=>u.props?.find(x=>x.name===k)?.value??"";
   if(p)sources.add(p);
   occurrences.push({key,owner,target:p??"",symbol:u.type??"",member:u.name,line:prop("line"),pin:prop("childRevision"),quantity:prop("quantity")||u.mult||"implicit 1",unit:prop("unit"),refDes:prop("refDes"),effectiveFrom:prop("effectiveFrom"),effectiveTo:prop("effectiveTo"),direction:owner===path?"direct":"where-used"});
  }
  if(incoming(ix,owner).some(e=>e.kind==="hasPart"&&e.via==="yaml"))issues.push("Legacy YAML-only parent relationship requires native scope review: "+owner);
 }
 const relations:ChangeBasis["relations"]=[];
 for(const p of queue)for(const e of [...incoming(ix,p),...outgoing(ix,p)]){
  if(e.kind==="hasPart")continue;
  sources.add(e.from);if(e.to)sources.add(e.to);
  relations.push({from:e.from,to:e.to??"",kind:e.kind,symbol:e.toSymbol,member:e.ref?.key??e.label,detail:e.detail});
 }
 const specification=captureSpecBasis(ix,files,path);
 if(!specification)issues.push("Specification context could not be captured.");
 else {for(const s of specification.sources)sources.add(s.path);issues.push(...specification.issues);}
 // Include verification cases for directly related requirements; no test result is accepted.
 for(const p of [...sources])for(const e of incoming(ix,p).filter(e=>e.kind==="verifies"))sources.add(e.from);
 const scope=[...sources].sort().map(p=>{const x=ix.notes.get(p);if(!x||!files.has(p)||uidCounts.get(x.uid)!==1)issues.push("Scope source missing or ambiguous: "+p);return {path:p,uid:x?.uid??"",pn:x?.meta.partNumber??"",revision:x?.meta.revision??"",hash:files.has(p)?sha256Text(files.get(p)!):"",depth:depth.get(p)??-1};});
 return {path,uid:n.uid,pn,revision:rev,label:[pn,n.title].join(" "),control,status:n.status,scope:scope.sort(chpSort),occurrences:occurrences.sort((a,b)=>a.key.localeCompare(b.key)),relations:[...new Map(relations.map(r=>[JSON.stringify(r),r])).values()].sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))),specification,issues:[...new Set(issues)].sort()};
}
export function changeImpactRows(b:ChangeBasis):FlowRow[]{
 return b.occurrences.map(o=>({key:o.key,owner:o.owner,target:o.target,member:o.member,pin:o.pin,decision:"Review required",reason:""}));
}
export function changeReference(files:Map<string,string>,path:string,kind:string):FlowRow|null{
 const raw=files.get(path);if(!raw||!CHG_SOURCE_KINDS.includes(kind)||!path.endsWith(".md")||path.startsWith("99_System/")||path.includes("..")||path.startsWith("/"))return null;
 return {path,kind,hash:sha256Text(raw),purpose:"",applicability:"",decision:"Review required"};
}
export function changeBasisIssue(rec:FlowRecord,files:Map<string,string>):string{
 if(rec.flow!=="CHG")return "";
 if(!rec.changeBasis||rec.changeBasis.path!==rec.pick)return "Confirm the exact Change target and capture its working-tree basis.";
 const live=captureChangeBasis(files,rec.pick);
 if(!live||JSON.stringify(live)!==JSON.stringify(rec.changeBasis))return "Change target, occurrences or linked context changed; retain work and start a fresh review.";
 const seen=new Set<string>();
 for(const r of rec.rows[CHG_REFS]??[]){
  if(r.path===`_ops/Flows/${rec.flowId}.md`||seen.has(r.path??"")||!CHG_SOURCE_KINDS.includes(r.kind??"")||!r.path||!files.has(r.path)||sha256Text(files.get(r.path)!)!==r.hash)return "Change source reference is missing, duplicated, stale or invalid.";
  seen.add(r.path);
 }
 return "";
}
export function changeProposalIssues(rec:FlowRecord):string[]{
 const b=rec.changeBasis;if(!b)return ["Capture exact Change basis."];
 const out=[...b.issues],v=rec.vals,route=v["chg.route"]??"",comp=v["chg.compat"]??"";
 if(!CHG_ROUTES.includes(route)||route==="Review required")out.push("Select an explicit reviewed change route.");
 if(!CHG_COMPAT.includes(comp)||comp==="Review required"||!v["chg.compatReason"]?.trim())out.push("Record interchangeability decision and justification.");
 if(!v["chg.routeReason"]?.trim()||!v["chg.owner"]?.trim()||!v["eco.scope"]?.trim()||!v["rs.stmt"]?.trim()||!v["rs.type"]?.trim())out.push("Record problem/intent, proposed scope, responsible owner and route rationale.");
 if(!v["chg.impactReason"]?.trim()||!v["chg.verify"]?.trim()||!v["chg.operations"]?.trim()||!v["chg.documents"]?.trim())out.push("Record model/requirement/interface/manufacturer impact, verification plan, operations and document disposition (or explicit reason not applicable).");
 if(b.relations.some(r=>r.kind==="drives")&&!v["chg.concurrent"]?.trim())out.push("Review existing ECO references and planned coordination; remote conflicts still require protected checks.");
 if(v["cr.rev"]!==b.revision||v["cr.part"]!==b.label)out.push("Editable legacy affected identity differs from pinned target; restore those fields and use original request for asserted wording.");
 if(["Same PN — CL1","Same PN — CL2"].includes(route)&&b.control!=="revision")out.push("Revision/usage route requires revision-controlled exact owner; incompatible specification changes require NEW.");
 if(route==="Same PN — CL2"&&(v["eco.fff"]!=="No"||comp!=="Interchangeable in applicable contexts"))out.push("CL2 requires no form/fit/function change and reviewed interchangeability.");
 if(route==="Same PN — CL1"&&v["eco.fff"]!=="Yes")out.push("CL1 requires reviewed form/fit/function impact.");
 if(["Same PN — CL1","Same PN — CL2"].includes(route)){
  const from=v["chg.priorLabel"]??"",to=v["p.new"]??"",f=/^([A-Z])(\d{2})$/.exec(from),t=/^([A-Z])(\d{2})$/.exec(to);
  if(!f||!t||!(b.revision===from||b.revision===f[1])||Number(f[2])===0||Number(t[2])!==Number(f[2])+1||t[1]!.charCodeAt(0)!==f[1]!.charCodeAt(0)+(route==="Same PN — CL1"?1:0))out.push("Review exact prior and proposed full CL1/CL2 labels; proposed revision must increment CL2 without reset and CL1 only for CL1 route. No rollover.");
  if(!v["chg.priorEvidence"]?.trim())out.push("Record source evidence for prior full revision label.");
 }
 if(["Document only","No change"].includes(route)&&comp!=="Not applicable — document/disposition only")out.push("Document-only/no-change requires explicit non-definition disposition.");
 if(!["Document only","No change"].includes(route)&&(!v["chg.effectivity"]?.trim()||comp==="Not applicable — document/disposition only"||!["Yes","No"].includes(v["eco.fff"]??"")))out.push("Record effectivity and resolved FFF/compatibility evidence.");
 const rows=rec.rows[CHG_IMPACT]??[],keys=new Set<string>();
 for(const r of rows){const o=b.occurrences.find(x=>x.key===r.key);if(!o||keys.has(r.key??"")||r.owner!==o.owner||r.target!==o.target||r.member!==o.member||r.pin!==o.pin||!["In scope","Excluded"].includes(r.decision??"")||!r.reason?.trim())out.push("Every native occurrence needs unique exact reviewed scope and rationale.");keys.add(r.key??"");}
 if(["Document only","No change"].includes(route)&&(rows.some(r=>r.decision==="In scope")||v["p.new"]?.trim()))out.push("Document-only/no-change cannot propose a BOM occurrence or new part revision.");
 if(keys.size!==b.occurrences.length)out.push("Review every observed native occurrence, including exclusion rationale.");
 for(const r of rec.rows[CHG_REFS]??[])if(!["Use as evidence","Do not incorporate"].includes(r.decision??"")||!r.purpose?.trim()||!r.applicability?.trim())out.push("Each source reference needs applicability, rationale and explicit disposition.");
 return [...new Set(out)];
}
export function changeProposalHash(rec:FlowRecord):string{
 return sha256Text(JSON.stringify({schema:rec.schema,flowId:rec.flowId,flow:rec.flow,guid:rec.guid,created:rec.created,author:rec.author,pick:rec.pick,pickTitle:rec.pickTitle,status:rec.status,events:rec.events,requestRef:rec.requestRef??null,basis:rec.changeBasis,vals:rec.vals,base:rec.base,rows:rec.rows,sub:rec.sub,review:rec.review??null}));
}
