// Review saved shared flow continuity, not private drafts or execution of work.
import MDSE from "../tools/core/src/mdse_core.js";
import {buildIndex} from "../tools/workbench/src/index.ts";
import * as F from "../tools/workbench/src/flows.ts";
import {readImpactSnapshots} from "./validate-vault-publication.mjs";
import {analyzeImpactSnapshots} from "./release-impact-review.mjs";
import {readReleaseDisposition,prepareReleaseDisposition} from "./release-disposition.mjs";

const ensure=(ok,msg)=>{if(!ok)throw Error(msg);};
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const canonical=x=>JSON.stringify(x);
// Independent exact semantic comparison; the existing FNV checksum is only
// an edit detector and must never stand in for authenticated evidence.
const stable=x=>Array.isArray(x)?x.map(stable):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort(cmp).map(k=>[k,stable(x[k])])):x;
const token=x=>typeof x==="string"&&/^\d{17}[a-zA-Z-]{13}$/.test(x);
const plain=x=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).every(k=>!["__proto__","constructor","prototype"].includes(k));
const strings=x=>plain(x)&&Object.values(x).every(v=>typeof v==="string");
const date=x=>typeof x==="string"&&Number.isFinite(Date.parse(x));
const validPick=x=>typeof x==="string"&&(x===""||x.length<=1024&&/\.md$/i.test(x)&&x.split("/").every(p=>p&&p!=="."&&p!==".."&&!/[\\\x00-\x1f\x7f]/.test(p)));
const pathMatch=p=>/^_ops\/Flows\/[A-Z0-9]+-\d{4}-\d{4,8}\.md$/.test(p);
const flowArea=p=>p.normalize("NFKC").toLowerCase().startsWith("_ops/flows/");
function parse(text,path){
 ensure(pathMatch(path)&&Buffer.byteLength(text)<=1024*1024,"Unsupported flow path or size");
 const blocks=[...text.matchAll(/^```mdse-flow\r?\n([\s\S]*?)\r?\n```[ \t]*$/gm)];
 ensure(blocks.length===1,"Missing or ambiguous flow state block");
 const r=JSON.parse(blocks[0][1]);
 // The renderer emits one-space JSON. Refuse ambiguous keys or unsupported
 // legacy representations rather than normalize evidence silently.
 ensure(blocks[0][1].replace(/\r\n/g,"\n")===JSON.stringify(r,null,1),"Noncanonical flow state");
 ensure(plain(r)&&r.schema===1&&F.flowDef(r.flow)&&token(r.guid)&&typeof r.flowId==="string"&&r.flowId.startsWith(r.flow+"-")&&F.flowPath(r.flowId)===path&&typeof r.author==="string"&&r.author.length>0&&date(r.created)&&validPick(r.pick)&&typeof r.pickTitle==="string"&&strings(r.vals)&&strings(r.base)&&plain(r.rows)&&Object.values(r.rows).every(v=>Array.isArray(v)&&v.every(strings))&&plain(r.sub)&&Array.isArray(r.events)&&r.events.length>0&&r.events.length<=10000&&["open","complete"].includes(r.status),"Invalid flow state or identity");
 const def=F.flowDef(r.flow),sections=F.flowSections(def).filter(F.submittable),keys=new Set(sections.map(s=>s.key));
 ensure(Object.entries(r.sub).every(([k,v])=>keys.has(k)&&plain(v)&&date(v.at)&&typeof v.by==="string"&&v.by.length>0&&typeof v.hash==="string"&&/^[a-f0-9]{8}$/.test(v.hash)),"Unsupported submitted section");
 ensure(r.review===undefined||plain(r.review)&&Object.values(r.review).every(v=>v===true),"Invalid review markers");
 ensure(r.events[0].ev==="created"&&r.events[0].at===r.created&&r.events[0].by===r.author&&r.events.every((e,i)=>plain(e)&&date(e.at)&&typeof e.by==="string"&&e.by.length>0&&["created","section_submitted","reopened","completed"].includes(e.ev)&&(i===0||e.ev!=="created"&&Date.parse(e.at)>=Date.parse(r.events[i-1].at))&&(["section_submitted","reopened"].includes(e.ev)?keys.has(e.section):e.section===undefined)),"Invalid flow event history");
 ensure(r.events.some(e=>e.ev==="section_submitted"),"No saved section submission");
 for(const [k,v] of Object.entries(r.sub))ensure(r.events.some(e=>e.ev==="section_submitted"&&e.section===k&&e.at===v.at&&e.by===v.by),"Submission has no matching event");
 const n=MDSE.parse(text),fm=n.text.slice(4,n.fmBlockEnd).split("\n");
 for(const k of ["mdseFlow","flowId","guid","status","author"]){
  const hits=fm.filter(l=>new RegExp("^\\s*[\"']?"+k+"[\"']?\\s*:","i").test(l));
  ensure(hits.length===1&&hits[0].startsWith(k+":"),"Ambiguous flow header");
 }
 ensure(n.meta.mdseFlow===r.flow&&n.meta.flowId===r.flowId&&n.meta.guid===r.guid&&n.meta.status===r.status&&n.meta.author===r.author,"Flow header differs from state");
 const states=sections.map(s=>({key:s.key,state:F.sectionState(def,r,s),missing:F.missingRequired(def,r,s).length}));
 const reviews=F.flowReviewFields(def,r).map(f=>f.id).sort(cmp);
 const allSubmitted=states.every(s=>s.state==="submitted"&&!s.missing)&&!reviews.length;
 const consistent=r.status==="complete"?allSubmitted&&r.events.at(-1).ev==="completed":!allSubmitted;
 return {r,path,text,states,reviews,consistent};
}
function inventory(files,snapshot,findings){
 const byGuid=new Map(),byId=new Map(),ix=buildIndex(files);let count=0;
 for(const [p,text] of files){
  if(!flowArea(p))continue;
  ensure(++count<=10000,"Flow inventory exceeds evaluation limit");
  let f;try{f=parse(text,p);}catch(e){findings.push({snapshot,path:p,code:"INVALID_FLOW_RECORD",detail:e instanceof Error&&e.name!=="SyntaxError"&&e.name!=="TypeError"?e.message:"Malformed flow state"});continue;}
  const k=f.r.guid.toLowerCase(),id=f.r.flowId;
  if(byGuid.has(k)){findings.push({snapshot,path:p,code:"DUPLICATE_FLOW_GUID",other:byGuid.get(k).path});continue;}
  if(byId.has(id))findings.push({snapshot,path:p,code:"DUPLICATE_FLOW_ID",other:byId.get(id)});
  byId.set(id,p);byGuid.set(k,f);
  if(!f.consistent)findings.push({snapshot,path:p,code:"FLOW_COMPLETION_INCONSISTENT"});
  if(f.r.pick&&!ix.notes.has(f.r.pick))findings.push({snapshot,path:p,code:"FLOW_PICK_UNRESOLVED"});
 }
 return {byGuid,ix};
}
export function reviewFlowContinuitySnapshots(snapshots,{limit=5000}={}){
 ensure(snapshots?.before instanceof Map&&snapshots.after instanceof Map&&Array.isArray(snapshots.changedPaths)&&Array.isArray(snapshots.problems),"Invalid snapshot input");
 const impact=analyzeImpactSnapshots(snapshots,{limit}),findings=[...impact.diagnostics],old=inventory(snapshots.before,"base",findings),next=inventory(snapshots.after,"head",findings);
 for(const p of snapshots.changedPaths)if(flowArea(p)&&!pathMatch(p))findings.push({code:"UNSUPPORTED_FLOW_PATH",path:p});
 const affected=new Set(impact.affected.map(x=>x.uid)),rows=[];
 for(const k of [...new Set([...old.byGuid.keys(),...next.byGuid.keys()])].sort(cmp)){
  const b=old.byGuid.get(k),h=next.byGuid.get(k),r=h?.r??b.r,issues=[];
  const oldPick=b?.r.pick?old.ix.notes.get(b.r.pick):null,newPick=h?.r.pick?next.ix.notes.get(h.r.pick):null;
  const impacted=!!(oldPick&&affected.has(oldPick.uid)||newPick&&affected.has(newPick.uid));
  if(b&&!h)issues.push("FLOW_RECORD_REMOVED_REQUIRES_REVIEW");
  if(b&&h){
   for(const field of ["guid","flowId","flow","author","created","pick","base"])if(canonical(b.r[field])!==canonical(h.r[field]))issues.push("FLOW_IDENTITY_OR_ORIGIN_CHANGED:"+field);
   if(canonical(b.r.events)!==canonical(h.r.events.slice(0,b.r.events.length)))issues.push("FLOW_EVENT_HISTORY_REWRITTEN");
   const appended=h.r.events.slice(b.r.events.length);
   for(const [section,sub] of Object.entries(b.r.sub)){
    const current=h.r.sub[section];
    if(!current||canonical(current)!==canonical(sub)&&!appended.some(e=>e.ev==="section_submitted"&&e.section===section&&e.at===current.at&&e.by===current.by))issues.push("FLOW_SUBMISSION_HISTORY_CHANGED:"+section);
   }
   const def=F.flowDef(b.r.flow);
   for(const section of F.flowSections(def).filter(F.submittable)){
    const previous=b.r.sub[section.key],current=h.r.sub[section.key];
    if(previous&&current&&canonical(previous)===canonical(current)&&canonical(stable(F.sectionContent(def,b.r,section)))!==canonical(stable(F.sectionContent(def,h.r,section))))issues.push("FLOW_SECTION_CONTENT_CHANGED_WITHOUT_RESUBMIT:"+section.key);
   }
   if(b.text!==h.text&&!appended.length)issues.push("FLOW_RECORD_CHANGED_WITHOUT_EVENT");
   if(oldPick&&(!newPick||oldPick.uid!==newPick.uid))issues.push("FLOW_PICK_IDENTITY_CHANGED");
  }
  if(h&&!h.consistent)issues.push("FLOW_COMPLETION_INCONSISTENT");
  if(h?.r.pick&&!newPick)issues.push("FLOW_PICK_UNRESOLVED");
  if(impacted&&(b?.r.status==="open"||h?.r.status==="open"))issues.push("AFFECTED_UNFINISHED_FLOW");
  if(h?.r.status==="open"&&h.states.some(s=>s.state==="stale"))issues.push("STALE_SUBMITTED_SECTION");
  if(h?.reviews.length)issues.push("OUTSTANDING_FLOW_REVIEW");
  rows.push({guid:r.guid,flowId:r.flowId,flow:r.flow,beforePath:b?.path??null,afterPath:h?.path??null,beforeStatus:b?.r.status??null,afterStatus:h?.r.status??null,pick:r.pick,pickUidBefore:oldPick?.uid??null,pickUidAfter:newPick?.uid??null,impacted,recordChanged:b?.text!==h?.text,sections:h?.states??[],reviewFields:h?.reviews??[],issues});
 }
 return {schema:1,kind:"flow-continuity-review",base:snapshots.base,head:snapshots.head,rows,findings,impactComplete:false,privateDraftsInspected:false,status:"held-for-flow-review",authorizesRelease:false,authorizesEcoClosure:false};
}
export function inspectReleaseFlowContinuity(input,dispositionText,dispositionDigest){
 const d=readReleaseDisposition(dispositionText,dispositionDigest,input),checked=prepareReleaseDisposition({...input,preparedAt:d.preparedAt});
 ensure(checked.text===dispositionText&&checked.sha256===dispositionDigest,"Disposition differs from inspected release");
 return {...reviewFlowContinuitySnapshots(readImpactSnapshots(input.repo,d.binding.baseline,d.releasedCommit)),dispositionSha256:dispositionDigest,scopeSha256:d.scopeSha256};
}
