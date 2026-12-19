import test from "node:test";
import assert from "node:assert/strict";
import {buildIndex,createIndexParseCache,createIndexRebuilder} from "../src/index.ts";
import type {ModelIndex} from "../src/index.ts";
const note=(id:number,name:string,body="",target="")=>"---\ntype: Object\nid: OBJ-"+id+"\nuid: 20261206120000000"+String(id).padStart(13,"a").replace(/\d/g,"b")+"\nstatus: Draft\ntags: []\n"+(target?"trace: \"[["+target+"]]\"\n":"")+"---\n# "+name+"\n\n## SysML v2\n\x60\x60\x60sysml\npackage P { part def "+name+" { "+body+" } }\n\x60\x60\x60\n";
const comparable=(ix:ModelIndex)=>{const {builtMs,...data}=ix;return data;};
test("incremental parse matches fresh rebuild across edit, add, delete, rename and ordering",async()=>{
 const files=new Map([["Parts/A.md",note(1,"A","part p : P::B;","B")],["Parts/B.md",note(2,"B")],["Notes/Plain.md","Plain"],["99_System/Guide.md","Guide"]]);
 const cache=createIndexParseCache();
 const check=async(parsed:number,reused:number)=>{
  const r=await cache.build(files);
  assert.equal(r.metrics.parsed,parsed);assert.equal(r.metrics.reused,reused);
  assert.deepEqual(comparable(r.index),comparable(buildIndex(files)));return r.index;
 };
 await check(3,0);await check(0,3);
 files.set("Parts/B.md",note(2,"C"));const changed=await check(1,2);
 assert.ok(changed.edges.some(e=>e.to===null&&e.toSymbol==="P::B"));
 files.set("Parts/B2.md",files.get("Parts/B.md")!);files.delete("Parts/B.md");await check(1,2);
 files.set("Parts/B.md",note(3,"B"));await check(1,3);
 files.delete("Notes/Plain.md");await check(0,3);
 const a=files.get("Parts/A.md")!;files.delete("Parts/A.md");files.set("Parts/A.md",a);await check(0,3);
});
test("cached parses isolated from mutable view objects, schema and parser report changes",async()=>{
 const files=new Map([["Parts/A.md",note(1,"A")]]),cache=createIndexParseCache();
 const first=await cache.build(files);first.index.notes.get("Parts/A.md")!.meta.type="Corrupt";first.index.notes.get("Parts/A.md")!.warnings.push("changed");
 const second=await cache.build(files,{parserReport:"Status: **PASSED**"});
 assert.equal(second.metrics.reused,1);assert.equal(second.index.notes.get("Parts/A.md")!.meta.type,"Object");assert.equal(second.index.parser,"passed");
 const classes={Object:{prefix:"OBJ",subtype:[]}};
 const third=await cache.build(files,{classes});assert.equal(third.metrics.parsed,1);
 assert.deepEqual(comparable(third.index),comparable(buildIndex(files,{classes})));
});
test("async rebuild coalesces requests and never publishes obsolete yielded snapshot",async()=>{
 const files=new Map([["Parts/A.md",note(1,"A")]]),published:ModelIndex[]=[];
 let release!:()=>void,entered!:()=>void;
 const paused=new Promise<void>(r=>release=r),started=new Promise<void>(r=>entered=r);let yields=0;
 const rebuilder=createIndexRebuilder(()=>files,()=>({yieldEvery:1,yieldFn:async()=>{if(++yields===1){entered();await paused;}}}),ix=>published.push(ix));
 const first=rebuilder.rebuild();await started;
 files.set("Parts/B.md",note(2,"B"));const second=rebuilder.rebuild();assert.equal(first,second);release();await first;
 assert.equal(published.length,1);assert.deepEqual(comparable(published[0]!),comparable(buildIndex(files)));
 rebuilder.close();await rebuilder.rebuild();assert.equal(published.length,1);
});
test("failed build does not publish partial index or cache and can retry",async()=>{
 const files=new Map([["Parts/A.md",note(1,"A")]]),cache=createIndexParseCache();
 await assert.rejects(cache.build(files,{yieldEvery:1,yieldFn:async()=>{throw Error("interrupted");}}),/interrupted/);
 const r=await cache.build(files);assert.equal(r.metrics.parsed,1);assert.equal(r.metrics.reused,0);
});
