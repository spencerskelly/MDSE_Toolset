import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {startPilot,openPilotConfig} from "./experimental/pilot-start.mjs";
import {inspectRegister,appendEvents} from "./experimental/document-register.mjs";
test("starter creates private queue/register once, refreshes review without writes to vault",async t=>{
 const root=fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(),"mdse-pilot-start-")));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const v=path.join(root,"Vault"),intake=path.join(root,"Intake");fs.mkdirSync(v);fs.mkdirSync(intake);
 const marker="vault_uid: 20260101000000000abcdefghijklm\n";fs.writeFileSync(path.join(v,".vault.yaml"),marker);
 const a=await startPilot(root,"pilot-engineer"),{p}=openPilotConfig(root,"pilot-engineer");
 appendEvents(p.register,[{id:"synthetic-doc",type:"document",actor:"pilot-engineer",at:"2026-01-01T00:00:00.000Z",data:{documentId:"S",number:"S",title:"Synthetic",kind:"drawing"}}]);
 const head=inspectRegister(p.register).head,b=await startPilot(root);
 assert.notEqual(a.file,b.file);const snap=JSON.parse(fs.readFileSync(a.jsonFile,"utf8"));assert.equal(snap.vaultUid,"20260101000000000abcdefghijklm");assert.equal(snap.authorizesVaultWrite,false);assert.ok(fs.existsSync(a.file)&&fs.existsSync(b.file));assert.equal(inspectRegister(p.register).head,head);assert.equal(fs.readFileSync(path.join(v,".vault.yaml"),"utf8"),marker);
 assert.throws(()=>openPilotConfig(root,"other-engineer"),/reviewer changed/);fs.mkdirSync(path.join(v,".git"));await assert.rejects(startPilot(root),/Managed/);
});
