/* Narrow document parent terminal contract: create + association with
 * BOTH explicit child IDs. Historical validation never reads live targets.
 * No authority, replay, deletion, or production writer in this module. */
import {Sha256} from "../../importer/src/sha256.ts";
import {documentSafeRelative} from "./document_identity.ts";
import {gitScopeFingerprint} from "./git_operation_journal.ts";
import type {CompletedChildWitness} from "./transaction_evidence.ts";
export const DOCUMENT_PARENT_ROOT=".mdse/document-operations";
export const documentParentHash=(text:string)=>new Sha256().update(new TextEncoder().encode(text)).hex();
const documentParentIsHash=(s:unknown)=>typeof s==="string"&&/^[a-f0-9]{64}$/.test(s);
const documentParentTx=(s:unknown)=>typeof s==="string"&&/^TX-\d+-[a-f0-9]{16}$/.test(s);
const documentParentActorOk=(s:unknown)=>typeof s==="string"&&/^[A-Za-z0-9_-]{3,80}$/.test(s);
const documentParentReasonOk=(s:unknown)=>typeof s==="string"&&!!s.trim()&&s.length<=1000&&!/[\x00-\x1f\x7f]/.test(s);
export function documentParentPath(id:string,kind:"intent"|"outcome"|"resolution"){
 if(!/^[A-Za-z0-9_-]{12,100}$/.test(id))throw Error("Invalid document operation identity");
 return DOCUMENT_PARENT_ROOT+"/"+id+"."+kind+".json";
}
export interface DocumentParentPreview {
 schema:1;kind:"document-parent-terminal-v1";id:string;intentHash:string;outcomeHash:string|null;
 children:CompletedChildWitness[];file:{path:string;sha256:string;size:number};note:{path:string;sha256:string;uid:string};
 authorizesWrite:false;
}
export async function documentParentEvidence(id:string,raw:string,out:string|null,inspectChild:(id:string)=>Promise<CompletedChildWitness>):Promise<DocumentParentPreview>{
 documentParentPath(id,"intent");
 if(new TextEncoder().encode(raw).length>25*1024*1024)throw Error("Document intent oversized");
 const p=JSON.parse(raw),{fingerprint,...data}=p;
 if(p.schema!==1||p.action!=="create"||typeof p.before!=="string"||typeof p.after!=="string"||p.before===p.after||!documentParentActorOk(p.actor)||!Number.isFinite(Date.parse(p.at))||typeof p.uid!=="string"||!/^\d{17}[a-z-]{13}$/.test(p.uid)||typeof p.notePath!=="string"||!documentSafeRelative(p.notePath)||!p.notePath.endsWith(".md")||/^(?:_ops|99_System)\//i.test(p.notePath)||!p.ref||p.ref.root!=="vault"||!["drawing","datasheet","document"].includes(p.ref.kind)||!documentParentIsHash(p.sha256)||p.ref.sha256!==p.sha256||!Number.isSafeInteger(p.ref.size)||p.ref.size<1||p.ref.size>25*1024*1024||typeof p.ref.file!=="string"||!documentSafeRelative(p.ref.file)||!p.ref.file.startsWith("Documents/Managed/"+p.sha256+"/")||p.ref.file.slice(("Documents/Managed/"+p.sha256+"/").length).includes("/")||!p.childTransactions||!documentParentTx(p.childTransactions.binary)||!documentParentTx(p.childTransactions.note)||p.childTransactions.binary===p.childTransactions.note||await gitScopeFingerprint(data)!==fingerprint)throw Error("Document parent requires valid create-and-link intent and both explicit child bindings");
 if(out!==null){const o=JSON.parse(out);if(o?.state!=="review"||typeof o.detail!=="string"||!o.detail.trim())throw Error("Existing verified or invalid outcome cannot be replaced");}
 const expected=[{id:p.childTransactions.binary,path:p.ref.file,beforeHash:null,afterHash:p.sha256},{id:p.childTransactions.note,path:p.notePath,beforeHash:documentParentHash(p.before),afterHash:documentParentHash(p.after)}];
 const children:CompletedChildWitness[]=[];
 for(const w of expected){
  const c=await inspectChild(w.id);
  if(c.id!==w.id||c.actor!==p.actor||!documentParentIsHash(c.preparedHash)||!documentParentIsHash(c.terminalHash)||!["receipt","reviewed-resolution"].includes(c.terminalKind)||c.authorizesWrite!==false||!Array.isArray(c.targets)||c.targets.length!==1||c.targets[0]?.path!==w.path||c.targets[0]?.beforeHash!==w.beforeHash||c.targets[0]?.afterHash!==w.afterHash)throw Error("Explicit completed child witness differs: "+w.id);
  children.push(c);
 }
 return {schema:1,kind:"document-parent-terminal-v1",id,intentHash:documentParentHash(raw),outcomeHash:out===null?null:documentParentHash(out),children,file:{path:p.ref.file,sha256:p.sha256,size:p.ref.size},note:{path:p.notePath,sha256:documentParentHash(p.after),uid:p.uid},authorizesWrite:false};
}
export async function validateDocumentParentResolution(id:string,raw:string,out:string|null,resolution:string,inspectHistoricalChild:(id:string)=>Promise<CompletedChildWitness>){
 const r=JSON.parse(resolution);
 if(!documentParentActorOk(r.actor)||!documentParentReasonOk(r.reason)||!Number.isFinite(Date.parse(r.at))||r.sourceWrites!==false||r.releasesProduct!==false)throw Error("Invalid reviewed document disposition metadata");
 const {actor,reason,at,sourceWrites,releasesProduct,...preview}=r;
 const expected=await documentParentEvidence(id,raw,out,inspectHistoricalChild);
 if(JSON.stringify(preview)!==JSON.stringify(expected))throw Error("Reviewed document parent evidence changed");
 return expected;
}
export function assertDocumentRecoveryApproval(actor:unknown,reason:unknown,authority:unknown){
 if(!documentParentActorOk(actor)||!documentParentReasonOk(reason)||typeof authority!=="function")throw Error("Explicit recovery authority, actor and reason required");
}
