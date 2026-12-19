import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {validateDispositions} from "./check-constraints.mjs";
const text="- **GOV-001** · Active · Standing — synthetic\n- **DAT-001** · Check · Standing — synthetic\n";
const hash=createHash("sha256").update(text,"utf8").digest("hex");
const inventory={legacyActiveCheckCount:2,derived:[{path:"governance/RULESET.md",sha256:hash}]};
const row=(id,status="mapped")=>({id,status,document:"docs/product-definition/05_Data_Contract.md",heading:"Example",...(status!=="mapped"?{note:"Synthetic rationale"}:{})});
const reg=rows=>({schema:1,sourceSnapshot:"7428563311d4078d33fb79f0e8aabe0e2faac7da",inventorySha256:hash,rows});
const read=()=>"## Example\n\nSynthetic requirements";
const run=rows=>validateDispositions(text,inventory,reg(rows),read);
test("valid partial migration reports unreviewed and never complete",()=>{
 const r=run([row("GOV-001")]);assert.deepEqual(r.issues,[]);assert.equal(r.counts.unreviewed,1);assert.equal(r.complete,false);
});
test("explicit review holds completion even with full enumeration",()=>{
 const r=run([row("GOV-001"),row("DAT-001","review")]);assert.deepEqual(r.issues,[]);assert.equal(r.complete,false);
});
test("completed mappings and justified supersession pass coverage",()=>{
 const r=run([row("GOV-001"),row("DAT-001","superseded")]);assert.equal(r.complete,true);
});
test("rejects duplicates unknown IDs and missing target heading",()=>{
 const r=run([row("GOV-001"),row("GOV-001"),row("BAD-001"),{...row("DAT-001"),heading:"Missing"}]);
 assert.equal(r.issues.length,3);assert.equal(r.complete,false);
});
test("rejects altered source, wrong pin and unsupported target path",()=>{
 assert.equal(validateDispositions(text+"changed",inventory,reg([]),read).issues.length,1);
 assert.equal(validateDispositions(text,inventory,{...reg([]),sourceSnapshot:"wrong"},read).complete,false);
 assert.equal(run([{...row("GOV-001"),document:"../../private.txt"}]).issues.length,1);
});
test("review or supersession cannot silently omit rationale",()=>{
 const r=run([{...row("GOV-001","review"),note:""}]);assert.equal(r.issues.length,1);assert.equal(r.complete,false);
});
