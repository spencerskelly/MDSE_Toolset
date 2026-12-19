import test from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import {tmpdir} from "node:os";
import {desktopEvidenceWriter} from "../src/workspace_coordination.ts";
import {txExecute} from "../src/transaction.ts";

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

test("target verification checks actual UTF-8 bytes, creation and deletion",t=>{
 const f=fixture(t),w=desktopEvidenceWriter(fs,path,f.root,f.provider);
 w.verifyTarget("New/Deep/note.md",null);
 // The test provider models directory capability on every runner, including Windows.
 const parent=w.ensureChild(f.root,"New");w.ensureChild(parent,"Deep");
 const file=path.join(f.root,"New","Deep","note.md");
 fs.writeFileSync(file,"α\n");
 w.verifyTarget("New/Deep/note.md","α\n");
 assert.throws(()=>w.verifyTarget("New/Deep/note.md","β\n"),/byte mismatch/);
 assert.throws(()=>w.verifyTarget("New/Deep/note.md",null),/expected absent/);
 fs.unlinkSync(file);
 w.verifyTarget("New/Deep/note.md",null);
 assert.throws(()=>w.verifyTarget("New/Deep/note.md","α\n"),/missing/);
});
test("target verification holds on path aliases, hardlinks, replaced ancestors and flush refusal",t=>{
 const f=fixture(t),w=desktopEvidenceWriter(fs,path,f.root,f.provider);
 const folder=w.ensureChild(f.root,"Notes"),file=path.join(folder,"note.md");
 fs.writeFileSync(file,"data");
 w.verifyTarget("Notes/note.md","data");
 assert.throws(()=>w.verifyTarget("Notes/NOTE.md","data"),/alias/);
 assert.throws(()=>w.verifyTarget("../note.md",null),/Unsafe/);
 assert.throws(()=>w.verifyTarget("Notes/CON.md",null),/Unsafe/);
 const linked=path.join(folder,"other.md");fs.linkSync(file,linked);
 assert.throws(()=>w.verifyTarget("Notes/note.md","data"),/unsafe/);
 fs.unlinkSync(linked);
 f.setRefusal(p=>p===folder);
 assert.throws(()=>w.verifyTarget("Notes/note.md","data"),/MDSE_TEST_FLUSH/);
 assert.equal(fs.readFileSync(file,"utf8"),"data");
 f.setRefusal(()=>false);
 fs.renameSync(folder,folder+"-old");fs.mkdirSync(folder);
 assert.throws(()=>w.verifyTarget("Notes/note.md",null),/directory identity changed/);
});

test("target flush refusal after a managed mutation leaves prepared intent without completion",async t=>{
 const f=fixture(t),w=desktopEvidenceWriter(fs,path,f.root,f.provider),file=path.join(f.root,"note.md");
 fs.writeFileSync(file,"before");
 let prepared=false,finished=false;
 const adapter={
  read:async()=>fs.readFileSync(file,"utf8"),
  equal:(a,b)=>a===b,
  prepare:async()=>{prepared=true;},
  compareWrite:async(rel,before,after)=>{
   w.verifyTarget(rel,before);
   fs.writeFileSync(file,after);
   f.setRefusal(()=>true);
   w.verifyTarget(rel,after);
  },
  finish:async()=>{finished=true;}
 };
 await assert.rejects(txExecute(adapter,{id:"synthetic",actor:"test",context:"target persistence",capability:"synthetic",at:"2026-12-18"},[{path:"note.md",before:"before",after:"after"}],"hold"),/preserve prepared evidence/);
 assert.equal(prepared,true);assert.equal(finished,false);
 assert.equal(fs.readFileSync(file,"utf8"),"after");
});

test("binary persistence verification and root continuity refuse mismatched content and replaced root",async t=>{
 const f=fixture(t),w=desktopEvidenceWriter(fs,path,f.root,f.provider);
 const binding=w.rootBinding();assert.match(binding,/^[a-f0-9]{64}$/);
 assert.equal(desktopEvidenceWriter(fs,path,f.root).rootBinding(),binding);
 const bytes=new Uint8Array([0,255,3,128]);await w.createExclusive(path.join(f.root,"binary"),bytes);
 w.verifyTarget("binary",bytes);
 assert.throws(()=>w.verifyTarget("binary",new Uint8Array([0,255,3,129])),/byte mismatch/);
 const other=fixture(t);assert.notEqual(desktopEvidenceWriter(fs,path,other.root).rootBinding(),binding);
 const sub=w.ensureChild(f.root,"Nested");const nested=desktopEvidenceWriter(fs,path,sub);
 fs.renameSync(sub,sub+"-old");fs.mkdirSync(sub);
 assert.throws(()=>nested.rootBinding(),/directory identity changed/);
});
