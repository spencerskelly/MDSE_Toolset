import test from "node:test";
import assert from "node:assert/strict";
import {loadSqlJsNode} from "../src/sqljs_node.ts";
import {userDbPath,userDbAppend,userDbQuery,userDbCompare,userDbAppendTransaction} from "../src/user_databases.ts";
const SQL=await loadSqlJsNode(),type="review-observation";
const record=(author,id="id1",text="Check source")=>({id,author,targetUid:"synthetic-uid",notePath:"Synthetic.md",text,at:"2026-12-06T00:00:00Z"});
test("separate owner/type shards, append only, combined query preserves provenance and duplicates",()=>{
 const a=userDbAppend(SQL,type,"owner-a",null,record("owner-a"));
 const b=userDbAppend(SQL,type,"owner-b",null,record("owner-b"));
 const pathA=userDbPath(type,"owner-a"),pathB=userDbPath(type,"owner-b");
 const a2=userDbAppend(SQL,type,"owner-a",a,record("owner-a","id2","Other"));
 const q=userDbQuery(SQL,type,[{path:pathA,bytes:a2},{path:pathB,bytes:b}]);
 assert.equal(q.sources,2);assert.equal(q.rows.length,3);assert.equal(q.rows.filter(r=>r.duplicateId&&r.duplicateObservation).length,2);
 assert.equal(q.rows.filter(r=>r.source===pathA).length,2);assert.equal(q.issues.length,0);
 assert.throws(()=>userDbAppend(SQL,type,"owner-a",a,record("owner-a")),/UNIQUE/);
});
test("wrong owner, unsafe path, corrupt and future schema files are not reset",()=>{
 const a=userDbAppend(SQL,type,"owner-a",null,record("owner-a"));
 assert.throws(()=>userDbAppend(SQL,type,"owner-b",a,record("owner-b")),/owner/);
 assert.throws(()=>userDbAppend(SQL,type,"owner-a",a,record("owner-b")),/owner/);
 assert.throws(()=>userDbPath(type,"../bad"),/owner/);
 const q=userDbQuery(SQL,type,[{path:userDbPath(type,"owner-b"),bytes:a},{path:userDbPath(type,"owner-c"),bytes:new Uint8Array([1,2,3])},{path:userDbPath(type,"owner-a"),bytes:a}]);
 assert.equal(q.sources,1);assert.equal(q.rows.length,1);assert.equal(q.issues.length,2);
 const db=new SQL.Database(a);db.run("UPDATE meta SET value='99' WHERE key='schema_version'");const future=db.export();db.close();
 assert.throws(()=>userDbAppend(SQL,type,"owner-a",future,record("owner-a","id2")),/schema version/);
});

test("append-only shard comparison retains independent records and blocks identity collisions or deletion",()=>{
 const owner="owner-a",base=userDbAppend(SQL,type,owner,null,record(owner));
 const first=userDbAppend(SQL,type,owner,base,record(owner,"id2","First"));
 const second=userDbAppend(SQL,type,owner,base,record(owner,"id3","Second"));
 const ok=userDbCompare(SQL,type,owner,base,first,second);
 assert.deepEqual(ok.candidateRecords.map(r=>r.id),["id1","id2","id3"]);assert.equal(ok.issues.length,0);
 const collision=userDbAppend(SQL,type,owner,base,record(owner,"id2","Competing"));
 assert.equal(userDbCompare(SQL,type,owner,base,first,collision).candidateRecords,null);
 assert.equal(userDbCompare(SQL,type,owner,base,null,second).candidateRecords,null);
 const db=new SQL.Database(base);db.run("UPDATE records SET text='changed' WHERE id='id1'");const modified=db.export();db.close();
 assert.equal(userDbCompare(SQL,type,owner,base,modified,second).candidateRecords,null);
});

