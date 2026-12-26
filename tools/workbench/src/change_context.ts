/** Read-only Change context. Working-tree observations are not approved scope or release evidence. */
import {buildIndex,incoming,outgoing} from "./index.ts";
import type {ModelIndex,Note} from "./index.ts";
import {captureNewReuse} from "./new_reuse.ts";
import {captureSpecBasis,specifyBasisIssue} from "./specify.ts";
import {flowPath,listFlows,redlineTargetIssue,verificationRows} from "./flows.ts";
import {noteDocumentControl,extRefsOf,manufacturerPartsOf} from "./ext_files.ts";
import {sha256Text} from "../../importer/src/sha256.ts";

export interface ChangeIdentity {path:string;uid:string;pn:string;revision:string;title:string;hash:string}
export interface ChangeOccurrence {owner:ChangeIdentity;target:ChangeIdentity|null;member:string;line:string;pin:string;quantity:string;unit:string;refDes:string;depth:number;issues:string[]}
export interface ChangeSourceCandidate {path:string;flow:string;flowId:string;guid:string;hash:string;status:string;relationship:string}
const chIdentity=(n:Note,files:Map<string,string>):ChangeIdentity=>({path:n.path,uid:n.uid,pn:n.meta.partNumber??"",revision:n.meta.revision??"",title:n.title,hash:sha256Text(files.get(n.path)??"")});
const chSort=(a:ChangeIdentity,b:ChangeIdentity)=>a.path.localeCompare(b.path);
function chOccurrences(ix:ModelIndex,files:Map<string,string>,owner:Note,depth:number):{rows:ChangeOccurrence[];issues:string[]} {
 const review=captureNewReuse(ix,files,owner.path);
 const rows:ChangeOccurrence[]=[],issues=[...review.issues];
 for(const u of owner.def?.usages.filter(u=>u.kind==="part"&&!u.ref)??[]){
  const line=review.lines.find(r=>r.key===u.name&&r.symbol===u.type);
  const n=line?ix.notes.get(line.target??""):undefined;
  const props=u.props??[],pin=props.find(p=>p.name==="childRevision")?.value??"";
  const rowIssues:string[]=[];
  if(!line||!n)rowIssues.push("Unsupported, unresolved or ambiguous native occurrence; inspect original note.");
  if(!pin)rowIssues.push("No explicit childRevision recorded; do not infer a revision pin.");
  rows.push({owner:chIdentity(owner,files),target:n?chIdentity(n,files):null,member:u.name,line:line?.line??"",pin,quantity:line?.quantity??"",unit:line?.unit??"",refDes:line?.refDes??"",depth,issues:rowIssues});
 }
 return {rows,issues};
}
/** Fresh-index observation on demand. No record mutation or persisted links; source candidates need deliberate review. */
export function captureChangeContext(files:Map<string,string>,path:string){
 const ix=buildIndex(files),n=ix.notes.get(path);
 if(!n||!files.has(path)||n.type!=="Object")return null;
 const target=chIdentity(n,files),issues:string[]=[];
 const uniqueUid=[...ix.notes.values()].filter(x=>x.uid===n.uid).length===1;
 const same=target.pn?[...ix.notes.values()].filter(x=>x.type==="Object"&&x.meta.partNumber===target.pn):[];
 const exact=same.filter(x=>(x.meta.revision??"")===target.revision);
 if(!uniqueUid||target.pn&&exact.length!==1)issues.push("Target UID or exact PN/revision is ambiguous.");
 if(!target.pn)issues.push("No permanent PN recorded; do not issue a number here.");
 const masters=same.filter(x=>!x.meta.revision),own=noteDocumentControl(files.get(path)!);
 const master=masters.length===1?noteDocumentControl(files.get(masters[0]!.path)!):"";
 const known=[...new Set([own,master].filter(Boolean))];
 const control=known.length===1&&["specification","revision"].includes(known[0]!)&&masters.length<=1?known[0]!:"review";
 if(control==="review")issues.push("Control method missing, unresolved or conflicting; review classification.");
 if(control==="revision"&&!target.revision)issues.push("Revision-controlled master is not an exact affected revision; select the revision.");
 if(n.warnings.length||!n.def)issues.push("Native definition cannot be fully assessed; inspect source and parser status.");
 const direct=chOccurrences(ix,files,n,0);issues.push(...direct.issues.map(i=>"Selected element: "+i));
 // Walk reverse exact hasPart relationships using a visited set, preserving occurrences instead of aggregating by PN.
 const seen=new Set([path]),queue=[{path,depth:0}],parents:ChangeIdentity[]=[],uses:ChangeOccurrence[]=[];
 for(let i=0;i<queue.length;i++){
  const child=queue[i]!;
  for(const parentPath of [...new Set(incoming(ix,child.path).filter(e=>e.kind==="hasPart").map(e=>e.from))].sort()){
   const parent=ix.notes.get(parentPath);if(!parent)continue;
   const ctx=chOccurrences(ix,files,parent,child.depth+1);
   const matches=ctx.rows.filter(r=>r.target?.path===child.path);
   if(!matches.length)issues.push("Parent occurrence not uniquely reproduced: "+parentPath+" → "+child.path);
   uses.push(...matches);
   if(seen.has(parentPath)){if(parentPath===path)issues.push("Cyclic where-used relationship returns to the selected element.");continue;}
   seen.add(parentPath);parents.push(chIdentity(parent,files));queue.push({path:parentPath,depth:child.depth+1});
   issues.push(...ctx.issues.map(x=>parentPath+": "+x));
  }
 }
 // Related requirements, interfaces, functions, other explicitly linked notes, and test candidates.
 const basis=captureSpecBasis(ix,files,path);
 if(!basis)issues.push("Exact specification/inheritance context not resolved.");
 else issues.push(...basis.issues);
 const scoped=[path,...parents.map(p=>p.path)];
 const links=scoped.flatMap(p=>[...outgoing(ix,p),...incoming(ix,p)].filter(e=>e.kind!=="hasPart").map(e=>({from:e.from,to:e.to??"",symbol:e.toSymbol,kind:e.kind,via:e.via,label:e.label,detail:e.detail})));
 const related=[...new Map(links.map(e=>[JSON.stringify(e),e])).values()].sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
 const testCandidates=[...new Map(scoped.flatMap(p=>verificationRows(ix,p).map(r=>[r.casePath,r] as const))).values()];
 const candidates:ChangeSourceCandidate[]=[];
 for(const {path:fp,rec} of listFlows(files)){
  if(fp!==flowPath(rec.flowId)||rec.pick!==path||rec.flow==="CHG")continue;
  let relationship="Same path only — confirm historical target";
  if(rec.flow==="SPC"&&rec.specBasis)relationship=rec.specBasis.uid!==target.uid||rec.specBasis.pn!==target.pn||rec.specBasis.revision!==target.revision||specifyBasisIssue(rec,files)?"Pinned proposal stale or different target — review":"Exact current target and pinned proposal — review scope";
  if(rec.flow==="RDL"&&rec.rdlTarget)relationship=rec.rdlTarget.uid!==target.uid||redlineTargetIssue(rec,files)?"Pinned redline target differs — review":"Exact recorded redline target — draft evidence only";
  candidates.push({path:fp,flow:rec.flow,flowId:rec.flowId,guid:rec.guid,hash:sha256Text(files.get(fp)!),status:rec.status,relationship});
 }
 const ecos=related.filter(e=>e.kind==="drives"&&e.to===path).map(e=>ix.notes.get(e.from)).filter((x):x is Note=>!!x&&x.type==="Info"&&x.subtype==="change").map(x=>({identity:chIdentity(x,files),approvalMarker:x.meta.approvedOn??""}));
 return {target,control,issues:[...new Set(issues)],family:same.map(x=>chIdentity(x,files)).sort(chSort),direct:direct.rows,parents:parents.sort(chSort),uses,related,testCandidates,candidates,ecos,manufacturers:manufacturerPartsOf(files.get(path)!),documents:extRefsOf(files.get(path)!).map(x=>x.ref)};
}
