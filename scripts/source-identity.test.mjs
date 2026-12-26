import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {startPilot,openPilotConfig} from "./experimental/pilot-start.mjs";
import {observeLocalSource,appendEvents,inspectRegister} from "./experimental/document-register.mjs";
import {identityTemplate,prepareIdentityReview,recordIdentityReview} from "./experimental/source-identity.mjs";
import {guidedIntakeAction} from "./experimental/pilot-action.mjs";
const actor="engineer",at="2026-12-21T00:00:00.000Z";
async function fixture(t){
 const root=fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(),"mdse-identity-")));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 for(const f of ["Vault","Intake/Returns","Documents"])fs.mkdirSync(path.join(root,f),{recursive:true});
 fs.writeFileSync(path.join(root,"Vault/.vault.yaml"),"vault_uid: 20260101000000000abcdefghijklm\n");
 const source=path.join(root,"Documents");for(const f of ["a.pdf","b.pdf"])fs.writeFileSync(path.join(source,f),"synthetic");
 await startPilot(root,actor);const {p}=openPilotConfig(root);
 const o=observeLocalSource(p.register,"Documents",source,"a.pdf",actor,at);observeLocalSource(p.register,"Documents",source,"b.pdf",actor,at);
 appendEvents(p.register,[{id:"INV",type:"inventory",actor,at,data:{root:"Documents",relativePath:"a.pdf",reportSha256:"a".repeat(64),sourceId:"synthetic",sheetRow:2,reportedAccess:"full",reportedSha256:o.sha256,reportedSize:9,family:"Sample",sourceIdentity:"EX A"}}]);
 const template=identityTemplate(p.register,"Documents"),r=template.request;
 r.documents=[{documentId:"DOC",number:"EX",title:"Synthetic drawing",kind:"drawing"}];r.revisions=[{revisionId:"REV",documentId:"DOC",literal:"A"}];
 for(const row of r.rows)Object.assign(row,{sourceFolder:"Documents",revisionId:"REV",official:"no",restricted:"no",identityEvidence:"Reviewed drawing title and revision",protectionEvidence:"Owner checked access and issuance",inventoryAssertionId:row.relativePath==="a.pdf"?"INV":null});
 return {root,p,source,template,r};
}
test("batch reviewed metadata records new identities without mutating historical observations or source bytes",async t=>{
 const f=await fixture(t),before=inspectRegister(f.p.register),prepared=prepareIdentityReview(f.p.register,f.root,f.r,actor,at);
 assert.equal(prepared.observations.length,2);assert.equal(inspectRegister(f.p.register).head,before.head);
 recordIdentityReview(f.p.register,prepared);const after=inspectRegister(f.p.register);
 assert.equal(after.counts.documents,1);assert.equal(after.counts.revisions,1);assert.equal(after.revisions[0].state,"unknown");assert.equal(after.counts.observations,4);assert.equal(after.counts.locations,2);
 assert.ok(after.locations.every(x=>x.data.revisionId==="REV"&&x.data.official==="no"));
 assert.ok(after.historicalObservations.filter(x=>before.locations.some(o=>o.id===x.id)).every(x=>x.data.revisionId===null));
 assert.equal(after.locations.find(x=>x.data.relativePath==="a.pdf").data.metadataReview.inventoryAssertionId,"INV");
 assert.equal(fs.readFileSync(path.join(f.source,"a.pdf"),"utf8"),"synthetic");
 assert.throws(()=>recordIdentityReview(f.p.register,prepared),/changed/);
});
test("inventory leads cannot override observed bytes, protect known status, or reassign same revision",async t=>{
 const f=await fixture(t);const r=structuredClone(f.r);r.rows[1].inventoryAssertionId="INV";
 assert.throws(()=>prepareIdentityReview(f.p.register,f.root,r,actor,at),/Inventory assertion/);
 const p=prepareIdentityReview(f.p.register,f.root,f.r,actor,at);fs.appendFileSync(path.join(f.source,"a.pdf"),"changed");
 assert.throws(()=>recordIdentityReview(f.p.register,p),/changed/);
 assert.equal(inspectRegister(f.p.register).counts.documents,0);
});
test("guided template and identity confirmation preserve private register on cancel or changed request",async t=>{
 const f=await fixture(t),run=async answers=>guidedIntakeAction({ask:async()=>answers.shift(),report:()=>{}});
 assert.equal((await run([f.root,"IDENTITY-TEMPLATE","Documents","CANCEL"])).state,"cancelled");
 const made=await run([f.root,"IDENTITY-TEMPLATE","Documents","APPLY"]),file=path.join(made.result.folder,"request.json");
 fs.writeFileSync(file,JSON.stringify(f.r));
 assert.equal((await run([f.root,"IDENTIFY",file,"CANCEL"])).state,"cancelled");
 assert.equal(inspectRegister(f.p.register).counts.documents,0);
 const answers=[f.root,"IDENTIFY",file];await assert.rejects(guidedIntakeAction({ask:async()=>{if(answers.length)return answers.shift();fs.appendFileSync(file," ");return "APPLY";},report:()=>{}}),/changed after preview/);
 assert.equal((await run([f.root,"IDENTIFY",file,"APPLY"])).state,"completed");
 assert.equal(inspectRegister(f.p.register).counts.documents,1);
});
test("identity review cannot clear official protection, reassign same bytes or backdate known access",async t=>{
 const f=await fixture(t);f.r.rows[0].official="yes";f.r.rows[0].lastOpenedAt="2025-01-01T00:00:00.000Z";f.r.rows[0].lastOpenEvidence="Synthetic access log";
 recordIdentityReview(f.p.register,prepareIdentityReview(f.p.register,f.root,f.r,actor,at));
 const r=inspectRegister(f.p.register),o=r.locations.find(x=>x.data.relativePath===f.r.rows[0].relativePath);
 const base={schema:f.r.schema,registerHead:r.head,documents:[],revisions:[],rows:[{...f.r.rows[0],observationId:o.id,official:"no"}]};
 assert.throws(()=>prepareIdentityReview(f.p.register,f.root,base,actor,at),/cannot be silently cleared/);
 const other=structuredClone(base);other.rows[0].official="yes";other.rows[0].revisionId="REV2";other.revisions=[{revisionId:"REV2",documentId:"DOC",literal:"B"}];
 assert.throws(()=>prepareIdentityReview(f.p.register,f.root,other,actor,at),/Identity changed/);
 const back=structuredClone(base);back.rows[0].official="yes";back.rows[0].lastOpenedAt="2024-01-01T00:00:00.000Z";
 assert.throws(()=>prepareIdentityReview(f.p.register,f.root,back,actor,at),/backdate/);
});
