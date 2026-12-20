import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {execFileSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {buildPreMergeEvidence} from "./release-evidence.mjs";
import {openReleaseArchive} from "./release-archive.mjs";
import {prepareReleaseDisposition,readReleaseDisposition} from "./release-disposition.mjs";
import {prepareErpHandoffReview,verifyErpHandoffReview} from "./release-erp-review.mjs";
import {inspectEcoReleaseScope} from "./release-eco-scope.mjs";
import {inspectEcoAccountability} from "./release-eco-accountability.mjs";
import {inspectReleaseFlowContinuity} from "./release-flow-continuity.mjs";
import {prepareReleaseReadiness,verifyReleaseReadiness} from "./release-readiness.mjs";
import {reviewArchivedRelease} from "./release-review-host.mjs";
import {parseReleaseSummaryView} from "../tools/workbench/src/collaboration_panel.ts";
import {capturePreMergeConcurrency} from "./release-concurrency-evidence.mjs";
import * as F from "../tools/workbench/src/flows.ts";
import {buildIndex} from "../tools/workbench/src/index.ts";
import {reconcileMergeCommit,observePostMerge,readPostMergeEvidence} from "./release-post-merge.mjs";

function repoFixture(t,{alterTree=false,advance=false,changeBase=false,eco=false,part=false,identityConflict=false,accountability=false,savedFlow=false,privateReceipt=false}={}){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),"mdse-post-merge-"));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const git=(...args)=>execFileSync("git",["-C",root,...args],{encoding:"utf8",stdio:["ignore","pipe","pipe"]}).trim();
 const write=(p,s)=>fs.writeFileSync(path.join(root,p),s);
 git("init","-b","main");git("config","user.name","Synthetic");git("config","user.email","synthetic@example.test");git("config","commit.gpgsign","false");git("config","core.autocrlf","false");
 const partNote=(rev,body)=>["---","type: Object","subtype: part","id: PRT-99001","uid: 20261219120000001engineera----","status: Draft","tags: []","partNumber: SYNTHETIC-PART","revision: "+rev,"---","# Synthetic part",body,""].join("\n");
 if(accountability)for(const p of ["github","gitlab"])write(".mdse-"+p+"-identities.json",JSON.stringify({schema:1,instance:p+".example.test",[p==="github"?"repositoryId":"projectId"]:123,authors:[{userId:7,code:"engineera----",active:true,previousCodes:[]}]}));
 write("model.md",part?partNote("A","base"):"base\n");git("add",".");git("commit","-m","base");const base=git("rev-parse","HEAD");
 git("checkout","-b","eco/synthetic");write("model.md",part?partNote(identityConflict?"B":"A","reviewed"):"reviewed\n");
 if(eco){fs.mkdirSync(path.join(root,"ECO"));write("ECO/ECO-261219.md",["---","type: Info","subtype: change","id: ECO-99001","uid: 20261219120000000engineera----","status: Draft","tags: []","ecoNumber: ECO-261219","branch: eco/synthetic",...(part?['drives: ["[[model]]"]']:[]),...(accountability?["owner: engineera----"]:[]),"---","# Synthetic ECO",...(accountability?["## Items","","| Item | Action | From | To | Responsible |","|---|---|---|---|---|","| [[model|Synthetic]] | Alter (CL2) | A | A | engineera---- |"]:[]),""].join("\n"));}
 if(savedFlow){
  const def=F.flowDef("CHG"),r=F.startFlow(def,buildIndex(new Map([["model.md",partNote("A","reviewed")]])),"model.md","engineera----",new Date(2026,11,19,12,0),[]);
  const section=F.flowSections(def).filter(F.submittable)[0];
  for(const b of section.blocks)for(const f of b.fields??[])if(f.req&&f.kind!=="read"&&!r.vals[f.id])r.vals[f.id]=f.opts?.find(Boolean)??"Synthetic";
  const saved=F.submitSection(def,r,section.key,"engineera----",new Date(2026,11,19,12,1));assert(saved.rec);
  fs.mkdirSync(path.join(root,F.FLOWS_DIR),{recursive:true});write(F.flowPath(r.flowId),F.renderFlowNote(def,saved.rec));
 }
 if(privateReceipt){fs.mkdirSync(path.join(root,"_ops/ImportReceipts"),{recursive:true});write("_ops/ImportReceipts/synthetic.md","Private record");}
 git("add",".");git("commit","-m","source");const source=git("rev-parse","HEAD");
 git("checkout","main");
 if(changeBase){write("other.md","new base\n");git("add",".");git("commit","-m","different base");}
 git("merge","--no-ff","--no-commit",source);
 if(alterTree){write("model.md","unreviewed\n");git("add",".");}
 git("commit","-m","merge");const merge=git("rev-parse","HEAD");
 if(advance){write("later.md","later\n");git("add",".");git("commit","-m","later");}
 const tip=git("rev-parse","HEAD");
 return {root,git,base,source,merge,tip};
}
function providerFixture(f,provider="github"){
 const g=provider==="github",host=provider+".example.test",projectId=123,requestId=11,observerId=7;
 const config=g?{schema:1,provider,host,repository:"engineering/vault",repositoryId:projectId}:{schema:1,provider,host,projectId};
 const expected={provider,host,projectId,observerId,requestId,baseline:f.base,sourceHead:f.source};
 const identity={schema:1,provider,host,projectId,userId:observerId,baseline:f.base,authorizesWrite:false,authorizesMerge:false};
 const common={schema:1,provider,host,projectId,status:"observations-match",baseline:f.base,sourceHead:f.source,sourceBranch:"eco/synthetic",authorId:8,authorizesWrite:false,authorizesMerge:false};
 const approval=g?{...common,number:requestId,reviews:[{id:12,userId:9,commit:f.source}],checks:[{name:"Synthetic",id:13,appId:14}]}:{...common,iid:requestId,pipelineId:13,approvalBoundToExactSha:false,rules:[{id:14,required:1,approvers:[9]}]};
 const pre=buildPreMergeEvidence(expected,identity,approval,"2026-12-19T12:00:00.000Z");
 const p=g?"repos/engineering/vault":"projects/123",url="https://"+host+"/engineering/vault",authors=[{userId:7,code:"engineera----",previousCodes:[],active:true}];
 const endpoint=p+(g?"/pulls/":"/merge_requests/")+requestId;
 const merged=g?{number:11,state:"closed",merged:true,head:{repo:{id:123},ref:"eco/synthetic",sha:f.source},base:{repo:{id:123},ref:"main"},user:{id:8,type:"User"},merged_by:{id:9,type:"User"},merge_commit_sha:f.merge,merged_at:"2026-12-19T12:01:00Z"}:{iid:11,state:"merged",source_project_id:123,target_project_id:123,target_branch:"main",source_branch:"eco/synthetic",sha:f.source,diff_refs:{head_sha:f.source,base_sha:f.base},author:{id:8},squash:false,squash_commit_sha:null,merge_user:{id:9,state:"active",bot:false},merge_commit_sha:f.merge,merged_at:"2026-12-19T12:01:00.000Z"};
 const entries=g?{[p]:{id:123,full_name:"engineering/vault",html_url:url,private:true,visibility:"private",archived:false,disabled:false,default_branch:"main",permissions:{push:true}},user:{id:7,type:"User",login:"synthetic"},[p+"/branches/main"]:{name:"main",protected:true,commit:{sha:f.tip}},[p+"/contents/.mdse-github-identities.json?ref="+f.tip]:JSON.stringify({schema:1,instance:host,repositoryId:123,authors})}:{[p]:{id:123,web_url:url,path_with_namespace:"engineering/vault",visibility:"private",archived:false,default_branch:"main",permissions:{project_access:{access_level:30}}},user:{id:7,state:"active",bot:false,username:"synthetic"},[p+"/repository/branches/main"]:{name:"main",protected:true,commit:{id:f.tip}},[p+"/repository/files/.mdse-gitlab-identities.json/raw?ref="+f.tip]:JSON.stringify({schema:1,instance:host,projectId:123,authors})};
 const api=async key=>{if(key===endpoint)return structuredClone(merged);if(!(key in entries))throw Error("Unavailable synthetic endpoint");return structuredClone(entries[key]);};
 const args={config,api,expected,preText:pre.text,preDigest:pre.sha256,repo:f.root,strategy:"merge-commit",clock:()=>"2026-12-19T12:02:00.000Z"};
 return {args,merged,entries,endpoint,api};
}
test("exact merge tree and parents verified; later protected commits allowed without reading worktree",t=>{
 const f=repoFixture(t,{advance:true});fs.writeFileSync(path.join(f.root,"model.md"),"uncommitted");
 const p=reconcileMergeCommit(f.root,f.base,f.source,f.merge,f.tip);
 assert.equal(p.reviewedTree,p.mergedTree);assert.equal(p.firstParent,f.base);assert.equal(p.secondParent,f.source);
 assert.equal(fs.readFileSync(path.join(f.root,"model.md"),"utf8"),"uncommitted");
});
test("altered merged tree and changed base are rejected",t=>{
 const a=repoFixture(t,{alterTree:true}),b=repoFixture(t,{changeBase:true});
 assert.throws(()=>reconcileMergeCommit(a.root,a.base,a.source,a.merge,a.tip),/Merged tree/);
 assert.throws(()=>reconcileMergeCommit(b.root,b.base,b.source,b.merge,b.tip),/Merge parents/);
 assert.throws(()=>reconcileMergeCommit(a.root,a.base,a.source,a.merge,a.source));
});
test("both provider adapters reconcile matching merged request without authorizing release",async t=>{
 const f=repoFixture(t,{advance:true});
 for(const provider of ["github","gitlab"]){
  const {args}=providerFixture(f,provider),r=await observePostMerge(args),{body,sha256}=JSON.parse(r.text);
  assert.equal(sha256,r.sha256);assert.equal(body.preMergeSha256,args.preDigest);assert.equal(body.binding.provider,provider);
  assert.equal(body.mergeCommit,f.merge);assert.equal(body.protectedTip,f.tip);assert.equal(body.authorizesRelease,false);assert.equal(body.authorizesMerge,false);assert.equal(body.exactApprovedShaAttested,false);
  assert.deepEqual(r,await observePostMerge(args));
 }
});
test("unmerged, stale source, wrong project, unsupported strategies and invalid time hold",async t=>{
 const f=repoFixture(t);
 for(const provider of ["github","gitlab"]){
  const g=provider==="github",q=providerFixture(f,provider);
  await assert.rejects(observePostMerge({...q.args,strategy:"squash"}),/strategy/);
  await assert.rejects(observePostMerge({...q.args,clock:()=>"2026-12-19T11:00:00.000Z"}),/timestamps/);
  const old=q.merged.state;q.merged.state="open";await assert.rejects(observePostMerge(q.args));q.merged.state=old;
  if(g)q.merged.head.repo.id=124;else q.merged.source_project_id=124;
  await assert.rejects(observePostMerge(q.args));
  if(g){q.merged.head.repo.id=123;q.merged.head.sha=f.base;}else{q.merged.source_project_id=123;q.merged.sha=f.base;}
  await assert.rejects(observePostMerge(q.args));
 }
});
test("changed provider observations and tampered pre-merge evidence hold",async t=>{
 const f=repoFixture(t),q=providerFixture(f);
 await assert.rejects(observePostMerge({...q.args,preText:q.args.preText+"\n"}));
 let n=0;
 const api=async key=>{const r=await q.api(key);if(key===q.endpoint&&++n===2)r.merged_by.id=10;return r;};
 await assert.rejects(observePostMerge({...q.args,api}),/changed during observation/);
});
test("protected tip must include the merge, and untrusted Git replacement refs hold",t=>{
 const f=repoFixture(t);assert.throws(()=>reconcileMergeCommit(f.root,f.base,f.source,f.merge,f.source),/protected first-parent/);
 f.git("replace",f.source,f.base);
 assert.throws(()=>reconcileMergeCommit(f.root,f.base,f.source,f.merge,f.tip),/Replacement refs/);
});

