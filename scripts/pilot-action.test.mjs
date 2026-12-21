import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {createHash} from "node:crypto";
import {startPilot,openPilotConfig} from "./experimental/pilot-start.mjs";
import {runIntakeAction,guidedIntakeAction,findIntakeActionSnapshot} from "./experimental/pilot-action.mjs";
import {inspectIntakeSnapshot,createIntakeActionRequest} from "../tools/workbench/src/intake_snapshot.ts";
import {inbox} from "./experimental/intake-queue.mjs";
const uid="20260101000000000abcdefghijklm",owner="engineer",json=x=>JSON.stringify(x,null,2)+"\n";
async function fixture(t){
 const root=fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(),"mdse-action-")));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 for(const rel of ["Vault/BOM/Parts","Intake/Returns","Documents"])fs.mkdirSync(path.join(root,rel),{recursive:true});
 const marker="vault_uid: "+uid+"\n",note="---\ntype: Object\nsubtype: part\nuid: "+uid+"\npartNumber: SAMPLE\nrevision: A\n---\n# Current manual value\n";
 fs.writeFileSync(path.join(root,"Vault/.vault.yaml"),marker);fs.writeFileSync(path.join(root,"Vault/BOM/Parts/Sample.md"),note);
 for(const name of ["sample.txt","same.txt"])fs.writeFileSync(path.join(root,"Documents",name),"synthetic");
 await startPilot(root,owner);const {p}=openPilotConfig(root);
 let n=0;
 const select=async(kind,parameters)=>{
  const s=await startPilot(root),snap=await inspectIntakeSnapshot(fs.readFileSync(s.jsonFile,"utf8"),uid);
  const draft=createIntakeActionRequest(snap,kind,parameters),f=path.join(root,"Intake/Returns","action-"+(++n)+".json");fs.writeFileSync(f,json(draft));
  return {path:f,snapshot:s.jsonFile,draft,apply:()=>runIntakeAction(root,s.jsonFile,f)};
 };
 const params={sourceRoot:"Documents",files:["sample.txt","same.txt"],approvedRoots:["BOM/Parts"],partNumbers:["SAMPLE"],uids:[]};
 return {root,p,select,params,note,marker};
}
test("guided drafts use existing queue for contextual preparation, manual result and individual review",async t=>{
 const f=await fixture(t),a=await f.select("enqueue",f.params);
 const b=await a.apply(),batchId=b.result.batchId;assert.equal(b.result.state,"queued");await assert.rejects(a.apply(),/records changed/);
 const next=await f.select("prepare-next",{batchId}),prepared=await next.apply();
 assert.equal(prepared.result.contextNotes,1);assert.equal(prepared.result.exactDuplicateGroups.length,1);
 const ai=prepared.result.folder,context=JSON.parse(fs.readFileSync(path.join(ai,"vault-context.json")));assert.match(context.notes[0].content,/Current manual value/);
 const result=JSON.parse(fs.readFileSync(path.join(ai,"result-template.json")));result.fileReviews.push({id:"F-review",fileId:"F1",disposition:"retain",canonicalFileId:null,reason:"synthetic"});
 fs.writeFileSync(path.join(f.root,"Intake/Returns/result.json"),json(result));
 const ret=await f.select("submit-result",{batchId,returnFile:"Intake/Returns/result.json"});assert.equal((await ret.apply()).result.state,"awaiting-review");
 const resultSha256=createHash("sha256").update(fs.readFileSync(path.join(f.p.queue,batchId,"result.json"))).digest("hex");
 fs.writeFileSync(path.join(f.root,"Intake/Returns/decision.json"),json({batchId,resultSha256,decisions:[{id:"F-review",action:"hold",comment:"Engineer will inspect"}]}));
 const decision=await f.select("record-review",{batchId,returnFile:"Intake/Returns/decision.json"});assert.equal((await decision.apply()).result.state,"review-recorded");
 assert.equal(inbox(f.p.queue,owner)[0].state,"review-recorded");
 assert.equal(fs.readFileSync(path.join(f.root,"Vault/.vault.yaml"),"utf8"),f.marker);
 assert.equal(fs.readFileSync(path.join(f.root,"Vault/BOM/Parts/Sample.md"),"utf8"),f.note);
 assert.equal(fs.readFileSync(path.join(f.root,"Documents/sample.txt"),"utf8"),"synthetic");
});
test("actions refuse tampered binding, unauthorized flags, path traversal and changed scoped context",async t=>{
 const f=await fixture(t),a=await f.select("enqueue",f.params);
 fs.writeFileSync(a.path,json({...a.draft,authorizesVaultWrite:true}));await assert.rejects(a.apply(),/unauthorized flags/);
 fs.writeFileSync(a.path,json({...a.draft,parameters:{...f.params,files:["../sample.txt"]}}));await assert.rejects(a.apply(),/explicit source files/);
 fs.writeFileSync(a.path,json(a.draft));const {result:{batchId}}=await a.apply();
 const prep=await f.select("prepare-next",{batchId}),prepared=await prep.apply();
 fs.writeFileSync(path.join(f.root,"Intake/Returns/result.json"),fs.readFileSync(path.join(prepared.result.folder,"result-template.json")));
 const ret=await f.select("submit-result",{batchId,returnFile:"Intake/Returns/result.json"});
 fs.appendFileSync(path.join(f.root,"Vault/BOM/Parts/Sample.md"),"Manual update\n");
 assert.equal((await ret.apply()).result.state,"context-held");
 assert.equal(inbox(f.p.queue,owner)[0].state,"context-held");
});

