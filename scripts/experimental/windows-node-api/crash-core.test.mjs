// Actual process termination at a native boundary, then read-only Core inspection.
// Synthetic-only. No real vault arguments and no production writer/loader.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {tmpdir} from "node:os";
import {createHash} from "node:crypto";
import {createRequire} from "node:module";
import {fork} from "node:child_process";
import {fileURLToPath} from "node:url";
import {transactionEvidenceStore,assertApplicationWriteReady} from "../../../tools/core/src/transaction_evidence.ts";
const phases=["before-intent","intent-flushed","stage-flushed","target-replaced","target-flushed","receipt-flushed"];
const id="TX-123-0123456789abcdef";
const intent={meta:{id,actor:"fixture",context:"Synthetic native interruption",capability:"fixture only",at:"2026-12-08T00:00:00Z"},operations:[{path:"Parts/A.md",before:"before",after:"after"}]};
const receipt={id,state:"completed",attempted:["Parts/A.md"],verified:["Parts/A.md"],conflicts:[]};
assert.equal(process.platform,"win32");assert.equal(process.arch,"x64");
const [binary,hash,mode,index,...rest]=process.argv.slice(2);
assert.equal(rest.length,0);assert.match(hash??"",/^[a-f0-9]{64}$/);
assert.equal(createHash("sha256").update(fs.readFileSync(binary)).digest("hex"),hash);
const addon=createRequire(import.meta.url)(path.resolve(binary));
if(mode==="child"){
 const phase=Number(index);
 assert(Number.isInteger(phase)&&phase>=0&&phase<6);
 assert.equal(typeof process.send,"function");
 const root=addon.crashBoundary(phase);
 // No more writes after the native boundary. Stay alive for forced termination.
 process.send({phase,root},err=>{if(err)throw err;});
 setInterval(()=>{},1000);
}else{
 assert.equal(mode,undefined);
 assert.throws(()=>addon.crashBoundary("C:\\arbitrary"),/invalid crash boundary/);
 assert.throws(()=>addon.crashBoundary(-1),/invalid crash boundary/);
 assert.throws(()=>addon.crashBoundary(6),/invalid crash boundary/);
 assert.throws(()=>addon.crashBoundary(1,2),/one boundary index required/);
 const cases=[];
 for(let phase=0;phase<phases.length;phase++){
  const child=fork(fileURLToPath(import.meta.url),[binary,hash,"child",String(phase)],{stdio:["ignore","ignore","inherit","ipc"]});
  let root;
  const exited=new Promise(resolve=>child.once("exit",(code,signal)=>resolve({code,signal})));
  // Avoid an unhandled child error while waiting for its message.
  let timer;
  try{
   const message=await new Promise((resolve,reject)=>{
    timer=setTimeout(()=>reject(Error("native boundary timeout: "+phases[phase])),60000);
    child.once("error",reject);
    child.once("exit",()=>reject(Error("worker exited before native boundary: "+phases[phase])));
    child.once("message",resolve);
   });
   clearTimeout(timer);
   assert.equal(message.phase,phase);
   assert.equal(typeof message.root,"string");
   assert.match(path.basename(message.root),/^mdse-addon-identity-\{[0-9a-fA-F-]{36}\}$/);
   assert.equal(fs.realpathSync(path.dirname(message.root)),fs.realpathSync(tmpdir()));
   assert(fs.lstatSync(message.root).isDirectory()&&!fs.lstatSync(message.root).isSymbolicLink());
   root=message.root;
   assert.equal(child.exitCode,null);assert.equal(child.signalCode,null);
   assert(child.kill("SIGKILL"),"forced termination failed");
   const end=await exited;
   assert.equal(end.signal,"SIGKILL");
   const tx=path.join(root,"_ops","Transactions",id),parts=path.join(root,"Parts");
   const target=path.join(parts,"A.md"),stage=path.join(parts,"stage.tmp");
   assert.equal(fs.readFileSync(target,"utf8"),phase>=3?"after":"before");
   assert.equal(fs.existsSync(stage),phase===2);
   if(phase===2)assert.equal(fs.readFileSync(stage,"utf8"),"after");
   assert.equal(fs.existsSync(tx),phase>=1);
   if(phase>=1){
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(tx,"prepared.json"),"utf8")),intent);
    assert.equal(fs.existsSync(path.join(tx,"receipt.json")),phase===5);
    if(phase===5)assert.deepEqual(JSON.parse(fs.readFileSync(path.join(tx,"receipt.json"),"utf8")),receipt);
   }
   function snapshot(dir,rel=""){
    const rows=[];
    for(const name of fs.readdirSync(dir).sort()){
     const p=path.join(dir,name),r=rel+name,s=fs.lstatSync(p);
     assert(!s.isSymbolicLink(),"unexpected link");
     if(s.isDirectory()){rows.push([r+"/",null]);rows.push(...snapshot(p,r+"/"));}
     else{assert(s.isFile());rows.push([r,fs.readFileSync(p).toString("base64")]);}
    }return rows;
   }
   const before=snapshot(root);
   const expected=["Parts/","Parts/A.md","_ops/","_ops/Transactions/"];
   if(phase===2)expected.push("Parts/stage.tmp");
   if(phase>=1)expected.push("_ops/Transactions/"+id+"/","_ops/Transactions/"+id+"/prepared.json");
   if(phase===5)expected.push("_ops/Transactions/"+id+"/receipt.json");
   assert.deepEqual(before.map(r=>r[0]).sort(),expected.sort());
   const ro=Object.freeze({realpathSync:fs.realpathSync,lstatSync:fs.lstatSync,readdirSync:fs.readdirSync,readFileSync:fs.readFileSync});
   const store=transactionEvidenceStore(ro,path,root);
   if(phase===0){
    assert.deepEqual(store.inspect(),[]);store.assertClear();
   }else if(phase===5){
    assert.equal(store.inspect()[0].state,"completed");store.assertClear();
    const witness=await store.inspectCompletedChild(id);assert.equal(witness.authorizesWrite,false);
   }else{
    assert.throws(()=>assertApplicationWriteReady(ro,path,root,false),/Unresolved transaction evidence/);
    const review=await store.reviewWithEligibility(id);
    assert.equal(review.historical.state,"review");
    assert.equal(review.eligibility.state,"eligible");
    assert.equal(review.eligibility.disposition,phase<3?"accept-before":"accept-after");
    assert.equal(review.eligibility.authorizesWrite,false);
    assert.throws(()=>store.assertClear(),/Unresolved/);
   }
   assert.deepEqual(snapshot(root),before,"inspection mutated fixture");
   // Clean up only verified fixture entries. No recursive deletion.
   for(const [rel,value] of before.slice().reverse()){
    const p=path.join(root,rel);
    if(value===null)fs.rmdirSync(p);else fs.unlinkSync(p);
   }
   fs.rmdirSync(root);root=undefined;
   cases.push(phases[phase]+": passed");
  }finally{
   clearTimeout(timer);
   if(child.exitCode===null&&child.signalCode===null){child.kill("SIGKILL");await exited;}
   if(root)console.error("Synthetic failed fixture retained: "+root);
  }
 }
 console.log(JSON.stringify({schema:"mdse-native-addon-core-crash/1",binarySha256:hash,
  syntheticOnly:true,authorizesWrite:false,productionQualified:false,powerLossQualified:false,cases},null,2));
}