test("retained post-merge record verifies both evidence references; changed bytes and bindings hold",async t=>{
 const f=repoFixture(t),q=providerFixture(f),r=await observePostMerge(q.args);
 const read=(text,digest=r.sha256,expected=q.args.expected,preText=q.args.preText,preDigest=q.args.preDigest)=>readPostMergeEvidence(text,digest,expected,preText,preDigest);
 assert.equal(read(r.text).mergeCommit,f.merge);
 assert.throws(()=>read(r.text+"\n"));
 assert.throws(()=>read(r.text.replace('"schema": 1','"schema": 1, "schema": 1')));
 assert.throws(()=>read(r.text.replace('"authorizesRelease": false','"authorizesRelease": true')));
 assert.throws(()=>read(r.text,"0".repeat(64)));
 assert.throws(()=>read(r.text,r.sha256,{...q.args.expected,requestId:12}));
 assert.throws(()=>read(r.text,r.sha256,q.args.expected,q.args.preText+"\n"));
});

test("private archive retains and verifies complete evidence pairs for both providers",{skip:!["linux","darwin"].includes(process.platform)},async t=>{
 const f=repoFixture(t);
 const raw=fs.mkdtempSync(path.join(os.tmpdir(),"mdse-evidence-pair-"));t.after(()=>fs.rmSync(raw,{recursive:true,force:true}));
 const root=fs.realpathSync(raw),archive=openReleaseArchive({root,repository:fs.realpathSync(f.root)});
 for(const provider of ["github","gitlab"]){
  const {args}=providerFixture(f,provider),post=await observePostMerge(args);
  const preRef={kind:"pre",sha256:args.preDigest,expected:args.expected},postRef={kind:"post",sha256:post.sha256,expected:args.expected,preDigest:args.preDigest};
  assert.throws(()=>archive.retain(postRef,post.text));
  assert.equal(archive.retain(preRef,args.preText).state,"retained");
  assert.equal(archive.retain(postRef,post.text).state,"retained");
  assert.equal(archive.read(postRef).body.mergeCommit,f.merge);
  assert.equal(archive.retain(postRef,post.text).state,"already-retained");
  assert.throws(()=>archive.read({...postRef,expected:{...args.expected,requestId:12}}));
 }
 assert.equal(fs.readdirSync(root).length,4);
});

