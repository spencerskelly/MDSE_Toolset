import test from "node:test";
import assert from "node:assert/strict";
import * as F from "../tools/workbench/src/flows.ts";
import {buildIndex} from "../tools/workbench/src/index.ts";
import {reviewFlowContinuitySnapshots} from "./release-flow-continuity.mjs";
const model=["---","type: Object","subtype: part","id: OBJ-00001","uid: 20261219120000001engineera----","status: Draft","tags: []","partNumber: SYNTHETIC-PART","revision: A","---","# Synthetic",""].join("\n");
const p="Part.md",def=F.flowDef("CHG"),author="engineera----";
function saved(){
 const r=F.startFlow(def,buildIndex(new Map([[p,model]])),p,author,new Date(2026,11,19,12,0),[]);
 const section=F.flowSections(def).filter(F.submittable)[0];
 for(const b of section.blocks)for(const f of b.fields??[])if(f.req&&f.kind!=="read"&&!r.vals[f.id])r.vals[f.id]=f.opts?.find(Boolean)??"Synthetic";
 const s=F.submitSection(def,r,section.key,author,new Date(2026,11,19,12,1));assert(s.rec);
 return s.rec;
}
function run(before,after,changedPaths){
 return reviewFlowContinuitySnapshots({base:"a".repeat(40),head:"b".repeat(40),before:new Map(before),after:new Map(after),changedPaths,problems:[]});
}
test("unchanged unfinished saved flow survives a changed selected part",()=>{
 const r=saved(),path=F.flowPath(r.flowId),text=F.renderFlowNote(def,r);
 const result=run([[p,model],[path,text]],[[p,model+"Changed."],[path,text]],[p]);
 assert.equal(result.rows.length,1,JSON.stringify(result.findings));assert.equal(result.rows[0].afterStatus,"open");assert(result.rows[0].issues.includes("AFFECTED_UNFINISHED_FLOW"));
 assert.equal(result.rows[0].recordChanged,false);assert.equal(result.privateDraftsInspected,false);
});
test("removed flow, rewritten history, changed pick and inconsistent completion hold",()=>{
 const r=saved(),path=F.flowPath(r.flowId),text=F.renderFlowNote(def,r);
 const before=[[p,model],[path,text]];
 const removed=run(before,[[p,model]],[path]);
 assert(removed.rows[0].issues.includes("FLOW_RECORD_REMOVED_REQUIRES_REVIEW"));
 const changed=structuredClone(r);changed.pick="Other.md";changed.events[1].by="engineerb----";changed.sub[Object.keys(changed.sub)[0]].by="engineerb----";changed.status="complete";
 const result=run(before,[[p,model],[path,F.renderFlowNote(def,changed)]],[path]);
 const issues=result.rows[0].issues;
 for(const code of ["FLOW_IDENTITY_OR_ORIGIN_CHANGED:pick","FLOW_EVENT_HISTORY_REWRITTEN","FLOW_COMPLETION_INCONSISTENT","FLOW_PICK_UNRESOLVED"])assert(issues.includes(code),code);
});
test("unsupported and duplicate state block records remain explicit",()=>{
 const r=saved(),path=F.flowPath(r.flowId),text=F.renderFlowNote(def,r);
 const result=run([[p,model]],[[p,model],[path,text+text]],[path]);
 assert(result.findings.some(f=>f.code==="INVALID_FLOW_RECORD"));
 assert.equal(result.authorizesRelease,false);
});

test("existing eight-character section checksum is supported and actual edits without resubmission are flagged",()=>{
 const r=saved(),path=F.flowPath(r.flowId),text=F.renderFlowNote(def,r),section=F.flowSections(def).filter(F.submittable)[0];
 assert.match(r.sub[section.key].hash,/^[a-f0-9]{8}$/);
 const edited=structuredClone(r),field=section.blocks.flatMap(b=>b.fields??[]).find(f=>f.kind!=="read"&&Object.hasOwn(r.vals,f.id));
 assert(field);edited.vals[field.id]+=" synthetic edit";
 const result=run([[p,model],[path,text]],[[p,model],[path,F.renderFlowNote(def,edited)]],[path]);
 assert.equal(result.rows.length,1,JSON.stringify(result.findings));
 assert(result.rows[0].issues.includes("FLOW_SECTION_CONTENT_CHANGED_WITHOUT_RESUBMIT:"+section.key));
 assert(result.rows[0].issues.includes("STALE_SUBMITTED_SECTION"));
});
