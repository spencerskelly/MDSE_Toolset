import test from "node:test";
import assert from "node:assert/strict";
import {rmSync,copyFileSync} from "node:fs";
import {join} from "node:path";
import {DatabaseSync} from "node:sqlite";
import {openLineageFixture,provisionLineageFixture} from "./lineage-witness.mjs";
import {openContentFixture,provisionContentFixture} from "./content-store.mjs";
import {recoveryHash as H} from "./recovery-ledger.mjs";
const vault="synthetic-vault",A="Parts/A.md",b=s=>Buffer.from(s),ref=s=>({hash:H(s),size:Buffer.byteLength(s)});
async function fixture(t){
 const f=await provisionLineageFixture(vault,{withContent:true}),handles=[];
 const open=(extra={})=>{const h=openLineageFixture({...f,...extra});handles.push(h);return h;};
 t.after(()=>{for(const h of handles)h.close();for(const p of [f.root,f.witness,f.content])rmSync(p,{recursive:true,force:true});});
 let current=b("original");
 const read=async()=>current,h=open(),plan=(id,before,after)=>({id,actor:"synthetic-user",context:"bound content",targets:[{path:A,before:b(before),after:b(after)}]});
 const complete=async()=>{const g=await h.prepare(plan("operation-1","original","new"),read);current=b("new");await h.finish(g,read);};
 const raw=fn=>{const db=new DatabaseSync(join(f.content,"content.sqlite"));try{return fn(db);}finally{db.close();}};
 return {...f,h,open,read,plan,complete,raw,set:s=>current=b(s)};
}
test("bound content verified before grant and persists across operations",async t=>{
 const f=await fixture(t);await f.complete();const store=openContentFixture(f.content);
 try{assert.equal(store.inspect(ref("original")).state,"verified");assert.equal(store.inspect(ref("new")).state,"verified");assert.equal(store.stats().manifests,2);}finally{store.close();}
 f.h.close();const h=f.open();assert.equal((await h.inspect(f.read)).state,"consistent");
 const g=await h.prepare(f.plan("operation-2","new","later"),f.read);f.set("later");await h.finish(g,f.read);
 const s=openContentFixture(f.content);try{assert.equal(s.stats().manifests,3);}finally{s.close();}
});
test("corrupt superseded history blocks even with current target matching",async t=>{
 const f=await fixture(t);await f.complete();
 f.raw(db=>{const sql=db.prepare("SELECT sql FROM sqlite_schema WHERE name='chunks_update'").get().sql;db.exec("DROP TRIGGER chunks_update");db.prepare("UPDATE chunks SET bytes=? WHERE hash=?").run(b("xxxxxxxx"),H("original"));db.exec(sql);});
 assert.equal((await f.h.inspect(f.read)).state,"blocked");
 await assert.rejects(f.h.prepare(f.plan("operation-2","new","later"),f.read),/corrupt retained content/);
 assert.equal((await f.read()).toString(),"new");
});
test("missing or substituted content store cannot be bypassed",async t=>{
 const f=await fixture(t);await f.complete();
 const other=provisionContentFixture();t.after(()=>rmSync(other,{recursive:true,force:true}));
 for(const opts of [{content:null},{content:other}]){
  const h=f.open(opts);assert.equal((await h.inspect(f.read)).state,"blocked");await assert.rejects(h.prepare(f.plan("operation-2","new","later"),f.read),/content store/i);
 }
});
test("older content store backup cannot satisfy newer history",async t=>{
 const f=await fixture(t),p=join(f.content,"content.sqlite"),backup=join(f.content,"backup.sqlite");
 copyFileSync(p,backup);await f.complete();copyFileSync(backup,p);
 assert.equal((await f.h.inspect(f.read)).state,"blocked");await assert.rejects(f.h.prepare(f.plan("operation-2","new","later"),f.read),/corrupt retained content/);
});
test("interrupted witness commit retains both images but holds operation",async t=>{
 const f=await fixture(t);
 await assert.rejects(f.h.prepare(f.plan("operation-1","original","new"),f.read,()=>{throw Error("interrupted");}),/interrupted/);
 const store=openContentFixture(f.content);try{assert.equal(store.stats().manifests,2);}finally{store.close();}
 assert.match((await f.h.inspect(f.read)).issues[0],/diverge/);assert.equal((await f.read()).toString(),"original");
});
test("rejected preparation retains unreferenced evidence without authorizing mutation",async t=>{
 const f=await fixture(t),before=await f.h.head();
 await assert.rejects(f.h.prepare(f.plan("operation-1","wrong","new"),f.read),/Stale/);
 assert.equal(await f.h.head(),before);assert.equal((await f.h.inspect(f.read)).state,"consistent");
 const store=openContentFixture(f.content);try{assert.equal(store.stats().manifests,2);}finally{store.close();}
 assert.equal((await f.read()).toString(),"original");
});
