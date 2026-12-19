import test from "node:test";
import assert from "node:assert/strict";
import {browserGuardedCompareWrite,browserReadWithRetry} from "../src/workspace_guard.ts";
const stateError=()=>Object.assign(Error("state changed"),{name:"InvalidStateError"});
const sleep=async(_ms:number)=>{};
function host(initial:string|null="before"){
 let current=initial, attempts=0, retries=0,refreshes=0;
 const o={path:"BOM/5914673 B.md",expected:initial,next:"after",read:async()=>current,equal:(a:string,b:string)=>a===b,
 mutate:async()=>{attempts++;current="after";},pause:sleep,refresh:()=>{refreshes++;},onRetry:()=>{retries++;}};
 return {o,stats:()=>({current,attempts,retries,refreshes}),set:(v:string|null)=>{current=v;},inc:()=>{attempts++;}};
}
test("a metadata-only filesystem-state conflict retries only with original bytes unchanged",async()=>{
 const h=host();h.o.mutate=async()=>{h.inc();if(h.stats().attempts===1)throw stateError();h.set("after");};
 await browserGuardedCompareWrite(h.o);assert.deepEqual(h.stats(),{current:"after",attempts:2,retries:1,refreshes:1});
});
test("a failed close that actually committed exact proposed bytes is not rewritten",async()=>{
 const h=host();h.o.mutate=async()=>{h.inc();h.set("after");throw stateError();};
 await browserGuardedCompareWrite(h.o);assert.equal(h.stats().attempts,1);assert.equal(h.stats().current,"after");
});
test("unexpected external edit during failed write is preserved and never retried",async()=>{
 const h=host();h.o.mutate=async()=>{h.inc();h.set("external");throw stateError();};
 await assert.rejects(browserGuardedCompareWrite(h.o),/Unexpected content/);assert.equal(h.stats().attempts,1);assert.equal(h.stats().current,"external");
});
test("a race after retry observation is rechecked before next mutation",async()=>{
 const h=host();h.o.mutate=async()=>{h.inc();throw stateError();};h.o.onRetry=()=>h.set("external");
 await assert.rejects(browserGuardedCompareWrite(h.o),/Target changed/);assert.equal(h.stats().attempts,1);
});
test("a partial new file is unexpected, not overwritten or removed",async()=>{
 const h=host(null);h.o.mutate=async()=>{h.inc();h.set("");throw stateError();};
 await assert.rejects(browserGuardedCompareWrite(h.o),/Unexpected content/);assert.equal(h.stats().current,"");
});
test("non-transient permission failure and retry exhaustion stop",async()=>{
 const h=host();h.o.mutate=async()=>{h.inc();throw Object.assign(Error("permission"),{name:"NotAllowedError"});};
 await assert.rejects(browserGuardedCompareWrite(h.o),/permission/);assert.equal(h.stats().attempts,1);
 const h2=host();h2.o.mutate=async()=>{h2.inc();throw stateError();};
 await assert.rejects(browserGuardedCompareWrite({...h2.o,maxRetries:2}),/3 attempt/);assert.equal(h2.stats().attempts,3);assert.equal(h2.stats().current,"before");
});
test("transient read errors reacquire state; permission errors are never retried",async()=>{
 let n=0,r=0;const result=await browserReadWithRetry(async()=>{if(++n===1)throw stateError();return "fresh";},sleep,()=>{r++;});
 assert.equal(result,"fresh");assert.equal(n,2);assert.equal(r,1);
 await assert.rejects(browserReadWithRetry(async()=>{throw Error("denied");},sleep,()=>{r++;}),/denied/);assert.equal(r,1);
});
