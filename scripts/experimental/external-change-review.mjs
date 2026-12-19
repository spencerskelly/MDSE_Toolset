/* Experimental change classification; never adopts, writes, or authorizes.
 * A host must obtain complete, stable snapshots and independently verify
 * source evidence. Matching a source claim is not authentication.
 * Hashes are evidence pointers; retain full images in the real journal. */
import {recoveryHash} from "./recovery-ledger.mjs";
import {publicationPathProblems} from "../../tools/core/src/publication_scope.ts";
const hash=h=>h===null||typeof h==="string"&&/^[a-f0-9]{64}$/.test(h);
const digest=h=>typeof h==="string"&&/^[a-f0-9]{64}$/.test(h);
const uid=s=>typeof s==="string"&&/^[A-Za-z0-9_-]{8,128}$/.test(s);
const fail=s=>{throw Error(s);};
const cmp=(a,b)=>a<b?-1:a>b?1:0;
function key(path){
 if(typeof path!=="string"||!path||path!==path.normalize("NFC")||path.length>1024||/[\\<>:"|?*\x00-\x1f\x7f]/.test(path)||path.split("/").some(p=>!p||p==="."||p===".."||/[. ]$/.test(p)||/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(p)))fail("Unsafe path");
 return path.normalize("NFKC").toLowerCase();
}
function inventory(rows,baseline){
 if(!Array.isArray(rows)||rows.length>100000)fail("Invalid inventory");
 const m=new Map();
 for(const r of rows){
  const k=key(r.path);
  if(m.has(k))fail("Path alias or duplicate inventory entry");
  if(!["present","absent","held"].includes(r.state)||baseline&&r.state==="held"||r.state==="present"&&!digest(r.hash)||r.state!=="present"&&r.hash!==null)fail("Invalid observation");
  m.set(k,{path:r.path,state:r.state,hash:r.hash});
 }
 return m;
}
function evidenceRows(rows){
 if(!Array.isArray(rows)||rows.length>100000)fail("Invalid source witnesses");
 const result=new Map();
 for(const r of rows){
  const k=key(r.path);
  if(!["git-sync","approved-import","managed-operation","direct-edit"].includes(r.kind)||!uid(r.id)||!hash(r.before)||!hash(r.after)||r.before===r.after||!digest(r.evidenceHash))fail("Invalid source witness");
  const list=result.get(k)??[];
  if(list.some(x=>x.id===r.id&&x.kind===r.kind))fail("Duplicate source witness");
  list.push({path:r.path,kind:r.kind,id:r.id,before:r.before,after:r.after,evidenceHash:r.evidenceHash});
  result.set(k,list);
 }
 return result;
}
function protectedPath(path){
 const p=key(path),parts=p.split("/");
 return parts.some(x=>x.startsWith("."))||p==="_ops"||p.startsWith("_ops/")||p==="99_system"||p.startsWith("99_system/");
}
function normalizePolicy(p){
 if(!p||!Array.isArray(p.roots)||!p.roots.length||!Array.isArray(p.extensions)||!p.extensions.length||!Array.isArray(p.localOnlyRoots))fail("Explicit scope policy required");
 for(const r of [...p.roots,...p.localOnlyRoots])key(r);
 if(p.extensions.some(x=>typeof x!=="string"||!/^\.[a-z0-9]+$/.test(x)))fail("Invalid scope extension");
 const roots=[...p.roots].sort(cmp),localOnlyRoots=[...p.localOnlyRoots].sort(cmp);
 for(const r of roots)for(const l of localOnlyRoots){const a=key(r),b=key(l);if(a===b||a.startsWith(b+"/")||b.startsWith(a+"/"))fail("Overlapping governed and local scope");}
 return {roots,extensions:[...p.extensions].sort(cmp),localOnlyRoots};
}
export function classifyChanges(input){
 try{
  if(!uid(input?.vaultId)||!digest(input.lineageHead)||!digest(input.baselineId)||input.complete!==true||!["clear","pending","unknown"].includes(input.recovery))fail("Complete bound snapshot required");
  const policy=normalizePolicy(input.policy),before=inventory(input.baseline,true),after=inventory(input.current,false),sources=evidenceRows(input.sources??[]);
  const rows=[];
  for(const k of [...new Set([...before.keys(),...after.keys()])].sort(cmp)){
   const a=before.get(k),b=after.get(k),path=a?.path??b.path;
   // Absence must be explicit for any previously witnessed path. New files
   // require an explicit absent baseline from the verified complete inventory.
   if(!a||!b||a.path!==b.path||b.state==="held"){
    rows.push({path,before:a?.hash??null,after:b?.hash??null,state:"held",origin:"unknown",sources:[],detail:"Missing witness, alias or inaccessible target"});continue;
   }
   if(a.hash===b.hash)continue;
   const kind=a.hash===null?"create":b.hash===null?"delete":"modify";
   const all=sources.get(k)??[];
   const exact=all.filter(x=>x.path===path&&x.before===a.hash&&x.after===b.hash).sort((x,y)=>cmp(x.kind+":"+x.id,y.kind+":"+y.id));
   let state="review",origin="unknown",detail="Unexplained change; preserve and investigate";
   if(input.recovery!=="clear"){state="held";detail="Unresolved or unknown transaction state";}
   else if(protectedPath(path)){state="held";detail="Protected control/evidence path; specialized workflow required";}
   else if(policy.localOnlyRoots.some(r=>path.startsWith(r+"/"))){state="local-only";detail="Explicit local scope; never publish or adopt as engineering baseline";}
   else if(publicationPathProblems(path,policy).length){state="held";detail="Outside approved publication scope";}
   else if(exact.length===1){origin=exact[0].kind;detail="Exact source claim matched; independent source verification and review required";}
   else if(exact.length>1){state="held";detail="Ambiguous source claims";}
   rows.push({path,before:a.hash,after:b.hash,kind,state,origin,sources:exact,detail});
  }
  // Reject source claims for paths absent from a supposedly complete inventory.
  for(const k of sources.keys())if(!before.has(k)||!after.has(k))fail("Source outside complete inventory");
  const canonical=m=>[...m.values()].sort((a,b)=>cmp(a.path,b.path));
  const sourceInventory=[...sources.values()].flat().sort((a,b)=>cmp(a.path+":"+a.kind+":"+a.id,b.path+":"+b.kind+":"+b.id));
  const inventoryFingerprint=recoveryHash(JSON.stringify([canonical(before),canonical(after),sourceInventory]));
  const data={schema:1,vaultId:input.vaultId,lineageHead:input.lineageHead,baselineId:input.baselineId,recovery:input.recovery,policy,inventoryFingerprint,rows};
  return {...data,fingerprint:recoveryHash(JSON.stringify(data)),state:input.recovery!=="clear"||rows.some(r=>r.state==="held")?"blocked":rows.some(r=>r.state==="review")?"review":"no-governed-change"};
 }catch(e){return {state:"blocked",issues:[String(e.message??e)],rows:[],fingerprint:null};}
}
/** Record a review proposal against freshly supplied observations. This is
 * not a receipt, adoption, approval, or a bypass of the recovery gate. */
export function proposeReconciliation(previous,fresh,{actor,reason,decisions,validationFingerprint}){
 const current=classifyChanges(fresh);
 if(current.state!=="review"||!previous?.fingerprint||current.fingerprint!==previous.fingerprint)fail("Review stale or blocked");
 if(typeof actor!=="string"||!/^[A-Za-z0-9_-]{3,80}$/.test(actor)||typeof reason!=="string"||!reason.trim()||reason.length>1000||!digest(validationFingerprint))fail("Explicit actor, reason and validation evidence required");
 const paths=current.rows.filter(r=>r.state==="review").map(r=>r.path);
 if(!Array.isArray(decisions)||decisions.length!==paths.length)fail("Every governed change requires a decision");
 const chosen=new Map();
 for(const d of decisions){
  if(!paths.includes(d.path)||chosen.has(d.path)||!["propose-accept","hold"].includes(d.choice))fail("Invalid review decision");
  chosen.set(d.path,d.choice);
 }
 const data={schema:1,state:"proposal-only",vaultId:current.vaultId,baselineId:current.baselineId,lineageHead:current.lineageHead,classificationFingerprint:current.fingerprint,validationFingerprint,actor,reason:reason.trim(),decisions:paths.map(path=>({path,choice:chosen.get(path)}))};
 return {...data,fingerprint:recoveryHash(JSON.stringify(data)),authorizesWrite:false};
}
