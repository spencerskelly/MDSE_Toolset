import test from "node:test";
import assert from "node:assert/strict";
import {browserCreateWithRetry} from "../src/workspace_guard.ts";
const stateError=()=>Object.assign(Error("state changed"),{name:"InvalidStateError"});
function host(){
 let entry:{id:number;data:string}|null=null, writes=0, creates=0;
 const o={path:"BOM/new.md",next:"proposed",lookup:async()=>entry,create:async()=>{creates++;return entry={id:creates,data:""};},
 sameEntry:async(a:{id:number},b:{id:number})=>a.id===b.id,read:async(h:{data:string})=>h.data,empty:(s:string)=>s==="",
 equal:(a:string,b:string)=>a===b,write:async(h:{data:string})=>{writes++;h.data="proposed";},pause:async(_ms:number)=>{},refresh:()=>{}};
 return {o,stats:()=>({entry,writes,creates}),set:(v:typeof entry)=>{entry=v;},inc:()=>{writes++;}};
}
test("failed first write leaving its own empty placeholder retries without creating again",async()=>{
 const h=host();h.o.write=async e=>{h.inc();if(h.stats().writes===1)throw stateError();e.data="proposed";};
 await browserCreateWithRetry(h.o);assert.deepEqual(h.stats(),{entry:{id:1,data:"proposed"},writes:2,creates:1});
});
test("failed close with complete new content is recognized without rewriting",async()=>{
 const h=host();h.o.write=async e=>{h.inc();e.data="proposed";throw stateError();};
 await browserCreateWithRetry(h.o);assert.equal(h.stats().writes,1);
});
test("preexisting empty target is never adopted",async()=>{
 const h=host();h.set({id:99,data:""});await assert.rejects(browserCreateWithRetry(h.o),/appeared/);assert.equal(h.stats().writes,0);
});
test("failed creation without returned handle never adopts resulting empty target",async()=>{
 const h=host();h.o.create=async()=>{h.set({id:99,data:""});throw stateError();};
 await assert.rejects(browserCreateWithRetry(h.o),/appeared/);assert.equal(h.stats().writes,0);
});
test("unexpected nonempty content and changed entry identity are preserved",async()=>{
 for(const replacement of [{id:1,data:"external"},{id:99,data:""}]){
  const h=host();h.o.write=async()=>{h.inc();h.set(replacement);throw stateError();};
  await assert.rejects(browserCreateWithRetry(h.o),/preserved/);assert.equal(h.stats().writes,1);assert.deepEqual(h.stats().entry,replacement);
 }
});
test("repeated transient error is bounded and leaves ambiguous placeholder for review",async()=>{
 const h=host();h.o.write=async()=>{h.inc();throw stateError();};
 await assert.rejects(browserCreateWithRetry({...h.o,maxRetries:2}),/state changed/);
 assert.equal(h.stats().writes,3);assert.deepEqual(h.stats().entry,{id:1,data:""});
});
