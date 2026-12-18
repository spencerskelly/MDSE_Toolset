import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,existsSync} from "node:fs";
import {validateAcceptanceRegister,acceptanceSummary} from "./check-acceptance.mjs";
const root=new URL("../",import.meta.url),reg=JSON.parse(readFileSync(new URL("testing/acceptance/register.json",root),"utf8")),decisions=readFileSync(new URL("governance/DECISIONS.md",root),"utf8");
test("register traces actual decision headings and source references",()=>assert.deepEqual(validateAcceptanceRegister(reg,decisions,p=>existsSync(new URL(p,root))),[]));
test("automated baseline does not authorize pilot or production",()=>{
 const s=acceptanceSummary(reg);assert.equal(s.readyForPilot,false);assert.equal(s.readyForProduction,false);assert.equal(s.pilot.total+s.production.total,26);
});
test("reject fabricated pass, mismatched evidence, missing decision and duplicate ID",()=>{
 const copy=structuredClone(reg),r=copy.rows[0];r.acceptance="passed";assert.match(validateAcceptanceRegister(copy,decisions).join("\n"),/pass has no/);
 r.acceptanceEvidence={source:"a".repeat(40),reviewer:"fixture",record:"synthetic",at:"2026-12-07T00:00:00Z"};
 assert.match(validateAcceptanceRegister(copy,decisions).join("\n"),/pass has no/);
 r.acceptanceEvidence.source=reg.reviewedSource;assert.deepEqual(validateAcceptanceRegister(copy,decisions),[]);
 copy.rows[1].id=r.id;copy.rows[2].decisions=["D-9999"];
 const issues=validateAcceptanceRegister(copy,decisions).join("\n");assert.match(issues,/duplicate gate/);assert.match(issues,/invalid decision trace/);
});