function dispositionFixture(f,q,r){
 const ecoPath="ECO/ECO-261219.md",zero="0".repeat(40);
 const scope={schema:1,ecoNumber:"ECO-261219",ecoUid:"20261219120000000engineera----",ecoPath,changes:[
  {path:"model.md",status:"M",oldMode:"100644",newMode:"100644",oldOid:f.git("rev-parse",f.base+":model.md"),newOid:f.git("rev-parse",f.source+":model.md")},
  {path:ecoPath,status:"A",oldMode:"000000",newMode:"100644",oldOid:zero,newOid:f.git("rev-parse",f.source+":"+ecoPath)}
 ]};
 return {...q.args,scope,policy:{id:"synthetic-policy",version:"1",sha256:"d".repeat(64)},postText:r.text,postDigest:r.sha256,preparedAt:"2026-12-19T12:03:00.000Z"};
}
test("candidate disposition binds both providers to exact reviewed ECO delta and remains held",async t=>{
 const f=repoFixture(t,{eco:true,advance:true});
 for(const provider of ["github","gitlab"]){
  const q=providerFixture(f,provider),r=await observePostMerge(q.args),input=dispositionFixture(f,q,r);
  const out=prepareReleaseDisposition(input),body=readReleaseDisposition(out.text,out.sha256,input);
  assert.equal(body.binding.provider,provider);assert.equal(body.releasedCommit,f.merge);assert.equal(body.ecoNumber,"ECO-261219");assert.equal(body.changeCount,2);
  assert.equal(body.disposition,"held-for-authority");assert.equal(body.erpHandoff,"not-assessed");
  for(const k of ["authorizesWrite","authorizesMerge","authorizesRelease","authorizesEcoClosure","authorizesErpHandoff"])assert.equal(body[k],false);
  assert.deepEqual(prepareReleaseDisposition({...input,scope:{...input.scope,changes:[...input.scope.changes].reverse()}}),out);
  assert.throws(()=>readReleaseDisposition(out.text.replace('"authorizesEcoClosure": false','"authorizesEcoClosure": true'),out.sha256,input));
  assert.throws(()=>readReleaseDisposition(out.text+"\n",out.sha256,input));
  assert.throws(()=>readReleaseDisposition(out.text,out.sha256,{...input,policy:{...input.policy,version:"2"}}));
 }
});
test("candidate disposition holds omitted, wrong, extra or aliased scope and ECO identity mismatches",async t=>{
 const f=repoFixture(t,{eco:true}),q=providerFixture(f),r=await observePostMerge(q.args),input=dispositionFixture(f,q,r),s=input.scope;
 const change=s.changes[0];
 for(const changes of [[s.changes[1]],[{...change,newOid:"e".repeat(40)},s.changes[1]],[...s.changes,{...change,path:"extra.md"}],[...s.changes,{...change,path:"MODEL.md"}],[...s.changes,{...change,path:"../escape"}]])assert.throws(()=>prepareReleaseDisposition({...input,scope:{...s,changes}}));
 assert.throws(()=>prepareReleaseDisposition({...input,scope:{...s,ecoUid:"20261219120000001engineera----"}}),/ECO identity/);
 assert.throws(()=>prepareReleaseDisposition({...input,postText:r.text+"\n"}));
 assert.throws(()=>prepareReleaseDisposition({...input,preparedAt:"2026-12-19T12:00:00.000Z"}));
});

