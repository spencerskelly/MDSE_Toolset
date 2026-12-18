import test from "node:test";
import assert from "node:assert/strict";
import {mkdirSync,writeFileSync,rmSync,unlinkSync,linkSync,renameSync,openSync,writeSync,closeSync} from "node:fs";
import {join} from "node:path";
import {createHash} from "node:crypto";
import {provisionInventoryFixture,inventoryScan,verifyAffected} from "./vault-inventory.mjs";
const policy={roots:["Parts"],extensions:[".md",".pdf"]},H=s=>createHash("sha256").update(s).digest("hex");
function fixture(t){
 const root=provisionInventoryFixture(),dir=join(root,"vault","Parts");mkdirSync(dir);t.after(()=>rmSync(root,{recursive:true,force:true}));
 const write=(p,v)=>writeFileSync(join(dir,p),v);write("A.md","alpha");write("B.md","beta");return {root,dir,write};
}
test("audit and unchanged discovery agree but never authorize writes",t=>{
 const f=fixture(t),a=inventoryScan(f.root,policy),b=inventoryScan(f.root,policy,{mode:"discovery",cache:a});
 assert.equal(a.state,"observed");assert.equal(a.metrics.hashed,2);assert.equal(b.metrics.reused,2);assert.equal(b.metrics.hashed,0);assert.equal(b.manifestHash,a.manifestHash);assert.equal(b.authorizesWrite,false);
});
test("incremental discovery handles modification, creation, deletion and forced rehash",t=>{
 const f=fixture(t),a=inventoryScan(f.root,policy);
 f.write("A.md","changed content");unlinkSync(join(f.dir,"B.md"));f.write("C.md","new");
 const b=inventoryScan(f.root,policy,{mode:"discovery",cache:a}),c=inventoryScan(f.root,policy);
 assert.equal(b.state,"observed");assert.equal(b.metrics.hashed,2);assert.equal(b.metrics.deleted,1);assert.equal(b.manifestHash,c.manifestHash);
 const forced=inventoryScan(f.root,policy,{mode:"discovery",cache:b,dirtyPaths:["Parts/A.md"]});assert.equal(forced.metrics.hashed,1);assert.equal(forced.metrics.reused,1);
});
test("untrusted cache cannot defeat fresh affected verification or audit",t=>{
 const f=fixture(t),a=inventoryScan(f.root,policy),poisoned={...a,rows:a.rows.map(r=>({...r,hash:H("wrong")}))};
 const b=inventoryScan(f.root,policy,{mode:"discovery",cache:poisoned});assert.notEqual(b.manifestHash,a.manifestHash);
 assert.equal(verifyAffected(f.root,policy,b.rows.map(r=>({path:r.path,hash:r.hash}))).state,"blocked");
 assert.equal(inventoryScan(f.root,policy,{mode:"audit",cache:poisoned}).manifestHash,a.manifestHash);
});
test("scope and workspace mismatch invalidate discovery cache",t=>{
 const f=fixture(t),g=fixture(t),a=inventoryScan(f.root,policy);
 assert.equal(inventoryScan(g.root,policy,{mode:"discovery",cache:a}).metrics.reused,0);
 assert.equal(inventoryScan(f.root,{roots:["Parts"],extensions:[".md"]},{mode:"discovery",cache:a}).metrics.reused,0);
});
test("large document streamed and verified by independent expected hash",t=>{
 const f=fixture(t),p=join(f.dir,"large.pdf"),fd=openSync(p,"wx"),h=createHash("sha256"),block=Buffer.alloc(1024*1024,0x5a);
 try{for(let i=0;i<32;i++){assert.equal(writeSync(fd,block),block.length);h.update(block);}}finally{closeSync(fd);}
 const a=inventoryScan(f.root,policy);assert.equal(a.state,"observed");assert.equal(a.rows.find(r=>r.path==="Parts/large.pdf").hash,h.digest("hex"));assert.equal(a.metrics.bytesRead,32*1024*1024+9);
});
test("hardlink, unexpected file and unsafe scope block",t=>{
 const f=fixture(t),alias=join(f.dir,"alias.md");linkSync(join(f.dir,"A.md"),alias);
 assert.equal(inventoryScan(f.root,policy).state,"blocked");unlinkSync(alias);
 f.write("unexpected.exe","x");assert.equal(inventoryScan(f.root,policy).state,"blocked");unlinkSync(join(f.dir,"unexpected.exe"));
 assert.equal(inventoryScan(f.root,{roots:["Parts","Parts/Sub"],extensions:[".md"]}).state,"blocked");
});
test("fresh affected verification hashes only selected paths and checks explicit absence",t=>{
 const f=fixture(t),v=verifyAffected(f.root,policy,[{path:"Parts/A.md",hash:H("alpha")},{path:"Parts/C.md",hash:null}]);assert.equal(v.state,"observed");assert.equal(v.metrics.hashed,1);assert.equal(v.authorizesWrite,false);
 f.write("C.md","unexpected");assert.equal(verifyAffected(f.root,policy,[{path:"Parts/C.md",hash:null}]).state,"blocked");
 assert.equal(verifyAffected(f.root,policy,[{path:"../A.md",hash:H("alpha")}]).state,"blocked");
});
test("case-only path change is detected even with identical bytes",t=>{
 const f=fixture(t),a=inventoryScan(f.root,policy);
 renameSync(join(f.dir,"A.md"),join(f.dir,"temp.md"));renameSync(join(f.dir,"temp.md"),join(f.dir,"a.md"));
 assert.equal(verifyAffected(f.root,policy,[{path:"Parts/A.md",hash:H("alpha")}]).state,"blocked");
 assert.notEqual(inventoryScan(f.root,policy).manifestHash,a.manifestHash);
});
