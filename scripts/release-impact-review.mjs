// Private, read-only area-of-effect review. Reuses the Workbench index and
// trusted pinned Git snapshot reader. Never decides release or modifies data.
import {buildIndex,isIndexedPath} from "../tools/workbench/src/index.ts";
import {readImpactSnapshots} from "./validate-vault-publication.mjs";
const ensure=(ok,msg)=>{if(!ok)throw Error(msg);};
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const sorted=x=>[...x].sort(cmp);
const key=x=>String(x).normalize("NFKC").toUpperCase();
const owned=new Set(["hasPart","hasPort","hasAction","hasState","hasFlow","hasRequirement","hasVerification","has"]);
const upstream=new Set([...owned,"references","specializes","dependsOn","uses","derivedFrom","refines","verifies","satisfies","implements","performs","allocatedTo","includes","extendedBy","trace"]);
const outward=new Set(["satisfies","verifies","implements","allocatedTo","performs","derivedFrom","refines","trace","references","hasRequirement","hasVerification","hasFlow"]);
const part=n=>n?.type==="Object"&&n.subtype==="part";
const rev=n=>String(n.meta.revision||n.meta.cl1||"");
function walkSnapshot(files,changedPaths,label,limit){
 const ix=buildIndex(files),diagnostics=[],byUid=new Map(),names=new Map(),symbols=new Map();
 const report=(code,path,detail="")=>diagnostics.push({snapshot:label,code,path,detail});
 function register(map,k,p,code){
  if(!k)return;
  const v=key(k),old=map.get(v);
  if(old&&old!==p)report(code,p,old);else map.set(v,p);
 }
 for(const n of ix.notes.values()){
  register(byUid,n.uid,n.path,"DUPLICATE_UID");
  register(names,n.name,n.path,"AMBIGUOUS_NOTE_NAME");
  for(const s of new Set([n.meta.primarySymbol,n.def?.symbol].filter(Boolean)))register(symbols,s,n.path,"AMBIGUOUS_SYMBOL");
 }
 for(const d of ix.duplicates)report("DUPLICATE_INDEX_ID","",d);
 const seeds=new Set(changedPaths.filter(p=>ix.notes.has(p))),queue=[],seen=new Map(),links=new Map();let capped=false;
 function add(p,depth){
  if(seen.has(p))return;
  if(seen.size>=limit){if(!capped)report("IMPACT_LIMIT_REACHED",p);capped=true;return;}
  seen.set(p,depth);queue.push(p);
 }
 for(const p of sorted(seeds))add(p,0);
 function consider(e,from,to,depth){
  if(!to||!ix.notes.has(to)){report("UNRESOLVED_RELATIONSHIP",from,e.kind);return;}
  const id=JSON.stringify([e.from,e.to,e.kind,e.via,e.label,e.detail,e.ref?.owner??""]);
  links.set(id,{from:e.from,to:e.to,kind:e.kind,via:e.via,label:e.label,detail:e.detail,owner:e.ref?.owner??null});
  add(to,depth+1);
 }
 for(let i=0;i<queue.length;i++){
  const p=queue[i],depth=seen.get(p),n=ix.notes.get(p);
  for(const warning of n.warnings)report("MODEL_SCAN_WARNING",p,warning);
  for(const e of ix.out.get(p)??[]){
   if(!e.to){report("UNRESOLVED_RELATIONSHIP",p,e.kind);continue;}
   if(outward.has(e.kind))consider(e,p,e.to,depth,"out");
   if(e.kind==="hasPart"){
    const child=ix.notes.get(e.to);
    if(part(child)){
     const pin=/(?:^|;\s*)childRevision=([^;]*)/.exec(e.detail)?.[1]?.trim();
     // Do not substitute a newer revision. A CL2 suffix may follow the
     // CL1 pin; without a qualified parser its consistency requires review.
     if(!rev(child))report("MASTER_USAGE_REQUIRES_PIN_REVIEW",p,e.to);
     if(pin&&rev(child)&&pin!==rev(child))report("USAGE_REVISION_REQUIRES_REVIEW",p,e.to);
    }
   }
  }
  for(const e of ix.inn.get(p)??[])if(upstream.has(e.kind))consider(e,p,e.from,depth,"in");
 }
 const nodes=[...seen].map(([p,depth])=>{
  const n=ix.notes.get(p);
  return {uid:n.uid,path:p,type:n.type,subtype:n.subtype,status:n.status,partNumber:part(n)?String(n.meta.partNumber??""):null,revision:part(n)?rev(n):null,depth,direct:seeds.has(p)};
 }).sort((a,b)=>cmp(a.path,b.path));
 return {nodes,edges:[...links.values()].sort((a,b)=>cmp(JSON.stringify(a),JSON.stringify(b))),diagnostics,indexedNotes:ix.notes.size,skippedNotes:ix.skipped};
}
/** Analyze both snapshots; removed edges remain visible in the baseline view.
 * Traversal is intentionally selective, not a certified complete AOE.
 * Unchanged siblings, untyped members, external documents, workflow state and
 * unrecognized SysML constructs need separate review. */
export function analyzeImpactSnapshots(snapshots,{limit=5000}={}){
 ensure(Number.isSafeInteger(limit)&&limit>=1&&limit<=10000,"Invalid impact node limit");
 ensure(snapshots.before instanceof Map&&snapshots.after instanceof Map&&Array.isArray(snapshots.changedPaths)&&Array.isArray(snapshots.problems),"Invalid impact snapshots");
 const paths=sorted(new Set(snapshots.changedPaths));
 const before=walkSnapshot(snapshots.before,paths,"base",limit),after=walkSnapshot(snapshots.after,paths,"head",limit);
 const observed=new Set([...before.nodes,...after.nodes].filter(n=>n.direct).map(n=>n.path));
 const unclassified=paths.filter(p=>!observed.has(p)).map(p=>({path:p,reason:isIndexedPath(p)?"not-indexed-governed-note":"outside-model-index"}));
 const union=new Map();
 for(const [label,result] of [["base",before],["head",after]])for(const n of result.nodes){
  const entry=union.get(n.uid)??{uid:n.uid,base:null,head:null};
  if(entry[label]){entry.ambiguous??=[];entry.ambiguous.push({snapshot:label,node:n});}else entry[label]=n;
  union.set(n.uid,entry);
 }
 return {schema:1,kind:"area-of-effect-review",base:snapshots.base,head:snapshots.head,changedPaths:paths,before,after,affected:[...union.values()].sort((a,b)=>cmp(a.uid,b.uid)),unclassified,diagnostics:[...snapshots.problems,...before.diagnostics,...after.diagnostics],status:"held-for-impact-review",complete:false,authorizesRelease:false,authorizesEcoClosure:false};
}
export function inspectAreaOfEffect(repo,base,head,options){
 return analyzeImpactSnapshots(readImpactSnapshots(repo,base,head),options);
}
