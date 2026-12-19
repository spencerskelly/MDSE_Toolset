import test from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {rmSync,writeFileSync,readFileSync,renameSync,linkSync,existsSync} from "node:fs";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {DatabaseSync} from "node:sqlite";
import {fixturePlan,openFilesystemFixture,provisionFilesystemFixture} from "./filesystem-transaction.mjs";
const child=fileURLToPath(new URL("./filesystem-crash-child.mjs",import.meta.url));
const states=[
 ["before-prepare","consistent",null,["before","before","before"]],
 ["after-prepare","blocked","before",["before","before","before"]],
 ["after-create","blocked","mixed",["after","before","before"]],
 ["during-modify","blocked","unexpected",["after","unexpected","before"]],
 ["after-modify","blocked","mixed",["after","after","before"]],
 ["after-delete","blocked","after",["after","after","after"]],
 ["before-receipt","blocked","after",["after","after","after"]],
 ["after-receipt","consistent",null,["after","after","after"]]
];
const plan=fixturePlan();
function fixture(t){const root=provisionFilesystemFixture();t.after(()=>rmSync(root,{recursive:true,force:true}));return root;}
function crash(root,mode){
 const r=spawnSync(process.execPath,["--experimental-sqlite",child,root,mode],{encoding:"utf8",timeout:30000});
 if(r.error)throw r.error;
 assert.ok(r.signal||r.status!==0,"Child should terminate abnormally");
 assert.ok(r.stderr.includes("CRASH-POINT:"+mode),r.stderr);
}
function rawRecords(root){
 const db=new DatabaseSync(join(root,"journal.sqlite"),{readOnly:true});
 try{return {intents:db.prepare("SELECT seq,id,payload,digest FROM intents ORDER BY seq").all(),images:db.prepare("SELECT seq,ordinal,path,before,after FROM images ORDER BY seq,ordinal").all(),receipts:db.prepare("SELECT seq,payload,digest FROM receipts ORDER BY seq").all()};}
 finally{db.close();}
}
const snapshot=async h=>Promise.all(plan.targets.map(t=>h.read(t.path)));
const eq=(a,b)=>a===null||b===null?a===b:Buffer.from(a).equals(Buffer.from(b));
for(const [mode,state,pending,expected] of states)test("forced process termination: "+mode,async t=>{
 const root=fixture(t);crash(root,mode);
 const before=rawRecords(root),h=openFilesystemFixture(root);
 try{
  const files=await snapshot(h),review=await h.inspect();
  assert.equal(review.state,state);assert.equal(review.pending?.state??null,pending);
  for(const [i,x] of expected.entries()){
   const p=plan.targets[i],v=files[i];
   if(x==="unexpected"){assert.ok(!eq(v,p.before)&&!eq(v,p.after));assert.equal(v.toString(),"repl");}
   else assert.ok(eq(v,p[x]),p.path+" differs from "+x);
  }
  assert.equal(before.intents.length,mode==="before-prepare"?0:1);
  assert.equal(before.receipts.length,mode==="after-receipt"?1:0);
  if(before.intents.length){
   assert.equal(before.images.length,3);
   for(const [i,img] of before.images.entries()){assert.equal(img.path,plan.targets[i].path);assert.ok(eq(img.before,plan.targets[i].before));assert.ok(eq(img.after,plan.targets[i].after));}
  }
  if(pending)await assert.rejects(h.journal.prepare({...plan,id:"operation-2"},h.read),/blocks/);
  assert.deepEqual(await snapshot(h),files);assert.deepEqual(rawRecords(root),before);
 }finally{h.close();}
});
test("external modification after interrupted or completed operation is preserved",async t=>{
 for(const mode of ["after-create","after-receipt"]){
  const root=fixture(t);crash(root,mode);
  const path=join(root,"targets","modify.md");writeFileSync(path,"external edit\n");
  const before=rawRecords(root),h=openFilesystemFixture(root);
  try{
   const r=await h.inspect();assert.equal(r.state,"blocked");
   if(mode==="after-create")assert.equal(r.pending.state,"unexpected");
   else assert.ok(r.targets.some(x=>x.path==="modify.md"&&x.state==="unexpected"));
   await assert.rejects(h.journal.prepare({...plan,id:"operation-2"},h.read),/blocks/);
   assert.equal(readFileSync(path,"utf8"),"external edit\n");assert.deepEqual(rawRecords(root),before);
  }finally{h.close();}
 }
});
test("hardlink alias is held rather than read or changed",async t=>{
 const root=fixture(t);crash(root,"after-prepare");
 const source=join(root,"targets","modify.md"),alias=join(root,"targets","alias.md");
 linkSync(source,alias);
 const h=openFilesystemFixture(root);
 try{
  const r=await h.inspect();assert.equal(r.state,"blocked");
  assert.equal(r.pending.targets.find(x=>x.path==="modify.md").state,"held");
  assert.equal(readFileSync(alias,"utf8"),"original content\n");
  assert.equal(existsSync(source),true);
 }finally{h.close();}
});
test("normal synthetic transaction completes with all target witnesses",async t=>{
 const root=fixture(t),h=openFilesystemFixture(root);
 try{
  const receipt=await h.execute();assert.equal(receipt.state,"completed");
  assert.equal((await h.inspect()).state,"consistent");
  assert.ok((await snapshot(h)).every((v,i)=>eq(v,plan.targets[i].after)));
  assert.equal(rawRecords(root).receipts.length,1);
 }finally{h.close();}
});
