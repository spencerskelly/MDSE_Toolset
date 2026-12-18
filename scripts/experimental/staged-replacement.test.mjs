import test from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {rmSync,writeFileSync,readFileSync,existsSync,renameSync} from "node:fs";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {fixturePlan,openFilesystemFixture,provisionFilesystemFixture} from "./filesystem-transaction.mjs";
import {stageName} from "./staged-replacement.mjs";
const child=fileURLToPath(new URL("./staged-crash-child.mjs",import.meta.url));
const target=fixturePlan().targets[1];
function fixture(t){const root=provisionFilesystemFixture();t.after(()=>rmSync(root,{recursive:true,force:true}));return {root,p:join(root,"targets","modify.md"),stage:join(root,"targets",stageName)};}
for(const [mode,expected,stageBytes] of [["during-stage",target.before,target.after.subarray(0,4)],["before-rename",target.before,target.after],["after-rename",target.after,null]])test("staged interruption: "+mode,async t=>{
 const f=fixture(t),r=spawnSync(process.execPath,["--experimental-sqlite",child,f.root,mode],{encoding:"utf8",timeout:30000});
 if(r.error)throw r.error;
 assert.ok(r.signal||r.status!==0);assert.ok(r.stderr.includes("CRASH-POINT:"+mode),r.stderr);
 assert.deepEqual(readFileSync(f.p),expected);
 if(stageBytes===null)assert.equal(existsSync(f.stage),false);else assert.deepEqual(readFileSync(f.stage),stageBytes);
 const h=openFilesystemFixture(f.root,{strategy:"staged"});
 try{
  const review=await h.inspect();assert.equal(review.state,"blocked");
  assert.equal(review.pending.targets.find(x=>x.path==="modify.md").state,mode==="after-rename"?"after":"before");
  await assert.rejects(h.execute(),/stage|blocks/);
  assert.deepEqual(readFileSync(f.p),expected);
  if(stageBytes!==null)assert.deepEqual(readFileSync(f.stage),stageBytes);
 }finally{h.close();}
});
test("normal staged replacement publishes whole image and leaves no stage",async t=>{
 const f=fixture(t),h=openFilesystemFixture(f.root,{strategy:"staged"});
 try{await h.execute();assert.deepEqual(readFileSync(f.p),target.after);assert.equal(existsSync(f.stage),false);assert.equal((await h.inspect()).state,"consistent");}finally{h.close();}
});
test("external edit before final comparison remains untouched",async t=>{
 const f=fixture(t),h=openFilesystemFixture(f.root,{strategy:"staged"});
 try{
  await assert.rejects(h.execute(point=>{if(point==="before-rename")writeFileSync(f.p,"external edit");}),/changed/);
  assert.equal(readFileSync(f.p,"utf8"),"external edit");assert.deepEqual(readFileSync(f.stage),target.after);assert.equal((await h.inspect()).state,"blocked");
 }finally{h.close();}
});
test("same-content replacement with different identity is rejected",async t=>{
 const f=fixture(t),h=openFilesystemFixture(f.root,{strategy:"staged"});
 try{
  await assert.rejects(h.execute(point=>{if(point==="before-rename"){renameSync(f.p,f.p+".external");writeFileSync(f.p,target.before,{flag:"wx"});}}),/identity changed/);
  assert.deepEqual(readFileSync(f.p),target.before);assert.deepEqual(readFileSync(f.p+".external"),target.before);assert.deepEqual(readFileSync(f.stage),target.after);
 }finally{h.close();}
});
test("tampered stage never published",async t=>{
 const f=fixture(t),h=openFilesystemFixture(f.root,{strategy:"staged"});
 try{
  await assert.rejects(h.execute(point=>{if(point==="before-rename")writeFileSync(f.stage,"unexpected stage");}),/changed/);
  assert.deepEqual(readFileSync(f.p),target.before);assert.equal(readFileSync(f.stage,"utf8"),"unexpected stage");assert.equal((await h.inspect()).state,"blocked");
 }finally{h.close();}
});
test("preexisting stage blocks before intent or target creation",async t=>{
 const f=fixture(t),h=openFilesystemFixture(f.root,{strategy:"staged"});
 try{
  writeFileSync(f.stage,"retained evidence",{flag:"wx"});
  await assert.rejects(h.execute(),/Retained replacement stage/);
  assert.equal(existsSync(join(f.root,"targets","create.md")),false);
  assert.equal((await h.inspect()).state,"blocked");assert.equal((await h.journal.inspect(h.read)).state,"consistent");
  assert.equal(readFileSync(f.stage,"utf8"),"retained evidence");
 }finally{h.close();}
});