test("archive prepares and retains complete held release chains for both providers", {skip:!["linux","darwin"].includes(process.platform)},async t=>{
 const f=repoFixture(t,{eco:true,advance:true});
 const raw=fs.mkdtempSync(path.join(os.tmpdir(),"mdse-release-chain-"));t.after(()=>fs.rmSync(raw,{recursive:true,force:true}));
 const root=fs.realpathSync(raw),archive=openReleaseArchive({root,repository:fs.realpathSync(f.root)});
 for(const provider of ["github","gitlab"]){
  const q=providerFixture(f,provider),post=await observePostMerge(q.args),input=dispositionFixture(f,q,post),direct=prepareReleaseDisposition(input);
  const base={expected:input.expected,preDigest:input.preDigest,postDigest:input.postDigest,scope:input.scope,policy:input.policy,preparedAt:input.preparedAt};
  const ref={kind:"disposition",sha256:direct.sha256,...base};
  const preRef={kind:"pre",sha256:input.preDigest,expected:input.expected};
  const postRef={kind:"post",sha256:input.postDigest,expected:input.expected,preDigest:input.preDigest};
  assert.throws(()=>archive.prepareDisposition(base));
  assert.throws(()=>archive.retain(ref,direct.text));
  archive.retain(preRef,input.preText);
  assert.throws(()=>archive.prepareDisposition(base));
  archive.retain(postRef,input.postText);
  assert.deepEqual(archive.prepareDisposition(base),direct);
  assert.equal(archive.inspect(ref).state,"absent");
  assert.equal(archive.retain(ref,direct.text).state,"retained");
  const body=archive.read(ref).body;
  assert.equal(body.disposition,"held-for-authority");
  assert.equal(body.authorizesRelease,false);assert.equal(body.authorizesEcoClosure,false);assert.equal(body.authorizesErpHandoff,false);
  assert.equal(body.postMergeSha256,input.postDigest);
  assert.equal(archive.retain(ref,direct.text).state,"already-retained");
  assert.throws(()=>archive.read({...ref,policy:{...ref.policy,version:"2"}}));
  assert.throws(()=>archive.prepareDisposition({...base,scope:{...base.scope,changes:base.scope.changes.slice(1)}}));
  // Missing or corrupted supporting records invalidate the entire chain.
  const prePath=path.join(root,"pre-"+input.preDigest+".json");
  fs.chmodSync(prePath,0o600);fs.writeFileSync(prePath,"invalid");fs.chmodSync(prePath,0o400);
  assert.throws(()=>archive.read(ref));
  assert.throws(()=>archive.recover(ref));
  assert(fs.existsSync(path.join(root,"disposition-"+direct.sha256+".json")));
 }
 assert.equal(fs.readdirSync(root).length,6);
});
test("interrupted disposition recovery requires the same retained evidence and independently reviewed scope",{skip:!["linux","darwin"].includes(process.platform)},async t=>{
 const f=repoFixture(t,{eco:true}),q=providerFixture(f),post=await observePostMerge(q.args),input=dispositionFixture(f,q,post);
 const raw=fs.mkdtempSync(path.join(os.tmpdir(),"mdse-release-recovery-"));t.after(()=>fs.rmSync(raw,{recursive:true,force:true}));
 const root=fs.realpathSync(raw),archive=openReleaseArchive({root,repository:fs.realpathSync(f.root)});
 archive.retain({kind:"pre",sha256:input.preDigest,expected:input.expected},input.preText);
 archive.retain({kind:"post",sha256:input.postDigest,expected:input.expected,preDigest:input.preDigest},input.postText);
 const base={expected:input.expected,preDigest:input.preDigest,postDigest:input.postDigest,scope:input.scope,policy:input.policy,preparedAt:input.preparedAt};
 const record=archive.prepareDisposition(base),ref={kind:"disposition",sha256:record.sha256,...base};
 const pending=path.join(root,".pending-disposition-"+record.sha256+".json");
 fs.writeFileSync(pending,record.text,{mode:0o600,flag:"wx"});
 assert.equal(archive.inspect(ref).state,"pending-valid");
 assert.throws(()=>archive.recover({...ref,policy:{...ref.policy,version:"2"}}));
 assert(fs.existsSync(pending));
 assert.equal(archive.recover(ref).state,"retained");
 assert.equal(archive.read(ref).text,record.text);
});

