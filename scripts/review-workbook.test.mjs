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
function workbook(t,{formula=false,duplicates=false,badHeader=false,contextRows=null,baseRoot=null,propertyValue=null,sourceInfo=null}={}){
 const root=baseRoot??fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(),"mdse-review-")));if(!baseRoot)t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const entries={"[Content_Types].xml":"<Types/>"},names=Object.keys(tables);
 entries["xl/workbook.xml"]="<workbook><sheets>"+names.map((n,i)=>'<sheet name="'+n+'" r:id="r'+i+'"/>').join("")+"</sheets></workbook>";
 entries["xl/_rels/workbook.xml.rels"]="<Relationships>"+names.map((_,i)=>'<Relationship Id="r'+i+'" Target="worksheets/sheet'+i+'.xml"/>').join("")+"</Relationships>";
 for(const [i,name] of names.entries()){
  let data=tables[name].map(x=>[...x]);if(duplicates&&name==="Source Documents")data.push([...data[1]]);if(badHeader&&name==="Parts")data[0][0]="wrong";
  if(sourceInfo&&name==="Source Documents"){data[1][2]=sourceInfo.name;data[1][3]="folder/"+sourceInfo.name;data[1][4]=String(sourceInfo.size);data[1][5]=sourceInfo.sha256;}
  if(propertyValue!==null&&name==="Properties"){data[1][3]="Sourcing";data[1][4]=propertyValue;}
  if(contextRows&&["Parts","Properties","BOM Relationships","Validation","Document Associations"].includes(name)){data[0].push("Context Comparison","Context Note UID","Context Note SHA-256");for(const r of data.slice(1))r.push(...(contextRows[r[0]]??["","",""]));}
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

test("manual mapping reuses enhancement preflight and original revision BOM scan, never authorizes an apply",async t=>{
 const {createHash}=await import("node:crypto");
 const {assignmentTemplate,assignFamilies,rowDraft,recordRows,collectRows}=await import("./experimental/row-review.mjs");
 const {mappingTemplate,previewEnhancement,previewOriginalBom,readLocalVault}=await import("./experimental/import-preview.mjs");
 const {planReviewWorkbook}=await import("./experimental/review-workbook.mjs");
 const csv=Buffer.from("Parent Part Number,Parent CL1,Parent CL2,Child Part Number,Child CL1,Child CL2,Child Name,Linenumber,Amount,Unit\nP,A,01,0001,A,01,Resistor,1,2,ea\n");
 const sourceHash=createHash("sha256").update(csv).digest("hex");
 const sheets=Object.entries(tables).map(([name,data])=>({name,rows:data.map(row=>row.map(v=>({v:v??""})))}));
 const sources=sheets.find(s=>s.name==="Source Documents");
 sources.rows[1][2].v="a.csv";sources.rows[1][3].v="folder/a.csv";sources.rows[1][4].v=String(csv.length);sources.rows[1][5].v=sourceHash;
 const p=planReviewWorkbook({sheets},{...opts,reportSha256:"b".repeat(64)});
 const req=assignmentTemplate(p);req.families[0].reviewer="engineer";
 const a=assignFamilies(p,req,"coordinator",at),draft=rowDraft(p,a,"engineer");
 draft.decisions=p.rows.filter(r=>["P1","Q1","R1"].includes(r.sourceId)).map(r=>({rowId:r.id,action:"accept-proposal",comment:""}));
 const h=collectRows(p,a,[recordRows(p,a,draft,at)]);
 const map=mappingTemplate(h);map.companyNamespace="DEMO";map.dictionaryVersion="demo";map.taxonomyVersion="demo";
 const abstractUid="20260101000000000"+"abstract-----",partUid="20260101000000001"+"existing-----";
 Object.assign(map.parts[0],{canonicalName:"Resistor",objectType:"Part",abstractUid,bomType:"Electronic Component",bomCategory:"Resistor",controlMethod:"revision"});
 Object.assign(map.properties[0],{partRowId:map.parts[0].rowId,fieldKey:"rating",valueType:"number",value:0,unit:""});
 const root=fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(),"mdse-preview-")));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 fs.writeFileSync(path.join(root,".vault.yaml"),"name: demo\n");
 fs.writeFileSync(path.join(root,"abstract.md"),"---\ntype: Object\nuid: "+abstractUid+"\n---\n");
 fs.writeFileSync(path.join(root,"moved.md"),"---\ntype: Object\nuid: "+partUid+"\npartNumber: '0001'\nrevision: A\n---\n");
 const v=readLocalVault(root),result=previewEnhancement(h,map,v,at);
 assert.equal(result.enhancementDraft.parts.length,1);assert.equal(result.enhancementDraft.parts[0].reviewStatus,"proposed");assert.equal(result.enhancementDraft.properties[0].value,0);assert.equal(result.outcomes[0].existingMatches[0].path,"moved.md");
 assert.equal(result.preflight.candidates[0].action,"hold");assert.ok(result.preflight.findings.some(x=>x.code==="REVIEW"));assert.equal(result.enhancementDraft.evidence[0].sha256,undefined);assert.equal(result.authorizesVaultWrite,false);
 assert.equal(result.outcomes.find(o=>o.table==="BOM Relationships").route,"original-bom-scanner-required");
 map.properties[0].value=10;assert.equal(previewEnhancement(h,map,v,at).enhancementDraft.properties.length,0);
 const src=h.proposals.find(x=>x.row.table==="BOM Relationships").sourceAssertions[0].id;
 await assert.rejects(()=>previewOriginalBom(h,src,Buffer.from("wrong"),v,"engineer-----",at),/match/);
 const emptyRoot=fs.mkdtempSync(path.join(os.tmpdir(),"mdse-empty-"));t.after(()=>fs.rmSync(emptyRoot,{recursive:true,force:true}));fs.writeFileSync(path.join(emptyRoot,".vault.yaml"),"name: demo\n");
 const scan=await previewOriginalBom(h,src,csv,readLocalVault(emptyRoot),"engineer-----",at);
 assert.equal(scan.authorizesVaultWrite,false);assert.ok(scan.rowAudit.some(r=>r.child==="0001"&&r.childRevision==="A01"));assert.ok(scan.items.length>0);
 const rows=csv.toString().trim().split("\n").map(l=>l.split(","));
 const xlsx=Buffer.from(zipOf({"[Content_Types].xml":"<Types/>","xl/workbook.xml":'<workbook><sheets><sheet name="Original" r:id="r1"/></sheets></workbook>',"xl/_rels/workbook.xml.rels":'<Relationships><Relationship Id="r1" Target="worksheets/sheet1.xml"/></Relationships>',"xl/worksheets/sheet1.xml":"<worksheet><sheetData>"+rows.map((r,j)=>'<row r="'+(j+1)+'">'+r.map((v,k)=>'<c r="'+String.fromCharCode(65+k)+(j+1)+'" t="inlineStr"><is><t>'+v+'</t></is></c>').join("")+"</row>").join("")+"</sheetData></worksheet>"},true));
 sources.rows[1][2].v="a.xlsx";sources.rows[1][3].v="folder/a.xlsx";sources.rows[1][4].v=String(xlsx.length);sources.rows[1][5].v=createHash("sha256").update(xlsx).digest("hex");
 const xp=planReviewWorkbook({sheets},{...opts,reportSha256:"c".repeat(64)}),xr=assignmentTemplate(xp);xr.families[0].reviewer="engineer";
 const xa=assignFamilies(xp,xr,"coordinator",at),xd=rowDraft(xp,xa,"engineer");xd.decisions=xp.rows.filter(r=>r.sourceId==="R1").map(r=>({rowId:r.id,action:"accept-proposal",comment:""}));
 const xh=collectRows(xp,xa,[recordRows(xp,xa,xd,at)]),xid=xh.proposals[0].sourceAssertions[0].id;
 await assert.rejects(()=>previewOriginalBom(xh,xid,xlsx,readLocalVault(emptyRoot),"engineer-----",at),/worksheet/);
 const xscan=await previewOriginalBom(xh,xid,xlsx,readLocalVault(emptyRoot),"engineer-----",at,"Original");
 assert.ok(xscan.rowAudit.some(r=>r.child==="0001"&&r.childRevision==="A01"));assert.equal(xscan.sheetName,"Original");
 assert.deepEqual(fs.readdirSync(emptyRoot),[".vault.yaml"]);
 assert.equal(readLocalVault(root).fingerprint,v.fingerprint);
});

