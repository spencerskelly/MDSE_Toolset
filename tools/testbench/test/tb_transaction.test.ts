import test from "node:test";
import assert from "node:assert/strict";
import {tbTransactionWrites,tbExecuteTextTransaction,tbUndoWrites} from "../src/tb_transaction.ts";
import type {TxAdapter,TxMeta} from "../../core/src/transaction.ts";
const meta=(id:string):TxMeta=>({id,actor:"synthetic-user",context:"Testbench report",capability:"synthetic",at:"2026-12-07"});
function fixture(){
 const files=new Map<string,string>([["Reports/A.md","old"]]),events:string[]=[],journal:unknown[]=[];
 const adapter:TxAdapter<string>={read:async p=>files.get(p)??null,equal:(a,b)=>a===b,prepare:async(m,w)=>{events.push("prepare");journal.push({m,w});},finish:async r=>{events.push("finish");journal.push(r);},compareWrite:async(p,e,n)=>{assert.equal(files.get(p)??null,e);events.push(p);if(n===null)files.delete(p);else files.set(p,n);}};
 return {files,events,journal,adapter};
}
const plan=()=>({summary:"Save report",problems:[],writes:[{path:"Reports/A.md",before:"old",after:"new"},{path:"Reports/B.md",before:null,after:"created"}]});
test("report creation and modification use shared intent and undo is a separate transaction",async()=>{
 const f=fixture(),writes=tbTransactionWrites(plan());
 await tbExecuteTextTransaction(f.adapter,meta("operation-1"),writes);
 assert.deepEqual(f.events,["prepare","Reports/A.md","Reports/B.md","finish"]);
 await tbExecuteTextTransaction(f.adapter,meta("operation-2"),tbUndoWrites(writes));
 assert.deepEqual([...f.files],[["Reports/A.md","old"]]);assert.equal(f.journal.length,4);
 assert.deepEqual(f.events.slice(4),["prepare","Reports/B.md","Reports/A.md","finish"]);
});
test("stale undo refuses every mutation",async()=>{
 const f=fixture(),writes=tbTransactionWrites(plan());
 await tbExecuteTextTransaction(f.adapter,meta("operation-1"),writes);f.files.set("Reports/A.md","other");
 await assert.rejects(tbExecuteTextTransaction(f.adapter,meta("operation-2"),tbUndoWrites(writes)),/Stale/);
 assert.equal(f.files.get("Reports/B.md"),"created");assert.equal(f.journal.length,2);
});
test("partial report write remains intact and no terminal receipt is fabricated",async()=>{
 const f=fixture(),write=f.adapter.compareWrite;f.adapter.compareWrite=async(p,e,n)=>{if(p.endsWith("B.md")){f.files.set(p,"partial");throw Error("disk failure");}await write(p,e,n);};
 await assert.rejects(tbExecuteTextTransaction(f.adapter,meta("operation-1"),tbTransactionWrites(plan())),/held/);
 assert.equal(f.files.get("Reports/A.md"),"new");assert.equal(f.files.get("Reports/B.md"),"partial");assert.equal(f.journal.length,1);
});
test("unsafe, duplicate, evidence paths and no-op plans are rejected",()=>{
 for(const path of ["../x.md","_ops/Transactions/fake.md","Reports/CON.md","Reports/A.pdf"]){
  assert.throws(()=>tbTransactionWrites({...plan(),writes:[{path,before:null,after:"new"}]}),/Invalid/);
 }
 assert.throws(()=>tbTransactionWrites({...plan(),writes:[...plan().writes,{path:"reports/a.md",before:null,after:"x"}]}),/Duplicate/);
 assert.throws(()=>tbTransactionWrites({...plan(),writes:[{path:"Reports/A.md",before:"old",after:"old"}]}),/Nothing/);
});
test("unavailable evidence and completion failure are not hidden",async()=>{
 const f=fixture(),writes=tbTransactionWrites(plan());f.adapter.prepare=async()=>{throw Error("unavailable");};
 await assert.rejects(tbExecuteTextTransaction(f.adapter,meta("operation-1"),writes),/unavailable/);assert.equal(f.files.get("Reports/A.md"),"old");
 f.adapter.prepare=async()=>{};f.adapter.finish=async()=>{throw Error("receipt failed");};
 await assert.rejects(tbExecuteTextTransaction(f.adapter,meta("operation-2"),writes),/source verified/);assert.equal(f.files.get("Reports/A.md"),"new");
});
