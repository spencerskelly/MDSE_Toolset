import test from "node:test";
import assert from "node:assert/strict";
import {SyncController, SyncGate} from "../src/sync_controller.ts";

const head = "a".repeat(40), other = "b".repeat(40);
function fixture() {
  const local = {branch:"shared", head, upstream:"origin/shared", upstreamHead:head,
    ahead:0, behind:0, dirty:false, unmerged:false, operations:[], blockers:[]};
  const f = {local, remote:{kind:"observed",head}, reads:0, probes:0, timers:new Map(), next:0, statuses:[]};
  f.gate = new SyncGate();
  f.host = {
    inspect:async()=>{f.reads++;return {...f.local};},
    observe:async()=>{f.probes++;return f.remote;},
    now:()=>new Date("2026-12-06T00:00:00Z"),
    schedule:(callback,ms)=>{const id=++f.next;f.timers.set(id,{callback:()=>{f.timers.delete(id);callback();},ms});return()=>f.timers.delete(id);},
    changed:s=>f.statuses.push(s)
  };
  f.controller=new SyncController(f.host,f.gate);
  return f;
}
test("manual check verifies remote HEAD, checks local again and does not schedule when disabled",async()=>{
  const f=fixture(), r=await f.controller.checkNow();
  assert.equal(r.phase,"current");assert.equal(r.remoteHead,head);assert.equal(f.reads,2);
  assert.equal(f.probes,1);assert.equal(f.gate.active,null);assert.equal(f.timers.size,0);
});
test("configured periodic cadence, offline recovery and stop",async()=>{
  const f=fixture();f.controller.start();
  assert.equal([...f.timers.values()][0].ms,60000);
  f.controller.configure(15000);
  assert.equal(f.timers.size,1);assert.equal([...f.timers.values()][0].ms,15000);
  assert.throws(()=>f.controller.configure(0),/interval/);
  f.remote={kind:"unreachable",reason:"Network unavailable"};
  [...f.timers.values()][0].callback();
  assert.equal((await f.controller.checkNow()).phase,"offline");
  assert.equal(f.timers.size,1);
  f.remote={kind:"observed",head};
  [...f.timers.values()][0].callback();
  assert.equal((await f.controller.checkNow()).phase,"current");
  f.controller.stop();assert.equal(f.timers.size,0);assert.equal(f.controller.status.phase,"stopped");
});
test("active transaction defers, active sync excludes transactions and duplicate manual checks",async()=>{
  const f=fixture(), release=f.gate.tryAcquire("transaction");
  assert.equal((await f.controller.checkNow()).phase,"deferred");
  assert.equal(f.reads,0);release();
  let done;f.host.observe=()=>new Promise(resolve=>{done=resolve;});
  const a=f.controller.checkNow(), b=f.controller.checkNow();
  assert.equal(a,b);assert.equal(f.gate.tryAcquire("transaction"),null);
  await Promise.resolve();await Promise.resolve();
  done({kind:"observed",head});
  assert.equal((await a).phase,"current");assert.equal(f.gate.active,null);
  const release2=f.gate.tryAcquire("transaction");release();assert.equal(f.gate.active,"transaction");release2();
});
test("dirty, conflicted, in-progress and divergent local states are review-only",async()=>{
  for(const patch of [{dirty:true},{unmerged:true},{operations:["MERGE_HEAD"]},{ahead:2,behind:1},{branch:null},{upstream:null}]){
    const f=fixture();Object.assign(f.local,patch);
    assert.equal((await f.controller.checkNow()).phase,"review");
    assert.equal(f.probes,0);
  }
});
test("changed remote or changing local state is never treated as current",async()=>{
  const f=fixture();f.remote={kind:"observed",head:other};
  assert.equal((await f.controller.checkNow()).phase,"review");
  assert.equal(f.controller.status.remoteHead,other);
  f.host.observe=async()=>{f.local.dirty=true;return {kind:"observed",head};};
  const r=await f.controller.checkNow();assert.equal(r.phase,"review");assert.equal(r.remoteHead,null);
});
test("stop during a check discards late observations but holds exclusion until host completes",async()=>{
  const f=fixture();let done;f.host.observe=()=>new Promise(resolve=>{done=resolve;});
  f.controller.start();const a=f.controller.checkNow();
  await Promise.resolve();await Promise.resolve();
  f.controller.stop();assert.equal(f.gate.active,"sync");
  done({kind:"observed",head});await a;
  assert.equal(f.controller.status.phase,"stopped");assert.equal(f.gate.active,null);assert.equal(f.timers.size,0);
});
test("inspection failure and invalid remote identity cannot produce a current status",async()=>{
  const f=fixture();f.remote={kind:"observed",head:"bad"};
  assert.equal((await f.controller.checkNow()).phase,"error");assert.equal(f.gate.active,null);
  f.host.inspect=async()=>{throw Error("Cannot read repository")};
  assert.match((await f.controller.checkNow()).detail,/Cannot read/);
});