test("ERP inventory binds the released ECO and pinned revision, never authorizes a handoff",async t=>{
 const f=repoFixture(t,{eco:true,part:true,advance:true});
 for(const provider of ["github","gitlab"]){
  const q=providerFixture(f,provider),post=await observePostMerge(q.args),input=dispositionFixture(f,q,post),d=prepareReleaseDisposition(input);
  const r=prepareErpHandoffReview(input,d.text,d.sha256),body=verifyErpHandoffReview(r.text,r.sha256,input,d.text,d.sha256);
  assert.equal(body.rows.length,2);assert.equal(body.counts["eco-tracking-review"],1);assert.equal(body.counts["erp-part-review"],1);
  const row=body.rows.find(x=>x.path==="model.md");assert.equal(row.before.partNumber,"SYNTHETIC-PART");assert.equal(row.after.revision,"A");
  assert.equal(body.releasedCommit,f.merge);assert.equal(body.erpApplicability,"not-assessed");assert.equal(body.authorizesErpWrite,false);assert.equal(body.authorizesErpHandoff,false);
  assert.throws(()=>verifyErpHandoffReview(r.text+"\n",r.sha256,input,d.text,d.sha256));
  assert.throws(()=>verifyErpHandoffReview(r.text,r.sha256,input,d.text,"0".repeat(64)));
  assert.throws(()=>verifyErpHandoffReview(r.text.replace('"authorizesErpWrite": false','"authorizesErpWrite": true'),r.sha256,input,d.text,d.sha256));
 }
});
test("ERP inventory exposes unresolved note identities and in-place revision changes",async t=>{
 for(const [options,review] of [[{},"unresolved-identity"],[{part:true,identityConflict:true},"part-identity-conflict"]]){
  const f=repoFixture(t,{eco:true,...options}),q=providerFixture(f),post=await observePostMerge(q.args),input=dispositionFixture(f,q,post),d=prepareReleaseDisposition(input);
  const body=JSON.parse(prepareErpHandoffReview(input,d.text,d.sha256).text).body;
  assert.equal(body.rows.find(x=>x.path==="model.md").review,review);
  assert.equal(body.status,"held-for-authority-and-mapping");
 }
});

