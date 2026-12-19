/* Recovery verifies the intended final state; it never retries a Git mutation.
 * No inference of "not applied" from the old HEAD (a ref may have moved twice). */
import {gitReadAdapter} from "./git_read_adapter.ts";
import type {GitReadHost,GitTarget} from "./git_read_adapter.ts";
import type {SyncGate} from "./sync_controller.ts";
import {publicationOid} from "./publication_scope.ts";
import {GIT_JOURNAL_ROOT,gitOperationJournal,gitScopeFingerprint} from "./git_operation_journal.ts";
import type {GitJournalStore,GitJournalIntent,GitJournalResolution} from "./git_operation_journal.ts";
export interface RecoveryPreview {id:string;operation:string;branch:string;intendedHead:string;observedHead:string|null;eligible:boolean;reason:string;intentFingerprint:string;outcomeFingerprint:string;endpointFingerprint:string|null}
export function operationRecovery(host:GitReadHost,target:GitTarget,gate:SyncGate,store:GitJournalStore){
 const read=gitReadAdapter(host,target), journal=gitOperationJournal(store);
 const path=(id:string,kind:string)=>{if(!/^[A-Za-z0-9_-]{12,100}$/.test(id))throw Error("Invalid operation ID");return GIT_JOURNAL_ROOT+"/"+id+"."+kind+".json";};
 const run=async(...args:string[])=>host.run(["--no-optional-locks","-c","core.fsmonitor=false","-c","protocol.ext.allow=never","-c","protocol.file.allow=never",...args]);
 async function inspect(id:string):Promise<RecoveryPreview>{
  if(!(await journal.pending()).includes(id))throw Error("Operation is not unresolved");
  const p=await store.read(path(id,"intent")),q=await store.read(path(id,"outcome"));
  if(p===null)throw Error("Missing operation intent");
  const i=JSON.parse(p) as GitJournalIntent;
  if(i.branch!==target.branch||!publicationOid(i.intendedHead)||!publicationOid(i.localHead))throw Error("Operation target or identity invalid");
  const base={id,operation:i.operation,branch:i.branch,intendedHead:i.intendedHead,intentFingerprint:await gitScopeFingerprint(p),outcomeFingerprint:await gitScopeFingerprint(q),endpointFingerprint:i.endpointFingerprint};
  const s=await read.inspect();
  const fail=(reason:string):RecoveryPreview=>({...base,eligible:false,reason,observedHead:s.head});
  if(s.blockers.length||s.unmerged||s.operations.length||s.dirty||s.head!==i.intendedHead)return fail("Exact intended clean local state not established; manual review required");
  if(i.operation!=="commit"){
   const fetch=await run("remote","get-url","--all",target.remote),push=await run("remote","get-url","--push","--all",target.remote);
   const endpoint=fetch.stdout.trimEnd();
   if(fetch.code!==0||push.code!==0||!endpoint||/[\r\n]/.test(endpoint)||endpoint!==push.stdout.trimEnd())return fail("Remote endpoint cannot be established");
   const fingerprint=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(endpoint))),b=>b.toString(16).padStart(2,"0")).join("");
   if(fingerprint!==i.endpointFingerprint)return fail("Remote endpoint differs from operation intent");
   const observed=await read.observe(s);
   if(observed.kind!=="observed"||observed.head!==i.intendedHead)return fail("Exact intended remote state not established; manual review required");
   const again=await run("remote","get-url","--all",target.remote);
   if(again.code!==0||again.stdout.trimEnd()!==endpoint)return fail("Remote endpoint changed during review");
  }
  if(JSON.stringify(await read.inspect())!==JSON.stringify(s)||await store.read(path(id,"intent"))!==p||await store.read(path(id,"outcome"))!==q)return fail("State changed during review");
  return {...base,eligible:true,reason:"Exact intended state observed; eligible to record recovery (not proof of original execution)",observedHead:s.head};
 }
 async function preview(id:string){const release=gate.tryAcquire("sync");if(!release)throw Error("Another transaction or Git operation is active");try{return await inspect(id);}finally{release();}}
 async function resolve(approved:RecoveryPreview,actor:string){
  if(!/^[A-Za-z0-9_-]{3,80}$/.test(actor))throw Error("Explicit actor code required");
  const release=gate.tryAcquire("sync");if(!release)throw Error("Another transaction or Git operation is active");
  try{
   const fresh=await inspect(approved.id);
   if(!fresh.eligible||JSON.stringify(fresh)!==JSON.stringify(approved))throw Error("Recovery preview stale or not eligible");
   const r:GitJournalResolution={schema:1,id:fresh.id,actor,at:new Date().toISOString(),state:"verified-current",observedHead:fresh.intendedHead,endpointFingerprint:fresh.endpointFingerprint,intentFingerprint:fresh.intentFingerprint,outcomeFingerprint:fresh.outcomeFingerprint};
   const dest=path(fresh.id,"resolution"),body=JSON.stringify(r,null,2)+"\n";
   if(await store.read(dest)!==null)throw Error("Resolution already exists");
   await store.create(dest,body);if(await store.read(dest)!==body)throw Error("Recovery record readback failed");
   if((await journal.pending()).includes(fresh.id))throw Error("Recovery record not accepted");
   return r;
  }finally{release();}
 }
 return {preview,resolve};
}