test("context-bound workbook separates confirmed matches from proposals and holds stale review, collection and preview",async t=>{
 const {exportContext}=await import("./experimental/intake-queue.mjs");
 const {assignmentTemplate,assignFamilies,rowDraft,recordRows,collectRows}=await import("./experimental/row-review.mjs");
 const {mappingTemplate,previewEnhancement,readLocalVault}=await import("./experimental/import-preview.mjs");
 const root=fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(),"mdse-context-workbook-")));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const vault=path.join(root,"vault"),output=path.join(root,"task");fs.mkdirSync(vault);fs.mkdirSync(output);fs.mkdirSync(path.join(vault,"Engineering"));fs.writeFileSync(path.join(vault,".vault.yaml"),"name: example\nvault_uid: 20260101000000000fixture------\n");
 const uid="20260101000000000"+"reviewer-----",note=path.join(vault,"Engineering","part.md");
 fs.writeFileSync(note,"---\ntype: Object\nuid: "+uid+"\npartNumber: '0001'\nrevision: A\nsourcing: OTS\n---\nCurrent manual content\n");
 const request={schema:"mdse-intake-context-request/0.1",vaultRoot:vault,approvedRoots:["Engineering"],partNumbers:["0001"],uids:[]},exported=path.join(output,"export.json"),ex=exportContext(request,exported),n=JSON.parse(fs.readFileSync(exported)).context.notes[0],session={request,exported,returnedSha256:ex.contextSha256};
 const {file}=workbook(t,{baseRoot:output,propertyValue:"designed",contextRows:{P1:["already-present",uid,n.noteSha256],P2:["not-found-in-scope","",""],Q1:["differs",uid,n.noteSha256],R1:["not-found-in-scope","",""],V1:["already-present",uid,"bad"]}});
 await assert.rejects(()=>readReviewWorkbook(file,{...opts,contextSession:{...session,returnedSha256:"bad"}}),/digest/);
 const plan=await readReviewWorkbook(file,{...opts,contextSession:session});
 const p1=plan.rows.find(r=>r.sourceId==="P1"),q1=plan.rows.find(r=>r.sourceId==="Q1"),v1=plan.rows.find(r=>r.sourceId==="V1");
 assert.equal(p1.status,"match");assert.equal(q1.status,"candidate");assert.ok(v1.issues.includes("context-note-reference-invalid"));
 const req=assignmentTemplate(plan);req.families[0].reviewer="engineer";const a=assignFamilies(plan,req,"coordinator",at),draft=rowDraft(plan,a,"engineer");
 draft.decisions=[{rowId:p1.id,action:"accept-proposal",comment:""}];assert.throws(()=>recordRows(plan,a,draft,at,session),/match/);
 draft.decisions=[{rowId:p1.id,action:"confirm-match",comment:"Compared original value and current note"},{rowId:q1.id,action:"accept-proposal",comment:""}];
 assert.throws(()=>recordRows(plan,a,draft,at),/requires original/);
 const receipt=recordRows(plan,a,draft,at,session);assert.throws(()=>collectRows(plan,a,[receipt]),/requires original/);
 const h=collectRows(plan,a,[receipt],session);assert.equal(h.counts.confirmedMatches,1);assert.equal(h.proposals.length,1);assert.equal(h.proposals[0].row.id,q1.id);
 assert.equal(h.contextBinding.contextSha256,ex.contextSha256);
 const map=mappingTemplate(h);map.companyNamespace="DEMO";map.dictionaryVersion="demo";map.taxonomyVersion="demo";
 assert.throws(()=>previewEnhancement(h,map,readLocalVault(vault),at),/requires original/);
 Object.assign(map.properties[0],{existingUid:uid,fieldKey:"sourcing",valueType:"enum",value:"designed"});
 const preview=previewEnhancement(h,map,readLocalVault(vault),at,session);assert.equal(preview.authorizesVaultWrite,false);
 assert.equal(preview.enhancementDraft.parts.length,0);assert.equal(preview.existingPropertyUpdates.length,1);
 assert.equal(preview.existingPropertyUpdates[0].uid,uid);assert.equal(preview.existingPropertyUpdates[0].currentValue,"OTS");assert.equal(preview.existingPropertyUpdates[0].proposedValue,"designed");
 map.properties[0].fieldKey="uid";assert.equal(previewEnhancement(h,map,readLocalVault(vault),at,session).existingPropertyUpdates.length,0);
 map.properties[0].fieldKey="sourcing";map.properties[0].existingUid="20260101000000001"+"reviewer-----";assert.equal(previewEnhancement(h,map,readLocalVault(vault),at,session).existingPropertyUpdates.length,0);map.properties[0].existingUid=uid;
 fs.appendFileSync(note,"later manual update\n");
 assert.throws(()=>recordRows(plan,a,draft,at,session),/context changed/);
 assert.throws(()=>collectRows(plan,a,[receipt],session),/context changed/);
 assert.throws(()=>previewEnhancement(h,map,readLocalVault(vault),at,session),/context changed/);
 await assert.rejects(()=>readReviewWorkbook(file,{...opts,contextSession:session}),/context changed/);
});

