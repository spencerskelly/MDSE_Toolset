import test from "node:test";
import assert from "node:assert/strict";
import {localDbSnapshots,localDbRecoveryRoot,listLocalDbCheckpoints,inspectLocalDbCheckpoint} from "../src/local_db_snapshots.ts";
import {MdseDb} from "../src/mdse_db.ts";
import {loadSqlJsNode} from "../src/sqljs_node.ts";
import {createHash} from "node:crypto";
const path=".mdse/workbench.db",b=s=>new TextEncoder().encode(s),decode=b=>new TextDecoder().decode(b);
function fixture(initial="original"){
 const files=new Map(initial===null?[]:[[path,b(initial)]]),events=[];
 const host={read:async p=>files.get(p)??null,retain:async(p,v)=>{assert(!files.has(p));files.set(p,v);events.push("archive");},write:async(p,v)=>{files.set(p,v);events.push("write");}};
 const s=localDbSnapshots(host,path,files.get(path)??null,"draft-1");
 return {files,events,host,s};
}
test("first save archives original and intended content; derived-only changes do not add checkpoints",async()=>{
 const f=fixture();await f.s.save(b("first"),"draft-1");assert.deepEqual(f.events,["archive","archive","write"]);
 await f.s.save(b("derived"),"draft-1");assert.deepEqual(f.events.slice(3),["write"]);
 await f.s.save(b("draft-change"),"draft-2");assert.deepEqual(f.events.slice(4),["archive","archive","write"]);
 assert.equal(decode(f.files.get(path)),"draft-change");
});
test("new database is retained before first write",async()=>{
 const f=fixture(null);await f.s.save(b("new"),"draft-1");assert.deepEqual(f.events,["archive","write"]);
});
test("intervening disk changes block without overwriting or archiving external state",async()=>{
 const f=fixture();f.files.set(path,b("external"));
 await assert.rejects(f.s.save(b("next"),"draft-2"),/changed since load/);assert.equal(f.events.length,0);assert.equal(decode(f.files.get(path)),"external");
});
test("partial primary write preserves full original and next checkpoint; retry holds",async()=>{
 const f=fixture();f.host.write=async(p)=>{f.files.set(p,b("partial"));throw Error("disk failure");};
 await assert.rejects(f.s.save(b("next"),"draft-2"),/disk failure/);
 const archives=[...f.files].filter(([p])=>p.startsWith(localDbRecoveryRoot(path)+"/")).map(([,v])=>decode(v)).sort();
 assert.deepEqual(archives,["next","original"]);
 await assert.rejects(f.s.save(b("newer"),"draft-3"),/changed since load/);assert.equal(decode(f.files.get(path)),"partial");
});
test("failed archive readback prevents primary mutation",async()=>{
 const f=fixture();f.host.retain=async()=>{};await assert.rejects(f.s.save(b("next"),"draft-2"),/missing or corrupt/);assert.equal(decode(f.files.get(path)),"original");
});
test("reject unsupported database path",()=>{assert.throws(()=>localDbRecoveryRoot("_ops/Databases/user.db"),/Unsupported/);});

const SQL=await loadSqlJsNode();
const schema={name:"local-recovery-test",version:1,tables:[{name:"drafts",kept:true,columns:["id TEXT PRIMARY KEY","json TEXT"]},{name:"derived",columns:["id TEXT PRIMARY KEY"]}]};
function recoveryFixture(){
 const db=new MdseDb(SQL,schema,null,true);
 db.put("drafts",{id:"d1",json:'{"value":"unsaved"}'});db.put("derived",{id:"index"});
 const bytes=db.export();db.close();
 const hash=createHash("sha256").update(bytes).digest("hex"),rel=localDbRecoveryRoot(path)+"/"+hash+".db";
 const files=new Map([[rel,bytes]]),host={read:async p=>files.get(p)??null,list:async()=>({files:[...files.keys()],folders:[]})};
 return {host,files,rel,bytes,open:b=>new MdseDb(SQL,schema,b,true)};
}
test("checkpoint naming matches independent SHA-256 and recovery exports only kept records",async()=>{
 const f=recoveryFixture(),rows=await listLocalDbCheckpoints(f.host,path);
 assert.deepEqual(rows,{candidates:[f.rel],held:[]});
 const report=await inspectLocalDbCheckpoint(f.host,path,f.rel,f.open);
 assert.equal(report.authorizesWrite,false);assert.equal(report.drafts,1);
 assert.deepEqual(JSON.parse(report.json).tables,[{name:"drafts",rows:[{id:"d1",json:'{"value":"unsaved"}'}]}]);
 assert.deepEqual(f.files.get(f.rel),f.bytes);
});
test("recovery holds invalid names and corrupt or wrong-schema checkpoints",async()=>{
 const f=recoveryFixture(),invalid=localDbRecoveryRoot(path)+"/unexpected.db";f.files.set(invalid,f.bytes);
 assert.deepEqual((await listLocalDbCheckpoints(f.host,path)).held,[invalid]);
 await assert.rejects(inspectLocalDbCheckpoint(f.host,path,invalid,f.open),/Invalid/);
 await assert.rejects(inspectLocalDbCheckpoint(f.host,path,f.rel,b=>new MdseDb(SQL,{...schema,name:"foreign"},b,true)),/identity/);
 f.files.set(f.rel,new Uint8Array([1,2,3]));await assert.rejects(inspectLocalDbCheckpoint(f.host,path,f.rel,f.open),/corrupt/);
});
test("checkpoint mutation during verification invalidates export",async()=>{
 const f=recoveryFixture();let reads=0;
 f.host.read=async()=>++reads===1?f.bytes:new Uint8Array([1]);
 await assert.rejects(inspectLocalDbCheckpoint(f.host,path,f.rel,f.open),/changed during inspection/);
});
