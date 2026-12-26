#!/usr/bin/env node
// Explicit single-operator intake action adapter. Only existing private queue
// and register functions mutate; no engineering vault, source, AI, release or deletion action.
import fs from "node:fs";
import path from "node:path";
import {createHash,randomUUID} from "node:crypto";
import {createInterface} from "node:readline/promises";
import {pathToFileURL} from "node:url";
import {openPilotConfig,verifyPilotCompanion,startPilot} from "./pilot-start.mjs";
import {inspectIntakeSnapshot,verifyIntakeActionRequest} from "../../tools/workbench/src/intake_snapshot.ts";
import {inspectRegister,previewLocalSource,observeLocalSource} from "./document-register.mjs";
import {previewManagedReceipt,recordManagedReceipt} from "./managed-receipt.mjs";
import {enqueue,prepareNext,submit,review,inbox} from "./intake-queue.mjs";
import {workspaceVaultUid} from "../../tools/core/src/workspace_coordination.ts";
import {readPrivate} from "./edit-workbook.mjs";
import {identityTemplate,prepareIdentityReview,recordIdentityReview} from "./source-identity.mjs";
import {closeoutChoices,prepareSourceAssessment,prepareSourceDisposition,recordSourceCloseout} from "./source-closeout.mjs";
import {prepareReviewedProposals,saveReviewedProposals} from "./reviewed-proposals.mjs";
const check=(v,m)=>{if(!v)throw Error(m);};
const json=x=>JSON.stringify(x),sha=b=>createHash("sha256").update(b).digest("hex");
function real(p){const a=path.resolve(p);check(fs.realpathSync.native(a)===a,"Canonical private path required");return a;}
function under(p,root){const r=path.relative(root,p);return r!==""&&!path.isAbsolute(r)&&r!==".."&&!r.startsWith(".."+path.sep);}
function fileUnder(p,root,max){
 const base=real(root),f=real(p);check(under(f,base)&&fs.lstatSync(f).isFile()&&fs.lstatSync(f).size<=max,"Private file outside allowed folder or oversized");
 return f;
}
async function loadIntakeAction(workspace,snapshotPath,requestPath){
 const root=real(workspace),{p,req}=openPilotConfig(root); // no reviewer: never initializes
 const marker=path.join(p.vault,".vault.yaml"),uid=workspaceVaultUid(readPrivate(marker).toString("utf8"));
 const sp=fileUnder(snapshotPath,p.reviews,24*1024*1024);
 check(path.dirname(sp)===p.reviews&&/^Review-.*\.json$/.test(path.basename(sp)),"Select retained original Review JSON");
 const returns=path.join(root,"Intake","Returns");
 const rp=fileUnder(requestPath,returns,128*1024);
 check(rp.toLowerCase().endsWith(".json"),"Select private request JSON under Intake/Returns");
 const snapshot=await inspectIntakeSnapshot(readPrivate(sp).toString("utf8"),uid);
 const requestBytes=readPrivate(rp,128*1024),action=verifyIntakeActionRequest(requestBytes.toString("utf8"),snapshot);
 const batchRows=()=>inbox(p.queue,req.reviewer).map(({batchId,files,state})=>({batchId,files,state}));
 function fresh(){
  check(workspaceVaultUid(readPrivate(marker).toString("utf8"))===uid&&req.reviewer===snapshot.reviewer,"Vault or reviewer changed");
  const reg=inspectRegister(p.register);
  check(reg.head===snapshot.registerHead&&reg.sequence===snapshot.sequence&&json(batchRows())===json(snapshot.queue),"Private records changed; regenerate review before action");
 }
 fresh();
 const data=action.parameters,returned=["submit-result","record-review"].includes(action.kind)?fileUnder(path.join(root,data.returnFile),returns,16*1024*1024):null;
 const binding={requestSha256:sha(requestBytes),snapshotSha256:snapshot.snapshotSha256,returnedSha256:returned?sha(readPrivate(returned,16*1024*1024)):null};
 return {root,p,req,action,data,fresh,returned,binding};
}
export async function previewIntakeAction(workspace,snapshotPath,requestPath){
 const {action,binding}=await loadIntakeAction(workspace,snapshotPath,requestPath);
 return {action,binding,authorizesExecution:false};
}
export async function runIntakeAction(workspace,snapshotPath,requestPath,expectedBinding=null){
 const {root,p,req,action,data,fresh,returned,binding}=await loadIntakeAction(workspace,snapshotPath,requestPath);
 if(expectedBinding)check(json(binding)===json(expectedBinding),"Request or returned file changed after confirmation preview");
 let out;
 if(action.kind==="enqueue"){
  const source=real(path.join(root,data.sourceRoot));check(under(source,root)&&fs.lstatSync(source).isDirectory(),"Local approved source root required");
  const context={schema:"mdse-intake-context-request/0.1",vaultRoot:p.vault,approvedRoots:data.approvedRoots,partNumbers:data.partNumbers,uids:data.uids};
  fresh();out=enqueue(p.queue,source,req.reviewer,data.files,context);
  out={batchId:out.id,state:"queued",requiresScopedContext:true};
 }else if(action.kind==="prepare-next"){
  const meta=JSON.parse(readPrivate(fileUnder(path.join(p.queue,data.batchId,"batch.json"),p.queue,1024*1024)).toString("utf8"));
  check(meta.context?.vaultRoot===p.vault,"Legacy unscoped or wrong-vault batch; hold and review existing queue manually");
  check(under(real(meta.sourceRoot),root),"Source is outside the selected local workspace; hold for manual review");
  fresh();out=prepareNext(p.queue,req.reviewer);check(out?.batchId===data.batchId,"Queue changed during preparation; retain evidence and inspect");
 }else{
  fresh();check(sha(readPrivate(returned,16*1024*1024))===binding.returnedSha256,"Returned file changed after preview");
  out=action.kind==="submit-result"?submit(p.queue,data.batchId,returned):review(p.queue,data.batchId,req.reviewer,returned);
 }
 return {kind:action.kind,result:out,authorizesVaultWrite:false,authorizesAIExecution:false,authorizesDeletion:false,authorizesRelease:false};
}
// Resolve only a selected request's exact digest among recent retained reviews.
// Bounded local lookup; no requests are executed or selected in the background.
export async function findIntakeActionSnapshot(workspace,requestPath){
 const root=real(workspace),{p}=openPilotConfig(root),returns=path.join(root,"Intake","Returns"),rp=fileUnder(requestPath,returns,128*1024);
 const draft=JSON.parse(readPrivate(rp,128*1024).toString("utf8"));
 check(draft?.schema==="mdse-intake-action-request/0.1"&&/^[a-f0-9]{64}$/.test(draft.snapshotSha256??""),"Select a valid action request");
 const uid=workspaceVaultUid(readPrivate(path.join(p.vault,".vault.yaml")).toString("utf8"));
 const names=fs.readdirSync(p.reviews,{withFileTypes:true}).filter(e=>e.isFile()&&/^Review-.*\.json$/.test(e.name)).map(e=>e.name).sort().reverse().slice(0,30);
 let budget=64*1024*1024;
 for(const name of names){
  const f=path.join(p.reviews,name),size=fs.lstatSync(f).size;if(size>24*1024*1024||size>budget)continue;
  budget-=size;
  const raw=readPrivate(fileUnder(f,p.reviews,24*1024*1024),24*1024*1024).toString("utf8");
  let candidate;try{candidate=JSON.parse(raw);}catch{continue;}
  if(candidate?.snapshotSha256!==draft.snapshotSha256)continue;
  await inspectIntakeSnapshot(raw,uid);return f;
 }
 return null;
}
const clean=x=>x.trim().replace(/^"|"$/g,"");
// Explicit source observation in the same launcher. The register root label
// is chosen by the engineer to match the existing catalog; it is not guessed.
async function guidedObserveSource(root,{ask,report}){
 const {p,req}=openPilotConfig(root),at=new Date().toISOString();
 const folder=clean(await ask("Local source folder (Documents, Drawings, Datasheets, Design Files, Validation, Source Archive or Intake/Incoming): "));
 check(["Documents","Drawings","Datasheets","Design Files","Validation","Source Archive","Intake/Incoming"].includes(folder),"Select an approved local source folder");
 const source=real(path.join(root,folder));
 const rootLabel=clean(await ask("Register root label (use the existing catalog label): "));
 const relativePath=clean(await ask("Exact source filename relative to that folder: "));
 check(relativePath&&relativePath.split("/").every(s=>s&&s!=="."&&s!==".."&&!/[\\:<>|?*"\x00-\x1f]/.test(s)),"Select one safe relative filename");
 fileUnder(path.join(source,relativePath),source,512*1024*1024);
 const preview=previewLocalSource(p.register,rootLabel,source,relativePath,req.reviewer,at);
 report(JSON.stringify(preview,null,2));
 const response=await ask("Close other writers. Record this observed source version? Type APPLY to confirm: ");
 if(response.trim()!=="APPLY"){report("Cancelled. No observation or refresh performed.");return {state:"cancelled"};}
 const current=openPilotConfig(root);
 check(current.req.reviewer===req.reviewer&&current.p.register===p.register,"Workspace or reviewer changed");
 const result=observeLocalSource(p.register,rootLabel,source,relativePath,req.reviewer,at,preview);
 report(JSON.stringify({state:"source-observation-completed",...result},null,2));
 return refreshAfterAction(root,result,report);
}
// Use the existing native receipt reader and register writer. The operator
// selects an exact source observation rather than inferring identity from a
// filename, and cannot mark the whole document imported with this action.
async function guidedReceiptLink(root,{ask,report}){
 const {p,req}=openPilotConfig(root),at=new Date().toISOString();
 const fingerprint=clean(await ask("Native import receipt ID or managed package fingerprint: "));
 const preview=await previewManagedReceipt(p.register,p.vault,fingerprint,at);
 report(JSON.stringify(preview,null,2));
 check(!preview.holds.length&&preview.history.state==="applied","Receipt evidence held; inspect the native import");
 const candidates=preview.sourceMatches.filter(s=>!s.ambiguous).flatMap(s=>s.observations.map(o=>({...o,sourceIndex:s.sourceIndex})));
 check(candidates.length>0,"No verified source observation matches the receipt bytes; observe the original source first");
 const observation=clean(await ask("Exact observation ID from the preview (blank cancels): "));
 if(!observation){report("Cancelled. No link or refresh performed.");return {state:"cancelled"};}
 check(candidates.filter(o=>o.observationId===observation).length===1,"Select one uniquely matching observed source version");
 const response=await ask("Close other writers. Link this receipt to the selected source version only? Type APPLY to confirm: ");
 if(response.trim()!=="APPLY"){report("Cancelled. No link or refresh performed.");return {state:"cancelled"};}
 // Reopen the original local configuration after the confirmation; receipt
 // writer independently recomputes the exact reviewed preview and head.
 const current=openPilotConfig(root);
 check(current.req.reviewer===req.reviewer&&current.p.vault===p.vault&&current.p.register===p.register,"Workspace or reviewer changed");
 const result=await recordManagedReceipt(p.register,p.vault,fingerprint,at,observation,req.reviewer,preview.previewSha256);
 report(JSON.stringify({state:"receipt-link-completed",...result},null,2));
 return refreshAfterAction(root,result,report);
}
async function refreshAfterAction(root,result,report){
 try{
  const refresh=await startPilot(root);
  report(JSON.stringify({state:"review-refreshed",...refresh},null,2));
  return {state:"completed",result,refresh};
 }catch(e){
  report("Action completed; review refresh held. Run the refresh launcher separately. Do not repeat the action. "+(e instanceof Error?e.message:"Refresh error"));
  return {state:"completed-refresh-held",result};
 }
}
async function guidedProposalHandoff(root,{ask,report}){
 const {p,req}=openPilotConfig(root);
 const batches=inbox(p.queue,req.reviewer).filter(x=>x.state==="review-recorded");
 report(JSON.stringify(batches.map(({batchId,files,state})=>({batchId,files,state})),null,2));
 const batch=clean(await ask("Exact reviewed batch ID: "));
 check(batches.some(b=>b.batchId===batch),"Select an assigned reviewed batch");
 const prepared=await prepareReviewedProposals(p.queue,batch,req.reviewer,p.vault);
 report(JSON.stringify(prepared.review,null,2));
 const response=await ask("Close other writers. Save private proposal review and any validated native workbook? Type APPLY to confirm: ");
 if(response.trim()!=="APPLY"){report("Cancelled. No handoff saved.");return {state:"cancelled"};}
 const current=openPilotConfig(root);check(current.req.reviewer===req.reviewer&&current.p.queue===p.queue&&current.p.vault===p.vault,"Workspace or reviewer changed");
 const result=await saveReviewedProposals(p.queue,batch,req.reviewer,p.vault,path.join(root,"Intake","Returns"),prepared);
 report(JSON.stringify({state:"proposal-handoff-prepared",...result},null,2));
 return {state:"completed",result};
}
async function guidedCloseout(root,mode,{ask,report}){
 const {p,req}=openPilotConfig(root),at=new Date().toISOString();
 const state=inspectRegister(p.register);
 report(JSON.stringify(state.locations.map(o=>({id:o.id,root:o.data.root,relativePath:o.data.relativePath,review:o.sourceReview.state,access:o.data.access})),null,2));
 const id=clean(await ask("Exact current source observation ID (blank cancels): "));
 if(!id)return {state:"cancelled"};
 const choices=closeoutChoices(p.register,id,req.reviewer,at);
 report(JSON.stringify(choices,null,2));
 let prepared;
 if(mode==="ASSESS"){
  check(choices.source.data.access==="full","Full observed source required");
  const scope=clean(await ask("Scope (entire-source or partial): "));
  const basis=clean(await ask("Review basis and how source coverage was checked: "));
  const items=[];
  for(let i=0;i<100;i++){
   const locator=clean(await ask("Source section, page, row or cell range (blank finishes): "));
   if(!locator)break;
   const disposition=clean(await ask("Item disposition (imported, already-present, retain-reference, not-applicable, deferred, unresolved): "));
   const reference=clean(await ask("Receipt link ID, reviewed target evidence or retained observation ID as applicable (blank if not applicable): "))||null;
   const reason=clean(await ask("Item review reason: "));
   items.push({locator,disposition,reference,reason});
  }
  check(items.length<100,"Interactive item limit reached; use the existing source assessment JSON template for larger review sets");
  prepared=prepareSourceAssessment(p.register,id,req.reviewer,at,scope,basis,items,choices.head);
 }else{
  const action=clean(await ask("Disposition from eligible choices (retain, duplicate-link-candidate, archive-candidate): "));
  const target=action==="retain"?null:clean(await ask("Exact eligible target observation ID: "));
  const reference=clean(await ask("Recorded review evidence and planned retention/link location; recommendation only: "));
  prepared=prepareSourceDisposition(p.register,id,req.reviewer,at,action,target,reference,choices.head);
 }
 report(JSON.stringify(prepared,null,2));
 const response=await ask("Close other writers. Record this review only (no file action)? Type APPLY to confirm: ");
 if(response.trim()!=="APPLY"){report("Cancelled. No review recorded.");return {state:"cancelled"};}
 const current=openPilotConfig(root);
 check(current.req.reviewer===req.reviewer&&current.p.register===p.register,"Workspace or reviewer changed");
 const result=recordSourceCloseout(p.register,prepared);
 report(JSON.stringify({state:"source-closeout-recorded",...result,authorizesFileAction:false},null,2));
 return refreshAfterAction(root,result,report);
}
async function guidedIdentity(root,mode,{ask,report}){
 const {p,req}=openPilotConfig(root),returns=real(path.join(root,"Intake","Returns"));
 if(mode==="IDENTITY-TEMPLATE"){
  const state=inspectRegister(p.register);
  report(JSON.stringify([...new Set(state.locations.map(o=>o.data.root))],null,2));
  const rootLabel=clean(await ask("Exact register root label: "));
  const template=identityTemplate(p.register,rootLabel);
  report(JSON.stringify({rows:template.request.rows.length,remaining:template.context.remaining,authorizesFileAction:false},null,2));
  if((await ask("Save private draft and reference context? Type APPLY: ")).trim()!=="APPLY")return {state:"cancelled"};
  check(inspectRegister(p.register).head===template.request.registerHead,"Register changed; generate fresh template");
  const folder=path.join(returns,"Identity-"+randomUUID());fs.mkdirSync(folder,{mode:0o700});
  for(const [name,body] of [["request.json",template.request],["context.json",template.context]])fs.writeFileSync(path.join(folder,name),JSON.stringify(body,null,2)+"\n",{flag:"wx",mode:0o600});
  report(JSON.stringify({folder,authorizesFileAction:false},null,2));return {state:"completed",result:{folder}};
 }
 const name=clean(await ask("Reviewed identity request JSON in Intake/Returns (relative or absolute): "));
 const file=fileUnder(path.isAbsolute(name)?name:path.join(returns,name),returns,2*1024*1024);
 const bytes=readPrivate(file,2*1024*1024),prepared=prepareIdentityReview(p.register,root,JSON.parse(bytes),req.reviewer,new Date().toISOString());
 report(JSON.stringify(prepared,null,2));
 if((await ask("Close other writers. Record reviewed metadata and preserve prior observations? Type APPLY: ")).trim()!=="APPLY")return {state:"cancelled"};
 const current=openPilotConfig(root);
 check(current.req.reviewer===req.reviewer&&current.p.register===p.register&&sha(readPrivate(file,2*1024*1024))===sha(bytes),"Workspace, reviewer or reviewed request changed after preview");
 const result=recordIdentityReview(p.register,prepared);
 report(JSON.stringify({state:"identity-review-recorded",...result,authorizesFileAction:false},null,2));
 return refreshAfterAction(root,result,report);
}
export async function guidedIntakeAction({ask,report}){
 const workspace=clean(await ask("Existing local MDSE workspace folder: "));
 check(workspace&&path.isAbsolute(workspace),"Select an absolute existing workspace path");
 const root=real(workspace);openPilotConfig(root); // refuses blank workspace
 const name=clean(await ask("Action request filename in Intake/Returns (or absolute path), OBSERVE to register a source, RECEIPT to reconcile an import, PROPOSALS for reviewed data, ASSESS for source coverage, DISPOSITION for retention advice, IDENTITY-TEMPLATE or IDENTIFY for metadata review: "));
 if(name==="IDENTITY-TEMPLATE"||name==="IDENTIFY")return guidedIdentity(root,name,{ask,report});
 if(name==="ASSESS"||name==="DISPOSITION")return guidedCloseout(root,name,{ask,report});
 if(name==="PROPOSALS")return guidedProposalHandoff(root,{ask,report});
 if(name==="OBSERVE")return guidedObserveSource(root,{ask,report});
 if(name==="RECEIPT")return guidedReceiptLink(root,{ask,report});
 check(name,"Select one explicit private request");
 const request=path.isAbsolute(name)?name:path.join(root,"Intake","Returns",name);
 let snapshot=await findIntakeActionSnapshot(root,request);
 if(!snapshot){
  const selected=clean(await ask("Matching original Review JSON filename in Intake/Pilot/Reviews (or absolute path): "));
  check(selected,"Matching saved review required");
  snapshot=path.isAbsolute(selected)?selected:path.join(root,"Intake","Pilot","Reviews",selected);
 }
 const preview=await previewIntakeAction(root,snapshot,request);
 report(JSON.stringify({reviewSnapshot:snapshot,requestFile:request,...preview,note:"Source bytes are read at execution; scoped vault context is captured at preparation. No AI or vault write."},null,2));
 const response=await ask("Close other writers. Apply this exact private queue action, then refresh the review? Type APPLY to confirm: ");
 if(response.trim()!=="APPLY"){report("Cancelled. No action or refresh performed.");return {state:"cancelled"};}
 const result=await runIntakeAction(root,snapshot,request,preview.binding);
 report(JSON.stringify({state:"action-completed",...result},null,2));
 // Never repeat a completed action if the subsequent projection fails.
 return refreshAfterAction(root,result,report);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href)try{
 verifyPilotCompanion(path.resolve(import.meta.dirname,"../.."));
 const [workspace,snapshot,request,flag,...extra]=process.argv.slice(2);
 if(workspace==="--guided"&&!snapshot){
  const rl=createInterface({input:process.stdin,output:process.stdout});
  try{await guidedIntakeAction({ask:q=>rl.question(q),report:s=>console.log(s)});}finally{rl.close();}
 }else{
 check(workspace&&snapshot&&request&&flag==="--confirmed"&&!extra.length,"Usage: pilot-action.mjs --guided | WORKSPACE SAVED-REVIEW.json PRIVATE-REQUEST.json --confirmed");
 const result=await runIntakeAction(workspace,snapshot,request);
 console.log(JSON.stringify(result,null,2));
 console.log("Refresh with existing pilot launcher. Review any prepared context and copied sources before manual AI handoff. No AI was called.");
 }
}catch(e){console.error("Action held: "+e.message+"; inspect existing queue before retry.");process.exitCode=1;}
