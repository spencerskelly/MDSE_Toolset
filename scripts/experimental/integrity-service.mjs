/* Consolidated synthetic service using an in-memory engineering workspace.
 * No production adapter, authorization, raw grant exposure, replay or repair.
 * Lower-level fixture APIs remain available for negative regression tests. */
import {openLineageFixture,provisionLineageFixture} from "./lineage-witness.mjs";
import {recoveryHash as H,pathKey} from "./recovery-ledger.mjs";
import {publicationPathProblems} from "../../tools/core/src/publication_scope.ts";
import {classifyChanges,proposeReconciliation} from "./external-change-review.mjs";
import {openDisposableHost} from "./integrity-filesystem-host.mjs";
const clients=new Set(["Importer","Workbench","Testbench","Git"]);
const hash=v=>v===null?null:H(v);
const binary=v=>v===null?null:v instanceof Uint8Array?Buffer.from(v):(()=>{throw Error("Invalid binary content");})();
const order=(a,b)=>a.path<b.path?-1:a.path>b.path?1:0;
const obs=(path,hash)=>({path,hash,state:hash===null?"absent":"present"});
const validDigest=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
export class IntegrityError extends Error{
 constructor(code,message){super(message);this.name="IntegrityError";this.code=code;}
}
const hold=(code,message)=>{throw new IntegrityError(code,message);};
export const provisionIntegrityFixture=vaultId=>provisionLineageFixture(vaultId,{withContent:true,serviceRequired:true});
export function openIntegrityFixture(fixture,data){
 if(!(data instanceof Map))hold("INVALID_HOST","Synthetic Map workspace required");
 return openService(fixture,{
  read:p=>data.has(p)?binary(data.get(p)):null,
  entries:()=>data.entries(),
  apply:t=>{if(t.after===null)data.delete(t.path);else data.set(t.path,binary(t.after));}
 });
}
export function openFilesystemIntegrityFixture(fixture){
 return openService(fixture,openDisposableHost(fixture));
}
function openService(fixture,host){
 if(!fixture.content)hold("INVALID_HOST","Synthetic content-bound workspace required");
 const ledger=openLineageFixture(fixture);let active=false,closed=false;
 const read=async p=>host.read(p);
 function inventory(scope){
  const rows=[],seen=new Set();
  for(const [path,value] of host.entries()){
   const key=pathKey(path);if(seen.has(key)||publicationPathProblems(path,scope).length||!(value instanceof Uint8Array))hold("UNSAFE_SCOPE","Unexpected, aliased or unsafe synthetic path: "+path);
   seen.add(key);rows.push({path,hash:H(value)});
  }
  return rows.sort(order);
 }
 async function state(){
  const s=await ledger.workspaceState();
  if(s.serviceRequired!==1||!s.contentBound)hold("INVALID_HOST","Mandatory enrolled service mode required");
  return s;
 }
 function assertCurrent(s,expected=s.latest){
  const actual=inventory(s.baseline.scope),present=expected.filter(x=>x.hash!==null).sort(order);
  if(JSON.stringify(actual)!==JSON.stringify(present))hold("DIVERGENCE","Complete synthetic workspace differs from witnessed state");
 }
 async function enrolled(){
  const s=await state();
  if(!s.baseline)hold("ENROLLMENT_REQUIRED","Initial baseline enrollment required");
  if(s.pending)hold("RECOVERY_REQUIRED","Unresolved intent; preserve evidence");
  return s;
 }
 async function exclusive(fn){
  if(closed||active)hold("BUSY","Integrity service busy or closed");
  active=true;try{return await fn();}catch(e){if(e instanceof IntegrityError)throw e;throw new IntegrityError("INTEGRITY_HOLD",String(e.message??e));}finally{active=false;}
 }
 function client(c){if(!clients.has(c))hold("INVALID_CLIENT","Unknown synthetic application client");}
 async function inspect(){
  try{return await exclusive(async()=>{
   const s=await state();
   if(!s.baseline)return {state:"enrollment-required",authorizesWrite:false};
   const r=await ledger.inspect(read);
   if(r.state!=="consistent")return {...r,authorizesWrite:false};
   assertCurrent(s);
   if((await state()).head!==s.head)hold("DIVERGENCE","Lineage changed during inspection");
   return {state:"consistent",baselineId:s.baseline.id,head:s.head,authorizesWrite:false};
  });}catch(e){return {state:"blocked",code:e.code??"INTEGRITY_HOLD",issues:[e.message],authorizesWrite:false};}
 }
 async function previewEnrollment({id,actor,reason,sourceFingerprint,policy}){
  const s=await state();if(s.baseline||s.latest.length||s.pending)hold("ENROLLMENT_EXISTS","Existing baseline or history");
  const scope={roots:[...policy.roots].sort(),extensions:[...policy.extensions].sort()};
  const rows=inventory(scope);
  const images=rows.map(t=>({path:t.path,content:binary(host.read(t.path))}));
  const request={id,actor,reason,sourceFingerprint,policy:scope,expectedLineageHead:s.head,images};
  const proposal={schema:1,kind:"initial-observation",id,vaultId:s.vaultId,actor,reason:reason.trim(),sourceFingerprint,lineageHead:s.head,scope,targets:rows};
  return {request,proposalHash:H(JSON.stringify(proposal)),authorizesWrite:false};
 }
 async function enroll(preview,reviewer){
  return exclusive(async()=>{
   const fresh=await previewEnrollment(preview.request);
   if(fresh.proposalHash!==preview.proposalHash||typeof reviewer!=="string"||!reviewer.trim())hold("STALE_REVIEW","Enrollment review changed");
   return ledger.enrollBaseline({...fresh.request,attestation:{scope:"synthetic-enrollment",proposalHash:fresh.proposalHash,reviewer}},read,async scope=>inventory(scope).map(t=>t.path));
  });
 }
 async function execute(application,plan,interrupt=()=>{}){
  return exclusive(async()=>{
   client(application);const s=await enrolled();assertCurrent(s);
   const p=structuredClone(plan);
   if(!Array.isArray(p.targets)||!p.targets.length)hold("INVALID_PLAN","Explicit targets required");
   const expected=new Map(s.latest.map(x=>[x.path,x.hash]));
   const seen=new Set();
   for(const t of p.targets){
    const k=pathKey(t.path);if(seen.has(k)||publicationPathProblems(t.path,s.baseline.scope).length)hold("INVALID_PLAN","Unsafe or duplicate target");seen.add(k);
    const before=binary(t.before),after=binary(t.after);
    if((expected.get(t.path)??null)!==hash(before)||hash(await read(t.path))!==hash(before)||hash(before)===hash(after))hold("STALE_REVIEW","Target differs from baseline");
    t.before=before;t.after=after;expected.set(t.path,hash(after));
   }
   p.context=application+": "+p.context;
   const grant=await ledger.prepare(p,read,undefined,s.head,point=>interrupt("prepare-"+point));
   interrupt("intent-committed");
   assertCurrent(s);
   for(const t of p.targets){
    if(hash(await read(t.path))!==hash(t.before))hold("DIVERGENCE","Target changed after intent");
    host.apply(t,interrupt);
    interrupt("target-applied");
   }
   assertCurrent(s,[...expected].map(([path,hash])=>({path,hash})));
   await ledger.finish(grant,read,undefined,point=>interrupt("finish-"+point));
   const after=await state();assertCurrent(after);
   return {state:"completed-synthetic",application,id:p.id,authorizesWrite:false,releasesProduct:false};
  });
 }
 async function previewReconciliation({actor,reason,decisions,validationFingerprint}){
  const s=await enrolled(),actual=new Map(inventory(s.baseline.scope).map(x=>[x.path,x.hash]));
  const prior=new Map(s.latest.map(x=>[x.path,x.hash]));
  const paths=[...new Set([...prior.keys(),...actual.keys()])].sort();
  const fresh={vaultId:s.vaultId,lineageHead:s.head,baselineId:s.baseline.id,complete:true,recovery:"clear",policy:{...s.baseline.scope,localOnlyRoots:[]},baseline:paths.map(p=>obs(p,prior.get(p)??null)),current:paths.map(p=>obs(p,actual.get(p)??null)),sources:[]};
  const classified=classifyChanges(fresh),proposal=proposeReconciliation(classified,fresh,{actor,reason,decisions,validationFingerprint});
  return {fresh,proposal,authorizesWrite:false};
 }
 async function reconcile({id,preview,reviewer,sourceEvidenceHash,images}){
  return exclusive(async()=>{
   const fresh=await previewReconciliation(preview.proposal);
   if(fresh.proposal.fingerprint!==preview.proposal.fingerprint||!validDigest(sourceEvidenceHash)||typeof reviewer!=="string"||!reviewer.trim())hold("STALE_REVIEW","Reconciliation review changed");
   return ledger.reconcile({id,proposal:fresh.proposal,fresh:fresh.fresh,images,attestation:{scope:"synthetic-reconciliation",proposalHash:fresh.proposal.fingerprint,validationFingerprint:fresh.proposal.validationFingerprint,reviewer,sourceEvidenceHash}},read);
  });
 }
 return {inspect,previewEnrollment,enroll,execute,previewReconciliation,reconcile,close(){if(active)hold("BUSY","Integrity service busy");if(!closed){closed=true;ledger.close();}}};
}
