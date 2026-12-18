// Execute only in the detached Core candidate prepared by the CI runner.
// The actual Core writer uses standard Node fs and an explicit directory port.
// No fake file descriptors, global fs hooks or production application wiring.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {tmpdir} from "node:os";
import {createHash} from "node:crypto";
import {createRequire} from "node:module";
import {transactionEvidenceStore,assertApplicationWriteReady} from "../../../tools/core/src/transaction_evidence.ts";
const [binary,hash,...rest]=process.argv.slice(2);
assert.equal(rest.length,0);assert.match(hash??"",/^[a-f0-9]{64}$/);
assert.equal(createHash("sha256").update(fs.readFileSync(binary)).digest("hex"),hash);
const addon=createRequire(import.meta.url)(path.resolve(binary));
assert.equal(addon.info().syntheticOnly,true);
const id="TX-123-0123456789abcdef",id2="TX-124-1111111111111111",base="_ops/Transactions";
const dir1=base+"/"+id,dir2=base+"/"+id2;
assert.throws(()=>addon.flushCoreDirectory("."),/fixture unavailable/);
assert.throws(()=>addon.createCoreFixture("C:\\arbitrary"),/no arguments accepted/);
const root=addon.createCoreFixture();
assert.match(path.basename(root),/^mdse-addon-identity-\{[0-9a-fA-F-]{36}\}$/);
assert.equal(fs.realpathSync(path.dirname(root)),fs.realpathSync(tmpdir()));
assert.equal(fs.realpathSync(root),root);
assert.throws(()=>addon.createCoreFixture(),/already created/);
assert.throws(()=>addon.flushCoreDirectory(".."),/unsupported synthetic directory/);
assert.throws(()=>addon.flushCoreDirectory(base),/not registered/);
const allowed=new Set([".","_ops",base,dir1,dir2]);
const relative=p=>{
 const rel=path.relative(root,p).split(path.sep).join("/")||".";
 assert(allowed.has(rel),"directory outside synthetic port: "+rel);
 return rel;
};
let available=false;
const flushes=[],cases=[];
const provider=Object.freeze({
 canonicalRoot:root,
 registerCreatedDirectory(p){
  const rel=relative(p);assert.notEqual(rel,".");
  addon.registerCoreDirectory(rel);
 },
 flushDirectory(p){
  if(!available)throw Object.assign(Error("synthetic provider unavailable"),{code:"MDSE_PROVIDER_UNAVAILABLE"});
  const rel=relative(p);
  try{addon.flushCoreDirectory(rel);flushes.push(rel);}
  catch(e){throw Object.assign(e,{code:"MDSE_NATIVE_REFUSED"});}
 }
});
const encode=x=>new TextEncoder().encode(JSON.stringify(x));
const prepared=(tx)=>({meta:{id:tx,actor:"fixture",context:"Native port Core writer",capability:"synthetic only",at:"2026-12-08T00:00:00Z"},operations:[{path:"Parts/A.md",before:"before",after:"after"}]});
const receipt=tx=>({id:tx,state:"completed",attempted:["Parts/A.md"],verified:["Parts/A.md"],conflicts:[]});
let passed=false;
try{
 assert.throws(()=>transactionEvidenceStore(fs,path,root,{...provider,canonicalRoot:root+"-wrong"}),/provider root mismatch/);
 cases.push("foreign provider root: refused");
 // An absent provider must still refuse the ordinary Windows directory path.
 const unbound=transactionEvidenceStore(fs,path,root);
 assert.throws(()=>unbound.create(dir1+"/prepared.json",encode(prepared(id))),/directory durability unavailable/);
 assert.deepEqual(fs.readdirSync(root),[]);
 cases.push("unbound Windows writer: refused before mutation");
 const store=transactionEvidenceStore(fs,path,root,provider);
 assert.throws(()=>store.create(dir1+"/prepared.json",encode(prepared(id))),/MDSE_PROVIDER_UNAVAILABLE/);
 assert.deepEqual(fs.readdirSync(root),[]);
 cases.push("provider unavailable before mutation: refused");
 available=true;
 assertApplicationWriteReady(fs,path,root,true,provider);
 store.create(dir1+"/prepared.json",encode(prepared(id)));
 assert.deepEqual(fs.readFileSync(path.join(root,dir1,"prepared.json")),Buffer.from(encode(prepared(id))));
 assert.throws(()=>store.assertClear(),/Unresolved/);
 assert.throws(()=>assertApplicationWriteReady(fs,path,root,true,provider),/Unresolved/);
 cases.push("actual Core prepared journal and hold: passed");
 assert.throws(()=>store.create(dir1+"/prepared.json",encode({})),/EEXIST/);
 assert.deepEqual(fs.readFileSync(path.join(root,dir1,"prepared.json")),Buffer.from(encode(prepared(id))));
 cases.push("exclusive prepared evidence: passed");
 // Fixture source state is created by the test, not the evidence store.
 fs.mkdirSync(path.join(root,"Parts"));fs.writeFileSync(path.join(root,"Parts/A.md"),"after");
 const review=await store.reviewWithEligibility(id);
 assert.equal(review.eligibility.state,"eligible");assert.equal(review.eligibility.authorizesWrite,false);
 assert.throws(()=>store.assertClear(),/Unresolved/);
 const reviewRecord=await store.recordReview(id,review,"reviewer-a","Synthetic observed after");
 assert.equal(reviewRecord.disposition,"observed-after");
 assert.equal(reviewRecord.blocking,true);
 const reviewFile=path.join(root,dir1,"review.json");
 const reviewBytes=fs.readFileSync(reviewFile);
 assert.deepEqual(JSON.parse(reviewBytes.toString("utf8")),reviewRecord);
 assert.throws(()=>store.assertClear(),/Unresolved/);
 await assert.rejects(store.recordReview(id,review,"reviewer-a","Duplicate observation"),/not-yet-reviewed/);
 assert.deepEqual(fs.readFileSync(reviewFile),reviewBytes);
 cases.push("actual Core exclusive observation retained, hold remains: passed");
 const p=await store.previewTerminal(id);
 assert.equal(p.reviewHash,createHash("sha256").update(reviewBytes).digest("hex"));
 await assert.rejects(store.recordTerminal(id,p,"reviewer-a","Synthetic refusal",async()=>{throw Error("authority refused");}),/authority refused/);
 assert(!fs.existsSync(path.join(root,dir1,"resolution.json")));
 cases.push("recovery authority refusal: passed");
 const resolution=await store.recordTerminal(id,p,"reviewer-a","Synthetic exact-state review",async()=>{});
 assert.equal(resolution.sourceWrites,false);
 assert.equal(fs.readFileSync(path.join(root,"Parts/A.md"),"utf8"),"after");
 assert.equal(store.inspect()[0].state,"completed");store.assertClear();
 assert(!fs.existsSync(path.join(root,dir1,"receipt.json")));
 assert.deepEqual(fs.readFileSync(reviewFile),reviewBytes);
 cases.push("actual Core reviewed terminal evidence: passed");
 const witness=await store.inspectCompletedChild(id);
 assert.equal(witness.terminalKind,"reviewed-resolution");
 assert.equal(witness.authorizesWrite,false);
 assert.equal(witness.targets.length,1);
 assert.equal(witness.targets[0].afterHash,createHash("sha256").update("after").digest("hex"));
 assert.deepEqual(store.inspectHistoricalCompletedChild(id),witness);
 cases.push("native-backed completed child witness: passed");
 // These intentional external fixture edits are NOT managed writes.
 // Historical evidence remains valid, but fresh current-state authorization fails.
 const target=path.join(root,"Parts/A.md");
 fs.writeFileSync(target,"later fixture edit");
 assert.deepEqual(store.inspectHistoricalCompletedChild(id),witness);
 await assert.rejects(store.inspectCompletedChild(id),/current targets do not match/);
 fs.writeFileSync(target,"after");
 assert.deepEqual(await store.inspectCompletedChild(id),witness);
 cases.push("historical child witness distinguished from current target: passed");
 // A changed retained observation must invalidate the terminal binding.
 fs.writeFileSync(reviewFile,Buffer.concat([reviewBytes,Buffer.from("\n")]));
 assert.throws(()=>store.inspectHistoricalCompletedChild(id),/lacks valid completed terminal evidence/);
 assert.throws(()=>store.assertClear(),/Unresolved/);
 fs.writeFileSync(reviewFile,reviewBytes);
 assert.deepEqual(await store.inspectCompletedChild(id),witness);
 cases.push("changed retained observation invalidates child witness: passed");
 store.create(dir2+"/prepared.json",encode(prepared(id2)));
 // Demonstrate genuine native rejection of a replaced registered directory.
 const retained=path.join(root,base,"retained");
 fs.renameSync(path.join(root,dir2),retained);
 fs.mkdirSync(path.join(root,dir2));
 assert.throws(()=>addon.registerCoreDirectory(dir2),/already registered/);
 assert.throws(()=>store.create(dir2+"/receipt.json",encode(receipt(id2))),/MDSE_NATIVE_REFUSED/);
 assert.deepEqual(fs.readdirSync(path.join(root,dir2)),[]);
 assert.deepEqual(fs.readFileSync(path.join(retained,"prepared.json")),Buffer.from(encode(prepared(id2))));
 assert.throws(()=>store.assertClear(),/Unresolved/);
 cases.push("replaced registered journal refused, evidence retained: passed");
 // Restore original directory identity; do not rebind the provider.
 fs.rmdirSync(path.join(root,dir2));fs.renameSync(retained,path.join(root,dir2));
 store.create(dir2+"/receipt.json",encode(receipt(id2)));
 assert.equal(store.inspect().find(x=>x.id===id2)?.state,"completed");store.assertClear();
 assert.deepEqual(fs.readFileSync(path.join(root,dir2,"receipt.json")),Buffer.from(encode(receipt(id2))));
 cases.push("actual Core receipt after exact directory restoration: passed");
 for(const rel of allowed)assert(flushes.includes(rel),"no native flush observed for "+rel);
 assert(flushes.length>10);
 console.log(JSON.stringify({schema:"mdse-explicit-core-directory-provider/1",binarySha256:hash,syntheticOnly:true,
  authorizesWrite:false,productionQualified:false,powerLossQualified:false,cases,nativeFlushes:flushes},null,2));
 passed=true;
}finally{
 if(passed){
  for(const [dir,files] of [[dir1,["prepared.json","review.json","resolution.json"]],[dir2,["prepared.json","receipt.json"]]]){
   for(const file of files)fs.unlinkSync(path.join(root,dir,file));
   fs.rmdirSync(path.join(root,dir));
  }
  fs.rmdirSync(path.join(root,base));fs.rmdirSync(path.join(root,"_ops"));
  fs.unlinkSync(path.join(root,"Parts/A.md"));fs.rmdirSync(path.join(root,"Parts"));fs.rmdirSync(root);
 }else console.error("Synthetic failed fixture retained: "+root);
}
