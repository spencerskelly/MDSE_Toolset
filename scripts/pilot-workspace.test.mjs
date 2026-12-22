import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {initRegister,appendEvents,inspectRegister} from "./experimental/document-register.mjs";
import {init,enqueue} from "./experimental/intake-queue.mjs";
import {buildIndex} from "../tools/workbench/src/index.ts";
import {planAddElement} from "../tools/workbench/src/edit.ts";
import {prepareVaultWord} from "./experimental/edit-word.mjs";
import {inspectIntakeSnapshot} from "../tools/workbench/src/intake_snapshot.ts";
import {preparePilotWorkspace,renderPilotPage} from "./experimental/pilot-workspace.mjs";
const at="2026-01-01T00:00:00.000Z",hash="a".repeat(64);
const classes=JSON.parse(fs.readFileSync(new URL("../tools/core/src/classes.json",import.meta.url),"utf8"));
const evt=(id,type,data,at0=at)=>({id,type,actor:"engineer",at:at0,data});
function fixture(t){
 const root=fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(),"mdse-pilot-")));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const [register,queue,vault,source,sessionDir]=["register","queue","vault","source","session"].map(x=>path.join(root,x));
 initRegister(register);init(queue);for(const p of [vault,source,sessionDir])fs.mkdirSync(p);
 fs.writeFileSync(path.join(vault,".vault.yaml"),"vault_uid: 20260101000000000abcdefghijklm\n");
 fs.writeFileSync(path.join(source,"example.txt"),"synthetic source");
 enqueue(queue,source,"engineer",["example.txt"]);enqueue(queue,source,"other",["example.txt"].map(x=>{fs.writeFileSync(path.join(source,x),"changed synthetic source");return x;}));
 const obs=(id,relativePath,opts={})=>evt(id,"observe",{root:"documents",relativePath,revisionId:"REV",access:"full",sha256:hash,size:10,official:"no",restricted:"no",lastOpenedAt:null,lastOpenEvidence:null,...opts},id==="O3"?"2026-01-02T00:00:00.000Z":at);
 appendEvents(register,[evt("D","document",{documentId:"DOC",number:"EXAMPLE",title:"Synthetic </script><script>globalThis.injected=true</script>",kind:"drawing"}),evt("R","revision",{revisionId:"REV",documentId:"DOC",literal:"A",state:"review",releaseEvidence:null}),obs("O1","a.pdf"),obs("O2","b.pdf"),evt("OUT","outgoing",{revisionId:"REV",observations:["O1"],stakeholder:"stakeholder",eventDate:at,baseline:"retained",evidence:"confirmed sent",status:"shared"}),obs("O3","a.pdf",{sha256:"b".repeat(64)}),obs("O4","c.pdf")]);
 const p=planAddElement(buildIndex(new Map(),{classes}),classes,{type:"Requirement",subtype:"engineering",title:"Synthetic requirement",folder:"Requirements",text:"The device shall indicate status.",author:"engineer-----",now:new Date(at)});
 assert.deepEqual(p.problems,[]);const w=p.writes[0],f=path.join(vault,w.path);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,w.after);
 const n=[...buildIndex(new Map([[w.path,w.after]]),{classes}).notes.values()][0];
 const {session,bytes}=prepareVaultWord(vault,{schema:"mdse-edit-word-request/0.1",actor:"engineer",approvedRoots:["Requirements"],selection:[n.uid]});
 fs.writeFileSync(path.join(sessionDir,"session.json"),JSON.stringify(session));const returnedFile=path.join(root,"working.docx");fs.writeFileSync(returnedFile,bytes);
 const office={label:"requirement-review",kind:"docx",sessionDir,returnedFile,sessionSha256:session.sessionSha256};
 return {root,register,queue,vault,req:{schema:"mdse-pilot-workspace-request/0.1",reviewer:"engineer",register,queue,vault,office:[office,{...office,label:"invalid",sessionSha256:"b".repeat(64)}]}};
}
test("unified projection reuses recorded queue and register, preserves historical issue and independent Office preview",async t=>{
 const {req,register,vault}=fixture(t),before=inspectRegister(register),p=await preparePilotWorkspace(req,at);
 assert.equal(p.vaultUid,"20260101000000000abcdefghijklm");const view=await inspectIntakeSnapshot(JSON.stringify(p),p.vaultUid);assert.equal(view.groups[0].rows.length,1);assert.equal(view.groups.find(g=>g.label==="Outgoing documents").rows.length,1);assert.equal(p.queue.batches.length,1);assert.equal(p.queue.batches[0].state,"queued");assert.equal(p.register.outgoing[0].artifacts[0].observationId,"O1");assert.equal(p.register.outgoing[0].artifacts[0].currentObservation,false);
 assert.deepEqual(p.register.duplicates[0].observationIds,["O2","O4"]);assert.equal(p.register.counts.reviewedCompleteCurrent,0);assert.equal(p.office[0].counts.unchanged,1);assert.equal(p.office[1].state,"held");
 assert.equal(p.authorizesVaultWrite,false);assert.equal(p.authorizesAIExecution,false);assert.equal(inspectRegister(register).head,before.head);
 const page=renderPilotPage(p);assert.ok(page.includes("pilot-snapshot"));assert.ok(!page.includes("Synthetic </script>"));assert.ok(page.includes("\\u003c/script\\u003e"));assert.ok(!page.includes(vault));assert.ok(!page.includes(req.queue));
});