test("manual launcher finds exact retained review, cancels safely and refreshes after explicit APPLY",async t=>{
 const f=await fixture(t),a=await f.select("enqueue",f.params);
 await startPilot(f.root);
 assert.equal(await findIntakeActionSnapshot(f.root,a.path),a.snapshot);
 const before=fs.readdirSync(f.p.reviews).length;
 const run=async confirmation=>{
  const answers=[f.root,path.basename(a.path),confirmation],reports=[];
  const result=await guidedIntakeAction({ask:async()=>answers.shift(),report:s=>reports.push(s)});
  assert.equal(answers.length,0);assert.match(reports[0],/requestSha256/);
  return result;
 };
 assert.equal((await run("CANCEL")).state,"cancelled");assert.equal(inbox(f.p.queue,owner).length,0);
 assert.equal(fs.readdirSync(f.p.reviews).length,before);
 const done=await run("APPLY");assert.equal(done.state,"completed");assert.equal(inbox(f.p.queue,owner).length,1);
 const refreshed=await inspectIntakeSnapshot(fs.readFileSync(done.refresh.jsonFile,"utf8"),uid);
 assert.equal(refreshed.queue[0].state,"queued");
 assert.equal(fs.readFileSync(path.join(f.root,"Vault/BOM/Parts/Sample.md"),"utf8"),f.note);
});
test("manual launcher rejects a request edited during confirmation",async t=>{
 const f=await fixture(t),a=await f.select("enqueue",f.params);
 const answers=[f.root,path.basename(a.path)];
 await assert.rejects(guidedIntakeAction({ask:async()=>{
  if(answers.length)return answers.shift();
  fs.writeFileSync(a.path,json({...a.draft,parameters:{...f.params,files:["sample.txt"]}}));
  return "APPLY";
 },report:()=>{}}),/changed after confirmation preview/);
 assert.equal(inbox(f.p.queue,owner).length,0);
});
test("manual launcher holds returned AI bytes altered after preview",async t=>{
 const f=await fixture(t),a=await f.select("enqueue",f.params);
 const {result:{batchId}}=await a.apply();
 const prepared=await (await f.select("prepare-next",{batchId})).apply();
 const returned=path.join(f.root,"Intake/Returns/result.json");
 fs.copyFileSync(path.join(prepared.result.folder,"result-template.json"),returned);
 const ret=await f.select("submit-result",{batchId,returnFile:"Intake/Returns/result.json"});
 const answers=[f.root,path.basename(ret.path)];
 await assert.rejects(guidedIntakeAction({ask:async()=>{
  if(answers.length)return answers.shift();
  fs.appendFileSync(returned,"\n");return "APPLY";
 },report:()=>{}}),/changed after confirmation preview/);
 assert.equal(inbox(f.p.queue,owner)[0].state,"awaiting-ai");
});
