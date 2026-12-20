/* Desktop-only durable evidence store; inject Node fs/path for browser bundles.
 * No journal cleanup or replay. A missing, malformed or conflict receipt blocks
 * another managed mutation. Trusted filesystem; no guarantee against external writers. */
import {assertDirectoryDurability,type DirectoryDurabilityPort} from "./workspace_coordination.ts";
import {Sha256} from "../../importer/src/sha256.ts";
import {documentSafeRelative} from "./document_identity.ts";
type EvidenceFs=typeof import("node:fs");
type EvidencePath=typeof import("node:path");
export interface TransactionTargetReview {path:string;state:"before"|"after"|"both"|"other"|"held";detail:string}
const evidenceId=/^TX-\d+-[a-f0-9]{16}(?:[a-f0-9]{16})?$/;
export type TerminalDisposition="accept-before"|"accept-after";
export interface TerminalWitness {path:string;sha256:string|null}
export interface TerminalReview {
 id:string;preparedHash:string;receiptHash:null;reviewHash:string|null;
 disposition:TerminalDisposition;targets:TerminalWitness[];
}
export interface CompletedChildWitness {
 id:string;actor:string;preparedHash:string;terminalHash:string;
 terminalKind:"receipt"|"reviewed-resolution";
 targets:{path:string;beforeHash:string|null;afterHash:string|null}[];
 authorizesWrite:false;
}
const evidenceHash=(bytes:Uint8Array|null):string|null=>bytes===null?null:new Sha256().update(bytes).hex();
const validActor=(actor:unknown):actor is string=>typeof actor==="string"&&/^[A-Za-z0-9_-]{3,80}$/.test(actor);
const validReason=(reason:unknown):reason is string=>typeof reason==="string"&&!!reason.trim()&&reason.length<=1000&&!/[\x00-\x1f\x7f]/.test(reason);

