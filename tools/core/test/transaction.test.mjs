import test from "node:test";
import assert from "node:assert/strict";
import {txExecute,txRecover,txValidate} from "../src/transaction.ts";
const meta={id:"synthetic-tx",actor:"test",context:"synthetic",capability:"test CAS",at:"2026-12-06"};
const harness=(entries=[["a.md","before"]])=>{
 const files=new Map(entries), journal=[], log=[];
 const adapter={read:async p=>files.get(p)??null,equal:(a,b)=>a===b,prepare:async(m,w)=>journal.push({m,w}),finish:async r=>journal.push(r),compareWrite:async(p,e,n)=>{assert.equal(files.get(p)??null,e);log.push(p);if(n===null)files.delete(p);else files.set(p,n)}};
 return {files,journal,log,adapter};
};
test("verified create replace delete, durable intent precedes mutations",async()=>{
 const h=harness([["a.md","before"],["c.md","delete"]]);const writes=[{path:"a.md",before:"before",after:"after"},{path:"b.md",before:null,after:"new"},{path:"c.md",before:"delete",after:null}];
 const r=await txExecute(h.adapter,meta,writes);assert.equal(r.state,"completed");assert.deepEqual([...h.files],[["a.md","after"],["b.md","new"]]);assert.equal(h.journal.length,2);
});
test("stale baseline, unsafe or duplicate paths and unavailable journal prevent writes",async()=>{
 const h=harness();await assert.rejects(txExecute(h.adapter,meta,[{path:"a.md",before:"stale",after:"new"}]),/Stale/);assert.equal(h.log.length,0);
 assert.throws(()=>txValidate([{path:"A.md"},{path:"a.md"}]),/Duplicate/);assert.throws(()=>txValidate([{path:"../a"}]),/Unsafe/);
 h.adapter.prepare=async()=>{throw Error("journal unavailable")};await assert.rejects(txExecute(h.adapter,meta,[{path:"a.md",before:"before",after:"new"}]),/journal unavailable/);assert.equal(h.log.length,0);
});
test("rollback only exact postimages; third-party changes and partial writes preserved",async()=>{
 const h=harness([["a.md","before"],["b.md","old"]]);const write=h.adapter.compareWrite;h.adapter.compareWrite=async(p,e,n)=>{if(p==="b.md"&&n==="next"){h.files.set("a.md","third-party");h.files.set("b.md","partial");throw Error("injected");}await write(p,e,n);};
 await assert.rejects(txExecute(h.adapter,meta,[{path:"a.md",before:"before",after:"after"},{path:"b.md",before:"old",after:"next"}]),/conflict/);assert.equal(h.files.get("a.md"),"third-party");assert.equal(h.files.get("b.md"),"partial");assert.equal(h.journal.at(-1).conflicts.length,2);
});
test("rollback restores exact transaction state and never deletes an unexpected file",async()=>{
 const h=harness();const write=h.adapter.compareWrite;h.adapter.compareWrite=async(p,e,n)=>{if(p==="fail.md")throw Error("injected");await write(p,e,n);};
 await assert.rejects(txExecute(h.adapter,meta,[{path:"a.md",before:"before",after:"after"},{path:"b.md",before:null,after:"new"},{path:"fail.md",before:null,after:"new"}]),/recovered/);
 assert.deepEqual([...h.files],[["a.md","before"]]);assert.deepEqual(await txRecover(h.adapter,[{path:"a.md",before:null,after:"other"}]),["a.md: unexpected content preserved"]);
});
test("completion receipt failure preserves verified source and prepared evidence",async()=>{
 const h=harness();h.adapter.finish=async()=>{throw Error("disk")};await assert.rejects(txExecute(h.adapter,meta,[{path:"a.md",before:"before",after:"after"}]),/source verified/);assert.equal(h.files.get("a.md"),"after");assert.equal(h.journal.length,1);
});

test("final readback catches earlier target drift and preserves external edit",async()=>{
 const h=harness([["a.md","before"],["b.md","old"]]);
 h.adapter.progress=async(n)=>{if(n===2)h.files.set("a.md","external edit");};
 await assert.rejects(txExecute(h.adapter,meta,[{path:"a.md",before:"before",after:"after"},{path:"b.md",before:"old",after:"next"}]),/Final transaction readback changed/);
 assert.equal(h.files.get("a.md"),"external edit");assert.equal(h.files.get("b.md"),"old");
 assert.equal(h.journal.at(-1).state,"conflict");
});

test("hold mode preserves completed and partial targets and leaves intent unresolved",async()=>{
 const h=harness([["a.md","before"],["b.md","old"]]);
 const write=h.adapter.compareWrite;h.adapter.compareWrite=async(p,e,n)=>{if(p==="b.md"){h.files.set(p,"partial");throw Error("write interrupted");}await write(p,e,n);};
 await assert.rejects(txExecute(h.adapter,meta,[{path:"a.md",before:"before",after:"after"},{path:"b.md",before:"old",after:"next"}],"hold"),/held/);
 assert.equal(h.files.get("a.md"),"after");assert.equal(h.files.get("b.md"),"partial");assert.equal(h.journal.length,1);
});
test("hold mode does not write when intent creation fails",async()=>{
 const h=harness();h.adapter.prepare=async()=>{throw Error("durability unavailable");};
 await assert.rejects(txExecute(h.adapter,meta,[{path:"a.md",before:"before",after:"after"}],"hold"),/durability/);
 assert.equal(h.log.length,0);
});