test("migration overview counts distinct current locations, not historical records or assertions; technical review is separate from disposition",async t=>{
 const {req,register}=fixture(t);
 const inv=(id,relativePath,opts={})=>evt(id,"inventory",{root:"documents",relativePath,reportSha256:hash,sourceId:"synthetic",sheetRow:2,reportedAccess:"located",reportedSha256:null,reportedSize:null,family:null,sourceIdentity:null,...opts});
 const assessment=(id,o,sha=hash)=>evt(id,"source-assessment",{observationId:o,sourceSha256:sha,scope:"entire-source",basis:"Synthetic review",items:[{locator:"All",disposition:"already-present",reference:"Checked target",reason:"Reviewed"}]},"2026-01-03T00:00:00.000Z");
 const observation=(id,relativePath,opts={})=>evt(id,"observe",{root:"documents",relativePath,revisionId:"REV",access:"full",sha256:hash,size:10,official:"no",restricted:"no",lastOpenedAt:null,lastOpenEvidence:null,...opts});
 appendEvents(register,[inv("I1","a.pdf",{reportedSha256:hash}),inv("I2","missing.pdf"),inv("I3","missing.pdf",{sheetRow:3}),observation("PARTIAL","partial.pdf",{access:"partial",sha256:null,size:null}),observation("UNKNOWN","unknown.pdf",{revisionId:null,official:"unknown"}),assessment("A2","O2"),assessment("A3","O3","b".repeat(64)),evt("P2","processed",{observationId:"O2",stage:"imported",reference:"Synthetic recorded import"}),evt("RETAIN","disposition",{observationId:"O2",targetObservationId:null,action:"retain",basis:"reviewed",reference:"Synthetic retained advice",approvedBy:null})]);
 const before=inspectRegister(register).head,snapshot=await preparePilotWorkspace(req,at),p=snapshot.register.migrationProgress;
 const view=await inspectIntakeSnapshot(JSON.stringify(snapshot),snapshot.vaultUid);assert.equal(view.groups.find(g=>g.label==="Migration locations").rows.length,6);
 assert.equal(p.identifiedLocations,6);assert.deepEqual(p.stages,{"inventory-discrepancy":1,"technical-review-complete":1,"technical-review-open":1,"access-held":1,"identity-protection-review":1,"reported-only":1});
 assert.equal(p.historicalObservations,1);assert.equal(p.documents,1);assert.equal(p.revisions,1);assert.equal(p.byRoot[0].identifiedLocations,6);
 assert.equal(p.rows.find(x=>x.observationId==="O3").protectedLocation,true);assert.equal(p.rows.find(x=>x.observationId==="O3").state,"inventory-discrepancy");
 assert.equal(p.recordedImportedLocations,1);assert.equal(p.receiptLinkedLocations,0);assert.equal(p.dispositionRecords.retain,1);assert.equal(p.authorizesFileAction,false);assert.equal(inspectRegister(register).head,before);
});
