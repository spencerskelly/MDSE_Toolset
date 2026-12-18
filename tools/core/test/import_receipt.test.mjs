import test from "node:test";
import assert from "node:assert/strict";
import {makeImportId,importReceiptPath,renderImportReceipt,validateImportReceipt,importReceiptSha256,importReceiptLine,vaultModeOf} from "../src/import_receipt.ts";
const base={schema:3,importId:"IMP-261209-231500-spencerkelly",actor:"spencerkelly",at:"2026-12-09T23:15:00-08:00",tool:"0.20.72",vaultMode:"sharepoint",
 sources:[{kind:"bom",name:"Power Station BOM.xlsx",sha256:"a".repeat(64)}],written:["BOM/Parts/Part/Electrical/12345678.md"],held:[],
 entries:[{path:"BOM/Parts/Part/Electrical/12345678.md",uid:"20261209231500000spencerkelly",field:"DESCRIPTION",action:"review",previous:"RES 10K",imported:"RES 10K 1%",previousSource:"edited",at:"row 14",detail:"Part description changed"}]};
test("import id is readable and local-time, and maps to one receipt path",()=>{
 const id=makeImportId(new Date(2026,11,9,23,15,7),"spencerkelly");
 assert.equal(id,"IMP-261209-231507-spencerkelly");
 assert.equal(importReceiptPath(id),"_ops/ImportReceipts/IMP-261209-231507-spencerkelly.json");
 assert.throws(()=>makeImportId(new Date(),"Spencer Kelly"));assert.throws(()=>importReceiptPath("../x"));
});
test("receipt renders stably, validates, and refuses malformed content",()=>{
 const a=renderImportReceipt(base),b=renderImportReceipt(structuredClone(base));
 assert.equal(a,b);assert.ok(a.endsWith("\n"));
 assert.deepEqual(validateImportReceipt(a,base.importId),JSON.parse(a));
 assert.throws(()=>validateImportReceipt(a,"IMP-261209-231501-spencerkelly"));
 for(const bad of [{...base,schema:2},{...base,actor:"Spencer"},{...base,sources:[{kind:"bom",name:"x",sha256:"short"}]},{...base,entries:[{...base.entries[0],action:"overwrite"}]},{...base,written:[""]}])
  assert.throws(()=>renderImportReceipt(bad));
 assert.match(importReceiptLine(base.importId,importReceiptSha256(a)),/^Import record: `_ops\/ImportReceipts\/IMP-261209-231500-spencerkelly\.json` · SHA-256 `[a-f0-9]{64}`$/);
});
test("vault mode comes from the vault marker",()=>{
 assert.equal(vaultModeOf("vault_uid: x\ncollaboration: sharepoint\n"),"sharepoint");
 assert.equal(vaultModeOf("collaboration: git"),"git");
 assert.equal(vaultModeOf("vault_uid: x\n"),"unspecified");assert.equal(vaultModeOf(null),"unspecified");
});
