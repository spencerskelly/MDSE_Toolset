#!/usr/bin/env node
// Explicit single-operator intake action adapter. Only existing private queue
// functions mutate; no vault, register, source, AI, release or deletion action.
import fs from "node:fs";
import path from "node:path";
import {pathToFileURL} from "node:url";
import {openPilotConfig,verifyPilotCompanion} from "./pilot-start.mjs";
import {inspectIntakeSnapshot,verifyIntakeActionRequest} from "../../tools/workbench/src/intake_snapshot.ts";
import {inspectRegister} from "./document-register.mjs";
import {enqueue,prepareNext,submit,review,inbox} from "./intake-queue.mjs";
import {workspaceVaultUid} from "../../tools/core/src/workspace_coordination.ts";
import {readPrivate} from "./edit-workbook.mjs";
const check=(v,m)=>{if(!v)throw Error(m);};
const json=x=>JSON.stringify(x);
function real(p){const a=path.resolve(p);check(fs.realpathSync.native(a)===a,"Canonical private path required");return a;}
function under(p,root){const r=path.relative(root,p);return r!==""&&!path.isAbsolute(r)&&r!==".."&&!r.startsWith(".."+path.sep);}
function fileUnder(p,root,max){
 const base=real(root),f=real(p);check(under(f,base)&&fs.lstatSync(f).isFile()&&fs.lstatSync(f).size<=max,"Private file outside allowed folder or oversized");
 return f;
}
export async function runIntakeAction(workspace,snapshotPath,requestPath){
 const root=real(workspace),{p,req}=openPilotConfig(root); // no reviewer: never initializes
 const marker=path.join(p.vault,".vault.yaml"),uid=workspaceVaultUid(readPrivate(marker).toString("utf8"));
 const sp=fileUnder(snapshotPath,p.reviews,24*1024*1024);
 check(path.dirname(sp)===p.reviews&&/^Review-.*\.json$/.test(path.basename(sp)),"Select retained original Review JSON");
 const returns=path.join(root,"Intake","Returns");
 const rp=fileUnder(requestPath,returns,128*1024);
 check(rp.toLowerCase().endsWith(".json"),"Select private request JSON under Intake/Returns");
 const snapshot=await inspectIntakeSnapshot(readPrivate(sp).toString("utf8"),uid);
 const action=verifyIntakeActionRequest(readPrivate(rp).toString("utf8"),snapshot);
 const batchRows=()=>inbox(p.queue,req.reviewer).map(({batchId,files,state})=>({batchId,files,state}));
 function fresh(){
  check(workspaceVaultUid(readPrivate(marker).toString("utf8"))===uid&&req.reviewer===snapshot.reviewer,"Vault or reviewer changed");
  const reg=inspectRegister(p.register);
  check(reg.head===snapshot.registerHead&&reg.sequence===snapshot.sequence&&json(batchRows())===json(snapshot.queue),"Private records changed; regenerate review before action");
 }
 fresh();const data=action.parameters;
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
  const returned=fileUnder(path.join(root,data.returnFile),returns,16*1024*1024);
  fresh();
  out=action.kind==="submit-result"?submit(p.queue,data.batchId,returned):review(p.queue,data.batchId,req.reviewer,returned);
 }
 return {kind:action.kind,result:out,authorizesVaultWrite:false,authorizesAIExecution:false,authorizesDeletion:false,authorizesRelease:false};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href)try{
 const [workspace,snapshot,request,flag,...extra]=process.argv.slice(2);
 check(workspace&&snapshot&&request&&flag==="--confirmed"&&!extra.length,"Usage: pilot-action.mjs WORKSPACE SAVED-REVIEW.json PRIVATE-REQUEST.json --confirmed");
 verifyPilotCompanion(path.resolve(import.meta.dirname,"../.."));
 const result=await runIntakeAction(workspace,snapshot,request);
 console.log(JSON.stringify(result,null,2));
 console.log("Refresh with existing pilot launcher. Review any prepared context and copied sources before manual AI handoff. No AI was called.");
}catch(e){console.error("Action held: "+e.message+"; inspect existing queue before retry.");process.exitCode=1;}