test("ECO scope review binds exact retained disposition and released Git objects",async t=>{
 const f=repoFixture(t,{eco:true,part:true,advance:true});
 for(const provider of ["github","gitlab"]){
  const q=providerFixture(f,provider),post=await observePostMerge(q.args),input=dispositionFixture(f,q,post),d=prepareReleaseDisposition(input);
  fs.writeFileSync(path.join(f.root,"model.md"),"Uncommitted nonmodel edit");
  const result=inspectEcoReleaseScope(input,d.text,d.sha256);
  assert.equal(result.dispositionSha256,d.sha256);assert.equal(result.head,f.merge);
  assert.equal(result.changed.length,1);assert.equal(result.changed[0].review,"driven");assert.equal(result.changed[0].after.revision,"A");
  assert.equal(result.authorizesEcoClosure,false);
  assert.throws(()=>inspectEcoReleaseScope(input,d.text+"\n",d.sha256));
 }
});

test("accountability review binds retained disposition and reads protected-base registry for both providers",async t=>{
 const f=repoFixture(t,{eco:true,part:true,accountability:true,advance:true});
 for(const provider of ["github","gitlab"]){
  const q=providerFixture(f,provider),post=await observePostMerge(q.args),input=dispositionFixture(f,q,post),d=prepareReleaseDisposition(input);
  fs.writeFileSync(path.join(f.root,".mdse-"+provider+"-identities.json"),"untrusted working tree");
  const r=inspectEcoAccountability(input,d.text,d.sha256);
  assert.equal(r.dispositionSha256,d.sha256);assert.equal(r.head,f.merge);
  assert.equal(r.registryBlob,f.git("rev-parse",f.base+":.mdse-"+provider+"-identities.json"));
  assert.equal(r.owner.userId,7);assert.equal(r.rows[0].responsible.userId,7);
  assert.deepEqual(r.findings,[]);assert.equal(r.authorizesEcoClosure,false);
 }
});

test("saved flow path is permitted in held disposition but private receipts remain excluded",async t=>{
 for(const privateReceipt of [false,true]){
  const f=repoFixture(t,{eco:true,part:true,savedFlow:true,privateReceipt}),q=providerFixture(f),post=await observePostMerge(q.args),input=dispositionFixture(f,q,post);
  const extras=f.git("ls-tree","-r","--name-only",f.source,"_ops").split("\n");
  for(const p of extras)input.scope.changes.push({path:p,status:"A",oldMode:"000000",newMode:"100644",oldOid:"0".repeat(40),newOid:f.git("rev-parse",f.source+":"+p)});
  if(privateReceipt){assert.throws(()=>prepareReleaseDisposition(input),/scope entry/);continue;}
  const d=prepareReleaseDisposition(input),r=inspectReleaseFlowContinuity(input,d.text,d.sha256);
  assert.equal(r.rows.length,1);assert.equal(r.rows[0].afterStatus,"open");assert(r.rows[0].issues.includes("AFFECTED_UNFINISHED_FLOW"));
  assert.equal(r.authorizesRelease,false);assert.equal(r.dispositionSha256,d.sha256);
 }
});

