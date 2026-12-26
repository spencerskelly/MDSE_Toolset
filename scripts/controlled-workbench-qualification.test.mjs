import test from "node:test";
import assert from "node:assert/strict";
import {runControlledWorkbenchQualification} from "./qualification/controlled-workbench.mjs";

test("compiled Workbench performs controlled redline recovery and reconciliation on real POSIX fixture",{
 skip: process.platform==="win32"?"Native-bound test runs in dedicated existing-root Windows provider job":false
},async()=>{
 const r=await runControlledWorkbenchQualification();
 assert.equal(r.fixtureOnly,true);
 assert.equal(r.actualObsidian,false);
 assert.equal(r.actualInkling,false);
 assert.equal(r.authorizesWrite,false);
 assert.equal(r.productionQualified,false);
 assert.equal(r.cases.filter(c=>c.status==="pass").length,10);
 assert.equal(r.cases.find(c=>c.id==="unbound-windows").status,"not-run");
 assert.equal(r.remainingTransactionHolds,0);
});
