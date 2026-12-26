import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {initRegister,inspectRegister,appendEvents} from "./experimental/document-register.mjs";
import {previewBomRegister,applyBomRegister} from "./experimental/bom-register-review.mjs";
const actor="genericreview",sha="a".repeat(64),at="2026-12-22T00:00:00.000Z",uid="12345678901234567abcdefghijklm";
function fixture(t){
 const dir=fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(),"mdse-bom-register-")));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const register=path.join(dir,"register"),file=path.join(dir,"draft.json");initRegister(register);
 const ref={documentKey:"synthetic-doc",companyNamespace:"example",internalPN:"EXAMPLE-1",internalCL1:"A",manufacturerKey:"maker",manufacturerPN:"SYNTHETIC",documentKind:"datasheet",documentRevision:"1",sha256:sha,size:100,root:"datasheets",file:"old/test.pdf",kind:"datasheet",reviewer:actor,storageStatus:"reuse"};
 const d={schema:"mdse-document-storage-review/1",authorizesWrite:false,findings:[],references:[ref,{...ref,documentKey:"missing",file:"Collected/missing.pdf",storageStatus:"missing-copy"}],copies:[],observations:[{root:"datasheets",observedAt:at,entries:1}],bomSha256:sha,vaultUid:uid,locationMapSha256:"b".repeat(64),reviewer:actor,observedOnly:true};fs.writeFileSync(file,JSON.stringify(d,null,2));return {register,file,d};
}
test("reviewed private register append is replay-safe without marking any document installed",t=>{
 const {register,file}=fixture(t),p=previewBomRegister(register,file,actor);assert.equal(p.pending,2);
 assert.equal(applyBomRegister(register,file,actor,p.digest).written,2);
 const s=inspectRegister(register);assert.equal(s.inventoryAssertions.length,2);assert.equal(s.locations.length,0);assert.equal(s.inventoryAssertions[1].data.reportedSha256,null);
 assert.throws(()=>applyBomRegister(register,file,actor,p.digest),/changed/);
 const again=previewBomRegister(register,file,actor);assert.equal(again.pending,0);assert.equal(applyBomRegister(register,file,actor,again.digest).unchanged,2);
});
test("changed register head, draft bytes and actor hold",t=>{
 const {register,file,d}=fixture(t);assert.throws(()=>previewBomRegister(register,file,"different"),/author/);
 const p=previewBomRegister(register,file,actor);appendEvents(register,[{id:"D",type:"document",actor,at,data:{documentId:"D",title:"Synthetic",number:null,kind:"document"}}]);assert.throws(()=>applyBomRegister(register,file,actor,p.digest),/changed/);
 const fresh=previewBomRegister(register,file,actor);fs.writeFileSync(file,JSON.stringify({...d,bomSha256:"c".repeat(64)},null,2));assert.throws(()=>applyBomRegister(register,file,actor,fresh.digest),/changed/);
});
