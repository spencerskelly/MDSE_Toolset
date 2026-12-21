import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import MDSE from "../tools/core/src/mdse_core.js";
import {buildIndex} from "../tools/workbench/src/index.ts";
import {planAddElement,planSetRequirementText} from "../tools/workbench/src/edit.ts";
import {readLocalVault} from "./experimental/import-preview.mjs";
import {boundedOfficeParts} from "./experimental/review-workbook.mjs";
import {prepareVaultWord,previewVaultWord,decodeEditWord} from "./experimental/edit-word.mjs";
const classes=JSON.parse(fs.readFileSync(new URL("../tools/core/src/classes.json",import.meta.url),"utf8"));
function fixture(t){
 const vault=fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(),"mdse-word-")));t.after(()=>fs.rmSync(vault,{recursive:true,force:true}));
 fs.writeFileSync(path.join(vault,".vault.yaml"),"vault_uid: 20260101000000000abcdefghijklm\n");
 const files=new Map();
 for(const [i,title] of ["Test A","Test B"].entries()){
  const plan=planAddElement(buildIndex(files,{classes}),classes,{type:"Requirement",subtype:"engineering",title,folder:"Requirements",text:"The device shall indicate "+(i+1)+".",author:"engineer-----",now:new Date("2026-01-01T00:00:00Z")});
  assert.deepEqual(plan.problems,[]);for(const w of plan.writes){files.set(w.path,w.after);const dest=path.join(vault,w.path);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,w.after);}
 }
 const ix=buildIndex(files,{classes}),notes=[...ix.notes.values()],request={schema:"mdse-edit-word-request/0.1",actor:"engineer",approvedRoots:["Requirements"],selection:notes.map(n=>n.uid)};
 return {vault,notes,request};
}
function edit(bytes,fn){
 return Buffer.from(MDSE.zip([...boundedOfficeParts(bytes)].filter(([n])=>!n.endsWith("/")).map(([n,v])=>[n,n==="word/document.xml"?Buffer.from(fn(v.toString())):v])));
}
test("Word requirement working copy reflects native wording and proposes only exact SysML doc change",t=>{
 const {vault,notes,request}=fixture(t),{session,bytes}=prepareVaultWord(vault,request);
 assert.ok(decodeEditWord(bytes,session).includes("The device shall indicate 1."));
 const changed=edit(bytes,x=>x.replace("The device shall indicate 1.","The device shall indicate 3 &amp; 4."));
 const preview=previewVaultWord(vault,session,changed,"reviewer",session.sessionSha256);
 assert.equal(preview.changes[0].state,"proposal");assert.equal(preview.nativePreviews[0].wording,"The device shall indicate 3 & 4.");assert.equal(preview.changes[0].route,"redline-or-eco");assert.equal(preview.authorizesVaultWrite,false);
 assert.equal(readLocalVault(vault).noteHashes.get(notes[0].path),session.identities[0].noteSha256);
 const invalid=edit(bytes,x=>x.replace("The device shall indicate 1.","Unsafe */ replacement"));
 const held=previewVaultWord(vault,session,invalid,"reviewer",session.sessionSha256);assert.equal(held.changes[0].state,"held");assert.equal(held.nativePreviews.length,0);
 const v=readLocalVault(vault),p=planSetRequirementText(buildIndex(v.files,{classes}),v.files,notes[0].path,"Manual edit.");fs.writeFileSync(path.join(vault,notes[0].path),p.writes[0].after);
 const stale=previewVaultWord(vault,session,changed,"reviewer",session.sessionSha256);assert.equal(stale.changes[0].state,"conflict");
 assert.throws(()=>previewVaultWord(vault,session,changed,"reviewer","a".repeat(64)),/session digest/);
});
test("Word identity binding, missing rows and unsupported review content",t=>{
 const {vault,request}=fixture(t),{session,bytes}=prepareVaultWord(vault,request);
 assert.throws(()=>decodeEditWord(edit(bytes,x=>x.replace(session.baseline.sha256,"a".repeat(64))),session),/baseline/);
 assert.throws(()=>decodeEditWord(edit(bytes,x=>x.replace(session.identities[0].uid,"bad-uid")),session),/identity/);
 assert.throws(()=>decodeEditWord(edit(bytes,x=>x.replace("<w:r>","<w:ins><w:r>").replace("</w:r>","</w:r></w:ins>")),session),/Tracked/);
 const missing=edit(bytes,x=>x.replace(/<w:tr>[\s\S]*?<\/w:tr>/g,(r,i)=>r.includes("The device shall indicate 2.")?"":r));
 const result=previewVaultWord(vault,session,missing,"reviewer",session.sessionSha256);assert.ok(result.changes.some(c=>c.state==="missing-row"));assert.equal(result.nativePreviews.length,0);
});
