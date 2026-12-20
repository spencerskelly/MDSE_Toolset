import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {tmpdir} from "node:os";
import {execFileSync} from "node:child_process";
import {workspaceEnrollmentHost} from "./workspace-enrollment.mjs";
import {toolsetDeploymentHost} from "./toolset-deploy.mjs";
import {createVaultCheckpoint} from "./vault-checkpoint.mjs";
import {createDesktopDirectoryHost,WORKSPACE_COORDINATION_MARKER,WORKSPACE_ENROLLMENT_JOURNAL,WORKSPACE_LEASE_PATH} from "../tools/core/src/workspace_coordination.ts";
const uid="20261219000000000aaaaaaaaaaaaa",actor="fixture-admin",approval="SYNTHETIC-APPROVAL";
function fixture(t,{git=false,refuse=()=>false}={}){
 const root=fs.realpathSync.native(fs.mkdtempSync(path.join(tmpdir(),"mdse-admin-host-")));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 fs.writeFileSync(path.join(root,".vault.yaml"),"vault_uid: "+uid+"\nvault_name: Synthetic\nauthor: aaaaaaaaaaaaa\nmdse_release: 0.0.1\nschema: mdse-vault/0.1\n");
 if(git){
  const command=(...args)=>execFileSync("git",["-C",root,...args],{stdio:"pipe"});
  command("init","--initial-branch=fixture");command("config","user.name","Synthetic");command("config","user.email","synthetic@example.invalid");command("config","core.autocrlf","false");
  fs.writeFileSync(path.join(root,".gitignore"),".mdse/\n_ops/\n99_System/11_Import/\n");
  fs.writeFileSync(path.join(root,".mdse-workspace.json"),JSON.stringify({schema:1,mode:"managed",vaultUid:uid,enrollmentId:"synthetic-enrollment-1"})+"\n");
  command("add",".");command("commit","-m","Synthetic fixture");
 }
 const events=[],provider={canonicalRoot:root,registerCreatedDirectory(dir){events.push(["register",dir]);},flushDirectory(dir){events.push(["flush",dir]);if(refuse(dir))throw Object.assign(Error("synthetic refusal"),{code:"MDSE_TEST_REFUSAL"});}};
 const desktopHost=createDesktopDirectoryHost(fs,path,[{scope:"vault",port:provider}]);
 return {root,desktopHost,events};
}
test("enrollment preview is read-only; explicit host binds lease and retained marker publication",async t=>{
 const f=fixture(t,{git:true}),h=workspaceEnrollmentHost(f.root,{desktopHost:f.desktopHost}),p=await h.preview(actor,approval);
 assert.deepEqual(f.events,[]);assert(!fs.existsSync(path.join(f.root,".mdse")));
 const r=await h.apply(p,actor,approval);
 assert.equal(r.state,"applied");assert.equal(h.inspect().state,"complete");
 assert.equal(JSON.parse(fs.readFileSync(path.join(f.root,WORKSPACE_COORDINATION_MARKER),"utf8")).vaultUid,uid);
 assert(!fs.existsSync(path.join(f.root,WORKSPACE_LEASE_PATH)));
 assert(f.events.some(([op,p])=>op==="register"&&p===path.join(f.root,WORKSPACE_ENROLLMENT_JOURNAL)));
});
test("administrative provider refusal leaves enrollment unchanged before acquiring a lease",async t=>{
 const f=fixture(t,{git:true,refuse:()=>true}),h=workspaceEnrollmentHost(f.root,{desktopHost:f.desktopHost}),p=await h.preview(actor,approval);
 await assert.rejects(h.apply(p,actor,approval),/MDSE_TEST_REFUSAL/);
 assert(!fs.existsSync(path.join(f.root,".mdse")));
});
test("deployment uses verified payload, checks exclusion, preserves notes and flushes new parents and targets",async t=>{
 const f=fixture(t);
 const note=path.join(f.root,"Synthetic.md");fs.writeFileSync(note,"unchanged");
 let closed=false;const backup=f.root+"-backup";t.after(()=>fs.rmSync(backup,{recursive:true,force:true}));
 const h=await toolsetDeploymentHost(f.root,{desktopHost:f.desktopHost,checkpoint:backup,assertClosed(){if(!closed)throw Error("External writers open");}});
 const p=await h.preview("update",actor,approval,"2026-12-19T12:00:00");
 assert.equal(p.status,"WRITE_READY");assert.deepEqual(f.events,[]);
 await assert.rejects(h.apply(p,actor,approval),/External writers open/);
 assert.deepEqual(f.events,[]);closed=true;
 await assert.rejects(h.apply(p,actor,approval));assert.deepEqual(f.events,[]);
 createVaultCheckpoint(f.root,backup);
 fs.appendFileSync(note,"changed after backup");await assert.rejects(h.apply(p,actor,approval),/Checkpoint does not match/);assert.deepEqual(f.events,[]);
 fs.writeFileSync(note,"unchanged");
 const r=await h.apply(p,actor,approval);
 assert.equal(r.receipt.state,"completed");assert.equal(fs.readFileSync(note,"utf8"),"unchanged");assert(!r.activatesRunningPlugins);
 assert(f.events.some(([op,p])=>op==="register"&&p===path.join(f.root,".obsidian")));
 assert.equal((await h.preview("update",actor,approval,"2026-12-19T13:00:00")).status,"NO_CHANGES");
});
