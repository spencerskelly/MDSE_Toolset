/* Managed copies complement external references; PDM originals remain external.
 * Hash buckets preserve content identity. Existing files are never replaced
 * or automatically removed. One filename per bucket; aliases require review. */
import MDSE from "../../core/src/mdse_core.js";
import {documentContentHash} from "../../core/src/document_identity.ts";
import {extTargetOf,matchDocumentToPart,planAddExtRef,extRefsOf,isRedlineName} from "./ext_files.ts";
import type {ExtKind,ExtRef} from "./ext_files.ts";
import {publicationPathProblems} from "../../core/src/publication_scope.ts";
import type {PublicationPolicy} from "../../core/src/publication_scope.ts";
import {gitScopeFingerprint} from "../../core/src/git_operation_journal.ts";
import type {CompletedChildWitness} from "../../core/src/transaction_evidence.ts";
import {documentParentPath,documentParentEvidence,validateDocumentParentResolution,assertDocumentRecoveryApproval} from "../../core/src/document_parent_recovery.ts";
import type {DocumentParentPreview} from "../../core/src/document_parent_recovery.ts";
export const MANAGED_DOCUMENT_ROOT="Documents/Managed";
export const MANAGED_DOCUMENT_LIMIT=25*1024*1024;
export interface ManagedDocumentSource {name:string;bytes:Uint8Array;kind:ExtKind}
export interface ManagedDocumentPlan {schema:1;notePath:string;before:string;after:string;uid:string;actor:string;at:string;ref:ExtRef;sha256:string;action:"create"|"reuse";fingerprint:string}
export interface DocumentChildBindings {binary:string|null;note:string|null}
export type BoundManagedDocumentPlan=ManagedDocumentPlan & {childTransactions?:DocumentChildBindings};
function validateDocumentChildren(p:ManagedDocumentPlan,b:DocumentChildBindings){
 const tx=(x:unknown)=>typeof x==="string"&&/^TX-\d+-[a-f0-9]{16}$/.test(x);
 if(!b||(p.action==="create"?!tx(b.binary):b.binary!==null)||(p.before!==p.after?!tx(b.note):b.note!==null)||(b.binary!==null&&b.binary===b.note))throw Error("Invalid explicit document child transaction bindings");
}
export interface ManagedDocumentHost {
 note(path:string):Promise<string|null>;
 bucket(hash:string):Promise<string[]>;
 read(path:string):Promise<Uint8Array|null>;
 create(path:string,bytes:Uint8Array,txId?:string):Promise<void>;
 intent(id:string,plan:BoundManagedDocumentPlan):Promise<void>;
 outcome(id:string,value:{state:"verified"|"review";detail:string}):Promise<void>;
 link(plan:ManagedDocumentPlan,txId?:string):Promise<void>;
}
export async function managedDocumentHash(bytes:Uint8Array):Promise<string>{
 return documentContentHash(bytes);
}
function managedDocFilename(name:string){
 if(!name||name.length>160||name.startsWith(".")||name.endsWith(".")||name.endsWith(" ")||/[\\/<>:"|?*\x00-\x1f\x7f]/.test(name)||/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name)||!(/\.(pdf|png|jpe?g|tiff?|docx|xlsx|txt|csv)$/i.test(name)))throw Error("Unsupported or unsafe document filename");
}
function managedDocType(source:ManagedDocumentSource){
 const b=source.bytes,n=source.name.toLowerCase(),starts=(v:number[])=>v.every((x,i)=>b[i]===x);
 if(!b.length||b.length>MANAGED_DOCUMENT_LIMIT)throw Error("Document must be 1 byte–25 MiB");
 if(n.endsWith(".pdf")&&!starts([37,80,68,70,45]))throw Error("PDF signature mismatch");
 if(n.endsWith(".png")&&!starts([137,80,78,71,13,10,26,10]))throw Error("PNG signature mismatch");
 if(/\.jpe?g$/.test(n)&&!starts([255,216,255]))throw Error("JPEG signature mismatch");
 if(/\.tiff?$/.test(n)&&!starts([73,73,42,0])&&!starts([77,77,0,42]))throw Error("TIFF signature mismatch");
 if(/\.(docx|xlsx)$/.test(n)&&!starts([80,75,3,4]))throw Error("Office container signature mismatch");
 if(/\.(txt|csv)$/.test(n)){try{if(new TextDecoder("utf-8",{fatal:true}).decode(b).includes("\0"))throw Error("NUL");}catch{throw Error("Unsupported text encoding");}}
 if(source.kind==="drawing"&&!/\.(pdf|png|jpe?g|tiff?)$/.test(n))throw Error("Drawing format not supported");
 if(source.kind==="datasheet"&&!/\.(pdf|png|jpe?g)$/.test(n))throw Error("Datasheet format not supported");
}
export async function prepareManagedDocument(host:ManagedDocumentHost,notePath:string,source:ManagedDocumentSource,policy:PublicationPolicy,actor:string,at:string):Promise<ManagedDocumentPlan>{
 managedDocFilename(source.name);managedDocType(source);
 if(!["drawing","datasheet","document"].includes(source.kind)||!/^[A-Za-z0-9_-]{3,80}$/.test(actor)||!Number.isFinite(Date.parse(at)))throw Error("Explicit actor and document kind required");
 if(!notePath.endsWith(".md")||publicationPathProblems(notePath,policy).length)throw Error("Note outside configured scope");
 const before=await host.note(notePath);if(before===null)throw Error("Target note missing");
 const n=MDSE.parse(before);if(!/^\d{17}[a-z-]{13}$/.test(n.meta.uid??"")||!n.meta.id)throw Error("Governed target identity required");
 const sha256=await managedDocumentHash(source.bytes),file=MANAGED_DOCUMENT_ROOT+"/"+sha256+"/"+source.name;
 if(publicationPathProblems(file,policy).length)throw Error("Managed document outside configured scope");
 const bucket=await host.bucket(sha256);
 if(bucket.some(p=>p!==file)||bucket.length>1)throw Error("Duplicate content under a different filename or unexpected bucket entry; review existing file");
 const old=await host.read(file);
 if(old!==null&&(old.length!==source.bytes.length||await managedDocumentHash(old)!==sha256))throw Error("Existing content-addressed file differs; preserve it");
 if((old!==null)!==bucket.includes(file))throw Error("Document bucket changed during review");
 const target=extTargetOf(notePath,before),matched=matchDocumentToPart(source.name,target);
 if(source.kind==="drawing"&&(!n.meta.partNumber||!matched.matched||isRedlineName(source.name)))throw Error("Drawing must match explicit part/revision; redlines use existing baseline workflow");
 if(source.kind==="document"&&n.meta.partNumber&&target.rev&&!matched.matched)throw Error("Revision-specific document requires matching filename; use explicit external review for other associations");
 const ref:ExtRef={kind:source.kind,root:"vault",file,rev:matched.matched?matched.revision:"",sha256,size:source.bytes.length,mtime:0,added:at,by:actor};
 const same=extRefsOf(before).find(x=>x.ref.kind===ref.kind&&x.ref.root==="vault"&&x.ref.file===file);
 const plan=planAddExtRef(new Map([[notePath,before]]),notePath,ref);
 if(plan.problems.length)throw Error(plan.problems.join("; "));
 const after=same&&same.ref.sha256===sha256?before:plan.writes[0]?.after??before;
 const data={schema:1 as const,notePath,before,after,uid:n.meta.uid!,actor,at,ref,sha256,action:old===null?"create" as const:"reuse" as const};
 return {...data,fingerprint:await gitScopeFingerprint(data)};
}
/** Caller owns common workspace lease. Preserve verified binary on link failure. */
export async function applyManagedDocument(host:ManagedDocumentHost,approved:ManagedDocumentPlan,source:ManagedDocumentSource,policy:PublicationPolicy,id:string,children?:DocumentChildBindings){
 if(!/^[A-Za-z0-9_-]{12,100}$/.test(id))throw Error("Invalid document operation identity");
 // Copy approved source bytes before any asynchronous work, so the
 // reviewed image is not changed by a caller retaining the input buffer.
 const retainedSource={...source,bytes:new Uint8Array(source.bytes)};
 const fresh=await prepareManagedDocument(host,approved.notePath,retainedSource,policy,approved.actor,approved.at);
 if(JSON.stringify(fresh)!==JSON.stringify(approved))throw Error("Document proposal stale; review again");
 let retained:BoundManagedDocumentPlan=fresh;
 if(children!==undefined){
  validateDocumentChildren(fresh,children);
  const {fingerprint,...data}=fresh,bound={...data,childTransactions:{...children}};
  retained={...bound,fingerprint:await gitScopeFingerprint(bound)};
 }
 await host.intent(id,retained);
 try{
  if(fresh.action==="create")await host.create(fresh.ref.file,retainedSource.bytes,retained.childTransactions?.binary??undefined);
  const bytes=await host.read(fresh.ref.file);
  if(bytes===null||bytes.length!==fresh.ref.size||await managedDocumentHash(bytes)!==fresh.sha256)throw Error("Managed document readback failed");
  if(await host.note(fresh.notePath)!==fresh.before)throw Error("Note changed; preserve verified document");
  if(fresh.after!==fresh.before)await host.link(fresh,retained.childTransactions?.note??undefined);
  if(await host.note(fresh.notePath)!==fresh.after)throw Error("Note link readback failed");
  const finalBytes=await host.read(fresh.ref.file);
  if(finalBytes===null||finalBytes.length!==fresh.ref.size||await managedDocumentHash(finalBytes)!==fresh.sha256)throw Error("Document changed during association; preserve current content");
  await host.outcome(id,{state:"verified",detail:"Document and association verified"});
  return {id,action:fresh.action,file:fresh.ref.file};
 }catch(e){try{await host.outcome(id,{state:"review",detail:"Preserve existing file and inspect association: "+(e instanceof Error?e.message:String(e))});}catch{/* original intent retained */}throw Error("Document operation "+id+" requires review; no automatic document deletion");}
}

export interface DocumentOperationReader {list():Promise<string[]>;record(name:string):Promise<unknown|null>;note(path:string):Promise<string|null>;read(path:string):Promise<Uint8Array|null>;inspectChild?(id:string):Promise<CompletedChildWitness>;rawRecord?(name:string):Promise<string|null>;inspectHistoricalChild?(id:string):Promise<CompletedChildWitness>}
export interface DocumentOperationReview {id:string;file:string;notePath:string;state:"verified"|"review";fileState:string;noteState:string;detail:string}
export async function inspectDocumentOperations(host:DocumentOperationReader):Promise<DocumentOperationReview[]>{
 const names=await host.list(),ids=new Set<string>();
 for(const name of names){const m=/^([A-Za-z0-9_-]{12,100})\.(intent|outcome|resolution)\.json$/.exec(name);if(!m)throw Error("Unexpected document operation record");ids.add(m[1]!);}
 if(ids.size>1000)throw Error("Document history exceeds inspection limit");
 const result:DocumentOperationReview[]=[];
 for(const id of ids){
  const row:DocumentOperationReview={id,file:"",notePath:"",state:"review",fileState:"unknown",noteState:"unknown",detail:""};
  try{
   const p=await host.record(id+".intent.json") as BoundManagedDocumentPlan|null;
   const outcome=await host.record(id+".outcome.json") as {state:string;detail:string}|null;
   if(!p||p.schema!==1||!p.ref||p.ref.root!=="vault"||!/^[a-f0-9]{64}$/.test(p.sha256)||!p.ref.file.startsWith(MANAGED_DOCUMENT_ROOT+"/"+p.sha256+"/")||p.ref.sha256!==p.sha256||typeof p.before!=="string"||typeof p.after!=="string")throw Error("Invalid document intent");
   managedDocFilename(p.ref.file.slice((MANAGED_DOCUMENT_ROOT+"/"+p.sha256+"/").length));
   if(publicationPathProblems(p.notePath,{roots:[p.notePath.split("/")[0]!],extensions:[".md"]}).length)throw Error("Unsafe note target");
   const {fingerprint,...data}=p;if(await gitScopeFingerprint(data)!==fingerprint)throw Error("Intent fingerprint mismatch");
   if(p.childTransactions!==undefined)validateDocumentChildren(p,p.childTransactions);
   row.file=p.ref.file;row.notePath=p.notePath;
   const bytes=await host.read(row.file),note=await host.note(row.notePath);
   row.fileState=bytes===null?"missing":bytes.length===p.ref.size&&await managedDocumentHash(bytes)===p.sha256?"matches":"differs";
   row.noteState=note===p.after?"after":note===p.before?"before":note===null?"missing":"changed";
   row.state=outcome?.state==="verified"?"verified":"review";
   row.detail=(outcome?.detail??"No terminal outcome")+"; current inspection only. No retry or deletion.";
   if(names.includes(id+".resolution.json")){
    row.state="review";
    if(!host.rawRecord||!host.inspectHistoricalChild)throw Error("Historical document resolution reader unavailable");
    const raw=await host.rawRecord(id+".intent.json"),out=await host.rawRecord(id+".outcome.json"),resolution=await host.rawRecord(id+".resolution.json");
    if(raw===null||resolution===null)throw Error("Missing reviewed document evidence");
    await validateDocumentParentResolution(id,raw,out,resolution,host.inspectHistoricalChild);
    row.state="verified";row.detail="Reviewed terminal document disposition; historical evidence only. Current state shown separately.";
   }else if(row.state==="review"){
    if(!p.childTransactions)row.detail+=" Parent recovery held: legacy intent lacks explicit child bindings.";
    else if(!host.inspectChild)row.detail+=" Parent recovery held: child evidence reader unavailable.";
    else{
     try{
      if(row.fileState!=="matches"||row.noteState!=="after")throw Error("Current file and association must both match the intended state");
      const ref=extRefsOf(p.after).find(x=>x.ref.root==="vault"&&x.ref.file===p.ref.file&&x.ref.kind===p.ref.kind&&x.ref.sha256===p.sha256&&x.ref.size===p.ref.size);
      if(!ref||MDSE.parse(p.after).meta.uid!==p.uid)throw Error("Retained association or note identity differs");
      const inspect=async(txId:string,rel:string,beforeHash:string|null,afterHash:string)=>{
       const c=await host.inspectChild!(txId);
       if(c.id!==txId||c.actor!==p.actor||c.targets.length!==1||c.targets[0]?.path!==rel||c.targets[0]?.beforeHash!==beforeHash||c.targets[0]?.afterHash!==afterHash)throw Error("Explicit child witnesses differ: "+txId);
       return c;
      };
      const bindings=p.childTransactions,first:CompletedChildWitness[]=[];
      const noteBefore=await managedDocumentHash(new TextEncoder().encode(p.before)),noteAfter=await managedDocumentHash(new TextEncoder().encode(p.after));
      if(bindings.binary)first.push(await inspect(bindings.binary,p.ref.file,null,p.sha256));
      if(bindings.note)first.push(await inspect(bindings.note,p.notePath,noteBefore,noteAfter));
      const second:CompletedChildWitness[]=[];
      if(bindings.binary)second.push(await inspect(bindings.binary,p.ref.file,null,p.sha256));
      if(bindings.note)second.push(await inspect(bindings.note,p.notePath,noteBefore,noteAfter));
      const currentBytes=await host.read(p.ref.file);
      if(JSON.stringify(first)!==JSON.stringify(second)||JSON.stringify(await host.record(id+".intent.json"))!==JSON.stringify(p)||JSON.stringify(await host.record(id+".outcome.json"))!==JSON.stringify(outcome)||await host.note(p.notePath)!==p.after||currentBytes===null||currentBytes.length!==p.ref.size||await managedDocumentHash(currentBytes)!==p.sha256)throw Error("Parent or child evidence changed; inspect again");
      row.detail+=" Parent recovery eligibility: matching file, association and explicit completed child witnesses. Read-only; parent hold remains; execution disabled.";
     }catch(e){row.detail+=" Parent recovery held: "+(e instanceof Error?e.message:String(e));}
    }
   }
  }catch(e){row.detail=e instanceof Error?e.message:String(e);}
  result.push(row);
 }
 return result;
}


/** Candidate-only document parent resolution host. Caller owns verified
 * authority, exclusive workspace access and durable create/readback.
 * The installed Workbench does not invoke this writer. */
export interface DocumentParentResolutionHost {
 raw(path:string):Promise<string|null>;
 note(path:string):Promise<string|null>;
 read(path:string):Promise<Uint8Array|null>;
 bucket(hash:string):Promise<string[]>;
 inspectChild(id:string):Promise<CompletedChildWitness>;
 inspectHistoricalChild(id:string):Promise<CompletedChildWitness>;
 createExclusive(path:string,text:string):Promise<void>;
}
export async function previewDocumentParentResolution(host:DocumentParentResolutionHost,id:string,policy:PublicationPolicy):Promise<DocumentParentPreview>{
 const intentPath=documentParentPath(id,"intent"),outcomePath=documentParentPath(id,"outcome"),resolutionPath=documentParentPath(id,"resolution");
 const raw=await host.raw(intentPath),out=await host.raw(outcomePath);
 if(raw===null||await host.raw(resolutionPath)!==null)throw Error("Missing intent or existing parent resolution");
 const first=await documentParentEvidence(id,raw,out,x=>host.inspectChild(x));
 const p=JSON.parse(raw) as BoundManagedDocumentPlan;
 const bytes=await host.read(p.ref.file);
 if(bytes===null||bytes.length!==p.ref.size||await managedDocumentHash(bytes)!==p.sha256||await host.note(p.notePath)!==p.after)throw Error("Current file and association differ");
 const bucket=await host.bucket(p.sha256);
 if(bucket.length!==1||bucket[0]!==p.ref.file)throw Error("Document bucket differs");
 // Re-run the original semantic planner with the retained before-state
 // and verified current bytes, not with today's edited note.
 const baseline:ManagedDocumentHost={
  note:async path=>path===p.notePath?p.before:null,bucket:async()=>[],read:async()=>null,
  create:async()=>{throw Error("Read-only baseline");},intent:async()=>{throw Error("Read-only baseline");},outcome:async()=>{throw Error("Read-only baseline");},link:async()=>{throw Error("Read-only baseline");}
 };
 const proposed=await prepareManagedDocument(baseline,p.notePath,{name:p.ref.file.split("/").at(-1)!,bytes,kind:p.ref.kind},policy,p.actor,p.at);
 const {fingerprint:retainedFingerprint,childTransactions,...retained}=p;
 const {fingerprint:proposedFingerprint,...recreated}=proposed;
 if(JSON.stringify(recreated)!==JSON.stringify(retained))throw Error("Retained association does not match original semantic planner");
 const association=extRefsOf(p.after).filter(x=>x.ref.root==="vault"&&x.ref.file===p.ref.file&&x.ref.kind===p.ref.kind&&x.ref.sha256===p.sha256&&x.ref.size===p.ref.size&&x.ref.rev===p.ref.rev);
 if(association.length!==1||MDSE.parse(p.before).meta.uid!==p.uid||MDSE.parse(p.after).meta.uid!==p.uid)throw Error("Retained note association or identity differs");
 const historical=await documentParentEvidence(id,raw,out,x=>host.inspectHistoricalChild(x));
 const fresh=await documentParentEvidence(id,raw,out,x=>host.inspectChild(x));
 const current=await host.read(p.ref.file);
 if(JSON.stringify(first)!==JSON.stringify(historical)||JSON.stringify(first)!==JSON.stringify(fresh)||await host.raw(intentPath)!==raw||await host.raw(outcomePath)!==out||await host.raw(resolutionPath)!==null||await host.note(p.notePath)!==p.after||current===null||current.length!==p.ref.size||await managedDocumentHash(current)!==p.sha256||JSON.stringify(await host.bucket(p.sha256))!==JSON.stringify(bucket))throw Error("Parent or child evidence changed; inspect again");
 return first;
}
export async function recordDocumentParentResolution(host:DocumentParentResolutionHost,approved:DocumentParentPreview,policy:PublicationPolicy,actor:string,reason:string,assertRecoveryAuthority:()=>Promise<void>){
 assertDocumentRecoveryApproval(actor,reason,assertRecoveryAuthority);
 await assertRecoveryAuthority();
 const first=await previewDocumentParentResolution(host,approved.id,policy);
 if(JSON.stringify(first)!==JSON.stringify(approved))throw Error("Parent recovery preview changed; inspect again");
 await assertRecoveryAuthority();
 const last=await previewDocumentParentResolution(host,approved.id,policy);
 if(JSON.stringify(last)!==JSON.stringify(first))throw Error("Parent recovery preview changed; inspect again");
 const r={...last,actor,reason:reason.trim(),at:new Date().toISOString(),sourceWrites:false,releasesProduct:false};
 const path=documentParentPath(last.id,"resolution"),body=JSON.stringify(r);
 if(await host.raw(path)!==null)throw Error("Document parent resolution exists");
 await host.createExclusive(path,body);
 if(await host.raw(path)!==body)throw Error("Document parent resolution readback failed");
 const raw=await host.raw(documentParentPath(last.id,"intent")),out=await host.raw(documentParentPath(last.id,"outcome"));
 if(raw===null)throw Error("Document parent intent missing after record");
 await validateDocumentParentResolution(last.id,raw,out,body,x=>host.inspectHistoricalChild(x));
 return r;
}
