import test from "node:test";
import assert from "node:assert/strict";
import {rmSync,readFileSync,existsSync} from "node:fs";
import {join} from "node:path";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {openFilesystemIntegrityFixture,provisionIntegrityFixture} from "./integrity-service.mjs";
import {provisionDisposableHost} from "./integrity-filesystem-host.mjs";
import {openContentFixture} from "./content-store.mjs";
import {recoveryHash as H} from "./recovery-ledger.mjs";
const child=fileURLToPath(new URL("./integrity-crash-child.mjs",import.meta.url));
async function fixture(t){
 const f=provisionDisposableHost(await provisionIntegrityFixture("synthetic-vault"));
 t.after(()=>{for(const p of [f.root,f.witness,f.content])rmSync(p,{recursive:true,force:true});});
 const h=openFilesystemIntegrityFixture(f);
 try{
  const p=await h.previewEnrollment({id:"enrollment-1",actor:"synthetic-user",reason:"Initial fixture",sourceFingerprint:H("source"),policy:{roots:["Parts"],extensions:[".md"]}});
  await h.enroll(p,"synthetic-reviewer");
 }finally{h.close();}
 return f;
}
const cases=[
 ["prepare-content-chunk-stored","consistent","original","delete me",null,false],
 ["prepare-content-before-commit","consistent","original","delete me",null,false],
 ["prepare-content-after-commit","consistent","original","delete me",null,false],
 ["prepare-content-retained","consistent","original","delete me",null,false],
 ["prepare-journal-committed","blocked","original","delete me",null,false],
 ["prepare-witness-before-commit","blocked","original","delete me",null,false],
 ["prepare-witness-committed","blocked","original","delete me",null,false],
 ["stage-flushed","blocked","original","delete me",null,true],
 ["stage-published","blocked","replacement","delete me",null,false],
 ["create-flushed","blocked","replacement","delete me","created",false],
 ["delete-applied","blocked","replacement",null,"created",false],
 ["finish-journal-committed","blocked","replacement",null,"created",false],
 ["finish-witness-before-commit","blocked","replacement",null,"created",false],
 ["finish-witness-committed","consistent","replacement",null,"created",false]
];
for(const [point,state,a,b,c,stage] of cases)test("actual process termination: "+point,async t=>{
 const f=await fixture(t),r=spawnSync(process.execPath,["--experimental-sqlite",child,JSON.stringify(f),point],{encoding:"utf8",timeout:30000});
 assert.ifError(r.error);assert.notEqual(r.status,0);assert.match(r.stderr,new RegExp("CRASH-POINT:"+point));
 const observed=name=>{const p=join(f.root,"Parts",name);return existsSync(p)?readFileSync(p,"utf8"):null;};
 const before=[observed("A.md"),observed("B.md"),observed("C.md")];
 assert.deepEqual(before,[a,b,c]);assert.equal(existsSync(join(f.root,"Parts",".mdse-A.md.stage")),stage);
 const h=openFilesystemIntegrityFixture(f);
 try{
  const report=await h.inspect();assert.equal(report.state,state,JSON.stringify(report));
  if(state==="blocked")await assert.rejects(h.execute("Testbench",{id:"operation-2",actor:"synthetic-user",context:"must block",targets:[{path:"Parts/A.md",before:Buffer.from(a),after:Buffer.from("newer")}]}));
  assert.deepEqual([observed("A.md"),observed("B.md"),observed("C.md")],before);
 }finally{h.close();}
 const store=openContentFixture(f.content);try{assert.equal(store.inspect({hash:H("original"),size:8}).state,"verified");}finally{store.close();}
});
test("uninterrupted integrated filesystem operation",async t=>{
 const f=await fixture(t),r=spawnSync(process.execPath,["--experimental-sqlite",child,JSON.stringify(f),"none"],{encoding:"utf8",timeout:30000});
 assert.ifError(r.error);assert.equal(r.status,0,r.stderr);const h=openFilesystemIntegrityFixture(f);
 try{assert.equal((await h.inspect()).state,"consistent");assert.equal(readFileSync(join(f.root,"Parts","A.md"),"utf8"),"replacement");assert.equal(existsSync(join(f.root,"Parts","B.md")),false);}finally{h.close();}
});
