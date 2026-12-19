// Read-only actual Core evidence inspection of native-provisioned synthetic fixtures.
// No fixture creation, no terminal writes, no live vault arguments.
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import {tmpdir} from "node:os";
import {transactionEvidenceStore,assertApplicationWriteReady} from "../../tools/core/src/transaction_evidence.ts";

const [token,scenario,...rest]=process.argv.slice(2);
const scenarios=new Set(["missing-receipt-before","missing-receipt-after","missing-intent",
 "corrupt-intent","corrupt-receipt","wrong-receipt-target","mixed-targets","external-edit",
 "invalid-resolution","overlap","corrupt-binary-archive","valid-completion","historical-completion-drift"]);
assert.equal(rest.length,0);
assert.match(token??"",/^[a-f0-9]{32}$/);
assert(scenarios.has(scenario),"unknown fixture");
const root=path.join(tmpdir(),"mdse-provider-crash-"+token),id="TX-123-0123456789abcdef";
assert(!fs.lstatSync(root).isSymbolicLink()&&fs.lstatSync(root).isDirectory());
assert.equal(fs.realpathSync(path.dirname(root)),fs.realpathSync(tmpdir()));
assert.equal(fs.readFileSync(path.join(root,"fixture.txt"),"utf8"),token);
function snapshot(dir,rel=""){
 const entries=[];
 for(const name of fs.readdirSync(dir).sort()){
  const p=path.join(dir,name),r=rel+name,s=fs.lstatSync(p);
  assert(!s.isSymbolicLink(),"unexpected link in fixture");
  if(s.isDirectory()){entries.push([r+"/",null]);entries.push(...snapshot(p,r+"/"));}
  else{assert(s.isFile());entries.push([r,fs.readFileSync(p).toString("base64")]);}
 }
 return entries;
}
const before=snapshot(root);
// Only the methods used for read-only inspection are exposed. Any write or
// directory durability call through the port would fail, not silently succeed.
const ro=Object.freeze({realpathSync:fs.realpathSync,lstatSync:fs.lstatSync,
 readdirSync:fs.readdirSync,readFileSync:fs.readFileSync});
const store=transactionEvidenceStore(ro,path,root);
const historical=scenario==="valid-completion"||scenario==="historical-completion-drift";
assert.equal(store.inspect().find(x=>x.id===id)?.state,historical?"completed":"review");
if(historical){
 store.assertClear();
 const r=await store.reviewWithEligibility(id);
 assert.equal(r.eligibility.state,"terminal");
 assert.equal(r.eligibility.authorizesWrite,false);
 assert.equal(r.targets[0].state,scenario==="valid-completion"?"after":"other");
 if(scenario==="valid-completion"){
  const witness=await store.inspectCompletedChild(id);
  assert.equal(witness.authorizesWrite,false);
 }else{
  await assert.rejects(store.inspectCompletedChild(id),/current targets/);
 }
}else{
 assert.throws(()=>store.assertClear(),/Unresolved transaction evidence/);
 assert.throws(()=>assertApplicationWriteReady(ro,path,root,false),/Unresolved transaction evidence/);
 if(["missing-intent","corrupt-intent"].includes(scenario)){
  await assert.rejects(store.reviewWithEligibility(id));
  await assert.rejects(store.previewTerminal(id));
 }else{
  const r=await store.reviewWithEligibility(id);
  assert.equal(r.eligibility.authorizesWrite,false);
  if(scenario.startsWith("missing-receipt-")){
   const expected=scenario.endsWith("before")?"before":"after";
   assert.equal(r.targets[0].state,expected);
   assert.equal(r.eligibility.state,"eligible");
   assert.equal(r.eligibility.disposition,"accept-"+expected);
   // Candidate eligibility does not resolve the historical hold.
   assert.throws(()=>store.assertClear(),/Unresolved/);
  }else{
   assert.equal(r.eligibility.state,"held");
   await assert.rejects(store.previewTerminal(id));
   if(scenario==="corrupt-receipt"){
    // A malformed receipt may be inspected diagnostically, but it is still
    // retained evidence, not a missing receipt or permission to resolve.
    assert.equal(r.historical.state,"review");
    assert.match(r.receiptHash,/^[a-f0-9]{64}$/);
    assert.equal(r.targets[0].state,"after");
    assert.equal(r.eligibility.disposition,null);
    assert.match(r.eligibility.detail,/missing-receipt/);
    assert.throws(()=>store.assertClear(),/Unresolved/);
   }
   if(scenario==="mixed-targets")assert.deepEqual(r.targets.map(t=>t.state),["before","after"]);
   if(scenario==="external-edit")assert.equal(r.targets[0].state,"other");
   if(scenario==="corrupt-binary-archive")assert.equal(r.targets[0].state,"held");
  }
 }
}
assert.deepEqual(snapshot(root),before,"read-only inspection changed fixture");
console.log("MDSE-EVIDENCE:"+scenario+":passed");