test("coordinated release review retains findings, missing evidence and false authority for both providers",async t=>{
 const f=repoFixture(t,{eco:true,part:true,accountability:true,advance:true});
 for(const provider of ["github","gitlab"]){
  const q=providerFixture(f,provider),post=await observePostMerge(q.args),input=dispositionFixture(f,q,post),d=prepareReleaseDisposition(input);
  const options={publicationPolicy:{schema:1,roots:["ECO","Parts"],extensions:[".md"]},assessedAt:"2026-12-19T12:04:00.000Z"};
  const r=await prepareReleaseReadiness(input,d.text,d.sha256,options),body=await verifyReleaseReadiness(r.text,r.sha256,input,d.text,d.sha256,options);
  assert.equal(body.releasedCommit,f.merge);assert.equal(body.dispositionSha256,d.sha256);
  const checks=new Map(body.checks.map(c=>[c.name,c]));
  assert.equal(checks.get("publication-integrity").state,"findings"); // root-level synthetic model is outside supplied roots
  assert.equal(checks.get("eco-accountability").state,"no-findings-in-scope");
  assert.equal(checks.get("pre-merge-concurrency").state,"not-assessed");
  assert.equal(checks.get("production-qualification").state,"not-assessed");
  assert.equal(body.status,"held-for-release-authority");assert.equal(body.authorizesRelease,false);assert.equal(body.authorizesErpWrite,false);
  await assert.rejects(verifyReleaseReadiness(r.text+"\n",r.sha256,input,d.text,d.sha256,options));
  await assert.rejects(prepareReleaseReadiness(input,d.text+"\n",d.sha256,options));
 }
});
test("unavailable protected-base registry does not suppress other independent release checks",async t=>{
 const f=repoFixture(t,{eco:true,part:true}),q=providerFixture(f),post=await observePostMerge(q.args),input=dispositionFixture(f,q,post),d=prepareReleaseDisposition(input);
 const options={publicationPolicy:{schema:1,roots:["ECO","Parts"],extensions:[".md"]},assessedAt:"2026-12-19T12:04:00.000Z"};
 const r=JSON.parse((await prepareReleaseReadiness(input,d.text,d.sha256,options)).text).body,checks=new Map(r.checks.map(c=>[c.name,c]));
 assert.equal(checks.get("eco-accountability").state,"unable-to-assess");assert.notEqual(checks.get("flow-continuity").state,"not-assessed");
 assert(r.details["erp-handoff"]);assert.equal(r.authorizesEcoClosure,false);
});

test("unified release review replays retained pre-merge concurrency and holds late evidence",async t=>{
 const f=repoFixture(t,{eco:true,part:true,accountability:true,advance:true});
 for(const provider of ["github","gitlab"]){
  const q=providerFixture(f,provider),g=provider==="github",prefix=g?"repos/engineering/vault":"projects/123",baseEndpoint=prefix+(g?"/branches/main":"/repository/branches/main"),registryEndpoint=prefix+(g?"/contents/.mdse-github-identities.json?ref=":"/repository/files/.mdse-gitlab-identities.json/raw?ref=");
  const listEndpoint=prefix+(g?"/pulls?state=open&base=main":"/merge_requests?scope=all&state=opened&target_branch=main")+"&per_page=25&page=1";
  const api=async k=>{
   if(k===baseEndpoint)return g?{name:"main",protected:true,commit:{sha:f.base}}:{name:"main",protected:true,commit:{id:f.base}};
   if(k===registryEndpoint+f.base)return q.entries[registryEndpoint+f.tip];
   if(k===listEndpoint)return [g?{number:11,state:"open",head:{repo:{id:123},ref:"eco/synthetic",sha:f.source},base:{repo:{id:123},ref:"main"}}:{iid:11,state:"opened",source_project_id:123,target_project_id:123,source_branch:"eco/synthetic",target_branch:"main",sha:f.source}];
   return q.api(k);
  };
  const captured=await capturePreMergeConcurrency({...q.args,api},{clock:()=>"2026-12-19T12:00:30.000Z"});
  const post=await observePostMerge(q.args),input=dispositionFixture(f,q,post),d=prepareReleaseDisposition(input);
  const options={publicationPolicy:{schema:1,roots:["ECO","Parts"],extensions:[".md"]},assessedAt:"2026-12-19T12:04:00.000Z",concurrency:captured};
  const r=await prepareReleaseReadiness(input,d.text,d.sha256,options),body=await verifyReleaseReadiness(r.text,r.sha256,input,d.text,d.sha256,options);
  const check=body.checks.find(x=>x.name==="pre-merge-concurrency");
  assert.equal(check.state,"no-findings-in-scope",JSON.stringify(body.details["pre-merge-concurrency"]));assert.equal(body.details["pre-merge-concurrency"].concurrencySha256,captured.sha256);
  assert.equal(body.checks.find(x=>x.name==="concurrency-coverage").state,"not-assessed");assert.equal(body.authorizesRelease,false);
  const late=await capturePreMergeConcurrency({...q.args,api},{clock:()=>"2026-12-19T12:01:30.000Z"});
  const bad=JSON.parse((await prepareReleaseReadiness(input,d.text,d.sha256,{...options,concurrency:late})).text).body;
  assert.equal(bad.checks.find(x=>x.name==="pre-merge-concurrency").state,"unable-to-assess");
 }
});

