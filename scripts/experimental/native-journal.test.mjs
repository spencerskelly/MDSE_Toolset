import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {rmSync,unlinkSync,existsSync} from "node:fs";
import {join} from "node:path";
import {openSyntheticJournal,provisionSyntheticJournal} from "./native-journal.mjs";
const vault="synthetic-vault",A="Parts/A.md",B="Parts/B.md",b=s=>s===null?null:Buffer.from(s);
function fixture(t){
 const root=provisionSyntheticJournal(vault),handles=[];
 t.after(()=>{for(const h of handles)h.close();rmSync(root,{recursive:true,force:true});});
 const open=()=>{const h=openSyntheticJournal(root,vault);handles.push(h);return h;};
 const data=new Map([[A,b("old")]]);
 const read=async p=>data.get(p)??null;
 const plan=(id,targets)=>({id,actor:"synthetic-user",context:"synthetic operation",targets});
 const target=(path,before,after)=>({path,before:b(before),after:b(after)});
 return {root,open,data,read,plan,target};
}
test("persistent full images, immutable terminal record, legitimate successor",async t=>{
 const f=fixture(t),j=f.open();
 const g=await j.prepare(f.plan("operation-1",[f.target(A,"old","next"),f.target(B,null,"")]),f.read);
 assert.equal((await j.inspect(f.read)).pending.state,"before");
 f.data.set(A,b("next"));f.data.set(B,b(""));await j.finish(g,f.read);j.close();
 const k=f.open();assert.equal((await k.inspect(f.read)).state,"consistent");
 const g2=await k.prepare(f.plan("operation-2",[f.target(A,"next",null)]),f.read);
 f.data.delete(A);await k.finish(g2,f.read);assert.equal((await k.inspect(f.read)).state,"consistent");
 const raw=new DatabaseSync(join(f.root,"journal.sqlite"));
 try{
  const images=raw.prepare("SELECT before,after FROM images WHERE seq=1 ORDER BY ordinal").all();
  assert.equal(Buffer.from(images[0].before).toString(),"old");assert.equal(Buffer.from(images[0].after).toString(),"next");assert.equal(images[1].before,null);assert.equal(images[1].after.length,0);
  assert.throws(()=>raw.exec("UPDATE images SET after=NULL"),/immutable/);
  assert.throws(()=>raw.exec("DELETE FROM receipts"),/immutable/);
 }finally{raw.close();}
});
test("two independent connections exclude overlapping preparation and foreign completion",async t=>{
 const f=fixture(t),j=f.open(),k=f.open(),p=f.plan("operation-1",[f.target(A,"old","new")]);
 const g=await j.prepare(p,f.read);
 await assert.rejects(k.prepare(f.plan("operation-2",[f.target(B,null,"b")]),f.read),/blocks/);
 f.data.set(A,b("new"));
 await assert.rejects(k.finish({...g,owner:"0".repeat(64)},f.read),/grant mismatch/);
 assert.equal((await k.inspect(f.read)).state,"blocked");
 await j.finish(g,f.read);assert.equal((await k.inspect(f.read)).state,"consistent");
});
test("active SQLite write transaction blocks competing writer",async t=>{
 const f=fixture(t),j=f.open(),k=f.open();let release,entered;
 const gate=new Promise(r=>release=r),ready=new Promise(r=>entered=r);
 const work=j.prepare(f.plan("operation-1",[f.target(A,"old","new")]),async p=>{entered();await gate;return f.read(p);});
 await ready;
 try{await assert.rejects(k.prepare(f.plan("operation-2",[f.target(B,null,"b")]),f.read),/locked|busy/i);}
 finally{release();}
 await work;
 assert.equal((await k.inspect(f.read)).pending.state,"before");
});
test("stale baseline creates no intent; partial targets and read error cannot finish",async t=>{
 const f=fixture(t),j=f.open();
 await assert.rejects(j.prepare(f.plan("operation-0",[f.target(A,"wrong","new")]),f.read),/Stale/);
 assert.equal((await j.inspect(f.read)).state,"consistent");
 const g=await j.prepare(f.plan("operation-1",[f.target(A,"old","new"),f.target(B,null,"b")]),f.read);
 f.data.set(A,b("new"));
 await assert.rejects(j.finish(g,f.read),/incomplete/);assert.equal((await j.inspect(f.read)).pending.state,"mixed");
 f.data.set(B,b("b"));
 await assert.rejects(j.finish(g,async()=>{throw Error("read failed");}),/incomplete/);
 assert.equal((await j.inspect(f.read)).pending.state,"after");
 await j.finish(g,f.read);f.data.set(B,b("unexpected"));
 assert.equal((await j.inspect(f.read)).state,"blocked");
 await assert.rejects(j.prepare(f.plan("operation-2",[f.target(A,"new","next")]),f.read),/blocks/);
});
test("reopen preserves unresolved intent and never authorizes a new writer",async t=>{
 const f=fixture(t),j=f.open();await j.prepare(f.plan("operation-1",[f.target(A,"old","new")]),f.read);j.close();
 const k=f.open();f.data.set(A,b("new"));
 assert.equal((await k.inspect(f.read)).pending.state,"after");
 await assert.rejects(k.prepare(f.plan("operation-2",[f.target(A,"new","later")]),f.read),/blocks/);
 await assert.rejects(k.finish({},f.read),/grant/);
});
test("missing database and wrong enrollment never initialize a replacement",t=>{
 const f=fixture(t);assert.throws(()=>openSyntheticJournal(f.root,"different-vault"),/enrollment/);
 const path=join(f.root,"journal.sqlite");unlinkSync(path);
 assert.throws(()=>f.open());assert.equal(existsSync(path),false);
});
test("schema alteration fails closed on inspection and reopen",async t=>{
 const f=fixture(t),j=f.open(),raw=new DatabaseSync(join(f.root,"journal.sqlite"));
 try{raw.exec("DROP TRIGGER images_update");}finally{raw.close();}
 assert.equal((await j.inspect(f.read)).state,"blocked");assert.throws(()=>f.open(),/schema/);
});
test("duplicate identity, aliases and unsafe targets cannot prepare",async t=>{
 const f=fixture(t),j=f.open();
 for(const targets of [[f.target("../bad",null,"x")],[f.target(A,"old","new"),f.target("parts/a.md",null,"x")]]){
  await assert.rejects(j.prepare(f.plan("operation-0",targets),f.read));
 }
 const g=await j.prepare(f.plan("operation-1",[f.target(A,"old","new")]),f.read);
 f.data.set(A,b("new"));await j.finish(g,f.read);
 await assert.rejects(j.prepare(f.plan("operation-1",[f.target(A,"new","next")]),f.read),/Stale/);
 assert.equal((await j.inspect(f.read)).state,"consistent");
});
