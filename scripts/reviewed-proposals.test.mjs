import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {createHash} from "node:crypto";
import {buildBom,parseDelimited} from "../tools/importer/src/bom.ts";
import {buildIndex} from "../tools/workbench/src/index.ts";
import {plmSetYaml} from "../tools/workbench/src/edit_plm.ts";
import {readLocalVault} from "./experimental/import-preview.mjs";
import {startPilot,openPilotConfig} from "./experimental/pilot-start.mjs";
import {enqueue,prepareNext,submit,review} from "./experimental/intake-queue.mjs";
import {guidedIntakeAction} from "./experimental/pilot-action.mjs";
import {prepareReviewedProposals,saveReviewedProposals} from "./experimental/reviewed-proposals.mjs";
import {previewVaultWorkbook} from "./experimental/edit-workbook.mjs";
const owner="engineer",json=x=>JSON.stringify(x,null,2)+"\n",hash=x=>createHash("sha256").update(x).digest("hex");
const classes=JSON.parse(fs.readFileSync(new URL("../tools/core/src/classes.json",import.meta.url),"utf8"));
async function fixture(t,extra=[]){
 const root=fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(),"mdse-proposals-")));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 for(const rel of ["Vault","Intake/Returns","Documents"])fs.mkdirSync(path.join(root,rel),{recursive:true});
 const vault=path.join(root,"Vault"),returns=path.join(root,"Intake/Returns"),source=path.join(root,"Documents");
 const bom=buildBom(parseDelimited("Parent Part Number,Parent CL1,Parent CL2,Child Part Number,Child CL1,Child CL2,Child Name,Linenumber,Amount,Unit\nP,A,01,0001,A,01,Resistor,1,2,ea\n"),{sourceName:"synthetic.csv",fingerprint:"a".repeat(64),runDate:"2026-01-01T00:00:00.000Z",authorCode:"engineer-----",classes,existing:null,pending:[],revisionNotes:true});
 assert.equal(bom.status,"WRITE_READY");
 for(const f of bom.files.filter(f=>/\.md$/i.test(f.path))){const dest=path.join(vault,f.path);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,f.content);}
 fs.writeFileSync(path.join(vault,".vault.yaml"),"vault_uid: 20260101000000000abcdefghijklm\n");
 const n=[...buildIndex(readLocalVault(vault).files,{classes}).notes.values()].find(n=>n.meta.partNumber==="0001"&&n.meta.revision==="A");
 const note=path.join(vault,n.path),original=plmSetYaml(fs.readFileSync(note,"utf8"),"sourcing","designed");fs.writeFileSync(note,original);
 fs.writeFileSync(path.join(source,"example.txt"),"synthetic");
 await startPilot(root,owner);const {p}=openPilotConfig(root);
 const {id:batch}=enqueue(p.queue,source,owner,["example.txt"],{schema:"mdse-intake-context-request/0.1",vaultRoot:vault,approvedRoots:["BOM"],partNumbers:[],uids:[n.uid]});
 const prepared=prepareNext(p.queue,owner),result=JSON.parse(fs.readFileSync(path.join(prepared.folder,"result-template.json")));
 const base={target:n.uid,field:"sourcing",value:"OTS",rationale:"Synthetic source comparison",evidence:[{fileId:"F1",locator:"line 1"}],comparison:{state:"differs",noteRefs:[{uid:n.uid,noteSha256:hash(original)}]}};
 result.proposals=[{...base,id:"P1"},{...base,id:"P2",field:"unmappedField"},...extra.map((x,i)=>({...base,id:"P"+(3+i),...x}))];
 const ret=path.join(returns,"result.json");fs.writeFileSync(ret,json(result));submit(p.queue,batch,ret);
 const decision=path.join(returns,"decision.json");fs.writeFileSync(decision,json({batchId:batch,resultSha256:hash(fs.readFileSync(path.join(p.queue,batch,"result.json"))),decisions:result.proposals.map(x=>({id:x.id,action:"accept-proposal",comment:"Reviewed synthetic evidence"}))}));
 review(p.queue,batch,owner,decision);
 return {root,p,vault,returns,source,batch,n,note,original};
}
test("reviewed queue proposal becomes native guarded property workbook with unsupported rows held",async t=>{
 const f=await fixture(t);
 const run=async (confirmation,onConfirm=()=>{})=>{
  const answers=[f.root,"PROPOSALS",f.batch],reports=[];
  const out=await guidedIntakeAction({ask:async()=>{if(answers.length)return answers.shift();onConfirm();return confirmation;},report:s=>reports.push(s)});
  assert.match(reports[1],/native-preview/);return out;
 };
 const before=fs.readdirSync(f.returns).length;
 assert.equal((await run("CANCEL")).state,"cancelled");
 assert.equal(fs.readdirSync(f.returns).length,before);
 const out=await run("APPLY"),folder=out.result.folder;
 const report=JSON.parse(fs.readFileSync(path.join(folder,"review.json")));
 assert.equal(report.rows[0].state,"native-preview");assert.equal(report.rows[1].state,"held");
 const session=JSON.parse(fs.readFileSync(path.join(folder,"session.json")));
 const preview=await previewVaultWorkbook(f.vault,session,fs.readFileSync(path.join(folder,"working.xlsx")),owner,session.sessionSha256);
 assert.equal(preview.nativePreviews[0].fields.sourcing,"OTS");assert.equal(preview.nativePreviews[0].route,"impact-review");
 assert.equal(fs.readFileSync(f.note,"utf8"),f.original);
 await assert.rejects(run("APPLY",()=>fs.appendFileSync(f.note,"Manual update\n")),/context changed/);
 assert.equal(fs.readdirSync(f.returns).length,before+1);
});
test("competing accepted fields and original source changes are held",async t=>{
 const f=await fixture(t,[{value:"standard hardware"}]);
 const handoff=await prepareReviewedProposals(f.p.queue,f.batch,owner,f.vault);
 assert.equal(handoff.bytes,null);assert.equal(handoff.review.rows.filter(r=>r.reason==="Multiple accepted proposals for one field").length,2);
 fs.appendFileSync(path.join(f.source,"example.txt"),"new bytes");
 await assert.rejects(saveReviewedProposals(f.p.queue,f.batch,owner,f.vault,f.returns,handoff),/Original source changed/);
});
