/* Real-file synthetic benchmark, no user paths. Times diagnostic only. */
import assert from "node:assert/strict";
import {mkdirSync,writeFileSync,rmSync,unlinkSync} from "node:fs";
import {join} from "node:path";
import {provisionInventoryFixture,inventoryScan,verifyAffected} from "./vault-inventory.mjs";
const count=Number(process.argv[2]??10000);
if(![10000,100000].includes(count)||process.argv.length>3)throw Error("Choose 10000 or 100000 synthetic records");
const root=provisionInventoryFixture(),base=join(root,"vault","Parts"),policy={roots:["Parts"],extensions:[".md"]};
try{
 mkdirSync(base);
 for(let i=0;i<count;i++){
  const folder=join(base,String(Math.floor(i/500)).padStart(4,"0"));if(i%500===0)mkdirSync(folder);
  writeFileSync(join(folder,"Part"+i+".md"),"---\nuid: synthetic-"+i+"\nstatus: Draft\n---\n# Part "+i+"\n");
 }
 const audit=inventoryScan(root,policy);assert.equal(audit.state,"observed",JSON.stringify(audit.issues));assert.equal(audit.metrics.hashed,count);
 const warm=inventoryScan(root,policy,{mode:"discovery",cache:audit});assert.equal(warm.manifestHash,audit.manifestHash);assert.equal(warm.metrics.reused,count);
 writeFileSync(join(base,"0000","Part0.md"),"# Revised synthetic part\n");
 unlinkSync(join(base,"0000","Part1.md"));writeFileSync(join(base,"0000","New.md"),"# New synthetic part\n");
 const delta=inventoryScan(root,policy,{mode:"discovery",cache:warm}),fresh=inventoryScan(root,policy);
 assert.equal(delta.state,"observed");assert.equal(fresh.state,"observed");assert.equal(delta.manifestHash,fresh.manifestHash);assert.equal(delta.metrics.hashed,2);assert.equal(delta.metrics.reused,count-2);assert.equal(delta.metrics.deleted,1);
 const expected=fresh.rows.filter(r=>["Parts/0000/Part0.md","Parts/0000/New.md"].includes(r.path)).map(r=>({path:r.path,hash:r.hash}));expected.push({path:"Parts/0000/Part1.md",hash:null});
 const targetStart=performance.now(),affected=verifyAffected(root,policy,expected),affectedMs=performance.now()-targetStart;assert.equal(affected.state,"observed");assert.equal(affected.metrics.hashed,2);
 console.log(JSON.stringify({benchmark:"synthetic real-file inventory",platform:process.platform,node:process.version,records:count,audit:audit.metrics,warm:warm.metrics,delta:delta.metrics,fresh:fresh.metrics,affected:{...affected.metrics,elapsedMs:affectedMs},heapUsedMiB:process.memoryUsage().heapUsed/1024/1024,manifestParity:true,authorization:false},null,2));
}finally{rmSync(root,{recursive:true,force:true});}
