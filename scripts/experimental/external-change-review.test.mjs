import test from "node:test";
import assert from "node:assert/strict";
import {classifyChanges,proposeReconciliation} from "./external-change-review.mjs";
import {recoveryHash as H} from "./recovery-ledger.mjs";
const A="Parts/A.md",B="Parts/B.md",P="_ops/Transactions/a.json",L="Local/notes.md";
const obs=(path,value)=>({path,state:value===null?"absent":"present",hash:value===null?null:H(value)});
const witness=(path,kind,before,after,id="source-001")=>({path,kind,id,before:before===null?null:H(before),after:after===null?null:H(after),evidenceHash:H("evidence")});
const make=(baseline,current,sources=[])=>({vaultId:"synthetic-vault",lineageHead:H("lineage"),baselineId:H("baseline"),complete:true,recovery:"clear",policy:{roots:["Parts"],extensions:[".md"],localOnlyRoots:["Local"]},baseline,current,sources});
test("unchanged content has no governed change",()=>{const r=classifyChanges(make([obs(A,"a")],[obs(A,"a")]));assert.equal(r.state,"no-governed-change");assert.deepEqual(r.rows,[]);});
test("direct edit, Git sync and import are candidates only",()=>{
 for(const kind of ["direct-edit","git-sync","approved-import","managed-operation"]){
  const r=classifyChanges(make([obs(A,"old")],[obs(A,"new")],[witness(A,kind,"old","new")]));
  assert.equal(r.state,"review");assert.equal(r.rows[0].origin,kind);assert.equal(r.rows[0].state,"review");
 }
});
test("unexplained change is not attributed to a stale source claim",()=>{const r=classifyChanges(make([obs(A,"old")],[obs(A,"new")],[witness(A,"git-sync","old","other")]));assert.equal(r.rows[0].origin,"unknown");assert.equal(r.state,"review");});
test("explicit creation and deletion are separate reviewed changes",()=>{
 const r=classifyChanges(make([obs(A,null),obs(B,"old")],[obs(A,"new"),obs(B,null)]));
 assert.deepEqual(r.rows.map(x=>x.kind),["create","delete"]);assert.equal(r.state,"review");
});
test("missing observation, read errors, or alias never mean absence",()=>{
 for(const current of [[],[{path:A,state:"held",hash:null}],[obs("parts/a.md","new")]])assert.equal(classifyChanges(make([obs(A,"old")],current)).state,"blocked");
 assert.equal(classifyChanges(make([], [obs(A,"new")])).state,"blocked");
});
test("protected control and out-of-scope paths cannot be reviewed through generic adoption",()=>{
 for(const path of [P,".mdse/config.json","Other/A.md","Parts/A.exe","99_system/A.md"]){
  assert.equal(classifyChanges(make([obs(path,"old")],[obs(path,"new")])).state,"blocked");
 }
});
test("local-only changes remain local, unresolved recovery overrides local scope",()=>{
 const i=make([obs(L,"old")],[obs(L,"new")]);assert.equal(classifyChanges(i).rows[0].state,"local-only");assert.equal(classifyChanges(i).state,"no-governed-change");
 i.recovery="pending";assert.equal(classifyChanges(i).state,"blocked");
});
test("ambiguous matching sources and unresolved transactions block",()=>{
 const i=make([obs(A,"old")],[obs(A,"new")],[witness(A,"git-sync","old","new"),witness(A,"direct-edit","old","new")]);assert.equal(classifyChanges(i).state,"blocked");
 i.sources=[];i.recovery="pending";assert.equal(classifyChanges(i).state,"blocked");
});
test("unsafe path, duplicates, incomplete snapshot and overlapping scopes block",()=>{
 const i=make([obs(A,"old")],[obs(A,"new")]);
 for(const bad of [{...i,complete:false},{...i,current:[obs(A,"new"),obs("parts/a.md","new")]},{...i,current:[obs("../outside.md","new")]},{...i,policy:{...i.policy,localOnlyRoots:["Parts/Sub"]}}])assert.equal(classifyChanges(bad).state,"blocked");
});
test("review proposal bound to exact snapshot, decisions and validation evidence",()=>{
 const i=make([obs(A,"old"),obs(B,null)],[obs(A,"new"),obs(B,"b")]),p=classifyChanges(i);
 const args={actor:"synthetic-user",reason:"Review changes",validationFingerprint:H("validation"),decisions:[{path:A,choice:"propose-accept"},{path:B,choice:"hold"}]};
 const result=proposeReconciliation(p,i,args);assert.equal(result.state,"proposal-only");assert.equal(result.authorizesWrite,false);
 for(const fresh of [{...i,lineageHead:H("later")},{...i,current:[obs(A,"different"),obs(B,"b")]},{...i,recovery:"pending"}])assert.throws(()=>proposeReconciliation(p,fresh,args),/stale or blocked/);
 assert.throws(()=>proposeReconciliation(p,i,{...args,decisions:args.decisions.slice(0,1)}),/Every/);
 assert.throws(()=>proposeReconciliation(p,i,{...args,validationFingerprint:"invalid"}),/validation/);
});
test("canonical inventory order does not change fingerprint; source change does",()=>{
 const i=make([obs(A,"old"),obs(B,null)],[obs(A,"new"),obs(B,"b")]);const p=classifyChanges(i);
 assert.equal(p.fingerprint,classifyChanges({...i,baseline:[...i.baseline].reverse(),current:[...i.current].reverse()}).fingerprint);
 assert.notEqual(p.fingerprint,classifyChanges({...i,sources:[witness(A,"direct-edit","old","new")]}).fingerprint);
});
