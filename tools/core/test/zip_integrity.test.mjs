import test from "node:test";
import assert from "node:assert/strict";
import MDSE from "../src/mdse_core.js";
const enc=new TextEncoder();
const data=s=>enc.encode(s);
test("ZIP output has explicit DOS directory/file attributes and exact byte reconciliation",()=>{
 const entries=[["BOM/Part/é.md",data("uid: 123\n")],["BOM/Assembly/A.md",data("part def A;")],[".obsidian/app.json",data("{}")]];
 const bytes=MDSE.zip(entries), result=MDSE.verifyZip(bytes,entries);
 assert.equal(result.files,3); assert.equal(result.directories,4);
 const dv=new DataView(bytes.buffer);let p=dv.getUint32(bytes.length-6,true);
 assert.equal(dv.getUint32(p,true),0x02014b50);assert.equal(dv.getUint32(p+38,true),0x10);
 const corrupt=bytes.slice();corrupt[0]^=1;
 assert.throws(()=>MDSE.verifyZip(corrupt,entries));
 const changed=entries.map(([p,d],i)=>[p,i===0?data("uid: 124\n"):d]);
 assert.throws(()=>MDSE.verifyZip(bytes,changed));
 assert.throws(()=>MDSE.verifyZip(bytes,entries.slice(1)));
});
test("ZIP refuses unsafe paths, directory collisions and ZIP32 overflows",()=>{
 for(const paths of [["../x"],["CON.md"],["BOM/X.md","bom/Y.md"],["BOM","BOM/X.md"],["X.md","x.md"],["é.md","e\u0301.md"]])
   assert.throws(()=>MDSE.zip(paths.map(p=>[p,data("a")])));
 assert.throws(()=>MDSE.zip(Array.from({length:65535},(_,i)=>[String(i),new Uint8Array()])),/ZIP32/);
});
test("large archive: 19,802 files, realistic byte volume, exact inventory",()=>{
 const payload=data("a".repeat(4000));
 const entries=Array.from({length:19802},(_,i)=>["BOM/Parts/"+(i%2?"Part":"Assembly")+"/"+i+".md",payload]);
 const zip=MDSE.zip(entries);const check=MDSE.verifyZip(zip,entries);
 assert.equal(check.files,19802);assert.equal(check.payloadBytes,79208000);assert.equal(check.directories,4);
});
