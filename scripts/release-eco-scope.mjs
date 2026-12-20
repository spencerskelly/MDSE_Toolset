// Private candidate ECO drives reconciliation. No change to the shipped
// editor, no use of local approval dates as current release authority.
import MDSE from "../tools/core/src/mdse_core.js";
import {buildIndex} from "../tools/workbench/src/index.ts";
import {readImpactSnapshots} from "./validate-vault-publication.mjs";
import {prepareReleaseDisposition,readReleaseDisposition} from "./release-disposition.mjs";

const ensure=(ok,msg)=>{if(!ok)throw Error(msg);};
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const key=x=>String(x).normalize("NFKC").toUpperCase();
const uid=x=>typeof x==="string"&&/^\d{17}[a-z-]{13}$/.test(x);
const eco=n=>n?.type==="Info"&&n.subtype==="change";
const part=n=>n?.type==="Object"&&n.subtype==="part";
const identity=n=>({uid:n.uid,path:n.path,type:n.type,subtype:n.subtype,partNumber:part(n)?String(n.meta.partNumber??""):null,revision:part(n)?String(n.meta.revision||n.meta.cl1||""):null});
const sortRows=rows=>rows.sort((a,b)=>cmp(JSON.stringify(a),JSON.stringify(b)));

function inventory(files,snapshot,findings){
 const ix=buildIndex(files),byUid=new Map(),names=new Map();
 const add=(code,path,detail="")=>findings.push({snapshot,code,path,detail});
 for(const n of ix.notes.values()){
  if(!uid(n.uid))add("INVALID_UID",n.path);
  const id=key(n.uid),prior=byUid.get(id);
  if(prior)add("AMBIGUOUS_UID",n.path,prior.path);else byUid.set(id,n);
  const k=key(n.name),list=names.get(k)??[];list.push(n);names.set(k,list);
 }
 for(const d of ix.duplicates)add("DUPLICATE_INDEX_ID","",d);
 return {ix,byUid,names,add,files};
}
// The current editor generates a one-line JSON array of wiki links. Hold
// unsupported legacy representations rather than choose a partial link list.
function drives(inv,n){
 const {add}=inv;
 const parsed=MDSE.parse(inv.files.get(n.path));
 const lines=parsed.text.slice(4,parsed.fmBlockEnd).split("\n");
 const hits=lines.filter(l=>/^\s*["']?drives["']?\s*:/i.test(l));
 let links;
 try{
  ensure(hits.length===1&&hits[0].startsWith("drives:"),"missing or ambiguous drives");
  links=JSON.parse(hits[0].slice(7).trim());
  ensure(Array.isArray(links)&&links.length>0&&links.length<=1000,"unsupported drives list");
 }catch{add("INVALID_DRIVES_LIST",n.path);return [];}
 const result=[],seen=new Set();
 for(const l of links){
  const m=typeof l==="string"&&/^\[\[([^\[\]|#\r\n]+)(?:\|[^\[\]|\r\n]+)?\]\]$/.exec(l);
  if(!m){add("UNSUPPORTED_DRIVE_LINK",n.path);continue;}
  const target=m[1].trim(),matches=inv.names.get(key(target))??[];
  // Reuse current basename semantics, but refuse ambiguous matches. No
  // latest revision fallback or guessed full-path resolution.
  if(matches.length!==1){add(matches.length?"AMBIGUOUS_DRIVE_TARGET":"UNRESOLVED_DRIVE_TARGET",n.path,target);continue;}
  const item=matches[0];
  if(item===n||eco(item)){add("INVALID_ECO_DRIVE_TARGET",n.path,item.path);continue;}
  if(seen.has(key(item.uid))){add("DUPLICATE_DRIVE",n.path,item.path);continue;}
  seen.add(key(item.uid));result.push(identity(item));
 }
 return sortRows(result);
}
export function reviewEcoScopeSnapshots(snapshots,expected){
 ensure(snapshots?.before instanceof Map&&snapshots.after instanceof Map&&Array.isArray(snapshots.changedPaths)&&Array.isArray(snapshots.problems),"Invalid snapshot input");
 ensure(uid(expected?.ecoUid)&&typeof expected.ecoNumber==="string"&&expected.ecoPath==="ECO/"+expected.ecoNumber+".md","Expected ECO binding required");
 const findings=[...snapshots.problems],before=inventory(snapshots.before,"base",findings),after=inventory(snapshots.after,"head",findings);
 const current=after.ix.notes.get(expected.ecoPath);
 ensure(eco(current)&&current.uid===expected.ecoUid&&current.meta.ecoNumber===expected.ecoNumber&&snapshots.changedPaths.includes(current.path),"Selected ECO not found in changed snapshot");
 const targets=drives(after,current),targetIds=new Set(targets.map(n=>key(n.uid)));
 const direct=new Map(),unclassified=[];
 for(const p of [...new Set(snapshots.changedPaths)].sort(cmp)){
  const old=before.ix.notes.get(p),next=after.ix.notes.get(p);
  if(!old&&!next){unclassified.push(p);continue;}
  for(const n of [old,next]){
   if(!n||n.uid===current.uid)continue;
   const k=key(n.uid);
   if(!direct.has(k))direct.set(k,n.uid);
  }
 }
 const rows=[];
 for(const [k,id] of direct){
  const b=before.byUid.get(k),h=after.byUid.get(k);
  const required=part(b)||part(h);
  let review=targetIds.has(k)?"driven":"model-scope-review";
  if(required&&!targetIds.has(k))review="missing-part-drive";
  if(!h)review="removed-governed-identity";
  if(b&&h&&[b.uid,b.type,b.subtype,b.meta.partNumber??"",b.meta.revision||b.meta.cl1||""].some((v,i)=>v!==[h.uid,h.type,h.subtype,h.meta.partNumber??"",h.meta.revision||h.meta.cl1||""][i]))review="changed-governed-identity";
  if(eco(b)||eco(h))review="additional-eco";
  rows.push({uid:id,before:b?identity(b):null,after:h?identity(h):null,requiredPartDrive:required,listed:targetIds.has(k),review});
 }
 const extraTargets=targets.filter(n=>!direct.has(key(n.uid)));
 // All overlapping ECOs are review candidates. Historic approvedOn is
 // reported only as a presence flag; not evidence that an ECO is closed.
 const overlaps=[];
 for(const inv of [before,after]){
  for(const n of inv.ix.notes.values()){
   if(!eco(n)||n.uid===current.uid)continue;
   const links=drives(inv,n);
   for(const target of links)if(direct.has(key(target.uid))||targetIds.has(key(target.uid))){
    overlaps.push({snapshot:inv===before?"base":"head",ecoUid:n.uid,ecoPath:n.path,ecoNumber:String(n.meta.ecoNumber??""),targetUid:target.uid,targetPath:target.path,historicalApprovalPresent:!!n.meta.approvedOn,review:"git-authority-review-required"});
   }
  }
 }
 return {schema:1,kind:"eco-scope-review",base:snapshots.base,head:snapshots.head,eco:{uid:current.uid,path:current.path,number:expected.ecoNumber},targets,changed:sortRows(rows),extraTargets,overlaps:sortRows(overlaps),unclassified,findings:sortRows(findings),status:"held-for-eco-review",complete:false,authorizesRelease:false,authorizesEcoClosure:false};
}
// Bind the review to the already verified disposition and repeat its pinned
// scope inspection. This inventory is not persisted or used to close ECOs.
export function inspectEcoReleaseScope(input,dispositionText,dispositionDigest){
 const d=readReleaseDisposition(dispositionText,dispositionDigest,input);
 const checked=prepareReleaseDisposition({...input,preparedAt:d.preparedAt});
 ensure(checked.text===dispositionText&&checked.sha256===dispositionDigest,"Disposition differs from inspected release");
 const result=reviewEcoScopeSnapshots(readImpactSnapshots(input.repo,d.binding.baseline,d.releasedCommit),{ecoUid:d.ecoUid,ecoNumber:d.ecoNumber,ecoPath:d.ecoPath});
 return {...result,dispositionSha256:dispositionDigest,scopeSha256:d.scopeSha256};
}

// Derive a conservative branch footprint from actual changed identities and
// old/new drives of changed ECOs. No inferred latest-revision substitution.
export function branchEcoFootprint(snapshots){
 const findings=[...snapshots.problems],before=inventory(snapshots.before,"base",findings),after=inventory(snapshots.after,"head",findings);
 const rows=new Map(),ecos=new Map(),unclassified=[];
 function add(n,origin,snapshot){
  if(!n||eco(n))return;
  const item=identity(n),id=JSON.stringify([item.uid,item.partNumber,item.revision]);
  const existing=rows.get(id)??{...item,origins:[],paths:[]};
  const evidence={origin,snapshot};
  if(!existing.origins.some(x=>x.origin===origin&&x.snapshot===snapshot))existing.origins.push(evidence);
  if(!existing.paths.includes(n.path))existing.paths.push(n.path);
  rows.set(id,existing);
 }
 for(const p of [...new Set(snapshots.changedPaths)].sort(cmp)){
  const b=before.ix.notes.get(p),h=after.ix.notes.get(p);
  if(!b&&!h){unclassified.push(p);continue;}
  for(const [inv,n,label] of [[before,b,"base"],[after,h,"head"]]){
   if(!n)continue;
   if(!eco(n)){add(n,"changed",label);continue;}
   ecos.set(n.uid,{uid:n.uid,number:String(n.meta.ecoNumber??""),path:n.path});
   for(const target of drives(inv,n)){
    const resolved=inv.byUid.get(key(target.uid));
    if(!resolved){inv.add("DRIVE_IDENTITY_UNAVAILABLE",n.path,target.path);continue;}
    add(resolved,"eco-drive",label);
   }
  }
 }
 if(!ecos.size)findings.push({code:"NO_CHANGED_ECO",snapshot:"head",path:"",detail:"Branch may contain unrecorded work"});
 return {base:snapshots.base,head:snapshots.head,items:sortRows([...rows.values()]),ecos:sortRows([...ecos.values()]),unclassified,findings:sortRows(findings)};
}
