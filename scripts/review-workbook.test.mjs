import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {zipOf} from "../tools/importer/test/xlsx_fixture.ts";
import {initRegister,inspectRegister,appendEvents} from "./experimental/document-register.mjs";
import {readReviewWorkbook,registerReviewPlan,reviewTemplate,reviewTask,recordReview,validatePlan} from "./experimental/review-workbook.mjs";
const at="2026-01-01T00:00:00.000Z",hash="a".repeat(64),opts={root:"synthetic-root",actor:"reviewer",at};
const tables={
 "Source Documents":[["Doc ID","Family","File name","Location (folder path)","Size (bytes)","SHA-256","Accessed?","Document identity as stated in content"],["D1","family","a.xlsx","folder/a.xlsx","10",hash,"Yes - full file downloaded and read","synthetic"],["D2","family","b.xlsx","folder/b.xlsx",null,null,"No - located only",""]],
 "Parts":[["Part ID","Family","Part number (as printed)","Revision (as printed)","Source Doc IDs (BOM documents containing it)"],["P1","family","0001","A","D1"],["P2","family","0002","A","D2"]],
 "Properties":[["Property ID","Family","Subject","Property","Value","Source Doc ID","Location (page / sheet!cell / section)"],["Q1","family","0001","rating","0","D1","Sheet!A1"]],
 "BOM Relationships":[["Rel ID","Family","Source Doc ID","Location (sheet!cell)","Parent PN","Child PN (as printed)","Qty","Child rev (as printed)"],["R1","family","D1","Sheet!A2","P","0001","1","A"],["R2","family","D1","Sheet!A3","P","0001","4 2",null]],
 "Validation":[["Validation ID","Family","Source Doc ID","Location","Test / section","Result"],["V1","family","D1","page 1","test","FAIL"]],
 "Document Associations":[["Association ID","Family","Source Doc ID","Relationship","Associated item","Location"],["A1","family","missing","reference","0001","page"]],
 "Conflicts":[["Conflict ID","Family","Item","Attribute","Value A","Source A","Value B","Source B","Status"],["C1","family","P","rating","1","D1 page 1","2","D2 page 1","open"]],
 "Duplicate Candidates":[["Group ID","Family","Type","Member Doc IDs","Recommendation"],["G1","family","possible","D1, D2","hold"]],
 "Missing Information":[["Item ID","Family","Missing / unclear information","Suggested next step"],["M1","family","source unread","retrieve"]]
};
const esc=s=>String(s).replaceAll("&","&amp;").replaceAll("<","&lt;");
function workbook(t,{formula=false,duplicates=false,badHeader=false}={}){
 const root=fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(),"mdse-review-")));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const entries={"[Content_Types].xml":"<Types/>"},names=Object.keys(tables);
 entries["xl/workbook.xml"]="<workbook><sheets>"+names.map((n,i)=>'<sheet name="'+n+'" r:id="r'+i+'"/>').join("")+"</sheets></workbook>";
 entries["xl/_rels/workbook.xml.rels"]="<Relationships>"+names.map((_,i)=>'<Relationship Id="r'+i+'" Target="worksheets/sheet'+i+'.xml"/>').join("")+"</Relationships>";
 for(const [i,name] of names.entries()){
  let data=tables[name].map(x=>[...x]);if(duplicates&&name==="Source Documents")data.push([...data[1]]);if(badHeader&&name==="Parts")data[0][0]="wrong";
  entries["xl/worksheets/sheet"+i+".xml"]="<worksheet><sheetData>"+data.map((row,j)=>'<row r="'+(j+1)+'">'+row.map((v,k)=>{
   if(v===null)return "";const cell=String.fromCharCode(65+k)+(j+1);
   if(formula&&name==="Properties"&&j===1&&k===4)return '<c r="'+cell+'"><f>1+1</f><v>2</v></c>';
   return '<c r="'+cell+'" t="inlineStr"><is><t>'+esc(v)+'</t></is></c>';
  }).join("")+"</row>").join("")+"</sheetData></worksheet>";
 }
 const file=path.join(root,"review.xlsx");fs.writeFileSync(file,zipOf(entries,true));return {root,file};
}
test("actual workbook adapter accounts for every row; reported hashes never become observations",async t=>{
 const {root,file}=workbook(t),plan=await readReviewWorkbook(file,opts),registry=path.join(root,"registry");initRegister(registry);
 assert.equal(plan.inventoryEvents.length,2);assert.equal(plan.rows.length,12);
 assert.equal(plan.counts.Parts.held,1);assert.equal(plan.counts["BOM Relationships"].held,1);
 assert.equal(plan.rows.find(x=>x.sourceId==="P1").values["Part number (as printed)"],"0001");
 assert.equal(plan.rows.find(x=>x.sourceId==="V1").values.Result,"FAIL");
 assert.equal(plan.rows.find(x=>x.sourceId==="A1").status,"held");
 assert.equal(registerReviewPlan(registry,plan).registered,2);
 assert.equal(registerReviewPlan(registry,plan).unchanged,2);
 const later=await readReviewWorkbook(file,{...opts,actor:"other",at:"2026-01-02T00:00:00.000Z"});
 assert.equal(registerReviewPlan(registry,later).unchanged,2);
 const s=inspectRegister(registry);assert.equal(s.counts.inventoryLocations,2);assert.equal(s.counts.observations,0);assert.equal(s.counts.importedCurrent,0);assert.equal(s.exactDuplicateCandidates.length,0);
 assert.equal(s.inventory.find(x=>x.relativePath==="folder/a.xlsx").reportedSha256,hash);
 appendEvents(registry,[{id:"verified",actor:"engineer",at,type:"observe",data:{root:opts.root,relativePath:"folder/a.xlsx",revisionId:null,access:"full",sha256:hash,size:10,official:"unknown",restricted:"unknown",lastOpenedAt:null,lastOpenEvidence:null}}]);
 assert.equal(inspectRegister(registry).inventory.find(x=>x.relativePath==="folder/a.xlsx").reportedMatchesVerified,true);
});
test("hold cached formula, duplicate sources and unresolved references; refuse missing schema",async t=>{
 const one=workbook(t,{formula:true,duplicates:true});const p=await readReviewWorkbook(one.file,opts);
 assert.equal(p.counts["Source Documents"].held,2);assert.ok(p.rows.find(r=>r.sourceId==="Q1").issues.includes("formula-cached-value"));
 assert.ok(p.rows.find(r=>r.sourceId==="P1").issues.some(x=>x.startsWith("unresolved-source-reference")));
 const bad=workbook(t,{badHeader:true});await assert.rejects(readReviewWorkbook(bad.file,opts),/headers/);
});
test("review tasks bind plan, show evidence and hold conflict/duplicate decisions separately",async t=>{
 const {file}=workbook(t),p=await readReviewWorkbook(file,opts),d=reviewTemplate(p,"engineer");
 const candidate=p.reviewTasks.find(x=>x.table==="Properties"),held=p.reviewTasks.find(x=>x.table==="Conflicts");
 assert.equal(reviewTask(p,candidate.id).sources.length,1);
 d.decisions.find(x=>x.taskId===candidate.id).action="accept-proposal";
 const decision=d.decisions.find(x=>x.taskId===held.id);decision.action="accept-proposal";
 assert.throws(()=>recordReview(p,d,at),/Held tasks/);
 decision.action="revise";decision.comment="resolve evidence";const r=recordReview(p,d,at);assert.equal(r.counts.acceptedProposals,1);assert.equal(r.counts.revise,1);assert.equal(r.authorizesVaultWrite,false);assert.equal(r.authorizesFileAction,false);
 assert.throws(()=>validatePlan({...p,authorizesVaultWrite:true}),/binding/);
 assert.equal(Object.values(r.counts).reduce((a,b)=>a+b,0),p.rows.length-2);
});

