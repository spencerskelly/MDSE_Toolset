#!/usr/bin/env node
// Explicit single-operator intake action adapter. Only existing private queue
// functions mutate; no vault, register, source, AI, release or deletion action.
import fs from "node:fs";
import path from "node:path";
import {createHash} from "node:crypto";
import {createInterface} from "node:readline/promises";
import {pathToFileURL} from "node:url";
import {openPilotConfig,verifyPilotCompanion,startPilot} from "./pilot-start.mjs";
import {inspectIntakeSnapshot,verifyIntakeActionRequest} from "../../tools/workbench/src/intake_snapshot.ts";
import {inspectRegister} from "./document-register.mjs";
import {enqueue,prepareNext,submit,review,inbox} from "./intake-queue.mjs";
import {workspaceVaultUid} from "../../tools/core/src/workspace_coordination.ts";
import {readPrivate} from "./edit-workbook.mjs";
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
export async function guidedIntakeAction({ask,report}){
 const workspace=clean(await ask("Existing local MDSE workspace folder: "));
 check(workspace&&path.isAbsolute(workspace),"Select an absolute existing workspace path");
 const root=real(workspace);openPilotConfig(root); // refuses blank workspace
 const name=clean(await ask("Action request filename in Intake/Returns (or absolute path): "));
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
 // Never repeat a completed action if the subsequent read-only projection fails.
 try{
  const refresh=await startPilot(root);
  report(JSON.stringify({state:"review-refreshed",...refresh},null,2));
  return {state:"completed",result,refresh};
 }catch(e){
  report("Action completed; review refresh held. Run the refresh launcher separately. Do not repeat the action. "+(e instanceof Error?e.message:"Refresh error"));
  return {state:"completed-refresh-held",result};
 }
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
