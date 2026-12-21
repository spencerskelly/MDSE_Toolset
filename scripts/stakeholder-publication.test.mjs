import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {buildBom,parseDelimited} from "../tools/importer/src/bom.ts";
import {buildIndex} from "../tools/workbench/src/index.ts";
import {bomReport,bomReportCsv} from "../tools/workbench/src/bom_report.ts";
import {readLocalVault} from "./experimental/import-preview.mjs";
import {initRegister,appendEvents,inspectRegister} from "./experimental/document-register.mjs";
import {previewStakeholderBom,createBomDraft,retainBomDraft,verifyRetainedBom,recordStakeholderIssue} from "./experimental/stakeholder-publication.mjs";
const at="2026-01-01T00:00:00.000Z",later="2026-01-02T00:00:00.000Z",classes=JSON.parse(fs.readFileSync(new URL("../tools/core/src/classes.json",import.meta.url),"utf8"));
function fixture(t){
 const p=fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(),"mdse-publish-")));t.after(()=>fs.rmSync(p,{recursive:true,force:true}));
 const vault=path.join(p,"vault"),archive=path.join(p,"archive"),register=path.join(p,"register"),draft=path.join(p,"draft");fs.mkdirSync(vault);fs.mkdirSync(archive);initRegister(register);
 const result=buildBom(parseDelimited("Parent Part Number,Parent CL1,Parent CL2,Child Part Number,Child CL1,Child CL2,Child Name,Linenumber,Amount,Unit\nP,A,01,0001,A,01,Resistor,1,2,ea\n"),{sourceName:"synthetic.csv",fingerprint:"a".repeat(64),runDate:at,authorCode:"engineer-----",classes,existing:null,pending:[],revisionNotes:true});
 assert.equal(result.status,"WRITE_READY");
 for(const f of result.files.filter(f=>/\.md$/i.test(f.path))){const dest=path.join(vault,f.path);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,f.content);}
 fs.writeFileSync(path.join(vault,".vault.yaml"),"vault_uid: 20260101000000000abcdefghijklm\n");
 const snapshot=readLocalVault(vault),ix=buildIndex(snapshot.files,{classes}),root=[...ix.notes.values()].find(n=>n.meta.partNumber==="P"&&n.meta.revision==="A");
 assert.ok(root);const request={schema:"mdse-stakeholder-bom-request/0.1",rootUid:root.uid,revision:"A",approvedRoots:["BOM"],actor:"engineer",at};
 return {vault,archive,register,draft,request,root,ix};
}
test("native BOM data to exact retained artifact and existing outgoing register, no automatic issue",async t=>{
 const {vault,archive,register,draft,request,root,ix}=fixture(t);
 const m=await createBomDraft(vault,request,draft);assert.equal(m.authorizesRelease,false);
 assert.equal(fs.readFileSync(path.join(draft,"BOM.csv"),"utf8"),bomReportCsv(bomReport(ix,root.path)));
 assert.ok(m.sources.some(n=>n.partNumber==="0001"&&n.revision==="A"));
 const retained=await retainBomDraft(vault,draft,archive,m.draftSha256,later);assert.equal(retained.delivered,false);assert.equal(inspectRegister(register).outgoing.length,0);
 await assert.rejects(retainBomDraft(vault,draft,archive,m.draftSha256,later),/EEXIST/);
 const dir=path.join(archive,retained.issueId);assert.ok(fs.readFileSync(path.join(dir,"BOM.csv")).equals(fs.readFileSync(path.join(draft,"BOM.csv"))));
 appendEvents(register,[{id:"doc",type:"document",actor:"engineer",at,data:{documentId:"D1",number:"DEMO",title:"Synthetic BOM",kind:"BOM"}},{id:"rev",type:"revision",actor:"engineer",at,data:{revisionId:"R1",documentId:"D1",literal:"A",state:"review",releaseEvidence:null}}]);
 // A later vault edit does not change what was retained or delivered.
 fs.appendFileSync(path.join(vault,root.path),"\nManual change\n");
 const q={eventId:"OUT1",revisionId:"R1",rootLabel:"issued",actor:"engineer",at:later,eventDate:later,stakeholder:"synthetic stakeholder",evidence:"Confirmed sent the exact archived CSV",status:"shared",retainedSha256:retained.retainedSha256,sharedSha256:m.artifact.sha256};
 assert.throws(()=>recordStakeholderIssue(register,archive,retained.issueId,{...q,sharedSha256:"b".repeat(64)}),/exact retained/);
 const recorded=recordStakeholderIssue(register,archive,retained.issueId,q);
 assert.equal(recorded.written,2);assert.equal(recordStakeholderIssue(register,archive,retained.issueId,q).unchanged,1);
 const s=inspectRegister(register);assert.equal(s.outgoing.length,1);assert.ok(s.outgoing[0].data.baseline.includes(m.vaultSnapshotSha256));assert.equal(s.locations[0].data.official,"yes");
 fs.appendFileSync(path.join(dir,"BOM.csv"),"tampered");assert.throws(()=>verifyRetainedBom(archive,retained.issueId),/differs/);
});
test("pinned revision, explicit scope, current baseline and unchanged draft are required",async t=>{
 const {vault,archive,draft,request,root,ix}=fixture(t);
 await assert.rejects(previewStakeholderBom(vault,{...request,revision:"B"}),/explicit Object revision/);
 await assert.rejects(previewStakeholderBom(vault,{...request,approvedRoots:["Elsewhere"]}),/publication scope/);
 const m=await createBomDraft(vault,request,draft);
 fs.writeFileSync(path.join(vault,"Unrelated.md"),"# Manually updated note\n");
 await assert.rejects(retainBomDraft(vault,draft,archive,m.draftSha256,later),/changed/);
 fs.writeFileSync(path.join(draft,"BOM.csv"),"different");
 await assert.rejects(retainBomDraft(vault,draft,archive,m.draftSha256,later),/artifact differs/);
 assert.deepEqual(fs.readdirSync(archive),[]);
});
