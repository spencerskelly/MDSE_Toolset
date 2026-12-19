import test from "node:test";
import assert from "node:assert/strict";
import {createImportPackage,parseImportPackage,importPackageHash,importSnapshotFingerprint,verifyImportTarget} from "../src/import_package.ts";
const path="Parts/Controller.md",marker="uid: synthetic-vault\n",base="---\ntype: Object\nsubtype: part\nid: OBJ-00001\nuid: 20261206120000000abcdefghijklm\nstatus: Draft\ntags: []\npartNumber: 42000001\nrevision: A\ndescription: Original\n---\n# Controller\n";
const next=base.replace("description: Original","description: Updated");
async function fixture(){
 const files=new Map([[path,base]]);
 const input={actor:"engineer-a",createdAt:"2026-12-06T00:00:00Z",sources:[{kind:"BOM",name:"synthetic.xlsx",sha256:"a".repeat(64)}],vaultFingerprint:await importPackageHash(marker),snapshotFingerprint:await importSnapshotFingerprint(files),writes:[{path,before:base,after:next}],proposalReport:"Proposal only"};
 return {files,input,pack:await createImportPackage(input)};
}
test("BOM package round trip binds source, vault, snapshot and exact note contents",async()=>{
 const f=await fixture();assert.deepEqual(await parseImportPackage(JSON.stringify(f.pack)),f.pack);await verifyImportTarget(f.pack,marker,f.files);
 await assert.rejects(verifyImportTarget(f.pack,"other vault",f.files),/vault marker/);
 f.files.set("Parts/Other.md","# Other");await assert.rejects(verifyImportTarget(f.pack,marker,f.files),/snapshot changed/);
});
test("modified payload, duplicate paths, protected fields and executable targets rejected",async()=>{
 const f=await fixture();await assert.rejects(parseImportPackage(JSON.stringify({...f.pack,proposalReport:"tampered"})),/fingerprint/);
 for(const writes of [[{path,before:base,after:next.replace("revision: A","revision: B")}],[{path,before:base,after:next},{path:"parts/controller.md",before:null,after:next}],[{path:".obsidian/plugins/unsafe.md",before:null,after:next}],[{path:"Parts/../unsafe.md",before:null,after:next}],[{path:"Parts/run.js",before:null,after:next}]])await assert.rejects(createImportPackage({...f.input,writes}));
});
test("unrelated system and local journal files do not invalidate target note snapshot",async()=>{
 const f=await fixture();f.files.set("99_System/Guide.md","Generated");f.files.set("_ops/ImportReceipts/a.md","Receipt");f.files.set(".mdse/local.md","Local");await verifyImportTarget(f.pack,marker,f.files);
});

test("batched snapshot hashing preserves original sorted fingerprint across multiple batches",async()=>{
 const files=new Map(Array.from({length:137},(_,i)=>["Parts/"+(136-i)+".md","note "+i]));files.set("_ops/Flows/ignored.md","ignored");
 const expected=[];
 for(const [p,t] of [...files].filter(([p])=>p.startsWith("Parts/")).sort(([a],[b])=>a<b?-1:a>b?1:0))expected.push([p,await importPackageHash(t)]);
 assert.equal(await importSnapshotFingerprint(files),await importPackageHash(JSON.stringify(expected)));
});
