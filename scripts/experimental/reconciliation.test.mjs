import test from "node:test";
import assert from "node:assert/strict";
import {rmSync} from "node:fs";
import {join} from "node:path";
import {DatabaseSync} from "node:sqlite";
import {openLineageFixture,provisionLineageFixture} from "./lineage-witness.mjs";
import {classifyChanges,proposeReconciliation} from "./external-change-review.mjs";
import {recoveryHash as H} from "./recovery-ledger.mjs";
const vaultId="synthetic-vault",A="Parts/A.md",B="Parts/B.md",b=s=>s===null?null:Buffer.from(s);
const obs=(path,v)=>({path,state:v===null?"absent":"present",hash:v===null?null:H(v)});
async function fixture(t){
 const f=await provisionLineageFixture(vaultId),handles=[],data=new Map([[A,b("original")],[B,b("independent")]]);
 const open=()=>{const h=openLineageFixture(f);handles.push(h);return h;};
 t.after(()=>{for(const h of handles)h.close();for(const p of [f.root,f.witness])rmSync(p,{recursive:true,force:true});});
 const read=async p=>data.get(p)??null,h=open();
 const g=await h.prepare({id:"operation-1",actor:"synthetic-user",context:"initial witnessed changes",targets:[{path:A,before:b("original"),after:b("base")},{path:B,before:b("independent"),after:b("other")}]},read);
 data.set(A,b("base"));data.set(B,b("other"));await h.finish(g,read);
 data.set(A,b("external"));
 async function request(){
  const fresh={vaultId,lineageHead:await h.head(),baselineId:H("baseline"),complete:true,recovery:"clear",policy:{roots:["Parts"],extensions:[".md"],localOnlyRoots:[]},baseline:[obs(A,"base"),obs(B,"other")],current:[obs(A,"external"),obs(B,"other")],sources:[]};
  const proposal=proposeReconciliation(classifyChanges(fresh),fresh,{actor:"synthetic-user",reason:"Reviewed external edit",decisions:[{path:A,choice:"propose-accept"}],validationFingerprint:H("synthetic validation")});
  return {id:"reconcile-1",proposal,fresh,images:[{path:A,before:b("base"),after:b("external")}],attestation:{scope:"synthetic-reconciliation",proposalHash:proposal.fingerprint,validationFingerprint:proposal.validationFingerprint,reviewer:"synthetic-reviewer",sourceEvidenceHash:H("synthetic evidence")}};
 }
 const records=()=>{const db=new DatabaseSync(join(f.root,"journal.sqlite"),{readOnly:true});try{return db.prepare("SELECT * FROM reconciliations").all();}finally{db.close();}};
 return {h,open,data,read,request,records};
}
test("reviewed external edit advances anchored baseline without changing data",async t=>{
 const f=await fixture(t);assert.equal((await f.h.inspect(f.read)).state,"blocked");
 const r=await f.request(),prior=await f.h.head(),result=await f.h.reconcile(r,f.read);
 assert.equal(result.state,"reconciled-synthetic");assert.equal(result.releasesProduct,false);assert.equal(result.authorizesWrite,false);assert.notEqual(await f.h.head(),prior);assert.equal((await f.h.inspect(f.read)).state,"consistent");assert.equal((await f.read(A)).toString(),"external");
 const stored=f.records();assert.equal(stored.length,1);assert.equal(JSON.parse(stored[0].payload).proposal.fingerprint,r.proposal.fingerprint);
 f.h.close();const k=f.open();assert.equal((await k.inspect(f.read)).state,"consistent");
 const g=await k.prepare({id:"operation-3",actor:"synthetic-user",context:"subsequent managed change",targets:[{path:A,before:b("external"),after:b("next")}]},f.read);
 f.data.set(A,b("next"));await k.finish(g,f.read);assert.equal((await k.inspect(f.read)).state,"consistent");
});
test("stale current bytes or independent unreviewed divergence cannot adopt",async t=>{
 const f=await fixture(t),r=await f.request();f.data.set(B,b("unreviewed"));
 await assert.rejects(f.h.reconcile(r,f.read),/Current inventory changed/);assert.equal(f.records().length,0);
 f.data.set(B,b("other"));f.data.set(A,b("newer"));
 await assert.rejects(f.h.reconcile(r,f.read),/Current inventory changed/);assert.equal(f.records().length,0);
});
test("wrong head, incomplete images or missing attestation cannot adopt",async t=>{
 const f=await fixture(t),r=await f.request();
 for(const bad of [{...r,fresh:{...r.fresh,lineageHead:H("stale")}},{...r,images:[{path:A,before:b("wrong"),after:b("external")}]},{...r,attestation:null}]){
  await assert.rejects(f.h.reconcile(bad,f.read));assert.equal(f.records().length,0);
 }
});
test("hold decision is not adoption",async t=>{
 const f=await fixture(t),r=await f.request();
 r.proposal=proposeReconciliation(classifyChanges(r.fresh),r.fresh,{...r.proposal,decisions:[{path:A,choice:"hold"}]});r.attestation.proposalHash=r.proposal.fingerprint;
 await assert.rejects(f.h.reconcile(r,f.read),/explicitly/);assert.equal(f.records().length,0);
});
test("fabricated prior baseline rejected even with internally matching proposal",async t=>{
 const f=await fixture(t),r=await f.request();
 r.fresh.baseline[0]=obs(A,"fabricated");r.images[0].before=b("fabricated");
 r.proposal=proposeReconciliation(classifyChanges(r.fresh),r.fresh,r.proposal);r.attestation.proposalHash=r.proposal.fingerprint;
 await assert.rejects(f.h.reconcile(r,f.read),/prior baseline/);assert.equal(f.records().length,0);
});
test("failure between adoption and witness commit blocks without changing targets",async t=>{
 const f=await fixture(t),r=await f.request();
 await assert.rejects(f.h.reconcile(r,f.read,()=>{throw Error("interrupted");}),/interrupted/);
 assert.equal(f.records().length,1);assert.equal((await f.read(A)).toString(),"external");assert.match((await f.h.inspect(f.read)).issues[0],/diverge/);
});
test("complete inventory fingerprint binds unchanged observations",()=>{
 const fresh={vaultId,lineageHead:H("lineage"),baselineId:H("baseline"),complete:true,recovery:"clear",policy:{roots:["Parts"],extensions:[".md"],localOnlyRoots:[]},baseline:[obs(A,"old"),obs(B,"same")],current:[obs(A,"new"),obs(B,"same")],sources:[]};
 const p=classifyChanges(fresh),next={...fresh,baseline:[obs(A,"old"),obs(B,"different")],current:[obs(A,"new"),obs(B,"different")]};
 assert.notEqual(p.fingerprint,classifyChanges(next).fingerprint);
});