export function transactionEvidenceStore(fs:EvidenceFs,path:EvidencePath,vaultRoot:string,provider?:DirectoryDurabilityPort){
 const root=fs.realpathSync(vaultRoot),base="_ops/Transactions",max=64*1024*1024;
 const stat=(p:string)=>{try{return fs.lstatSync(p);}catch(e){if((e as NodeJS.ErrnoException).code==="ENOENT")return null;throw e;}};
 if(provider&&provider.canonicalRoot!==root)throw Error("Managed write blocked: provider root mismatch");
 const syncDir=(p:string)=>assertDirectoryDurability(fs,p,provider);
 const assertWritable=()=>syncDir(root);
 const resolve=(rel:string,createParents=false)=>{
  if(!rel.startsWith(base+"/")&&rel!==base)throw Error("Outside evidence store");
  const parts=rel.split("/");if(parts.some(p=>!p||p==="."||p===".."||p.includes("\\")||/[\x00-\x1f]/.test(p)))throw Error("Unsafe evidence path");
  let at=root;
  for(const [i,part] of parts.entries()){
   if(fs.readdirSync(at).some(n=>n!==part&&n.normalize("NFKC").toLowerCase()===part.normalize("NFKC").toLowerCase()))throw Error("Evidence path alias");
   const parent=at;at=path.join(at,part);
   let s=stat(at);if(!s&&i<parts.length-1){if(!createParents)return null;fs.mkdirSync(at,{mode:0o700});syncDir(parent);provider?.registerCreatedDirectory(at);s=stat(at);}
   if(s&&(s.isSymbolicLink()||(i<parts.length-1&&!s.isDirectory())))throw Error("Unsafe evidence path");
  }
  return at;
 };
 const read=(rel:string)=>{
  const p=resolve(rel);if(!p)return null;const s=stat(p);
  if(!s)return null;if(!s.isFile()||s.isSymbolicLink()||s.size>max)throw Error("Invalid evidence file");
  return new Uint8Array(fs.readFileSync(p));
 };
 const json=(rel:string)=>{const b=read(rel);return b===null?null:JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(b));};
 const list=()=>{
  const p=resolve(base);if(!p)return [];const s=stat(p);if(!s)return [];
  if(!s.isDirectory()||s.isSymbolicLink())throw Error("Unsafe evidence root");
  const names=fs.readdirSync(p);if(names.length>5000)throw Error("Transaction journal inspection limit exceeded");
  return names;
 };
 function inspectOne(id:string){
   try{
    if(!evidenceId.test(id))throw Error("Unrecognized transaction directory");
    const preparedBytes=read(base+"/"+id+"/prepared.json"),receiptBytes=read(base+"/"+id+"/receipt.json"),resolutionBytes=read(base+"/"+id+"/resolution.json");
    const parse=(b:Uint8Array|null)=>b===null?null:JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(b));
    const prepared=parse(preparedBytes),receipt=parse(receiptBytes);
    if(!prepared||prepared.meta?.id!==id)throw Error("Prepared intent missing or invalid");
    if(prepared.kind==="binary-create-v1"||prepared.kind==="user-db-append-v1")validateBinaryArchive(id,prepared);
    if(resolutionBytes!==null){
     if(receiptBytes!==null)throw Error("Both receipt and reviewed resolution exist; investigate");
     const terminal=validateResolution(id,prepared,preparedBytes!,parse(resolutionBytes),read(base+"/"+id+"/review.json"));
     return {id,state:terminal.disposition==="accept-after"?"completed" as const:"recovered" as const,detail:"Reviewed terminal disposition: "+terminal.disposition+"; no replay or historical receipt synthesized"};
    }
    if(!receipt||receipt.id!==id||!["completed","recovered","conflict"].includes(receipt.state)||!Array.isArray(receipt.attempted)||!Array.isArray(receipt.verified)||!Array.isArray(receipt.conflicts))throw Error("Terminal receipt missing or invalid");
    if(receipt.state==="conflict"||receipt.conflicts.length)throw Error("Unresolved transaction conflict");
    const operations=Array.isArray(prepared.operations)?prepared.operations.map((w:{path:string})=>w.path):typeof prepared.path==="string"?[prepared.path]:null;
    if(!operations||operations.some((p:unknown)=>typeof p!=="string")||new Set(operations).size!==operations.length)throw Error("Prepared targets invalid");
    if(receipt.attempted.some((p:unknown)=>!operations.includes(p))||receipt.verified.some((p:unknown)=>!receipt.attempted.includes(p)))throw Error("Receipt targets differ from intent");
    if(receipt.state==="completed"&&(JSON.stringify(receipt.verified)!==JSON.stringify(operations)||JSON.stringify(receipt.attempted)!==JSON.stringify(operations)))throw Error("Incomplete completion evidence");
    return {id,state:receipt.state as "completed"|"recovered",detail:"Terminal evidence present"};
   }catch(e){return {id,state:"review" as const,detail:e instanceof Error?e.message:String(e)};}
 }
 function validateBinaryArchive(id:string,p:any){
  const expected=base+"/"+id+"/after.bin";
  const validHash=(v:unknown)=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
  const validSize=(v:unknown)=>typeof v==="number"&&Number.isSafeInteger(v)&&v>0&&v<=25*1024*1024;
  const verify=(rel:string,size:number,hash:string)=>{
   const bytes=read(rel);
   if(bytes===null||bytes.length!==size||new Sha256().update(bytes).hex()!==hash)throw Error("Missing or corrupt retained binary image: "+rel);
  };
  if(typeof p.path!=="string"||!documentSafeRelative(p.path)||p.path.normalize("NFKC").toLowerCase().startsWith("_ops/transactions/")||!validHash(p.afterHash)||p.afterArchive!==expected||!validSize(p.afterSize))throw Error("Invalid retained binary intent");
  if(p.kind==="user-db-append-v1"){
   if(p.dataType!=="review-observation"||typeof p.owner!=="string"||!/^[a-z0-9][a-z0-9_-]{2,39}$/.test(p.owner)||/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/.test(p.owner)||p.meta.actor!==p.owner||p.path!=="_ops/Databases/"+p.dataType+"/"+p.owner+".db")throw Error("Invalid retained shard owner or scope");
   if(p.beforeHash===null){
    if(p.beforeArchive!==null||p.beforeSize!==null)throw Error("Invalid absent shard baseline");
   }else{
    const prior=base+"/"+id+"/before.db";
    if(!validHash(p.beforeHash)||!validSize(p.beforeSize)||p.beforeArchive!==prior||p.beforeHash===p.afterHash)throw Error("Invalid retained shard baseline");
    verify(prior,p.beforeSize,p.beforeHash);
   }
  }else if(p.beforeHash!==null)throw Error("Invalid retained binary creation baseline");
  verify(expected,p.afterSize,p.afterHash);
 }
 // Only complete retained formats are eligible. The old hash-only binary
 // format, unknown schema, control journal paths and no-op plans stay held.
 function terminalWitnesses(id:string,p:any,disposition:TerminalDisposition):TerminalWitness[]{
  if(!p||p.meta?.id!==id||!validActor(p.meta.actor)||typeof p.meta.context!=="string"||!p.meta.context.trim()||typeof p.meta.capability!=="string"||!p.meta.capability.trim()||typeof p.meta.at!=="string"||!Number.isFinite(Date.parse(p.meta.at)))throw Error("Incomplete retained transaction metadata");
  if(disposition!=="accept-before"&&disposition!=="accept-after")throw Error("Unsupported terminal disposition");
  const after=disposition==="accept-after";
  const safe=(rel:unknown,binary:boolean)=>{
   if(typeof rel!=="string"||!documentSafeRelative(rel)||rel!==rel.normalize("NFC")||rel.normalize("NFKC").toLowerCase().startsWith("_ops/transactions/")||(!binary&&!/\.(md|json|canvas)$/i.test(rel))||rel.normalize("NFKC").toLowerCase().startsWith("99_system/22_views/"))throw Error("Unsupported retained recovery target");
   return rel;
  };
  if(p.kind==="binary-create-v1"||p.kind==="user-db-append-v1"){
   if(p.operations!==undefined)throw Error("Ambiguous retained intent format");
   validateBinaryArchive(id,p);
   return [{path:safe(p.path,true),sha256:after?p.afterHash:p.beforeHash}];
  }
  if(p.kind!==undefined||p.path!==undefined||!Array.isArray(p.operations)||!p.operations.length||p.operations.length>25000)throw Error("Unsupported or empty retained intent");
  const seen=new Set<string>();
  return p.operations.map((w:any)=>{
   if(!w||!(w.before===null||typeof w.before==="string")||!(w.after===null||typeof w.after==="string")||w.before===w.after)throw Error("Invalid retained text images");
   const rel=safe(w.path,false),key=rel.normalize("NFKC").toLowerCase();
   if(seen.has(key))throw Error("Ambiguous retained target");seen.add(key);
   const value=after?w.after:w.before;
   return {path:rel,sha256:evidenceHash(value===null?null:new TextEncoder().encode(value))};
  });
 }
 function validateResolution(id:string,p:any,preparedBytes:Uint8Array,r:any,reviewBytes:Uint8Array|null):TerminalReview{
  if(!r||r.schema!==1||r.kind!=="reviewed-terminal-v1"||r.id!==id||r.preparedHash!==evidenceHash(preparedBytes)||r.receiptHash!==null||r.reviewHash!==evidenceHash(reviewBytes)||!validActor(r.actor)||!validReason(r.reason)||typeof r.at!=="string"||!Number.isFinite(Date.parse(r.at))||r.sourceWrites!==false)throw Error("Invalid or changed reviewed terminal evidence");
  const targets=terminalWitnesses(id,p,r.disposition);
  if(JSON.stringify(r.targets)!==JSON.stringify(targets))throw Error("Reviewed terminal witnesses differ from retained intent");
  return {id,preparedHash:r.preparedHash,receiptHash:null,reviewHash:r.reviewHash,disposition:r.disposition,targets};
 }
 function inspect(){return list().map(inspectOne);}
 // Read-only inspection of a retained plan. Never synthesize a terminal receipt.
 async function review(id:string){
  if(!evidenceId.test(id))throw Error("Invalid transaction identity");
  const preparedBytes=read(base+"/"+id+"/prepared.json"),receiptBytes=read(base+"/"+id+"/receipt.json");
  const prepared=preparedBytes===null?null:JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(preparedBytes));
  if(!prepared||prepared.meta?.id!==id)throw Error("Prepared transaction missing or invalid");
  const historical=inspectOne(id);
  const targets:TransactionTargetReview[]=[];
  const current= (rel:string,binary=false):Uint8Array|null=>{
   if(!rel||rel.startsWith("/")||rel.includes("\\")||/[<>:"|?*\x00-\x1f\x7f]/.test(rel)||rel.split("/").some(p=>!p||p.startsWith(".")||p.endsWith(".")||p.endsWith(" "))||rel.toLowerCase().startsWith("_ops/transactions/"))throw Error("Unsafe target path");
   if((!binary&&!/\.(md|json|db|canvas)$/i.test(rel))||rel.normalize("NFKC").toLowerCase().startsWith("99_system/22_views/"))throw Error("Unsupported target type");
   if(!documentSafeRelative(rel)||rel.normalize("NFKC").toLowerCase().startsWith("_ops/transactions/"))throw Error("Unsafe target path");
   let at=root;
   for(const [i,part] of rel.split("/").entries()){
    if(fs.readdirSync(at).some(n=>n!==part&&n.normalize("NFKC").toLowerCase()===part.normalize("NFKC").toLowerCase()))throw Error("Target path alias");
    at=path.join(at,part);const s=stat(at);if(!s)return null;
    if(s.isSymbolicLink()||(i<rel.split("/").length-1&&!s.isDirectory()))throw Error("Unsafe target path");
   }
   const s=stat(at);if(!s||!s.isFile()||s.size>max)throw Error("Unsafe or oversized target");
   return new Uint8Array(fs.readFileSync(at));
  };
  const result=(p:string,b:boolean,a:boolean):TransactionTargetReview=>({path:p,state:b&&a?"both":b?"before":a?"after":"other",detail:b||a?"Current content matches retained witness":"Unexpected content preserved; inspect manually"});
  if(Array.isArray(prepared.operations)){
   if(prepared.operations.length>25000)throw Error("Transaction target inspection limit exceeded");
   const seen=new Set<string>();
   for(const w of prepared.operations){
    if(!w||typeof w.path!=="string"||seen.has(w.path.normalize("NFKC").toLowerCase())||!(w.before===null||typeof w.before==="string")||!(w.after===null||typeof w.after==="string"))throw Error("Invalid retained text operation");
    seen.add(w.path.normalize("NFKC").toLowerCase());
    try{const bytes=current(w.path),text=bytes===null?null:new TextDecoder("utf-8",{fatal:true,ignoreBOM:true}).decode(bytes);targets.push(result(w.path,text===w.before,text===w.after));}
    catch(e){targets.push({path:w.path,state:"held",detail:e instanceof Error?e.message:String(e)});}
   }
  }else if(typeof prepared.path==="string"&&/^[a-f0-9]{64}$/.test(prepared.afterHash??"")&&(prepared.beforeHash===null||/^[a-f0-9]{64}$/.test(prepared.beforeHash??""))){
   try{if(prepared.kind==="binary-create-v1"||prepared.kind==="user-db-append-v1")validateBinaryArchive(id,prepared);const bytes=current(prepared.path,prepared.kind==="binary-create-v1"),hash=evidenceHash(bytes);targets.push(result(prepared.path,hash===prepared.beforeHash,hash===prepared.afterHash));}
   catch(e){targets.push({path:prepared.path,state:"held",detail:e instanceof Error?e.message:String(e)});}
  }else throw Error("Unsupported prepared intent format");
  const preparedHash=evidenceHash(preparedBytes),receiptHash=evidenceHash(receiptBytes);
  if(preparedHash!==evidenceHash(read(base+"/"+id+"/prepared.json"))||receiptHash!==evidenceHash(read(base+"/"+id+"/receipt.json")))throw Error("Journal changed during inspection");
  const reviewBytes=read(base+"/"+id+"/review.json"),reviewHash=evidenceHash(reviewBytes);
  const disposition=reviewBytes===null?null:JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(reviewBytes));
  const reviewed=disposition!==null&&disposition.schema===1&&disposition.id===id&&disposition.preparedHash===preparedHash&&disposition.receiptHash===receiptHash&&["escalated","observed-before","observed-after"].includes(disposition.disposition)?disposition:null;
  return {id,historical,preparedHash,receiptHash,reviewHash,disposition:reviewed,dispositionPresent:disposition!==null,actor:typeof prepared.meta.actor==="string"?prepared.meta.actor:"unknown",at:typeof prepared.meta.at==="string"?prepared.meta.at:"",targets,checkedAt:new Date().toISOString()};
 }
 /** An explicit, immutable observation, not permission to replay or clear a
  * blocked transaction. Actor codes are local assertions, not authentication. */
 async function recordReview(id:string,expected:{preparedHash:string|null;receiptHash:string|null;targets:TransactionTargetReview[]},actor:string,reason:string){
  if(!/^[A-Za-z0-9_-]{3,80}$/.test(actor)||typeof reason!=="string"||!reason.trim()||reason.length>1000||/[\x00-\x1f\x7f]/.test(reason))throw Error("Explicit actor and single-line review reason required");
  const fresh=await review(id);
  if(fresh.historical.state!=="review"||fresh.dispositionPresent)throw Error("Only an unresolved, not-yet-reviewed intent can be recorded");
  if(!fresh.preparedHash||fresh.preparedHash!==expected.preparedHash||fresh.receiptHash!==expected.receiptHash||JSON.stringify(fresh.targets)!==JSON.stringify(expected.targets))throw Error("Transaction evidence changed; inspect again");
  const allBefore=fresh.targets.length>0&&fresh.targets.every(t=>t.state==="before"||t.state==="both");
  const allAfter=fresh.targets.length>0&&fresh.targets.every(t=>t.state==="after"||t.state==="both");
  const disposition=allAfter&&!allBefore?"observed-after":allBefore&&!allAfter?"observed-before":"escalated";
  const record={schema:1,id,actor,reason:reason.trim(),at:fresh.checkedAt,preparedHash:fresh.preparedHash,receiptHash:fresh.receiptHash,disposition,targets:fresh.targets,blocking:true};
  create(base+"/"+id+"/review.json",new TextEncoder().encode(JSON.stringify(record)));
  return record;
 }
 /** Candidate-only review contract. No write authority implied by preview.
  * Existing observation remains immutable; only a separate terminal record
  * can settle a missing receipt. Later edits need their own normal checks.
  * This is historical evidence, not a lineage audit of the live filesystem. */
 function assertNoOverlappingHold(id:string,targets:TerminalWitness[]){
  // Do not settle an overlapping or unidentified pending intent from a
  // different transaction. Non-overlapping holds remain independently held.
  const wanted=new Set(targets.map(t=>t.path.normalize("NFKC").toLowerCase()));
  for(const row of inspect().filter(r=>r.id!==id&&r.state==="review")){
   const p=json(base+"/"+row.id+"/prepared.json");
   const paths=Array.isArray(p?.operations)?p.operations.map((w:any)=>w?.path):typeof p?.path==="string"?[p.path]:null;
   if(!paths||!paths.length||paths.some((s:unknown)=>typeof s!=="string"||!documentSafeRelative(s)||wanted.has(s.normalize("NFKC").toLowerCase())))throw Error("Overlapping or unidentified held transaction: "+row.id);
  }
 }
 async function previewTerminal(id:string):Promise<TerminalReview>{
  const fresh=await review(id);
  if(fresh.historical.state!=="review"||fresh.receiptHash!==null||read(base+"/"+id+"/resolution.json")!==null)throw Error("Only a missing-receipt transaction without a terminal record is eligible");
  if(fresh.dispositionPresent&&!fresh.disposition)throw Error("Invalid retained review observation");
  const allBefore=fresh.targets.length>0&&fresh.targets.every(t=>t.state==="before");
  const allAfter=fresh.targets.length>0&&fresh.targets.every(t=>t.state==="after");
  if(allBefore===allAfter)throw Error("Mixed, ambiguous or unexpected current state; preserve hold");
  const disposition:TerminalDisposition=allBefore?"accept-before":"accept-after";
  const bytes=read(base+"/"+id+"/prepared.json");
  if(bytes===null||!fresh.preparedHash||evidenceHash(bytes)!==fresh.preparedHash||fresh.reviewHash!==evidenceHash(read(base+"/"+id+"/review.json"))||read(base+"/"+id+"/receipt.json")!==null)throw Error("Recovery evidence changed; inspect again");
  const p=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes)),targets=terminalWitnesses(id,p,disposition);
  if(JSON.stringify(targets.map(t=>t.path))!==JSON.stringify(fresh.targets.map(t=>t.path)))throw Error("Retained target list changed");
  assertNoOverlappingHold(id,targets);
  return {id,preparedHash:fresh.preparedHash,receiptHash:null,reviewHash:fresh.reviewHash,disposition,targets};
 }
 /** Read-only, diagnostic eligibility; never exposes execution authority.
  * An exact-state witness is only one prerequisite of an approved recovery. */
 async function reviewWithEligibility(id:string){
  const observed=await review(id);
  type Eligibility={state:"eligible"|"held"|"terminal";disposition:TerminalDisposition|null;detail:string;authorizesWrite:false};
  let eligibility:Eligibility;
  if(observed.historical.state!=="review"){
   eligibility={state:"terminal",disposition:null,detail:"Historical terminal evidence present; not a current-content or release certification.",authorizesWrite:false};
  }else{
   try{
    const p=await previewTerminal(id);
    const wanted=p.disposition==="accept-before"?"before":"after";
    if(p.preparedHash!==observed.preparedHash||p.receiptHash!==observed.receiptHash||p.reviewHash!==observed.reviewHash||JSON.stringify(p.targets.map(t=>t.path))!==JSON.stringify(observed.targets.map(t=>t.path))||!observed.targets.every(t=>t.state===wanted))throw Error("Evidence changed during eligibility inspection; refresh");
    eligibility={state:"eligible",disposition:p.disposition,detail:"All targets match the retained "+wanted+" state; no overlapping held intent observed. Separate recovery authority and host qualification required.",authorizesWrite:false};
   }catch(e){eligibility={state:"held",disposition:null,detail:e instanceof Error?e.message:String(e),authorizesWrite:false};}
  }
  return {...observed,eligibility};
 }
 /** Caller must supply independently checked actor/authority and a held
  * workspace lease. The port is required, not authentication by itself.
  * No UI or production host is authorized to call this in this candidate. */
 async function recordTerminal(id:string,approved:TerminalReview,actor:string,reason:string,assertRecoveryAuthority:()=>Promise<void>){
  if(!validActor(actor)||!validReason(reason)||typeof assertRecoveryAuthority!=="function")throw Error("Explicit recovery authority, actor and single-line reason required");
  await assertRecoveryAuthority();
  const first=await previewTerminal(id);
  if(JSON.stringify(first)!==JSON.stringify(approved))throw Error("Recovery preview changed; inspect again");
  await assertRecoveryAuthority();
  const last=await previewTerminal(id);
  if(JSON.stringify(last)!==JSON.stringify(first))throw Error("Recovery preview changed; inspect again");
  const record={schema:1,kind:"reviewed-terminal-v1",...last,actor,reason:reason.trim(),at:new Date().toISOString(),sourceWrites:false};
  create(base+"/"+id+"/resolution.json",new TextEncoder().encode(JSON.stringify(record)));
  const observed=inspectOne(id);
  if(observed.state!==(last.disposition==="accept-after"?"completed":"recovered"))throw Error("Terminal evidence held after recording; investigate");
  return record;
 }
 /** Parent recovery requires a complete, terminal AFTER witness AND fresh
  * current-state comparison. A recovered-before child is not completion.
  * No parent journal is changed or authorized by this read-only result. */
 function inspectHistoricalCompletedChild(id:string):CompletedChildWitness{
  if(!evidenceId.test(id))throw Error("Invalid child transaction identity");
  const prefix=base+"/"+id+"/",prepared=read(prefix+"prepared.json"),receipt=read(prefix+"receipt.json"),resolution=read(prefix+"resolution.json");
  if(prepared===null||(receipt===null)===(resolution===null)||inspectOne(id).state!=="completed")throw Error("Child lacks valid completed terminal evidence: "+id);
  const p=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(prepared));
  const before=terminalWitnesses(id,p,"accept-before"),after=terminalWitnesses(id,p,"accept-after");
  const preparedHash=evidenceHash(prepared)!,terminalHash=evidenceHash(receipt??resolution)!;
  if(evidenceHash(read(prefix+"prepared.json"))!==preparedHash||evidenceHash(read(prefix+"receipt.json"))!==evidenceHash(receipt)||evidenceHash(read(prefix+"resolution.json"))!==evidenceHash(resolution)||inspectOne(id).state!=="completed")throw Error("Child evidence changed during inspection");
  return {id,actor:p.meta.actor,preparedHash,terminalHash,terminalKind:receipt===null?"reviewed-resolution":"receipt",targets:after.map((t,i)=>({path:t.path,beforeHash:before[i]!.sha256,afterHash:t.sha256})),authorizesWrite:false};
 }
 async function inspectCompletedChild(id:string):Promise<CompletedChildWitness>{
  const first=inspectHistoricalCompletedChild(id),current=await review(id);
  if(current.historical.state!=="completed"||current.preparedHash!==first.preparedHash||current.receiptHash!==(first.terminalKind==="receipt"?first.terminalHash:null)||current.targets.length!==first.targets.length||current.targets.some((t,i)=>t.path!==first.targets[i]?.path||t.state!=="after"))throw Error("Child current targets do not match completed state: "+id);
  if(JSON.stringify(inspectHistoricalCompletedChild(id))!==JSON.stringify(first))throw Error("Child evidence changed during inspection");
  return first;
 }

 function assertClear(){const pending=inspect().filter(r=>r.state==="review");if(pending.length)throw Error("Unresolved transaction evidence: "+pending.map(r=>r.id).slice(0,5).join(", "));}
 function create(rel:string,bytes:Uint8Array){
  if(!/^_ops\/Transactions\/TX-\d+-[a-f0-9]{16}(?:[a-f0-9]{16})?\/(prepared\.json|receipt\.json|review\.json|resolution\.json|before\.db|after\.bin)$/.test(rel)||bytes.length>max)throw Error("Invalid evidence destination or size");
  assertWritable(); // fail before creating any transaction folder or record
  const dest=resolve(rel,true);if(!dest)throw Error("Evidence destination unavailable");
  syncDir(path.dirname(dest));const fd=fs.openSync(dest,"wx",0o600);
  try{fs.writeFileSync(fd,bytes);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
  syncDir(path.dirname(dest));const actual=read(rel);
  if(!actual||actual.length!==bytes.length||!actual.every((v,i)=>v===bytes[i]))throw Error("Evidence readback failed");
 }
 return {create,inspect,review,reviewWithEligibility,recordReview,previewTerminal,recordTerminal,inspectHistoricalCompletedChild,inspectCompletedChild,assertClear,assertWritable};
}

/** Shared desktop application mutation gate. Invoke under existing workspace
 * coordination before any governed side effect. Inspection and local drafts
 * are separate calls, not an override of a failed gate. */
export function assertApplicationWriteReady(fs:EvidenceFs,path:EvidencePath,root:string,managed:boolean,provider?:DirectoryDurabilityPort){
 const store=transactionEvidenceStore(fs,path,root,provider);
 store.assertClear();
 if(managed)store.assertWritable();
 return store;
}