test("context-bound original BOM becomes a native dependency-closed Workbench review package for new identities only",async t=>{
 const {createHash}=await import("node:crypto"),{exportContext}=await import("./experimental/intake-queue.mjs");
 const {assignmentTemplate,assignFamilies,rowDraft,recordRows,collectRows}=await import("./experimental/row-review.mjs");
 const {previewOriginalBom,nativeBomSelectionTemplate,prepareNativeBomPackage,readLocalVault}=await import("./experimental/import-preview.mjs");
 const {parseImportPackage,verifyImportTarget}=await import("../tools/core/src/import_package.ts");
 const {validateImportReview,projectImportCoverage,matchImportSources}=await import("../tools/workbench/src/import_review.ts");
 const csv=Buffer.from("Parent Part Number,Parent CL1,Parent CL2,Child Part Number,Child CL1,Child CL2,Child Name,Linenumber,Amount,Unit\nP,A,01,0001,A,01,Resistor,1,2,ea\n"),sourceSha256=createHash("sha256").update(csv).digest("hex");
 const root=fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(),"mdse-native-intake-")));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const vault=path.join(root,"vault"),task=path.join(root,"task");fs.mkdirSync(vault);fs.mkdirSync(task);fs.mkdirSync(path.join(vault,"Engineering"));fs.writeFileSync(path.join(vault,".vault.yaml"),"name: demo\nvault_uid: 20260101000000000fixture------\n");
 const request={schema:"mdse-intake-context-request/0.1",vaultRoot:vault,approvedRoots:["Engineering"],partNumbers:["P","0001"],uids:[]},exported=path.join(task,"export.json"),ex=exportContext(request,exported),session={request,exported,returnedSha256:ex.contextSha256};
 const {file}=workbook(t,{baseRoot:task,sourceInfo:{name:"source.csv",size:csv.length,sha256:sourceSha256},contextRows:{R1:["not-found-in-scope","",""]}});
 const plan=await readReviewWorkbook(file,{...opts,contextSession:session}),req=assignmentTemplate(plan);req.families[0].reviewer="engineer";
 const a=assignFamilies(plan,req,"coordinator",at),d=rowDraft(plan,a,"engineer");d.decisions=[{rowId:plan.rows.find(r=>r.sourceId==="R1").id,action:"accept-proposal",comment:""}];
 const handoff=collectRows(plan,a,[recordRows(plan,a,d,at,session)],session),source=handoff.proposals[0].sourceAssertions[0].id,author="engineer-----";
 const args=[handoff,source,csv,readLocalVault(vault),author,at,null,session];
 const preview=await previewOriginalBom(...args),selection=nativeBomSelectionTemplate(preview);
 assert.ok(preview.nativeNewPartEligibleIds.length>0);
 await assert.rejects(prepareNativeBomPackage(...args,selection),/nonempty/);
 selection.selectedIds=[...preview.nativeNewPartEligibleIds];
 const p=await prepareNativeBomPackage(...args,selection),parsed=await parseImportPackage(JSON.stringify(p));
 assert.equal(parsed.kind,"bom-update");assert.ok(parsed.writes.length>0);assert.ok(parsed.writes.every(w=>w.before===null));
 assert.equal(parsed.sources[0].sha256,sourceSha256);assert.ok(parsed.rowEvidence.rows.length>0);assert.ok(parsed.proposalReport.includes(handoff.handoffSha256));
 const snapshot=readLocalVault(vault),policy={roots:[...new Set(parsed.writes.map(w=>w.path.split("/")[0]))],extensions:[".md"]};
 await verifyImportTarget(parsed,snapshot.files.get(".vault.yaml"),snapshot.files);
 const classes=JSON.parse(fs.readFileSync(new URL("../tools/core/src/classes.json",import.meta.url),"utf8"));
 assert.deepEqual(await validateImportReview(parsed,snapshot.files.get(".vault.yaml"),snapshot.files,policy,{classes}),[]);
 const projection=await projectImportCoverage(parsed,snapshot.files);assert.ok(projection.proposed.counts.present>0);
 assert.equal((await matchImportSources(parsed,[new File([csv],"renamed.csv")]))[0].state,"matched");assert.equal((await matchImportSources(parsed,[new File(["wrong"],"source.csv")]))[0].state,"missing");
 assert.deepEqual(fs.readdirSync(vault).sort(),[".vault.yaml","Engineering"]);
 await assert.rejects(prepareNativeBomPackage(...args,{...selection,previewSha256:"a".repeat(64)}),/preview changed/);
 const MDSE=(await import("../tools/core/src/mdse_core.js")).default;
 const newNote=parsed.writes.find(w=>MDSE.parse(w.after).meta.partNumber==="P"&&!MDSE.parse(w.after).meta.revision);assert.ok(newNote);fs.mkdirSync(path.dirname(path.join(vault,newNote.path)),{recursive:true});fs.writeFileSync(path.join(vault,newNote.path),newNote.after);
 const changed=readLocalVault(vault);await assert.rejects(verifyImportTarget(parsed,changed.files.get(".vault.yaml"),changed.files),/snapshot changed/);
 const args2=[handoff,source,csv,changed,author,at,null,session];
 const later=await previewOriginalBom(...args2);assert.notEqual(later.previewSha256,preview.previewSha256);
 await assert.rejects(prepareNativeBomPackage(...args2,selection),/preview changed/);
 const existingPn=MDSE.parse(newNote.after).meta.partNumber;
 const held=later.items.filter(i=>i.pn===existingPn);assert.ok(held.length>0);
 for(const it of held)assert.ok(!later.nativeNewPartEligibleIds.includes(it.id));
 const blocked=nativeBomSelectionTemplate(later);blocked.selectedIds=[held[0].id];
 await assert.rejects(prepareNativeBomPackage(...args2,blocked),/new part identities/);
});
