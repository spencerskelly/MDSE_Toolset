import test from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import {tmpdir} from "node:os";
import {desktopEvidenceWriter} from "../src/workspace_coordination.ts";

function fixture(t){
 const temp=fs.mkdtempSync(path.join(tmpdir(),"mdse-evidence-writer-"));
 t.after(()=>fs.rmSync(temp,{recursive:true,force:true}));
 const root=fs.realpathSync(temp),events=[],registered=new Set([root]);
 let refuse=()=>false;
 const relative=p=>path.relative(root,p).split(path.sep).join("/")||".";
 const provider={canonicalRoot:root,registerCreatedDirectory(p){
  assert(registered.has(path.dirname(p)));assert(!registered.has(p));
  assert(fs.statSync(p).isDirectory());events.push("register:"+relative(p));registered.add(p);
 },flushDirectory(p){
  assert(registered.has(p));events.push("flush:"+relative(p));
  if(refuse(p))throw Object.assign(Error("synthetic failure"),{code:"MDSE_TEST_FLUSH"});
 }};
 return {root,events,provider,setRefusal:fn=>refuse=fn};
}
test("desktop evidence creation verifies bytes and orders parent flush and registration",async t=>{
 const f=fixture(t),w=desktopEvidenceWriter(fs,path,f.root,f.provider);
 w.flush(f.root);
 const folder=w.ensureChild(f.root,"Evidence"),file=path.join(folder,"record.json");
 const bytes=new Uint8Array(140000).map((_,i)=>i%251);
 await w.createExclusive(file,bytes);
 assert.deepEqual(new Uint8Array(fs.readFileSync(file)),bytes);
 assert.deepEqual(f.events,["flush:.","flush:.","flush:.","register:Evidence","flush:Evidence","flush:Evidence","flush:Evidence"]);
 await assert.rejects(w.createExclusive(file,"replacement"),e=>e.code==="EEXIST");
 assert.deepEqual(new Uint8Array(fs.readFileSync(file)),bytes);
 await w.createExclusive(path.join(folder,"empty"),new Uint8Array());
 assert.equal(fs.statSync(path.join(folder,"empty")).size,0);
});
test("desktop evidence refuses foreign root, traversal and aliased destinations without writes",async t=>{
 const f=fixture(t);
 assert.throws(()=>desktopEvidenceWriter(fs,path,f.root,{...f.provider,canonicalRoot:path.dirname(f.root)}),/root mismatch/);
 const w=desktopEvidenceWriter(fs,path,f.root,f.provider),folder=w.ensureChild(f.root,"Evidence");
 assert.throws(()=>w.ensureChild(f.root,"../outside"),/Unsafe/);
 assert.throws(()=>w.ensureChild(f.root,"evidence"),/alias/);
 assert.throws(()=>w.flush(path.dirname(f.root)),/outside root/);
 await w.createExclusive(path.join(folder,"Record.json"),"original");
 await assert.rejects(w.createExclusive(path.join(folder,"record.json"),"wrong"),/alias/);
 assert.equal(fs.readFileSync(path.join(folder,"Record.json"),"utf8"),"original");
 assert.deepEqual(fs.readdirSync(folder),["Record.json"]);
});
test("desktop evidence preflight refusal creates nothing and final refusal retains bytes",async t=>{
 const f=fixture(t),w=desktopEvidenceWriter(fs,path,f.root,f.provider);
 f.setRefusal(p=>p===f.root);
 assert.throws(()=>w.ensureChild(f.root,"Evidence"),/MDSE_TEST_FLUSH/);
 assert.deepEqual(fs.readdirSync(f.root),[]);
 f.setRefusal(()=>false);
 const folder=w.ensureChild(f.root,"Evidence"),file=path.join(folder,"record.json");
 f.setRefusal(p=>p===folder&&fs.existsSync(file));
 await assert.rejects(w.createExclusive(file,"retained"),/MDSE_TEST_FLUSH/);
 assert.equal(fs.readFileSync(file,"utf8"),"retained");
 f.setRefusal(()=>false);
 await assert.rejects(w.createExclusive(file,"overwrite"),e=>e.code==="EEXIST");
});
test("desktop evidence refuses replaced directory identity",async t=>{
 const f=fixture(t),w=desktopEvidenceWriter(fs,path,f.root,f.provider),folder=w.ensureChild(f.root,"Evidence");
 const old=folder+"-retained";fs.renameSync(folder,old);fs.mkdirSync(folder);
 await assert.rejects(w.createExclusive(path.join(folder,"new.json"),"not written"),/directory identity changed/);
 assert.deepEqual(fs.readdirSync(folder),[]);assert.deepEqual(fs.readdirSync(old),[]);
});
