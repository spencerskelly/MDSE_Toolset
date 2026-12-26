import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {createRequire} from "node:module";
import MDSE from "../tools/core/src/mdse_core.js";
import {buildBom,parseDelimited} from "../tools/importer/src/bom.ts";
import {buildIndex} from "../tools/workbench/src/index.ts";
import {plmSetYaml} from "../tools/workbench/src/edit_plm.ts";
import {readLocalVault} from "./experimental/import-preview.mjs";
import {makeEditExport} from "./experimental/edit-roundtrip.mjs";
import {encodeEditWorkbook,decodeEditWorkbook,prepareVaultWorkbook,previewVaultWorkbook} from "./experimental/edit-workbook.mjs";
const {zipDirectory}=createRequire(import.meta.url)("../tools/importer/src/xlsx_reader.js");
const classes=JSON.parse(fs.readFileSync(new URL("../tools/core/src/classes.json",import.meta.url),"utf8"));
function modify(bytes,fn){
 const entries=[];
 for(const [name,e] of zipDirectory(bytes)){
  if(name.endsWith("/"))continue;
  const start=e.local+30+bytes.readUInt16LE(e.local+26)+bytes.readUInt16LE(e.local+28),data=bytes.subarray(start,start+e.csize);
  entries.push([name,name==="xl/worksheets/sheet1.xml"?Buffer.from(fn(data.toString())):data]);
 }
 return Buffer.from(MDSE.zip(entries));
}
function fixture(t){
 const vault=fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(),"mdse-edit-")));t.after(()=>fs.rmSync(vault,{recursive:true,force:true}));
 const result=buildBom(parseDelimited("Parent Part Number,Parent CL1,Parent CL2,Child Part Number,Child CL1,Child CL2,Child Name,Linenumber,Amount,Unit\nP,A,01,0001,A,01,Resistor,1,2,ea\n"),{sourceName:"synthetic.csv",fingerprint:"a".repeat(64),runDate:"2026-01-01T00:00:00.000Z",authorCode:"engineer-----",classes,existing:null,pending:[],revisionNotes:true});
 assert.equal(result.status,"WRITE_READY");
 for(const f of result.files.filter(f=>/\.md$/i.test(f.path))){const dest=path.join(vault,f.path);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,f.content);}
 fs.writeFileSync(path.join(vault,".vault.yaml"),"vault_uid: 20260101000000000abcdefghijklm\n");
 const ix=buildIndex(readLocalVault(vault).files,{classes}),n=[...ix.notes.values()].find(n=>n.meta.partNumber==="0001"&&n.meta.revision==="A");
 const file=path.join(vault,n.path);
 const req={schema:"mdse-edit-workbook-request/0.1",actor:"engineer",approvedRoots:["BOM"],selection:[{uid:n.uid,fields:["sourcing","makeBuy"]}]};
 return {vault,n,file,req};
}
test("native XLSX text values, preserved leading zero, formula literal and binding",async()=>{
 const e=makeEditExport({vaultId:"vault",actor:"eng",records:[{uid:"u1",field:"sample",revision:"A",impact:"review",value:"001 =x & < >"},{uid:"u2",field:"sample",revision:null,impact:"review",value:"=SUM(1,2)"}]});
 const bytes=encodeEditWorkbook(e);
 assert.equal(await decodeEditWorkbook(bytes,e.baseline),e.workingCsv);
 await assert.rejects(decodeEditWorkbook(bytes,{...e.baseline,sha256:"a".repeat(64)}),/different baseline/);
 await assert.rejects(decodeEditWorkbook(modify(bytes,x=>x.replace("<is><t xml:space=\"preserve\">keep</t></is>","<f>1+1</f><v>2</v>")),e.baseline),/Formula/);
 await assert.rejects(decodeEditWorkbook(modify(bytes,x=>x.replace('r="3"','r="2"')),e.baseline),/Duplicate/);
});
test("live vault Excel changes run through native property planner and hold conflicts without writes",async t=>{
 const {vault,n,file,req}=fixture(t);
 let original=fs.readFileSync(file,"utf8");original=plmSetYaml(original,"sourcing","designed");fs.writeFileSync(file,original);
 const {session,bytes}=prepareVaultWorkbook(vault,req);
 const edit=modify(bytes,x=>x.replace("text:designed","text:OTS"));
 const preview=await previewVaultWorkbook(vault,session,edit,"reviewer",session.sessionSha256);
 assert.equal(preview.changes[0].state,"proposal");assert.equal(preview.nativePreviews.length,1);
 assert.equal(preview.nativePreviews[0].fields.sourcing,"OTS");assert.equal(preview.nativePreviews[0].route,"impact-review");
 assert.equal(fs.readFileSync(file,"utf8"),original);
 const invalid=modify(bytes,x=>x.replace("text:designed","text:unsupported"));
 const held=await previewVaultWorkbook(vault,session,invalid,"reviewer",session.sessionSha256);assert.equal(held.changes[0].state,"held");assert.equal(held.nativePreviews.length,0);
 fs.writeFileSync(file,plmSetYaml(original,"sourcing","standard hardware"));
 const stale=await previewVaultWorkbook(vault,session,edit,"reviewer",session.sessionSha256);assert.equal(stale.changes[0].state,"conflict");
 fs.writeFileSync(file,plmSetYaml(original,"sourcing","OTS"));
 const same=await previewVaultWorkbook(vault,session,edit,"reviewer",session.sessionSha256);assert.equal(same.changes[0].state,"already-current");assert.equal(same.nativePreviews.length,0);
 assert.throws(()=>prepareVaultWorkbook(vault,{...req,approvedRoots:["Elsewhere"]}),/out-of-scope/);
 await assert.rejects(previewVaultWorkbook(vault,session,edit,"reviewer","a".repeat(64)),/session digest/);
});
