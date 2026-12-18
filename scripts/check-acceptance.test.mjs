import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,existsSync} from "node:fs";
import {validateAcceptanceRegister,acceptanceSummary} from "./check-acceptance.mjs";
const root=new URL("../",import.meta.url),reg=JSON.parse(readFileSync(new URL("testing/acceptance/register.json",root),"utf8")),requirements=readFileSync(new URL("docs/product-definition/03_Requirements.md",root),"utf8");
test("register traces current requirement IDs and source references",()=>assert.deepEqual(validateAcceptanceRegister(reg,requirements,p=>existsSync(new URL(p,root))),[]));
test("automated baseline does not authorize pilot or production",()=>{
 const s=acceptanceSummary(reg);assert.equal(s.readyForPilot,false);assert.equal(s.readyForProduction,false);assert.equal(s.pilot.total+s.production.total,26);
});
test("reject fabricated pass, mismatched evidence, missing requirement and duplicate ID",()=>{
 const copy=structuredClone(reg),r=copy.rows[0];r.acceptance="passed";assert.match(validateAcceptanceRegister(copy,requirements).join("\n"),/pass has no/);
 r.acceptanceEvidence={source:"a".repeat(40),reviewer:"fixture",record:"synthetic",at:"2026-12-07T00:00:00Z"};
 assert.match(validateAcceptanceRegister(copy,requirements).join("\n"),/pass has no/);
 r.acceptanceEvidence.source=reg.reviewedSource;assert.deepEqual(validateAcceptanceRegister(copy,requirements),[]);
 copy.rows[1].id=r.id;copy.rows[2].requirements=["MDSE-DAT-999"];
 const issues=validateAcceptanceRegister(copy,requirements).join("\n");assert.match(issues,/duplicate gate/);assert.match(issues,/invalid requirement trace/);
});

test("reject removed baseline gate and unmapped current requirement",()=>{const copy=structuredClone(reg);copy.rows.pop();assert.match(validateAcceptanceRegister(copy,requirements).join("\n"),/Missing baseline acceptance gate AC-026/);assert.match(validateAcceptanceRegister(reg,requirements+"\n| MDSE-DAT-999 | new | test |\n").join("\n"),/Unmapped requirement MDSE-DAT-999/);});