test("manual family ownership and individual row decisions preserve all outcomes and block held acceptance",async t=>{
 const {assignmentTemplate,assignFamilies,rowDraft,recordRows,collectRows}=await import("./experimental/row-review.mjs");
 const {file}=workbook(t),p=await readReviewWorkbook(file,opts),request=assignmentTemplate(p);
 const empty=assignFamilies(p,request,"coordinator",at);
 assert.equal(collectRows(p,empty,[]).counts.unassigned,10);
 request.families[0].reviewer="engineer1";
 const a=assignFamilies(p,request,"coordinator",at),draft=rowDraft(p,a,"engineer1");
 const part=p.rows.find(r=>r.sourceId==="P1"),held=p.rows.find(r=>r.sourceId==="P2"),validation=p.rows.find(r=>r.sourceId==="V1");
 assert.throws(()=>rowDraft(p,a,"engineer2"),/No rows/);
 draft.decisions=[{rowId:part.id,action:"accept-proposal",comment:""},{rowId:held.id,action:"accept-proposal",comment:""}];
 assert.throws(()=>recordRows(p,a,draft,at),/Held row/);
 draft.decisions[1].action="revise";assert.throws(()=>recordRows(p,a,draft,at),/requires comment/);
 draft.decisions[1].comment="Retrieve evidence";draft.decisions.push({rowId:validation.id,action:"accept-proposal",comment:"Retain failed result"});
 const receipt=recordRows(p,a,draft,at),out=collectRows(p,a,[receipt]);
 assert.equal(out.counts.pending,7);assert.equal(out.counts.acceptedProposals,2);assert.equal(out.counts.revise,1);
 assert.equal(out.proposals.find(x=>x.row.id===part.id).route,"controlled-change-assessment");
 assert.equal(out.proposals.find(x=>x.row.id===validation.id).row.values.Result,"FAIL");
 assert.equal(out.proposals[0].sourceAssertions[0].type,"inventory");
 assert.equal(out.authorizesVaultWrite,false);assert.equal(out.authorizesRelease,false);assert.equal(out.authorizesFileAction,false);
 assert.throws(()=>collectRows(p,a,[receipt,receipt]),/duplicate/);
 assert.throws(()=>collectRows(p,empty,[receipt]),/Stale/);
 assert.throws(()=>recordRows(p,a,{...draft,reviewer:"engineer2"},at),/no assigned rows/);
 assert.throws(()=>collectRows(p,a,[{...receipt,authorizesVaultWrite:true}]),/checksum/);
 const source=p.rows.find(r=>r.table==="Source Documents");
 assert.throws(()=>recordRows(p,a,{...draft,decisions:[{rowId:source.id,action:"accept-proposal",comment:""}]},at),/unassigned/);
});
