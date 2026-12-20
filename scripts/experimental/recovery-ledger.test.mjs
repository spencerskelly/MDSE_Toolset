import test from "node:test";
import assert from "node:assert/strict";
import {inspectRecoveryLedger,recoveryHash,recoveryIntentHash} from "./recovery-ledger.mjs";
const vaultId="synthetic-vault",a="Parts/A.md",b="Parts/B.md",c="Parts/C.md";
const H=s=>s===null?null:recoveryHash(s),target=(path,before,after)=>({path,before:H(before),after:H(after)});
const intent=(seq,targets)=>({schema:1,vaultId,seq,id:"operation-"+seq,targets});
const row=(i,state="completed")=>({intent:i,receipt:state===null?null:{schema:1,id:i.id,intentHash:recoveryIntentHash(i),state,verified:i.targets.map(t=>({path:t.path,hash:state==="completed"?t.after:t.before}))}});
const run=(entries,values,readHash=async p=>H(values[p]??null))=>inspectRecoveryLedger({vaultId,entries,readHash});
test("later committed modification supersedes earlier receipt",async()=>{
 const result=await run([row(intent(1,[target(a,"old","middle"),target(b,null,"b")])),row(intent(2,[target(a,"middle","new")]))],{[a]:"new",[b]:"b"});
 assert.equal(result.state,"consistent");assert.deepEqual(result.targets.map(x=>[x.path,x.seq,x.state]),[[a,2,"matches"],[b,1,"matches"]]);
});
test("completed receipt cannot conceal missing or reverted target",async()=>{
 for(const value of [null,"old","external"]){
  const result=await run([row(intent(1,[target(a,"old","new")]))],{[a]:value});
  assert.equal(result.state,"blocked");assert.equal(result.targets[0].state,"unexpected");
 }
});
test("create and delete use null as absence, not an empty file",async()=>{
 const entries=[row(intent(1,[target(a,null,"")])),row(intent(2,[target(a,"",null)]))];
 assert.equal((await run(entries,{})).state,"consistent");
 assert.equal((await run(entries,{[a]:""})).state,"blocked");
});
test("all pending states block, even when every target matches",async()=>{
 const entries=[row(intent(1,[target(a,"old","new"),target(b,null,"b")]),null)];
 for(const [values,state] of [[{[a]:"old"},"before"],[{[a]:"new",[b]:"b"},"after"],[{[a]:"new"},"mixed"],[{[a]:"external"},"unexpected"]]){
  const result=await run(entries,values);
  assert.equal(result.state,"blocked");assert.equal(result.pending.state,state);
 }
});
test("pending target supersedes previous expectation but leaves independent targets checked",async()=>{
 const entries=[row(intent(1,[target(a,null,"old"),target(b,null,"b")])),row(intent(2,[target(a,"old","new")]),null)];
 const result=await run(entries,{[a]:"new",[b]:"changed"});
 assert.equal(result.pending.state,"after");assert.equal(result.targets.length,1);assert.equal(result.targets[0].path,b);assert.equal(result.targets[0].state,"unexpected");
});
test("recovered receipt must verify all original witnesses",async()=>{
 const i=intent(1,[target(a,"old","new"),target(b,null,"b")]);
 assert.equal((await run([row(i,"recovered")],{[a]:"old"})).state,"consistent");
 const corrupt=row(i,"recovered");corrupt.receipt.verified[0].hash=H("new");
 assert.equal((await run([corrupt],{[a]:"new"})).state,"blocked");
});
test("incomplete, mismatched or malformed receipts block before target read",async()=>{
 const i=intent(1,[target(a,"old","new")]);
 for(const mutation of [r=>r.receipt.verified=[],r=>r.receipt.intentHash=H("wrong"),r=>r.receipt.state="conflict",r=>delete r.receipt]){
  const r=row(i);mutation(r);let reads=0;
  const result=await run([r],{},async()=>{reads++;return null;});
  assert.equal(result.state,"blocked");assert.equal(reads,0);
 }
});
test("sequence, duplicate ID, discontinuity and later operation after pending are rejected",async()=>{
 const first=row(intent(1,[target(a,"old","new")]));
 const duplicate=intent(2,[target(a,"new","next")]);duplicate.id=first.intent.id;
 for(const entries of [[row(intent(2,[target(a,"old","new")]))],[first,row(duplicate)],[first,row(intent(2,[target(a,"wrong","next")]))],[row(first.intent,null),row(intent(2,[target(b,null,"b")]))]]){
  assert.equal((await run(entries,{})).state,"blocked");
 }
});
test("case aliases, traversal, reserved names and other vault identities are rejected",async()=>{
 const first=row(intent(1,[target(a,"old","new")]));
 assert.equal((await run([first,row(intent(2,[target("parts/a.md","new","next")]))],{})).state,"blocked");
 for(const path of ["../outside.md","Parts/CON.txt","Parts/a. ","Parts\\bad.md","/absolute.md"]){
  const i=intent(1,[target(path,null,"x")]);
  assert.equal((await run([{intent:i,receipt:null}],{})).state,"blocked");
 }
 const other=intent(1,[target(a,null,"x")]);other.vaultId="another-vault";
 assert.equal((await run([{intent:other,receipt:null}],{})).state,"blocked");
});
test("read errors and invalid hashes never become absent witnesses",async()=>{
 const entries=[row(intent(1,[target(a,"old",null)]))];
 for(const reader of [async()=>{throw Error("access denied");},async()=>undefined,async()=>"bad"]){
  const result=await run(entries,{},reader);assert.equal(result.state,"blocked");assert.equal(result.targets[0].state,"held");
 }
});
test("inspection is read-only and reads each latest path once",async()=>{
 const entries=[row(intent(1,[target(a,"old","middle"),target(c,null,"c")])),row(intent(2,[target(a,"middle","new")]))];
 const prior=JSON.stringify(entries),reads=[];
 const result=await run(entries,{},async p=>{reads.push(p);return H(p===a?"new":"c");});
 assert.equal(result.state,"consistent");assert.equal(JSON.stringify(entries),prior);assert.deepEqual(reads,[a,c]);
});
