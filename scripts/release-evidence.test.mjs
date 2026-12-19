import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {buildPreMergeEvidence,readPreMergeEvidence} from "./release-evidence.mjs";
const base="a".repeat(40),head="b".repeat(40),at="2026-12-19T12:00:00.000Z";
function fixture(provider="github"){
 const expected={provider,host:provider+".example.test",projectId:123,observerId:7,requestId:11,baseline:base,sourceHead:head};
 const identity={schema:1,provider,host:expected.host,projectId:123,userId:7,baseline:base,authorizesWrite:false,authorizesMerge:false};
 const o={schema:1,provider,host:expected.host,projectId:123,status:"observations-match",baseline:base,sourceHead:head,sourceBranch:"eco/synthetic",authorId:8,authorizesWrite:false,authorizesMerge:false};
 const observation=provider==="github"?{...o,number:11,reviews:[{id:12,userId:9,commit:head},{id:10,userId:10,commit:head}],checks:[{name:"Synthetic validation",id:13,appId:14}]}:{...o,iid:11,pipelineId:13,approvalBoundToExactSha:false,rules:[{id:15,required:2,approvers:[10,9]}]};
 return {expected,identity,observation};
}
const make=f=>buildPreMergeEvidence(f.expected,f.identity,f.observation,at);
const read=(f,r)=>readPreMergeEvidence(r.text,r.sha256,f.expected);
test("both providers produce deterministic records with distinct identities and no authority",()=>{
 for(const provider of ["github","gitlab"]){
  const f=fixture(provider),r=make(f),body=read(f,r);
  assert.equal(body.binding.provider,provider);assert.equal(body.reviewCommitIdsObserved,provider==="github");assert.equal(body.exactApprovedShaAttested,false);
  for(const k of ["authorizesWrite","authorizesMerge","authorizesRelease"])assert.equal(body[k],false);
  assert.deepEqual(r,make(f));
  if(provider==="github")f.observation.reviews.reverse();else f.observation.rules[0].approvers.reverse();
  assert.deepEqual(r,make(f));
 }
});
test("independent expected identity, host, project, request and source head must match",()=>{
 const f=fixture();
 for(const patch of [{provider:"gitlab"},{host:"other.example.test"},{projectId:124},{requestId:12},{sourceHead:"c".repeat(40)},{baseline:"d".repeat(40)},{observerId:10}])assert.throws(()=>make({...f,expected:{...f.expected,...patch}}));
 assert.throws(()=>make({...f,identity:{...f.identity,authorizesMerge:true}}));
 assert.throws(()=>make({...f,observation:{...f.observation,authorizesMerge:true}}));
 assert.throws(()=>make({...f,observation:{...f.observation,authorizesRelease:"false"}}));
});
test("invalid and duplicate provider observations are refused",()=>{
 for(const patch of [{reviews:[]},{reviews:[{id:12,userId:8,commit:head}]},{reviews:[{id:12,userId:9,commit:base}]},{reviews:[{id:12,userId:9,commit:head},{id:14,userId:9,commit:head}]},{checks:[]}]){const f=fixture();assert.throws(()=>make({...f,observation:{...f.observation,...patch}}));}
 const g=fixture("gitlab");
 for(const patch of [{approvalBoundToExactSha:true},{rules:[{id:15,required:2,approvers:[9]}]},{rules:[{id:15,required:2,approvers:[9,9]}]},{pipelineId:0}])assert.throws(()=>make({...g,observation:{...g.observation,...patch}}));
});
test("tampering, duplicate keys, noncanonical bytes and cross-provider reads fail",()=>{
 const f=fixture(),r=make(f);
 assert.throws(()=>readPreMergeEvidence(r.text.replace("Synthetic validation","Altered validation"),r.sha256,f.expected));
 assert.throws(()=>readPreMergeEvidence(r.text.replace('"schema": 1','"schema": 1, "schema": 1'),r.sha256,f.expected));
 assert.throws(()=>readPreMergeEvidence(r.text+"\n",r.sha256,f.expected));
 assert.throws(()=>readPreMergeEvidence(r.text,r.sha256,fixture("gitlab").expected));
 assert.throws(()=>readPreMergeEvidence(r.text,"0".repeat(64),f.expected));
 const modified=JSON.parse(r.text);modified.body.authorizesRelease=true;
 modified.sha256=createHash("sha256").update("MDSE private pre-merge evidence v1\0").update(JSON.stringify(modified.body,null,2)+"\n").digest("hex");
 assert.throws(()=>readPreMergeEvidence(JSON.stringify(modified,null,2)+"\n",modified.sha256,f.expected));
});
test("only normalized allowlisted data retained; invalid dates and branches refused",()=>{
 const f=fixture();f.observation.unused="not-retained";f.identity.unused="not-retained";
 assert(!make(f).text.includes("not-retained"));
 assert.throws(()=>buildPreMergeEvidence(f.expected,f.identity,f.observation,"2026-02-30T12:00:00.000Z"));
 f.observation.sourceBranch="main";assert.throws(()=>make(f));
});
