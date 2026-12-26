import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {startPilot,openPilotConfig} from "./experimental/pilot-start.mjs";
import {appendEvents,inspectRegister} from "./experimental/document-register.mjs";
import {closeoutChoices,prepareSourceAssessment,prepareSourceDisposition,recordSourceCloseout} from "./experimental/source-closeout.mjs";
import {guidedIntakeAction} from "./experimental/pilot-action.mjs";
const at="2026-12-21T00:00:00.000Z",owner="engineer",sha="a".repeat(64);
const event=(id,type,data)=>({id,type,actor:owner,at,data});
const obs=(id,p,extra={})=>event(id,"observe",{root:"Documents",relativePath:p,revisionId:"REV",access:"full",sha256:sha,size:10,official:"no",restricted:"no",lastOpenedAt:"2023-01-01T00:00:00.000Z",lastOpenEvidence:"Synthetic audit",...extra});
async function fixture(t){
 const root=fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(),"mdse-closeout-")));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 for(const f of ["Vault","Intake/Returns","Documents"])fs.mkdirSync(path.join(root,f),{recursive:true});
 fs.writeFileSync(path.join(root,"Vault/.vault.yaml"),"vault_uid: 20260101000000000abcdefghijklm\n");fs.writeFileSync(path.join(root,"Documents/a.pdf"),"synthetic");
 await startPilot(root,owner);const {p}=openPilotConfig(root);
 appendEvents(p.register,[event("D","document",{documentId:"DOC",number:"EX",title:"Synthetic",kind:"report"}),event("R","revision",{revisionId:"REV",documentId:"DOC",literal:"A",state:"released",releaseEvidence:"Synthetic"}),obs("O1","a.pdf"),obs("O2","canonical.pdf"),obs("O3","protected.pdf",{official:"yes",restricted:"yes"}),obs("O4","unknown.pdf",{restricted:"unknown"}),obs("O5","newer.pdf",{sha256:"b".repeat(64)}),obs("O6","issued.pdf"),event("OUT","outgoing",{revisionId:"REV",observations:["O6"],stakeholder:"synthetic",eventDate:at,baseline:"synthetic",evidence:"synthetic",status:"shared"})]);
 return {root,p};
}
const item={locator:"Entire sheet",disposition:"already-present",reference:"Vault example UID / verified value",reason:"Engineer reviewed source and current record"};
test("whole-source assessment previews then records; disposition remains recommendation only",async t=>{
 const {p}=await fixture(t),reg=p.register;
 let c=closeoutChoices(reg,"O1",owner,at);assert.deepEqual(c.choices,[{action:"retain",targetObservationId:null}]);
 const partial=prepareSourceAssessment(reg,"O1",owner,at,"entire-source","Reviewed all source sections",[{...item,disposition:"unresolved",reference:null}],c.head);
 assert.equal(partial.expectedReviewState,"review-open");recordSourceCloseout(reg,partial);
 c=closeoutChoices(reg,"O1",owner,at);
 const full=prepareSourceAssessment(reg,"O1",owner,at,"entire-source","Reviewed all source sections",[item],c.head);
 assert.equal(full.expectedReviewState,"reviewed-complete");assert.equal(inspectRegister(reg).counts.reviewedCompleteCurrent,0);
 recordSourceCloseout(reg,full);c=closeoutChoices(reg,"O1",owner,at);
 assert.ok(c.choices.some(x=>x.action==="archive-candidate"&&x.targetObservationId==="O2"));
 assert.ok(c.choices.some(x=>x.action==="duplicate-link-candidate"&&x.targetObservationId==="O2"));
 assert.ok(!c.choices.some(x=>["O3","O4","O5"].includes(x.targetObservationId)));
 const d=prepareSourceDisposition(reg,"O1",owner,at,"duplicate-link-candidate","O2","Retain canonical and verify links separately",c.head);recordSourceCloseout(reg,d);
 assert.equal(inspectRegister(reg).dispositions[0].data.approvedBy,null);assert.equal(inspectRegister(reg).counts.importedCurrent,0);
 const target=prepareSourceAssessment(reg,"O2",owner,at,"entire-source","Reviewed target",[item],inspectRegister(reg).head);recordSourceCloseout(reg,target);
 assert.deepEqual(closeoutChoices(reg,"O2",owner,at).choices,[{action:"retain",targetObservationId:null}]);
 assert.throws(()=>recordSourceCloseout(reg,d),/Register changed/);
});
test("protected/issued, unresolved and superseded observations are held; no link-verification action",async t=>{
 const {p}=await fixture(t);
 for(const id of ["O3","O4","O6"]){
  const reg=inspectRegister(p.register),full=prepareSourceAssessment(p.register,id,owner,at,"entire-source","Reviewed all source sections",[item],reg.head);recordSourceCloseout(p.register,full);
  const c=closeoutChoices(p.register,id,owner,at);assert.deepEqual(c.choices,[{action:"retain",targetObservationId:null}]);
  assert.throws(()=>prepareSourceDisposition(p.register,id,owner,at,"duplicate-link-candidate","O2","Evidence",c.head),/held/);
 }
 const c=closeoutChoices(p.register,"O1",owner,at);
 assert.throws(()=>prepareSourceAssessment(p.register,"O1",owner,at,"entire-source","Reviewed",[{...item,disposition:"imported",reference:"missing"}],c.head),/linked receipt/);
 const d=prepareSourceAssessment(p.register,"O1",owner,at,"entire-source","Reviewed",[item],c.head);
 appendEvents(p.register,[obs("NEW","a.pdf",{sha256:"b".repeat(64)})]);
 assert.throws(()=>recordSourceCloseout(p.register,d),/Register changed/);
});
test("launcher supports assessment, cancellation and retained-file advice without touching original",async t=>{
 const {root,p}=await fixture(t),run=async answers=>guidedIntakeAction({ask:async()=>answers.shift(),report:()=>{}});
 const a=[root,"ASSESS","O1","entire-source","All reviewed",item.locator,item.disposition,item.reference,item.reason,""];
 assert.equal((await run([...a,"CANCEL"])).state,"cancelled");assert.equal(inspectRegister(p.register).counts.reviewedCompleteCurrent,0);
 assert.equal((await run([...a,"APPLY"])).state,"completed");assert.equal(inspectRegister(p.register).counts.reviewedCompleteCurrent,1);
 assert.equal((await run([root,"DISPOSITION","O1","duplicate-link-candidate","O2","Proposed canonical path; no action","APPLY"])).state,"completed");
 assert.equal(fs.readFileSync(path.join(root,"Documents/a.pdf"),"utf8"),"synthetic");
});
