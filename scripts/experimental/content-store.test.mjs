import test from "node:test";
import assert from "node:assert/strict";
import {rmSync,unlinkSync,existsSync} from "node:fs";
import {join} from "node:path";
import {DatabaseSync} from "node:sqlite";
import {recoveryHash as H} from "./recovery-ledger.mjs";
import {CHUNK_BYTES,openContentFixture,provisionContentFixture} from "./content-store.mjs";
const ref=b=>({hash:H(b),size:b.length});
function fixture(t){
 const root=provisionContentFixture(),handles=[];
 const open=()=>{const h=openContentFixture(root);handles.push(h);return h;};
 t.after(()=>{for(const h of handles)h.close();rmSync(root,{recursive:true,force:true});});
 return {root,open,db:join(root,"content.sqlite")};
}
test("full binary retrieval and whole-file deduplication across reopen",t=>{
 const f=fixture(t),h=f.open(),b=Buffer.from([0,255,32,10]),r=ref(b);
 assert.equal(h.put(r,[b]).stored,1);assert.equal(h.put(r,[b.subarray(0,1),b.subarray(1)]).stored,0);
 h.close();const k=f.open(),parts=[];assert.equal(k.retrieve(r,x=>parts.push(x)).verified,true);assert.deepEqual(Buffer.concat(parts),b);
 assert.deepEqual({...k.stats()},{manifests:1,chunks:1,bytes:4});
});
test("changed aligned chunk reuses unchanged chunks independent of input segmentation",t=>{
 const f=fixture(t),h=f.open(),a=Buffer.alloc(CHUNK_BYTES,1),b=Buffer.alloc(CHUNK_BYTES,2),c=Buffer.alloc(CHUNK_BYTES,3);
 const first=Buffer.concat([a,b]),second=Buffer.concat([a,c]);
 h.put(ref(first),[first]);const result=h.put(ref(second),[second.subarray(0,7),second.subarray(7)]);
 assert.equal(result.stored,1);assert.equal(result.reused,1);assert.deepEqual({...h.stats()},{manifests:2,chunks:3,bytes:3*CHUNK_BYTES});
});
test("zero length is real content, not an absent file",t=>{
 const f=fixture(t),h=f.open(),r=ref(Buffer.alloc(0));h.put(r,[]);assert.equal(h.inspect(r).state,"verified");assert.equal(h.inspect(null).state,"blocked");assert.equal(h.stats().chunks,0);
});
test("wrong expected hash, length and interrupted source roll back inserted chunks",t=>{
 const f=fixture(t),h=f.open(),b=Buffer.alloc(CHUNK_BYTES+1,7),r=ref(b);
 assert.throws(()=>h.put({...r,hash:H("other")},[b]),/differs/);
 assert.throws(()=>h.put({...r,size:r.size-1},[b]),/exceeds/);
 assert.throws(()=>h.put(r,[b],()=>{throw Error("interrupted");}),/interrupted/);
 assert.deepEqual({...h.stats()},{manifests:0,chunks:0,bytes:0});
});
test("failure after commit retains verified content on reopen",t=>{
 const f=fixture(t),h=f.open(),b=Buffer.from("evidence"),r=ref(b);
 assert.throws(()=>h.put(r,[b],point=>{if(point==="after-commit")throw Error("interrupted");}),/interrupted/);
 h.close();assert.equal(f.open().inspect(r).state,"verified");
});
test("immutable records cannot be updated or deleted through ordinary SQL",t=>{
 const f=fixture(t),h=f.open(),b=Buffer.from("evidence");h.put(ref(b),[b]);
 const raw=new DatabaseSync(f.db);
 try{assert.throws(()=>raw.exec("UPDATE chunks SET bytes=x'00'"),/immutable/);assert.throws(()=>raw.exec("DELETE FROM manifests"),/immutable/);}finally{raw.close();}
});
test("corrupt chunk detected before any consumer output",t=>{
 const f=fixture(t),h=f.open(),b=Buffer.from("abc"),r=ref(b);h.put(r,[b]);
 const raw=new DatabaseSync(f.db);
 try{
  const sql=raw.prepare("SELECT sql FROM sqlite_schema WHERE name='chunks_update'").get().sql;
  raw.exec("DROP TRIGGER chunks_update; UPDATE chunks SET bytes=x'78797a';");raw.exec(sql);
 }finally{raw.close();}
 assert.equal(h.inspect(r).state,"blocked");let calls=0;assert.throws(()=>h.retrieve(r,()=>calls++),/corrupt/);assert.equal(calls,0);
 assert.throws(()=>h.put(r,[b]),/corrupt/);
});
test("missing store fails closed without replacement",t=>{
 const f=fixture(t);unlinkSync(f.db);assert.throws(()=>f.open());assert.equal(existsSync(f.db),false);
});
test("32 MiB streamed content retains bounded chunks and validates total hash",t=>{
 const f=fixture(t),h=f.open(),block=Buffer.alloc(CHUNK_BYTES,42),digest=(awaitHash=>awaitHash)(H(Buffer.alloc(32*1024*1024,42)));
 const r={hash:digest,size:32*1024*1024};
 function* stream(){for(let i=0;i<128;i++)yield block;}
 const result=h.put(r,stream());assert.equal(result.stored,1);assert.equal(result.reused,127);
 let total=0;h.retrieve(r,b=>{total+=b.length;assert.equal(H(b),H(block));});assert.equal(total,r.size);
});
