/* Import history is evidence, not a retry engine. Transaction receipt and
 * row reconciliation are separate; later edits cannot rewrite past evidence. */
import {importPackageHash} from "./import_package.ts";
import {reconcileImportEvidence,validateImportRowEvidence,importRowCounts,reconcileImportFacts} from "./import_reconciliation.ts";
import type {ImportRowEvidence,ImportRowResult,ImportRowStatus,ImportFactResult} from "./import_reconciliation.ts";
import {reconcileEaEvidence,validateEaEvidence} from "./ea_import_evidence.ts";
import type {EaImportEvidence,EaImportResult} from "./ea_import_evidence.ts";
import type {TxReceipt} from "./transaction.ts";
import type {CompletedChildWitness} from "./transaction_evidence.ts";
import {validateImportReceipt} from "./import_receipt.ts";
export const IMPORT_HISTORY_ROOT="_ops/ImportReceipts";
export interface ImportIntent {
 schema:2;packageFingerprint:string;txId:string;decision:"approved"|"denied";actor:string;preparer:string;at:string;
 sources:{kind:string;name:string;sha256:string}[];vaultFingerprint:string;
 targets:{path:string;beforeHash:string|null;afterHash:string}[];
 rowEvidence:ImportRowEvidence|null;eaEvidence?:EaImportEvidence;
}
export interface ImportAttachmentState {path:string;state:"present"|"missing"|"differs"|"held"}
export interface ImportReconciliationRecord {
 schema:2;packageFingerprint:string;txId:string;at:string;recovery?:{actor:string;reason:string;kind:"reconstructed-current-evidence"};
 noteStates:{path:string;state:"before"|"after"|"other"}[];
 attachmentStates?:ImportAttachmentState[];
 rows:ImportRowResult[]|null;eaRows?:EaImportResult[];facts?:ImportFactResult[];counts:Record<ImportRowStatus,number>|null;
}
export interface ImportHistoryStore {
 list():Promise<string[]>;
 read(path:string):Promise<string|null>;
 inspectHistoricalChild?(id:string):Promise<CompletedChildWitness>;
}
export interface ImportHistoryEntry {
 fingerprint:string;txId:string|null;decision:string;actor:string;at:string;source:string;
 state:"applied"|"denied"|"recovered"|"unresolved"|"legacy";
 detail:string;counts:Record<ImportRowStatus,number>|null;targetCount:number;
}
const historyHash=(s:unknown):s is string=>typeof s==="string"&&/^[0-9a-f]{64}$/.test(s);
const historyTx=(s:unknown):s is string=>typeof s==="string"&&/^TX-\d+-[a-f0-9]{16}$/.test(s);
function historyIntent(raw:string,key:string):ImportIntent{
 const i=JSON.parse(raw) as ImportIntent;
 if(i.schema!==2||i.packageFingerprint!==key||!historyTx(i.txId)||!["approved","denied"].includes(i.decision)||typeof i.actor!=="string"||typeof i.preparer!=="string"||typeof i.at!=="string"||!historyHash(i.vaultFingerprint)||!Array.isArray(i.sources)||!i.sources.length||!Array.isArray(i.targets)||i.targets.length>25000)throw Error("Invalid import intent");
 const seen=new Set<string>();
 for(const t of i.targets){if(!t||typeof t.path!=="string"||!t.path||t.path.startsWith("/")||t.path.includes("\\")||t.path.split("/").some(p=>!p||p.startsWith(".")||/[<>:"|?*\x00-\x1f]/.test(p))||!/\.md$/i.test(t.path)||/^(99_System|_ops)\//i.test(t.path)||seen.has(t.path)||!historyHash(t.afterHash)||(t.beforeHash!==null&&!historyHash(t.beforeHash)))throw Error("Invalid intent target");seen.add(t.path);}
 if(i.rowEvidence!==null)validateImportRowEvidence(i.rowEvidence);if(i.eaEvidence!==undefined){if(i.rowEvidence!==null)throw Error("Mixed import evidence");validateEaEvidence(i.eaEvidence);}
 return i;
}
export async function reconcileImportIntent(i:ImportIntent,files:ReadonlyMap<string,string>,at:string,attachmentStates?:ImportAttachmentState[]):Promise<ImportReconciliationRecord>{
 const noteStates:ImportReconciliationRecord["noteStates"]=[];
 for(const t of i.targets){const text=files.get(t.path);const hash=text===undefined?null:await importPackageHash(text);noteStates.push({path:t.path,state:hash===t.afterHash?"after":hash===t.beforeHash?"before":"other"});}
 const written=new Set(i.decision==="approved"?noteStates.filter(n=>n.state==="after").map(n=>n.path):[]);
 const rows=i.rowEvidence?reconcileImportEvidence(i.rowEvidence,files,written):null;
 const eaRows=i.eaEvidence?await reconcileEaEvidence(i.eaEvidence,files):undefined;
 return {schema:2,packageFingerprint:i.packageFingerprint,txId:i.txId,at,noteStates,...(attachmentStates?{attachmentStates}:{}),rows,...(eaRows?{eaRows}:{}),...(i.rowEvidence?.facts?{facts:reconcileImportFacts(i.rowEvidence,files)}:{}),counts:rows?importRowCounts(rows):eaRows?importRowCounts(eaRows.map((r,j)=>({row:j+1,status:r.status,reason:r.reason,target:r.target,relatedDecisions:[],changedTargets:[]}))):null};
}
function validateHistoricalImportReconciliation(i:ImportIntent,key:string,rr:ImportReconciliationRecord){
 if(rr.schema!==2||rr.txId!==i.txId||rr.packageFingerprint!==key||!Array.isArray(rr.noteStates)||rr.noteStates.length!==i.targets.length||rr.noteStates.some((n,j)=>n.path!==i.targets[j]?.path||n.state!==(i.decision==="approved"?"after":"before")))throw Error("Post-import target verification incomplete or mismatched");
 if(i.eaEvidence?.attachments.length&&i.decision==="approved"){if(!Array.isArray(rr.attachmentStates)||rr.attachmentStates.length!==i.eaEvidence.attachments.length||rr.attachmentStates.some((s,j)=>s.path!==i.eaEvidence!.attachments[j]?.path||s.state!=="present"))throw Error("Attachment readback evidence missing or incomplete");}
 if(i.rowEvidence){if(!Array.isArray(rr.rows)||rr.rows.length!==i.rowEvidence.rows.length||rr.rows.some((row,j)=>row.row!==j+1||!["present","missing","differs","held","by-rule"].includes(row.status))||JSON.stringify(importRowCounts(rr.rows))!==JSON.stringify(rr.counts))throw Error("Source-row reconciliation incomplete or inconsistent");}
 else if(i.eaEvidence){if(rr.rows!==null||!Array.isArray(rr.eaRows)||rr.eaRows.length!==i.eaEvidence.records.length||rr.eaRows.some((r,j)=>r.table!==i.eaEvidence!.records[j]?.table||r.pk!==i.eaEvidence!.records[j]?.pk||!["present","missing","differs","held","by-rule"].includes(r.status)))throw Error("EA ledger reconciliation incomplete or inconsistent");const counts=importRowCounts(rr.eaRows.map((r,j)=>({row:j+1,status:r.status,reason:r.reason,target:r.target,relatedDecisions:[],changedTargets:[]})));if(JSON.stringify(counts)!==JSON.stringify(rr.counts))throw Error("EA reconciliation counts differ");}
 else if(rr.rows!==null||rr.counts!==null||rr.eaRows!==undefined)throw Error("Unexpected row reconciliation");
 if(i.rowEvidence?.facts){if(!Array.isArray(rr.facts)||rr.facts.length!==i.rowEvidence.facts.length||rr.facts.some((f,j)=>{const w=i.rowEvidence!.facts![j]!;return f.path!==w.path||f.key!==w.key||f.expected!==w.expected||(f.actual!==null&&typeof f.actual!=="string")||f.status!==(f.actual===null?"missing":f.actual===f.expected?"present":"differs");}))throw Error("Fact reconciliation incomplete or inconsistent");}else if(rr.facts!==undefined)throw Error("Unexpected fact reconciliation");
 if(rr.recovery!==undefined&&(rr.recovery.kind!=="reconstructed-current-evidence"||typeof rr.recovery.actor!=="string"||typeof rr.recovery.reason!=="string"||!rr.recovery.reason.trim()))throw Error("Invalid recovery disposition");
}
export async function inspectImportHistory(store:ImportHistoryStore):Promise<ImportHistoryEntry[]>{
 const names=await store.list(),keys=new Set<string>(),receipts:string[]=[];
 for(const name of names){
  if(/^IMP-[0-9]{6}-[0-9]{6}-[a-z][a-z-]{2,39}\.json$/.test(name)){receipts.push(name);continue;}   // schema-3 import records (IMP-141, D-0198)
  const m=/^([a-f0-9]{64})(?:\.(?:intent|reconciliation|resolution))?\.json$/.exec(name);if(!m)throw Error("Unexpected import evidence file; inspect local history");keys.add(m[1]!);
 }
 if(keys.size>250)throw Error("Import history exceeds 250 packages; administrative archive review required");
 const result:ImportHistoryEntry[]=[];
 for(const key of keys){
  const base=IMPORT_HISTORY_ROOT+"/"+key,entry:ImportHistoryEntry={fingerprint:key,txId:null,decision:"unknown",actor:"",at:"",source:"",state:"unresolved",detail:"",counts:null,targetCount:0};
  try{
   const raw=await store.read(base+".intent.json"),d=await store.read(base+".json"),rec=await store.read(base+".reconciliation.json"),resolution=await store.read(base+".resolution.json");
   if(resolution!==null){
    if(raw===null||d===null||rec!==null)throw Error("Missing or contradictory parent resolution evidence");
    const i=historyIntent(raw,key);
    Object.assign(entry,{txId:i.txId,decision:i.decision,actor:i.actor,at:i.at,source:i.sources[0]?.name??"",targetCount:i.targets.length});
    const rr=await validateImportParentResolution(store,key,raw,d,resolution);
    entry.state=i.decision==="approved"?"applied":"denied";entry.counts=rr.counts;
    entry.detail="Reviewed parent terminal disposition; current reconciliation captured at "+rr.at+"; not original source coverage or release approval.";
   }else if(raw===null){
    if(d!==null&&rec===null){const legacy=JSON.parse(d);if(legacy.schema!==1||legacy.packageFingerprint!==key)throw Error("Invalid legacy decision");Object.assign(entry,{decision:legacy.decision,actor:legacy.actor,at:legacy.at,source:legacy.sources?.[0]?.name??"",state:"legacy",detail:"Legacy decision only; transaction completion and row coverage not established",targetCount:legacy.paths?.length??0});}
    else throw Error("Missing import intent");
   }else{
    const i=historyIntent(raw,key);Object.assign(entry,{txId:i.txId,decision:i.decision,actor:i.actor,at:i.at,source:i.sources[0]?.name??"",targetCount:i.targets.length});
    const r=await store.read("_ops/Transactions/"+i.txId+"/receipt.json");
    if(r===null)throw Error("Transaction terminal receipt unavailable; inspect before retrying");
    const tx=JSON.parse(r) as TxReceipt;
    if(tx.id!==i.txId||!["completed","recovered","conflict"].includes(tx.state)||!Array.isArray(tx.verified)||!Array.isArray(tx.conflicts))throw Error("Invalid linked transaction receipt");
    if(tx.state==="conflict")throw Error("Transaction has unresolved conflicts");
    if(tx.state==="recovered"){if(i.decision==="approved"&&i.eaEvidence?.attachments.length)throw Error("Note rollback does not verify binary recovery; inspect retained attachments");if(d!==null||rec!==null)throw Error("Recovered transaction has contradictory decision evidence");entry.state="recovered";entry.detail="Transaction reported rollback; inspect current targets before re-exporting";}
    else{
     if(d===null)throw Error("Completed transaction has no decision record");
     const decision=JSON.parse(d);
     if(decision.schema!==2||decision.txId!==i.txId||decision.packageFingerprint!==key||decision.decision!==i.decision||!tx.verified.includes(base+".json")||(i.decision==="approved"&&i.targets.some(t=>!tx.verified.includes(t.path))))throw Error("Transaction does not verify the intended decision and note writes");
     if(rec===null)throw Error("Transaction completed but post-import reconciliation missing; inspect current state, do not replay");
     const rr=JSON.parse(rec) as ImportReconciliationRecord;
     validateHistoricalImportReconciliation(i,key,rr);
     entry.state=i.decision==="approved"?"applied":"denied";entry.counts=rr.counts;entry.detail=i.rowEvidence?"Transaction verified; historical row results are limited to generated relationship and identity evidence":i.eaEvidence?"Transaction verified; EA ledger target-note matches only, not semantic or attachment certification":"Transaction verified; no structured row evidence";
     if(rr.recovery)entry.detail+="; reconciliation reconstructed from current evidence by "+rr.recovery.actor+" at "+rr.at;
    }
   }
  }catch(e){entry.state="unresolved";entry.detail=e instanceof Error?e.message:"Import evidence unreadable";}
  result.push(entry);
 }
 for(const name of receipts.sort()){
  const id=name.slice(0,-5),entry:ImportHistoryEntry={fingerprint:id,txId:null,decision:"approved",actor:"",at:"",source:"",state:"unresolved",detail:"",counts:null,targetCount:0};
  try{
   const text=await store.read(IMPORT_HISTORY_ROOT+"/"+name);if(text===null)throw Error("Import record disappeared during inspection");
   const r=validateImportReceipt(text,id);
   Object.assign(entry,{actor:r.actor,at:r.at,source:r.sources[0]?.name??"",targetCount:r.written.length,state:"applied",detail:"Schema-3 import record; written last, so the run finished"+(r.held.length?"; "+r.held.length+" file(s) held":"")});
  }catch(e){entry.detail=e instanceof Error?e.message:String(e);}
  result.push(entry);
 }
 return result.sort((a,b)=>b.at.localeCompare(a.at)||a.fingerprint.localeCompare(b.fingerprint));
}
export async function reviewImportHistory(store:ImportHistoryStore,fingerprint:string,files:ReadonlyMap<string,string>,at:string){
 if(!historyHash(fingerprint))throw Error("Invalid package identity");
 const raw=await store.read(IMPORT_HISTORY_ROOT+"/"+fingerprint+".intent.json");
 if(raw===null)throw Error("Structured intent unavailable");
 const intent=historyIntent(raw,fingerprint);
 const current=await reconcileImportIntent(intent,files,at);
 // No claim that current state was written by this transaction.
 current.rows?.forEach(r=>{r.changedTargets=[];});
 const historicalRaw=await store.read(IMPORT_HISTORY_ROOT+"/"+fingerprint+".reconciliation.json");
 const historical=historicalRaw===null?null:JSON.parse(historicalRaw) as ImportReconciliationRecord;
 return {intent,current,historical};
}

/** Only close missing reconciliation after a verified terminal transaction.
 * Reconstruct CURRENT evidence explicitly; no inference of historic row coverage. */
export async function prepareImportRecovery(store:ImportHistoryStore,fingerprint:string,files:ReadonlyMap<string,string>,actor:string,reason:string,at:string,attachmentStates?:ImportAttachmentState[]):Promise<ImportReconciliationRecord>{
 if(!historyHash(fingerprint)||!/^[A-Za-z0-9_-]{3,80}$/.test(actor)||!reason.trim()||reason.length>1000||/[\x00-\x1f\x7f]/.test(reason))throw Error("Explicit recovery actor and reason required");
 const base=IMPORT_HISTORY_ROOT+"/"+fingerprint,path=base+".reconciliation.json";
 if(await store.read(path)!==null||await store.read(base+".resolution.json")!==null)throw Error("Reconciliation or parent resolution already exists; preserve original evidence");
 const raw=await store.read(base+".intent.json");if(raw===null)throw Error("Import intent unavailable");
 const intent=historyIntent(raw,fingerprint);
 const record=await reconcileImportIntent(intent,files,at,attachmentStates);
 if(record.noteStates.some(n=>n.state!==(intent.decision==="approved"?"after":"before")))throw Error("Current note states do not match the decision");
 record.recovery={actor,reason:reason.trim(),kind:"reconstructed-current-evidence"};
 // Run the same history verifier with the proposed append-only record.
 const candidateStore={list:async()=>[...await store.list(),fingerprint+".reconciliation.json"],read:async(p:string)=>p===path?JSON.stringify(record):store.read(p)};
 const history=await inspectImportHistory(candidateStore),entry=history.find(h=>h.fingerprint===fingerprint);
 if(!entry||entry.state!==(intent.decision==="approved"?"applied":"denied"))throw Error("Recovery cannot establish completed transaction: "+(entry?.detail??"missing"));
 return record;
}


export interface ImportParentEligibility {
 state:"eligible"|"held"|"historical";detail:string;
 child:CompletedChildWitness|null;authorizesWrite:false;
}
/** Diagnose an interrupted parent import after a verified child completion.
 * This is not prepareImportRecovery and never substitutes a resolution
 * record for a receipt in the existing historical reconciliation writer. */
export async function reviewImportParentRecovery(store:ImportHistoryStore,fingerprint:string,files:ReadonlyMap<string,string>,attachmentStates:ImportAttachmentState[]|undefined,inspectChild:(id:string)=>Promise<CompletedChildWitness>):Promise<ImportParentEligibility>{
 let child:CompletedChildWitness|null=null;
 try{
  if(!historyHash(fingerprint))throw Error("Invalid package identity");
  const base=IMPORT_HISTORY_ROOT+"/"+fingerprint,raw=await store.read(base+".intent.json");
  if(raw===null)throw Error("Import intent unavailable");
  const intent=historyIntent(raw,fingerprint);
  const rec=await store.read(base+".reconciliation.json");
  if(rec!==null||await store.read(base+".resolution.json")!==null)throw Error("Existing reconciliation or parent resolution requires historical review; no replacement");
  const d=await store.read(base+".json");
  if(d===null)throw Error("Import decision record unavailable");
  const decision=JSON.parse(d);
  if(decision.schema!==2||decision.txId!==intent.txId||decision.packageFingerprint!==fingerprint||decision.decision!==intent.decision||decision.actor!==intent.actor||decision.vaultFingerprint!==intent.vaultFingerprint)throw Error("Import decision identity differs");
  child=await inspectChild(intent.txId);
  if(child.id!==intent.txId||child.actor!==intent.actor)throw Error("Child transaction identity differs");
  const required=intent.decision==="approved"?intent.targets:[];
  for(const t of required){
   if(!child.targets.some(w=>w.path===t.path&&w.beforeHash===t.beforeHash&&w.afterHash===t.afterHash))throw Error("Child retained note witnesses differ: "+t.path);
  }
  const decisionTarget=child.targets.find(w=>w.path===base+".json");
  if(!decisionTarget||decisionTarget.beforeHash!==null||decisionTarget.afterHash!==await importPackageHash(d))throw Error("Child does not bind the retained decision record");
  const allowed=new Set([...required.map(t=>t.path),base+".json",...(intent.decision==="approved"?["_ops/Numbering/Number Register.md"]:[])]);
  if(child.targets.some(w=>!allowed.has(w.path)))throw Error("Unexpected additional child target");
  const current=await reconcileImportIntent(intent,files,new Date().toISOString(),attachmentStates);
  if(current.noteStates.some(n=>n.state!==(intent.decision==="approved"?"after":"before")))throw Error("Current note states do not match the import decision");
  const attachments=intent.decision==="approved"?intent.eaEvidence?.attachments??[]:[];
  if(attachments.length&&(!attachmentStates||attachmentStates.length!==attachments.length||attachmentStates.some((s,i)=>s.path!==attachments[i]?.path||s.state!=="present")))throw Error("Current attachment verification incomplete");
  if(await store.read(base+".intent.json")!==raw||await store.read(base+".json")!==d||await store.read(base+".reconciliation.json")!==null||await store.read(base+".resolution.json")!==null||JSON.stringify(await inspectChild(intent.txId))!==JSON.stringify(child))throw Error("Parent or child evidence changed; inspect again");
  return {state:"eligible",detail:"Decision, completed child and current note/attachment witnesses match. Row/EA reconciliation still requires explicit review; historical coverage not established. Parent hold remains; execution disabled.",child,authorizesWrite:false};
 }catch(e){return {state:"held",detail:e instanceof Error?e.message:String(e),child,authorizesWrite:false};}
}


/** Candidate-only parent terminal disposition. No production call site.
 * Evidence records are historical, not a live filesystem attestation.
 * Approved EA attachments lack explicit historical child bindings and
 * cannot be settled by this contract. No synthetic receipt is created. */
export interface ImportParentResolutionPreview {
 schema:1;kind:"import-parent-terminal-v1";packageFingerprint:string;
 intentHash:string;decisionHash:string;child:CompletedChildWitness;
 reconciliation:ImportReconciliationRecord;
 authorizesWrite:false;
}
export interface ImportParentResolutionHost extends ImportHistoryStore {
 inspectHistoricalChild(id:string):Promise<CompletedChildWitness>;
 inspectChild(id:string):Promise<CompletedChildWitness>;
 snapshot():Promise<ReadonlyMap<string,string>>;
 createExclusive(path:string,text:string):Promise<void>;
}
function parentReason(s:unknown):s is string{return typeof s==="string"&&!!s.trim()&&s.length<=1000&&!/[\x00-\x1f\x7f]/.test(s);}
function assertParentScope(i:ImportIntent){
 if(i.decision==="approved"&&i.eaEvidence?.attachments.length)throw Error("Approved attachment transactions lack explicit parent bindings; preserve hold");
 const paths=new Set<string>();
 for(const t of i.targets){const k=t.path.normalize("NFKC").toLowerCase();if(paths.has(k)||t.beforeHash===t.afterHash)throw Error("Ambiguous or no-op import target");paths.add(k);}
}
async function validateParentChild(i:ImportIntent,d:string,child:CompletedChildWitness){
 const decision=JSON.parse(d),decisionPath=IMPORT_HISTORY_ROOT+"/"+i.packageFingerprint+".json";
 if(decision.schema!==2||decision.txId!==i.txId||decision.packageFingerprint!==i.packageFingerprint||decision.decision!==i.decision||decision.actor!==i.actor||decision.vaultFingerprint!==i.vaultFingerprint)throw Error("Import decision identity differs");
 if(child.id!==i.txId||child.actor!==i.actor||!historyHash(child.preparedHash)||!historyHash(child.terminalHash)||!["receipt","reviewed-resolution"].includes(child.terminalKind)||child.authorizesWrite!==false||!Array.isArray(child.targets))throw Error("Invalid completed child witness");
 const required=i.decision==="approved"?i.targets:[];
 for(const t of required)if(!child.targets.some(w=>w.path===t.path&&w.beforeHash===t.beforeHash&&w.afterHash===t.afterHash))throw Error("Child retained note witnesses differ");
 const w=child.targets.find(w=>w.path===decisionPath);
 if(!w||w.beforeHash!==null||w.afterHash!==await importPackageHash(d))throw Error("Child does not bind decision record");
 const allowed=new Set([...required.map(t=>t.path),decisionPath,...(i.decision==="approved"?["_ops/Numbering/Number Register.md"]:[])]);
 if(child.targets.some(w=>!allowed.has(w.path))||new Set(child.targets.map(w=>w.path)).size!==child.targets.length)throw Error("Unexpected or duplicate child target");
}
function validateReviewedReconciliation(i:ImportIntent,rr:ImportReconciliationRecord){
 validateHistoricalImportReconciliation(i,i.packageFingerprint,rr);
 if(!Number.isFinite(Date.parse(rr.at))||rr.recovery!==undefined||rr.attachmentStates!==undefined||rr.rows?.some(r=>!Array.isArray(r.changedTargets)||r.changedTargets.length!==0))throw Error("Invalid current-only reconciliation");
 // Require explicit complete row review, including nonmatching or held rows.
 // This accepts the observed import decision, not every source row.
}
async function validateImportParentResolution(store:ImportHistoryStore,key:string,raw:string,d:string,body:string){
 const i=historyIntent(raw,key);assertParentScope(i);
 const r=JSON.parse(body);
 if(r.schema!==1||r.kind!=="import-parent-terminal-v1"||r.packageFingerprint!==key||r.intentHash!==await importPackageHash(raw)||r.decisionHash!==await importPackageHash(d)||r.authorizesWrite!==false||r.sourceWrites!==false||r.releasesProduct!==false||!/^[A-Za-z0-9_-]{3,80}$/.test(r.actor??"")||!parentReason(r.reason)||!Number.isFinite(Date.parse(r.at))||!store.inspectHistoricalChild)throw Error("Invalid reviewed import parent disposition or historical child reader unavailable");
 const historical=await store.inspectHistoricalChild(i.txId);
 if(JSON.stringify(historical)!==JSON.stringify(r.child))throw Error("Historical child evidence differs from reviewed parent disposition");
 await validateParentChild(i,d,historical);
 validateReviewedReconciliation(i,r.reconciliation);
 return r.reconciliation as ImportReconciliationRecord;
}
export async function previewImportParentResolution(host:ImportParentResolutionHost,key:string,at:string):Promise<ImportParentResolutionPreview>{
 if(!historyHash(key)||!Number.isFinite(Date.parse(at)))throw Error("Invalid import recovery identity or timestamp");
 const base=IMPORT_HISTORY_ROOT+"/"+key,raw=await host.read(base+".intent.json"),d=await host.read(base+".json");
 if(raw===null||d===null)throw Error("Missing parent intent or decision");
 if(await host.read(base+".reconciliation.json")!==null||await host.read(base+".resolution.json")!==null)throw Error("Existing parent terminal evidence; preserve it");
 const i=historyIntent(raw,key);assertParentScope(i);
 const child=await host.inspectChild(i.txId);await validateParentChild(i,d,child);
 if(JSON.stringify(await host.inspectHistoricalChild(i.txId))!==JSON.stringify(child))throw Error("Current and historical child evidence disagree");
 const rr=await reconcileImportIntent(i,await host.snapshot(),at);
 rr.rows?.forEach(r=>{r.changedTargets=[];});
 validateReviewedReconciliation(i,rr);
 if(await host.read(base+".intent.json")!==raw||await host.read(base+".json")!==d||await host.read(base+".reconciliation.json")!==null||await host.read(base+".resolution.json")!==null||JSON.stringify(await host.inspectChild(i.txId))!==JSON.stringify(child))throw Error("Parent or child evidence changed; inspect again");
 return {schema:1,kind:"import-parent-terminal-v1",packageFingerprint:key,intentHash:await importPackageHash(raw),decisionHash:await importPackageHash(d),child,reconciliation:rr,authorizesWrite:false};
}
export async function recordImportParentResolution(host:ImportParentResolutionHost,approved:ImportParentResolutionPreview,actor:string,reason:string,assertRecoveryAuthority:()=>Promise<void>){
 if(!/^[A-Za-z0-9_-]{3,80}$/.test(actor)||!parentReason(reason)||typeof assertRecoveryAuthority!=="function")throw Error("Explicit recovery authority, actor and reason required");
 // Caller must supply qualified host exclusion and approval bound to this
 // complete preview, including all row and fact findings.
 await assertRecoveryAuthority();
 const key=approved.packageFingerprint,first=await previewImportParentResolution(host,key,approved.reconciliation.at);
 if(JSON.stringify(first)!==JSON.stringify(approved))throw Error("Parent recovery preview changed; inspect again");
 await assertRecoveryAuthority();
 const last=await previewImportParentResolution(host,key,approved.reconciliation.at);
 if(JSON.stringify(last)!==JSON.stringify(first))throw Error("Parent recovery preview changed; inspect again");
 const record={...last,actor,reason:reason.trim(),at:new Date().toISOString(),sourceWrites:false,releasesProduct:false};
 const path=IMPORT_HISTORY_ROOT+"/"+key+".resolution.json",body=JSON.stringify(record);
 if(new TextEncoder().encode(body).length>64*1024*1024)throw Error("Parent recovery record exceeds limit");
 if(await host.read(path)!==null)throw Error("Parent resolution already exists");
 await host.createExclusive(path,body);
 if(await host.read(path)!==body)throw Error("Parent resolution readback failed");
 const history=await inspectImportHistory(host),row=history.find(r=>r.fingerprint===key);
 if(!row||!["applied","denied"].includes(row.state))throw Error("Parent disposition remains held; preserve evidence");
 return record;
}
