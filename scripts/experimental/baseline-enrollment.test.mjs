import test from "node:test";
import assert from "node:assert/strict";
import {rmSync} from "node:fs";
import {join} from "node:path";
import {DatabaseSync} from "node:sqlite";
import {openLineageFixture,provisionLineageFixture} from "./lineage-witness.mjs";
import {classifyChanges,proposeReconciliation} from "./external-change-review.mjs";
import {recoveryHash as H} from "./recovery-ledger.mjs";
const vaultId="synthetic-vault",A="Parts/A.md",B="Parts/B.md",C="Parts/C.md",b=s=>s===null?null:Buffer.from(s);
const hash=v=>v===null?null:H(v),obs=(path,v)=>({path,state:v===null?"absent":"present",hash:hash(v)});
function attest(r){
 const targets=r.images.map(t=>({path:t.path,hash:hash(t.content)})).sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
 const data={schema:1,kind:"initial-observation",id:r.id,vaultId,actor:r.actor,reason:r.reason.trim(),sourceFingerprint:r.sourceFingerprint,lineageHead:r.expectedLineageHead,scope:{roots:[...r.policy.roots].sort(),extensions:[...r.policy.extensions].sort()},targets};
 r.attestation={scope:"synthetic-enrollment",proposalHash:H(JSON.stringify(data)),reviewer:"synthetic-reviewer"};return r;
}
async function fixture(t){
 const f=await provisionLineageFixture(vaultId),handles=[],data=new Map([[A,b("existing")],[B,b("")]]);
 const open=()=>{const h=openLineageFixture(f);handles.push(h);return h;};
 t.after(()=>{for(const h of handles)h.close();for(const p of [f.root,f.witness])rmSync(p,{recursive:true,force:true});});
 const h=open(),read=async p=>data.get(p)??null,scan=async()=>[...data.keys()].sort();
 const request=async()=>attest({id:"enrollment-1",actor:"synthetic-user",reason:"Initial observed legacy content",sourceFingerprint:H("source inventory"),policy:{roots:["Parts"],extensions:[".md"]},expectedLineageHead:await h.head(),images:[{path:A,content:b("existing")},{path:B,content:b("")},{path:C,content:null}]});
 const records=()=>{const db=new DatabaseSync(join(f.root,"journal.sqlite"),{readOnly:true});try{return {baseline:db.prepare("SELECT * FROM initial_baseline").all(),images:db.prepare("SELECT * FROM baseline_images ORDER BY ordinal").all(),intents:db.prepare("SELECT * FROM intents").all()};}finally{db.close();}};
 return {...f,h,open,read,scan,request,records,data};
}
test("enrollment preserves original bytes without fabricated operations and survives reopen",async t=>{
 const f=await fixture(t),r=await f.request(),head=await f.h.head();
 const result=await f.h.enrollBaseline(r,f.read,f.scan);
 assert.equal(result.state,"enrolled-synthetic");assert.equal(result.authorizesWrite,false);assert.equal(result.releasesProduct,false);assert.notEqual(await f.h.head(),head);
 const stored=f.records();assert.equal(stored.baseline.length,1);assert.equal(stored.images.length,3);assert.equal(stored.intents.length,0);assert.equal(Buffer.from(stored.images[0].content).toString(),"existing");assert.equal(stored.images[1].content.length,0);assert.equal(stored.images[2].content,null);
 f.h.close();const h=f.open();assert.equal((await h.inspect(f.read)).state,"consistent");
 f.data.set(A,b("external"));assert.equal((await h.inspect(f.read)).state,"blocked");
});
test("enrolled baseline supports first managed operation and independent witnesses",async t=>{
 const f=await fixture(t);await f.h.enrollBaseline(await f.request(),f.read,f.scan);
 const g=await f.h.prepare({id:"operation-1",actor:"synthetic-user",context:"first managed operation",targets:[{path:A,before:b("existing"),after:b("new")}]},f.read);
 assert.equal(g.seq,1);f.data.set(A,b("new"));await f.h.finish(g,f.read);
 assert.equal((await f.h.inspect(f.read)).state,"consistent");f.data.delete(B);assert.equal((await f.h.inspect(f.read)).state,"blocked");
});
test("complete initial observation cannot be repeated",async t=>{
 const f=await fixture(t);await f.h.enrollBaseline(await f.request(),f.read,f.scan);
 await assert.rejects(f.h.enrollBaseline(await f.request(),f.read,f.scan),/already exists/);assert.equal(f.records().baseline.length,1);
});
test("prior transaction history cannot be disguised as initial enrollment",async t=>{
 const f=await fixture(t);await f.h.prepare({id:"operation-1",actor:"synthetic-user",context:"prior intent",targets:[{path:A,before:b("existing"),after:b("new")}]},f.read);
 await assert.rejects(f.h.enrollBaseline(await f.request(),f.read,f.scan),/history/);assert.equal(f.records().baseline.length,0);
});
test("incomplete inventory and changed data block without baseline evidence",async t=>{
 const f=await fixture(t),r=await f.request();
 await assert.rejects(f.h.enrollBaseline(r,f.read,async()=>[A]),/inventory/);
 f.data.set(A,b("changed"));await assert.rejects(f.h.enrollBaseline(r,f.read,f.scan),/content changed/);
 assert.equal(f.records().baseline.length,0);
});
test("changed second observation rolls back the enrollment",async t=>{
 const f=await fixture(t),r=await f.request();let calls=0;
 await assert.rejects(f.h.enrollBaseline(r,f.read,async()=>{if(++calls===2)f.data.set(B,b("changed"));return f.scan();}),/content changed/);
 assert.equal(f.records().baseline.length,0);
});
test("unsafe aliases, missing attestation and stale head block",async t=>{
 const f=await fixture(t),r=await f.request();
 for(const bad of [{...r,attestation:null},{...r,expectedLineageHead:H("wrong")},attest({...r,images:[...r.images,{path:"parts/a.md",content:b("x")}]}),attest({...r,images:[...r.images,{path:"_ops/private.md",content:b("x")}]})]){
  await assert.rejects(f.h.enrollBaseline(bad,f.read,f.scan));assert.equal(f.records().baseline.length,0);
 }
});
test("intercommit failure retains initial observation but blocks lineage",async t=>{
 const f=await fixture(t),r=await f.request();
 await assert.rejects(f.h.enrollBaseline(r,f.read,f.scan,()=>{throw Error("interrupted");}),/interrupted/);
 assert.equal(f.records().baseline.length,1);assert.match((await f.h.inspect(f.read)).issues[0],/diverge/);
});
test("initial baseline supports reviewed external reconciliation",async t=>{
 const f=await fixture(t),result=await f.h.enrollBaseline(await f.request(),f.read,f.scan);
 f.data.set(A,b("external"));
 const fresh={vaultId,lineageHead:await f.h.head(),baselineId:result.baselineId,complete:true,recovery:"clear",policy:{roots:["Parts"],extensions:[".md"],localOnlyRoots:[]},baseline:[obs(A,b("existing")),obs(B,b("")),obs(C,null)],current:[obs(A,b("external")),obs(B,b("")),obs(C,null)],sources:[]};
 const p=proposeReconciliation(classifyChanges(fresh),fresh,{actor:"synthetic-user",reason:"Review external edit",decisions:[{path:A,choice:"propose-accept"}],validationFingerprint:H("validation")});
 const req={id:"reconcile-1",proposal:p,fresh,images:[{path:A,before:b("existing"),after:b("external")}],attestation:{scope:"synthetic-reconciliation",proposalHash:p.fingerprint,validationFingerprint:p.validationFingerprint,reviewer:"synthetic-reviewer",sourceEvidenceHash:H("evidence")}};
 assert.equal((await f.h.reconcile(req,f.read)).state,"reconciled-synthetic");assert.equal((await f.h.inspect(f.read)).state,"consistent");
});