const owner="owner-a",shard=userDbPath(type,owner),meta={id:"TX-123-0123456789abcdef",actor:owner,context:"Synthetic append",capability:"synthetic",at:"2026-12-07"};
const journal="_ops/Transactions/"+meta.id;
function txFixture(existing=true){
 const prior=existing?userDbAppend(SQL,type,owner,null,record(owner)):null,files=new Map(prior?[[shard,prior]]:[]),events=[],records=new Map();
 const host={read:async p=>files.get(p)??null,retain:async(p,b)=>{assert(!files.has(p));files.set(p,b);events.push(p.split("/").at(-1));},record:async(p,r)=>{records.set(p,r);events.push(p.split("/").at(-1));},compareWrite:async(p,b,n)=>{assert.deepEqual(files.get(p)??null,b);files.set(p,n);events.push("write");}};
 const execute=()=>userDbAppendTransaction(SQL,host,type,owner,meta,record(owner,meta.id,"New observation"));
 return {files,events,records,host,prior,execute};
}
test("append transaction retains full before and after images before publication",async()=>{
 const f=txFixture();await f.execute();
 assert.deepEqual(f.events,["before.db","after.bin","prepared.json","write","receipt.json"]);
 assert.deepEqual(f.files.get(journal+"/before.db"),f.prior);
 assert.deepEqual(f.files.get(journal+"/after.bin"),f.files.get(shard));
 const q=userDbQuery(SQL,type,[{path:shard,bytes:f.files.get(shard)}]);
 assert.equal(q.rows.length,2);assert.equal(q.issues.length,0);
});
test("new shard records explicit absence and retains intended image",async()=>{
 const f=txFixture(false);await f.execute();
 assert.deepEqual(f.events,["after.bin","prepared.json","write","receipt.json"]);
 const p=f.records.get(journal+"/prepared.json");
 assert.equal(p.beforeHash,null);assert.equal(p.beforeArchive,null);assert.equal(p.beforeSize,null);
});
test("failed retained image readback blocks before publication",async()=>{
 const f=txFixture(),retain=f.host.retain;
 f.host.retain=async(p,b)=>{await retain(p,p.endsWith("after.bin")?new Uint8Array([1]):b);};
 await assert.rejects(f.execute(),/readback/);assert.deepEqual(f.files.get(shard),f.prior);assert(!f.events.includes("write"));
});
test("partial append preserves both complete images and leaves no receipt",async()=>{
 const f=txFixture();f.host.compareWrite=async p=>{f.files.set(p,new Uint8Array([2]));throw Error("interrupted");};
 await assert.rejects(f.execute(),/held/);assert.deepEqual(f.files.get(shard),new Uint8Array([2]));assert.deepEqual(f.files.get(journal+"/before.db"),f.prior);assert(f.files.has(journal+"/after.bin"));assert(!f.records.has(journal+"/receipt.json"));
});
test("wrong owner or empty existing shard blocks before retaining evidence",async()=>{
 const f=txFixture();
 await assert.rejects(userDbAppendTransaction(SQL,f.host,type,owner,{...meta,actor:"owner-b"},record(owner,meta.id)),/owner mismatch/);
 f.files.set(shard,new Uint8Array());await assert.rejects(f.execute(),/size limit/);assert.equal(f.events.length,0);
});

test("managed shard verifies baseline and intended bytes before terminal receipt",async()=>{
 const f=txFixture();f.host.verifyTarget=async(p,b)=>{assert.deepEqual(f.files.get(p)??null,b);f.events.push("verify");};
 await f.execute();
 assert.deepEqual(f.events,["before.db","after.bin","prepared.json","verify","write","verify","verify","receipt.json"]);
});
test("managed shard verification failure leaves full retained images without receipt",async()=>{
 const f=txFixture();let count=0;f.host.verifyTarget=async(p,b)=>{assert.deepEqual(f.files.get(p)??null,b);if(++count===3)throw Error("synthetic flush refusal");};
 await assert.rejects(f.execute(),/completion receipt unavailable/);
 assert.deepEqual(f.files.get(shard),f.files.get(journal+"/after.bin"));
 assert.deepEqual(f.files.get(journal+"/before.db"),f.prior);
 assert(f.records.has(journal+"/prepared.json"));assert(!f.records.has(journal+"/receipt.json"));
});
test("managed shard baseline verification refusal blocks primary write",async()=>{
 const f=txFixture();f.host.verifyTarget=async()=>{throw Error("synthetic unsafe baseline");};
 await assert.rejects(f.execute(),/held/);
 assert.deepEqual(f.files.get(shard),f.prior);assert(!f.events.includes("write"));assert(!f.records.has(journal+"/receipt.json"));
});
