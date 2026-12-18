import test from "node:test";
import assert from "node:assert/strict";
import {rmSync} from "node:fs";
import {openIntegrityFixture,provisionIntegrityFixture} from "./integrity-service.mjs";
import {openLineageFixture} from "./lineage-witness.mjs";
import {recoveryHash as H} from "./recovery-ledger.mjs";
const A="Parts/A.md",B="Parts/B.md",b=s=>s===null?null:Buffer.from(s);
async function fixture(t){
 const f=await provisionIntegrityFixture("synthetic-vault"),data=new Map([[A,b("old")]]),handles=[];
 const open=()=>{const h=openIntegrityFixture(f,data);handles.push(h);return h;};
 t.after(()=>{for(const h of handles)h.close();for(const p of [f.root,f.witness,f.content])rmSync(p,{recursive:true,force:true});});
 const h=open(),plan=(id,before,after)=>({id,actor:"synthetic-user",context:"reviewed synthetic change",targets:[{path:A,before:b(before),after:b(after)}]});
 const preview=()=>h.previewEnrollment({id:"enrollment-1",actor:"synthetic-user",reason:"Existing engineering data",sourceFingerprint:H("source"),policy:{roots:["Parts"],extensions:[".md"]}});
 const enroll=async()=>h.enroll(await preview(),"synthetic-reviewer");
 return {...f,h,open,data,plan,preview,enroll};
}
test("service and underlying strict journal require enrollment",async t=>{
 const f=await fixture(t);assert.equal((await f.h.inspect()).state,"enrollment-required");
 await assert.rejects(f.h.execute("Importer",f.plan("operation-1","old","new")),e=>e.code==="ENROLLMENT_REQUIRED");
 const raw=openLineageFixture(f);
 try{await assert.rejects(raw.prepare(f.plan("operation-1","old","new"),async()=>b("old")),/Mandatory initial enrollment/);}finally{raw.close();}
 assert.equal(f.data.get(A).toString(),"old");
});
test("four application clients share one witnessed history without raw grants",async t=>{
 const f=await fixture(t);await f.enroll();let before="old",i=0;
 for(const client of ["Importer","Workbench","Testbench","Git"]){
  const after="new"+(++i),r=await f.h.execute(client,f.plan("operation-"+i,before,after));
  assert.equal(r.state,"completed-synthetic");assert.equal(r.authorizesWrite,false);assert.equal(r.owner,undefined);before=after;
 }
 assert.equal((await f.h.inspect()).state,"consistent");f.h.close();assert.equal((await f.open().inspect()).state,"consistent");
});
test("stale enrollment and unknown client or unscoped mutation block",async t=>{
 const f=await fixture(t),p=await f.preview();f.data.set(A,b("changed"));
 await assert.rejects(f.h.enroll(p,"reviewer"),e=>e.code==="STALE_REVIEW");f.data.set(A,b("old"));await f.enroll();
 await assert.rejects(f.h.execute("Other",f.plan("operation-1","old","new")),e=>e.code==="INVALID_CLIENT");
 const wrong=f.plan("operation-1",null,"new");wrong.targets[0].path="Other/A.md";
 await assert.rejects(f.h.execute("Git",wrong),e=>e.code==="INVALID_PLAN");
});
test("unwitnessed creation prevents otherwise valid managed mutation",async t=>{
 const f=await fixture(t);await f.enroll();f.data.set(B,b("untracked"));
 assert.equal((await f.h.inspect()).state,"blocked");
 await assert.rejects(f.h.execute("Workbench",f.plan("operation-1","old","new")),e=>e.code==="DIVERGENCE");
 assert.equal(f.data.get(A).toString(),"old");
});
test("content-bound enrollment and reconciliation advance existing baseline without release",async t=>{
 const f=await fixture(t);await f.enroll();f.data.set(A,b("external"));
 const preview=await f.h.previewReconciliation({actor:"synthetic-user",reason:"Reviewed edit",decisions:[{path:A,choice:"propose-accept"}],validationFingerprint:H("validation")});
 const r=await f.h.reconcile({id:"reconcile-1",preview,reviewer:"synthetic-reviewer",sourceEvidenceHash:H("source"),images:[{path:A,before:b("old"),after:b("external")}]});
 assert.equal(r.releasesProduct,false);assert.equal((await f.h.inspect()).state,"consistent");assert.equal(f.data.get(A).toString(),"external");
});
test("interruption after intent or target mutation blocks every client",async t=>{
 for(const point of ["intent-committed","target-applied"]){
  const f=await fixture(t);await f.enroll();
  await assert.rejects(f.h.execute("Importer",f.plan("operation-1","old","new"),p=>{if(p===point)throw Error("interrupted");}),/interrupted/);
  const k=f.open();assert.equal((await k.inspect()).state,"blocked");
  for(const c of ["Workbench","Testbench","Git"])await assert.rejects(k.execute(c,f.plan("operation-2","old","next")),e=>e.code==="RECOVERY_REQUIRED");
  assert.equal(f.data.get(A).toString(),point==="intent-committed"?"old":"new");
 }
});
test("same service cannot interleave clients during a pending intent",async t=>{
 const f=await fixture(t);await f.enroll();let competing;
 await f.h.execute("Workbench",f.plan("operation-1","old","new"),p=>{if(p==="intent-committed")competing=f.h.execute("Testbench",f.plan("operation-2","old","other")).catch(e=>e);});
 assert.equal((await competing).code,"BUSY");assert.equal((await f.h.inspect()).state,"consistent");
});
