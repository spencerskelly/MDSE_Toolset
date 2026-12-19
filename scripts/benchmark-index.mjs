/* Reproducible synthetic model benchmark. Wall time is diagnostic, not a
 * hardware-dependent pass/fail threshold. Parse counts and parity are gates. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {buildIndex,createIndexParseCache} from "../tools/workbench/src/index.ts";
const count=Number(process.argv[2]??10000);
if(!Number.isSafeInteger(count)||count<10||count>100000)throw Error("Choose 10–100000 notes");
const classes=JSON.parse(readFileSync(new URL("../tools/core/src/classes.json",import.meta.url),"utf8"));
const files=new Map();
for(let i=0;i<count;i++){
 const name="Part"+i,next="Part"+((i+1)%count),id="OBJ-"+String(i+1).padStart(7,"0"),uid="20261206120000000"+i.toString(26).replace(/[0-9a-p]/g,c=>String.fromCharCode(97+parseInt(c,26))).padStart(13,"a");
 files.set("Parts/"+name+".md","---\ntype: Object\nid: "+id+"\nuid: "+uid+"\nstatus: Draft\ntags: []\n---\n# "+name+"\n\n## SysML v2\n\x60\x60\x60sysml\npackage P { part def "+name+" { part child : P::"+next+"; } }\n\x60\x60\x60\n");
}
const comparable=({builtMs,...rest})=>rest;
const cache=createIndexParseCache();
let start=performance.now(),reference=buildIndex(files,{classes}),freshMs=performance.now()-start;
const cold=await cache.build(files,{classes});assert.equal(cold.metrics.parsed,count);assert.deepEqual(comparable(cold.index),comparable(reference));
const warm=await cache.build(files,{classes});assert.equal(warm.metrics.parsed,0);assert.equal(warm.metrics.reused,count);assert.deepEqual(comparable(warm.index),comparable(reference));
files.set("Parts/Part0.md",files.get("Parts/Part0.md").replace("# Part0","# Revised part"));
const edit=await cache.build(files,{classes});assert.equal(edit.metrics.parsed,1);assert.equal(edit.metrics.reused,count-1);
start=performance.now();reference=buildIndex(files,{classes});const editFreshMs=performance.now()-start;
assert.deepEqual(comparable(edit.index),comparable(reference));
console.log(JSON.stringify({benchmark:"synthetic model index",notes:count,edges:reference.edges.length,freshMs,editFreshMs,cold:cold.metrics,warm:warm.metrics,singleEdit:edit.metrics,heapUsedMiB:process.memoryUsage().heapUsed/1024/1024},null,2));
