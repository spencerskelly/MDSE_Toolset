import test from "node:test";
import assert from "node:assert/strict";
import {buildIndex} from "../../workbench/src/index.ts";
import {classes} from "../../workbench/test/harness.ts";
import {verificationRequirements,verificationRows} from "../../workbench/src/flows.ts";
import {startRun,planSaveReport,renderReport,runReportPath} from "../src/tb_run.ts";
const p="R.md",c="V.md",files=new Map([
 [p,"---\ntype: Requirement\nsubtype: functional\nid: REQ-00001\nuid: uR\nstatus: Draft\nprimarySymbol: R1::Fault_report\n---\n# Requirement\n\n"+"## SysML v2\n\n~~~sysml\npackage R1 {\n requirement def Fault_report;\n}\n~~~\n".replaceAll("~~~","\x60\x60\x60")],
 [c,"---\ntype: Verification\nsubtype: test\nid: VER-00001\nuid: uV\nstatus: Draft\nprimarySymbol: V1::Fault_timing\n---\n# Test\n\n## Test setup\nBench A\n## Initial state\nOff\n## Final state\nOff\n## Equipment\nMeter\n## Applicable configurations\nConfig A\n\n"+"## SysML v2\n\n~~~sysml\npackage V1 {\n verification def Fault_timing {\n  requirement r : R1::Fault_report;\n  objective o {\n   verify r;\n  }\n }\n}\n~~~\n".replaceAll("~~~","\x60\x60\x60")]
]);
test("explicit trace produces unselected candidate with setup and state evidence",()=>{
 const ix=buildIndex(files,{classes});assert.equal(verificationRequirements(ix,p).length,1);
 const rows=verificationRows(ix,p);assert.equal(rows.length,1);assert.equal(rows[0]!.inc,"No");assert.equal(rows[0]!.caseUid,"uV");assert.equal(rows[0]!.initial,"Off");
});
test("case source snapshot and submitted report preservation",()=>{
 const ix=buildIndex(files,{classes}),run=startRun(ix,c,"SkellySpencer",new Date(2026,11,6),[],"Test Reports","Test",files);
 assert.equal(run.caseSnapshot?.uid,"uV");assert.equal(run.caseSnapshot?.sha256.length,64);run.status="submitted";
 const stored=new Map([[runReportPath(run),renderReport(run)]]);assert.match(planSaveReport({...run,setup:"different"},stored).problems[0]!,/preserved/);
 assert.match(planSaveReport(run,new Map([[runReportPath(run),"existing original"]])).problems[0]!,/existing source/);
});
