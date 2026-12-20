import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {execFileSync} from "node:child_process";
import {compareBranchFootprints,inspectCompetingEcoRequests} from "./release-eco-concurrency.mjs";
const a="20261219120000001engineera----",b="20261219120000002engineera----",c="20261219120000003engineera----";
const item=(uid,revision)=>({uid,partNumber:"SYNTHETIC-PART",revision});
test("same exact revisions and master overlap are distinguished from other revisions",()=>{
 const own={items:[item(a,"A")]},other={requestId:2,items:[item(b,"B"),item(c,"A"),item(b,""),item(a,"B")]};
 const r=compareBranchFootprints(own,[other]);
 assert.equal(r.overlaps.length,3);
 assert(r.overlaps.some(x=>x.reasons.includes("same-part-revision")));
 assert(r.overlaps.some(x=>x.reasons.includes("master-revision-overlap")));
 assert(r.overlaps.some(x=>x.reasons.includes("same-uid")));
});
function fixture(t){
 const repo=fs.mkdtempSync(path.join(os.tmpdir(),"mdse-eco-conflicts-"));t.after(()=>fs.rmSync(repo,{recursive:true,force:true}));
 const git=(...args)=>execFileSync("git",["-C",repo,...args],{encoding:"utf8",stdio:["ignore","pipe","pipe"]}).trim();
 const write=(p,s)=>fs.writeFileSync(path.join(repo,p),s);
 const note=(uid,id,revision,body)=>["---","type: Object","subtype: part","uid: "+uid,"id: OBJ-"+id,"status: Draft","tags: []","partNumber: SYNTHETIC-PART","revision: "+revision,"---","# Synthetic",body,""].join("\n");
 git("init","-b","main");git("config","user.name","Synthetic");git("config","user.email","synthetic@example.test");git("config","commit.gpgsign","false");git("config","core.autocrlf","false");
 write("A.md",note(a,"00001","A","base"));write("B.md",note(b,"00002","B","base"));git("add",".");git("commit","-m","base");const old=git("rev-parse","HEAD");
 git("checkout","-b","eco/one");write("A.md",note(a,"00001","A","one"));git("add",".");git("commit","-m","one");const one=git("rev-parse","HEAD");
 git("checkout","main");git("checkout","-b","eco/two");write("A.md",note(a,"00001","A","two"));git("add",".");git("commit","-m","two");const two=git("rev-parse","HEAD");
 git("checkout","main");git("checkout","-b","eco/three");write("B.md",note(b,"00002","B","three"));git("add",".");git("commit","-m","three");const three=git("rev-parse","HEAD");
 git("checkout","main");write("later.md","later");git("add",".");git("commit","-m","advance");const baseline=git("rev-parse","HEAD");
 return {repo,old,one,two,three,baseline};
}
function mock(f,provider){
 const g=provider==="github",host=provider+".example.test",projectId=123,prefix=g?"repos/engineering/vault":"projects/123",url="https://"+host+"/engineering/vault";
 const config=g?{schema:1,provider,host,repository:"engineering/vault",repositoryId:projectId}:{schema:1,provider,host,projectId};
 const authors=[{userId:7,code:"engineera----",active:true,previousCodes:[]}];
 const records=g?{[prefix]:{id:123,full_name:"engineering/vault",html_url:url,private:true,visibility:"private",archived:false,disabled:false,default_branch:"main",permissions:{push:true}},user:{id:7,type:"User",login:"synthetic"},[prefix+"/branches/main"]:{name:"main",protected:true,commit:{sha:f.baseline}},[prefix+"/contents/.mdse-github-identities.json?ref="+f.baseline]:JSON.stringify({schema:1,instance:host,repositoryId:123,authors})}:{[prefix]:{id:123,web_url:url,path_with_namespace:"engineering/vault",visibility:"private",archived:false,default_branch:"main",permissions:{project_access:{access_level:30}}},user:{id:7,state:"active",bot:false,username:"synthetic"},[prefix+"/repository/branches/main"]:{name:"main",protected:true,commit:{id:f.baseline}},[prefix+"/repository/files/.mdse-gitlab-identities.json/raw?ref="+f.baseline]:JSON.stringify({schema:1,instance:host,projectId:123,authors})};
 const rows=[f.one,f.two,f.three].map((sha,i)=>g?{number:i+1,state:"open",head:{repo:{id:123},ref:"eco/"+(i+1),sha},base:{repo:{id:123},ref:"main"}}:{iid:i+1,state:"opened",source_project_id:123,target_project_id:123,source_branch:"eco/"+(i+1),target_branch:"main",sha});
 const endpoint=prefix+(g?"/pulls?state=open&base=main":"/merge_requests?scope=all&state=opened&target_branch=main")+"&per_page=25&page=1";
 const api=async k=>{if(k===endpoint)return structuredClone(rows);if(k in records)return structuredClone(records[k]);throw Error("Unexpected synthetic request");};
 return {rows,endpoint,api,args:{config,api,repo:f.repo,expected:{provider,host,projectId,observerId:7,requestId:1,baseline:f.baseline,sourceHead:f.one}}};
}
test("both providers compare pinned branches against actual merge base, not latest main",async t=>{
 const f=fixture(t);
 for(const provider of ["github","gitlab"]){
  const q=mock(f,provider),r=await inspectCompetingEcoRequests(q.args);
  assert.equal(r.branches.length,3);assert(r.branches.every(x=>x.base===f.old&&!x.baselineCurrent));
  assert.equal(r.overlaps.length,1);assert.equal(r.overlaps[0].requestId,2);
  assert(r.overlaps[0].reasons.includes("same-part-revision"));assert.equal(r.complete,false);assert.equal(r.authorizesRelease,false);
 }
});
test("changed inventory, missing selected request and foreign project hold",async t=>{
 const f=fixture(t);
 for(const provider of ["github","gitlab"]){
  const q=mock(f,provider);
  let count=0;const api=async k=>{const r=await q.api(k);if(k===q.endpoint&&++count===2)r.pop();return r;};
  await assert.rejects(inspectCompetingEcoRequests({...q.args,api}),/changed/);
  await assert.rejects(inspectCompetingEcoRequests({...q.args,expected:{...q.args.expected,requestId:9}}),/missing/);
  if(provider==="github")q.rows[1].head.repo.id=999;else q.rows[1].source_project_id=999;
  await assert.rejects(inspectCompetingEcoRequests(q.args),/cross-project/);
 }
});

test("competing ECO number allocation is reported even without common part identities",()=>{
 const own={items:[],ecos:[{uid:a,number:"ECO-261219"}]},other={requestId:2,items:[],ecos:[{uid:b,number:"ECO-261219"}]};
 const r=compareBranchFootprints(own,[other]);
 assert.equal(r.overlaps.length,0);assert.equal(r.ecoCollisions.length,1);assert.deepEqual(r.ecoCollisions[0].reasons,["same-eco-number"]);
});
test("repeated full pages or an inaccessible next page never report an empty conflict set",async t=>{
 const f=fixture(t),q=mock(f,"github");
 const page=Array.from({length:25},(_,i)=>({...q.rows[0],number:i+1}));
 const api=async k=>k.includes("/pulls?")?structuredClone(page):q.api(k);
 await assert.rejects(inspectCompetingEcoRequests({...q.args,api}),/Duplicate or shifting/);
 const incomplete=async k=>k===q.endpoint?structuredClone(page):q.api(k);
 await assert.rejects(inspectCompetingEcoRequests({...q.args,api:incomplete}),/Unexpected synthetic request/);
});
