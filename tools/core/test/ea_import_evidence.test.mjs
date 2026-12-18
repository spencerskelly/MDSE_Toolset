import test from "node:test";
import assert from "node:assert/strict";
import {createImportPackage,parseImportPackage,importPackageHash,importSnapshotFingerprint} from "../src/import_package.ts";
import {eaSourceGuid,reconcileEaEvidence} from "../src/ea_import_evidence.ts";
import {reconcileImportFacts} from "../src/import_reconciliation.ts";
const path="Engineering/Requirement.md",guid="{11111111-2222-3333-4444-555555555555}";
const base="---\ntype: Requirement\nid: REQ-00001\nuid: 20261206120000000abcdefghijklm\nstatus: Draft\ntags: []\n---\n# Requirement\n\n## Source: EA\n\n- EA GUID: "+guid+"\n";
async function fixture(){
 const files=new Map([[path,base]]),after=base.replace("# Requirement","# Updated requirement");
 const records=[{table:"t_object",pk:"1",guid,disposition:"native_candidate",target:path,reason:"Translated",ownGuid:guid,expectedHash:await importPackageHash(after)},{table:"t_connector",pk:"2",guid:"link",disposition:"native_candidate",target:path,reason:"Relationship",ownGuid:null,expectedHash:await importPackageHash(after)}];
 const input={kind:"ea-model",actor:"engineer-a",createdAt:"2026-12-06T00:00:00Z",sources:[{kind:"EA",name:"fixture.qeax",sha256:"a".repeat(64)}],vaultFingerprint:await importPackageHash("marker"),snapshotFingerprint:await importSnapshotFingerprint(files),writes:[{path,before:base,after}],proposalReport:"Proposed",eaEvidence:{records,attachments:[]}};
 return {files,after,input};
}
test("EA model package preserves own GUID and separates connector mapping from target content matches",async()=>{
 const f=await fixture(),p=await createImportPackage(f.input);
 assert.equal((await parseImportPackage(JSON.stringify(p))).kind,"ea-model");
 assert.equal(eaSourceGuid(base),guid);
 assert.deepEqual((await reconcileEaEvidence(p.eaEvidence,new Map([[path,f.after]]))).map(r=>r.status),["present","held"]);
 assert.deepEqual((await reconcileEaEvidence(p.eaEvidence,f.files)).map(r=>r.status),["differs","differs"]);
 await assert.rejects(createImportPackage({...f.input,writes:[{path,before:base,after:f.after.replace(guid,"other-guid")}]}),/source identity/);
});
test("BOM document notes use existing identity controls",async()=>{
 const f=await fixture(),text=base.replace("type: Requirement","type: Document").replace("id: REQ-00001","id: DOC-00001").replace("tags: []","tags: []\npartNumber: 12345");
 const {eaEvidence,...input}=f.input;
 assert.equal((await createImportPackage({...input,kind:"bom-update",sources:[{kind:"BOM",name:"fixture.csv",sha256:"a".repeat(64)}],writes:[{path:"BOM/Drawing.md",before:null,after:text}]})).writes.length,1);
});
test("binary witnesses identify pending additions, without embedding payloads",async()=>{
 const f=await fixture(),p=await createImportPackage({...f.input,eaEvidence:{...f.input.eaEvidence,attachments:[{path:"Documents/Drawing.pdf",size:100,sha256:"b".repeat(64)}]}});
 assert.equal(p.eaEvidence.attachments.length,1);
 await assert.rejects(createImportPackage({...f.input,eaEvidence:{...f.input.eaEvidence,attachments:[{path:"../outside.pdf",size:100,sha256:"b".repeat(64)}]}}),/attachment witness/);
});
test("scalar fact results remain distinct from source-row coverage",()=>{
 const e={rows:[{row:1,disposition:"header",reason:"Header",target:"",proposals:[],evidence:"",required:[],member:null,held:false}],decisions:[],facts:[{path,key:"description",expected:"New"},{path,key:"partNumber",expected:"12345"}]};
 const actual=base.replace("tags: []","tags: []\ndescription: Old");
 assert.deepEqual(reconcileImportFacts(e,new Map([[path,actual]])).map(r=>r.status),["differs","missing"]);
});
