import test from "node:test";
import assert from "node:assert/strict";
import {validateImportReview} from "../src/import_review.ts";
import {createImportPackage,importPackageHash,importSnapshotFingerprint} from "../../core/src/import_package.ts";
const path="Parts/Controller.md",marker="uid: fixture\n",base="---\ntype: Object\nsubtype: part\nid: OBJ-00001\nuid: 20261206120000000abcdefghijklm\nstatus: Draft\ntags: []\npartNumber: 42000001\ndescription: Original\n---\n# Controller\n",next=base.replace("description: Original","description: Updated");
async function pack(files:Map<string,string>,after=next){
 return createImportPackage({actor:"engineer-a",createdAt:"2026-12-06T00:00:00Z",sources:[{kind:"BOM",name:"synthetic.xlsx",sha256:"a".repeat(64)}],vaultFingerprint:await importPackageHash(marker),snapshotFingerprint:await importSnapshotFingerprint(files),writes:[{path,before:base,after}],proposalReport:"Proposal"});
}
test("review verifies current snapshot and configured scope",async()=>{
 const files=new Map([[path,base]]),p=await pack(files);
 assert.deepEqual(await validateImportReview(p,marker,files,{roots:["Parts"],extensions:[".md"]}),[]);
 assert.ok((await validateImportReview(p,marker,files,{roots:["Other"],extensions:[".md"]})).some(x=>x.includes("Outside configured scope")));
});
test("review blocks colliding identities and newly unresolved relationships",async()=>{
 const files=new Map([[path,base],["Parts/Other.md",base]]),p=await pack(files);
 assert.ok((await validateImportReview(p,marker,files,{roots:["Parts"],extensions:[".md"]})).some(x=>x.includes("Duplicate identity")));
 const clean=new Map([[path,base]]),bad=next.replace("description: Updated","description: Updated\ntrace: \"[[Missing]]\"");
 assert.ok((await validateImportReview(await pack(clean,bad),marker,clean,{roots:["Parts"],extensions:[".md"]})).some(x=>x.includes("New unresolved relationship")));
});

test("EA attachment inventory blocks incomplete note group from application",async()=>{
 const files=new Map([[path,base]]),after=next+"\n## Source: EA\n\n- EA GUID: {11111111-2222-3333-4444-555555555555}\n";
 const p=await createImportPackage({kind:"ea-model",actor:"engineer-a",createdAt:"2026-12-06T00:00:00Z",sources:[{kind:"EA",name:"fixture.qeax",sha256:"a".repeat(64)}],vaultFingerprint:await importPackageHash(marker),snapshotFingerprint:await importSnapshotFingerprint(files),writes:[{path:"Parts/New.md",before:null,after:after.replace("OBJ-00001","OBJ-00002").replace("20261206120000000abcdefghijklm","20261206120000001abcdefghijklm")}],proposalReport:"Proposal",eaEvidence:{records:[],attachments:[{path:"Documents/Drawing.pdf",size:100,sha256:"b".repeat(64)}]}});
 assert.ok((await validateImportReview(p,marker,files,{roots:["Parts"],extensions:[".md"]})).some(x=>x.includes("binary additions")));
});