test("one private archive-backed review returns a held bounded summary for both providers",{skip:!["linux","darwin"].includes(process.platform)},async t=>{
 const f=repoFixture(t,{eco:true,part:true,accountability:true,advance:true});
 const root=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),"mdse-review-host-")));fs.chmodSync(root,0o700);t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const archive=openReleaseArchive({root,repository:f.root});
 for(const provider of ["github","gitlab"]){
  const q=providerFixture(f,provider),post=await observePostMerge(q.args),input=dispositionFixture(f,q,post),d=prepareReleaseDisposition(input);
  const {expected,preDigest,postDigest,scope,policy}=input;
  archive.retain({kind:"pre",sha256:preDigest,expected},input.preText);
  archive.retain({kind:"post",sha256:postDigest,expected,preDigest},input.postText);
  archive.retain({kind:"disposition",sha256:d.sha256,expected,preDigest,postDigest,scope,policy},d.text);
  const request={schema:1,expected,preDigest,postDigest,dispositionDigest:d.sha256,scope,policy,publicationPolicy:{schema:1,roots:["ECO","Parts"],extensions:[".md"]},assessedAt:"2026-12-19T12:04:00.000Z"};
  const r=await reviewArchivedRelease({repository:f.root,archiveRoot:root,request});
  const display=parseReleaseSummaryView(JSON.stringify(r.summary));
  assert.equal(display.provider,provider);assert.equal(display.ecoNumber,input.scope.ecoNumber);assert.equal(display.releasedCommit,f.merge);assert.equal(display.assessmentSha256,r.assessment.sha256);
  assert.equal(display.checks.length,r.summary.checks.length);assert.deepEqual(display.findings,r.summary.findings);
  assert.equal(r.summary.assessmentSha256,r.assessment.sha256);assert.equal(r.summary.retention.disposition,"retained-and-read");assert.equal(r.summary.retention.assessment,"computed-not-retained");
  assert.equal(r.summary.authorizesRelease,false);assert.equal(r.summary.findingsExhaustive,false);assert(r.summary.findings.some(x=>x.check==="publication-integrity"));
  await assert.rejects(reviewArchivedRelease({repository:f.root,archiveRoot:root,request:{...request,concurrencyDigest:"f".repeat(64)}}));
  await assert.rejects(reviewArchivedRelease({repository:f.root,archiveRoot:root,request:{...request,authorizesRelease:true}}));
  if(provider==="github"){
   const requestFile=path.join(root,"request.json");fs.writeFileSync(requestFile,JSON.stringify(request),{mode:0o600});
   const command=[fileURLToPath(new URL("./release-review-host.mjs",import.meta.url)),f.root,root,requestFile];
   // A valid held report has exit code 2, never the authorization-like 0.
   assert.throws(()=>execFileSync(process.execPath,command,{encoding:"utf8",stdio:["ignore","pipe","pipe"]}),e=>{
    assert.equal(e.status,2);const summary=JSON.parse(e.stdout);assert.deepEqual(summary,r.summary);return true;
   });
   fs.chmodSync(requestFile,0o644);
   assert.throws(()=>execFileSync(process.execPath,command,{encoding:"utf8",stdio:["ignore","pipe","pipe"]}),e=>e.status===1&&!e.stdout);
  }
 }
});
