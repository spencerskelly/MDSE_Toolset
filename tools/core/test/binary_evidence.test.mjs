import test from "node:test";
import assert from "node:assert/strict";
import {retainedBinaryCreate} from "../src/binary_evidence.ts";
const meta={id:"TX-123-0123456789abcdef",actor:"synthetic-user",context:"Evidence",capability:"synthetic",at:"2026-12-07"};
const target="Reports/run/setup.png",base="_ops/Transactions/"+meta.id,bytes=new Uint8Array([0,255,12,44]);
function fixture(){
 const files=new Map(),records=new Map(),events=[];
 const host={read:async p=>files.get(p)??null,create:async(p,b)=>{assert(!files.has(p));events.push("create");files.set(p,b);},retain:async(p,b)=>{events.push("retain");files.set(p,b);},record:async(p,r)=>{events.push(p.endsWith("prepared.json")?"prepare":"finish");records.set(p,r);}};
 return {files,records,events,host};
}
test("retain and verify complete binary before publishing target",async()=>{
 const f=fixture();assert.equal((await retainedBinaryCreate(f.host,meta,target,bytes)).state,"completed");
 assert.deepEqual(f.events,["retain","prepare","create","finish"]);assert.deepEqual(f.files.get(target),bytes);
 const p=f.records.get(base+"/prepared.json");assert.equal(p.beforeHash,null);assert.equal(p.afterArchive,base+"/after.bin");assert.equal(p.afterSize,4);
});
test("existing destination and failed retained image never reach publication",async()=>{
 const f=fixture();f.files.set(target,new Uint8Array([1]));await assert.rejects(retainedBinaryCreate(f.host,meta,target,bytes),/Stale/);assert.equal(f.events.length,0);
 f.files.delete(target);f.host.retain=async()=>{};await assert.rejects(retainedBinaryCreate(f.host,meta,target,bytes),/readback/);assert.equal(f.files.has(target),false);
});
test("partial binary publication preserves intent and bytes; no rollback",async()=>{
 const f=fixture();f.host.create=async(p)=>{f.files.set(p,new Uint8Array([9]));throw Error("interrupted");};
 await assert.rejects(retainedBinaryCreate(f.host,meta,target,bytes),/held/);assert.deepEqual(f.files.get(target),new Uint8Array([9]));assert.equal(f.records.has(base+"/receipt.json"),false);
});
test("completion failure leaves verified target intact",async()=>{
 const f=fixture(),record=f.host.record;f.host.record=async(p,r)=>{if(p.endsWith("receipt.json"))throw Error("disk");await record(p,r);};
 await assert.rejects(retainedBinaryCreate(f.host,meta,target,bytes),/source verified/);assert.deepEqual(f.files.get(target),bytes);
});
test("protected, unsafe and empty payloads refuse writes",async()=>{
 const f=fixture();for(const p of ["../x.png","_ops/Transactions/x.bin","Reports/CON.png"])await assert.rejects(retainedBinaryCreate(f.host,meta,p,bytes),/Unsafe/);
 await assert.rejects(retainedBinaryCreate(f.host,meta,target,new Uint8Array()),/Unsafe/);assert.equal(f.events.length,0);
});

test("managed binary verification occurs before create, after create, and before receipt",async()=>{
 const f=fixture();
 f.host.verifyTarget=async(p,b)=>{f.events.push(b===null?"absent":"verify");assert.deepEqual(f.files.get(p)??null,b);};
 assert.equal((await retainedBinaryCreate(f.host,meta,target,bytes)).state,"completed");
 assert.deepEqual(f.events,["retain","prepare","absent","create","verify","verify","finish"]);
});
test("managed preflight refusal leaves prepared evidence but no published target",async()=>{
 const f=fixture();f.host.verifyTarget=async()=>{throw Error("flush refused");};
 await assert.rejects(retainedBinaryCreate(f.host,meta,target,bytes),/held/);
 assert.equal(f.files.has(target),false);assert.equal(f.records.has(base+"/prepared.json"),true);assert.equal(f.records.has(base+"/receipt.json"),false);
});
test("managed final persistence refusal preserves target and intent without receipt",async()=>{
 const f=fixture();let checks=0;
 f.host.verifyTarget=async(p,b)=>{assert.deepEqual(f.files.get(p)??null,b);if(++checks===3)throw Error("flush refused");};
 await assert.rejects(retainedBinaryCreate(f.host,meta,target,bytes),/completion receipt unavailable/);
 assert.deepEqual(f.files.get(target),bytes);assert.equal(f.records.has(base+"/prepared.json"),true);assert.equal(f.records.has(base+"/receipt.json"),false);
});
