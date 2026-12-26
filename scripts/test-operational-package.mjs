#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {execFileSync,spawnSync} from "node:child_process";
import {verifyOperationalPackage,inventoryPackage} from "./package-integrity.mjs";
const packageRoot=path.resolve(process.argv[2]??"");
const manifest=verifyOperationalPackage(packageRoot);
// Explicit distribution boundary: never silently include a development checkout.
const allowedRoots=new Set(["README.md","README_USER.md","README_IT.md","README_APPROVER.md","README_AI.md","IT_SETUP_TEMPLATE.md","BOM_Workflow_Quick_Start.md","Workflow_Guides","Workspace Location Manager.html","base-vault","offline","scripts","tools","notices","package.json"]);
for(const entry of manifest.files){
 assert(allowedRoots.has(entry.path.split("/")[0]),"Unexpected distribution root: "+entry.path);
 assert(!entry.path.split("/").some(p=>[".git",".github","node_modules","testing","experimental"].includes(p))&&!/\.node$/i.test(entry.path),"Development or native fixture leaked: "+entry.path);
}
assert(Object.keys(manifest.plugins).length>0,"Plugin inventory required");
for(const [id,version] of Object.entries(manifest.plugins)){
 const dir=path.join(packageRoot,"base-vault",".obsidian","plugins",id);
 const plugin=JSON.parse(fs.readFileSync(path.join(dir,"manifest.json"),"utf8"));
 assert.equal(plugin.id,id);
 assert.equal(plugin.version,version);
 assert(fs.statSync(path.join(dir,"main.js")).size>0,"Empty plugin: "+id);
}
const exec=(script,args)=>execFileSync(process.execPath,[path.join(packageRoot,"scripts",script),...args],{cwd:packageRoot,encoding:"utf8",timeout:120000});
for(const script of ["gitlab-workspace.mjs","github-workspace.mjs","git-workspace-binding.mjs","workspace-enrollment.mjs","toolset-deploy.mjs","vault-checkpoint.mjs"]){
 const r=spawnSync(process.execPath,[path.join(packageRoot,"scripts",script)],{cwd:packageRoot,encoding:"utf8",timeout:30000});
 assert.equal(r.status,1,script+" usage exit");assert.match(r.stderr,/Usage:/,script+" modules must load outside checkout");
}
const facade=spawnSync(process.execPath,["--input-type=module","-e",'import { workspaceProvider } from "./scripts/git-workspace-provider.mjs"; if(typeof workspaceProvider!=="function") process.exit(1)'],{cwd:packageRoot,encoding:"utf8",timeout:30000});
assert.equal(facade.status,0,facade.stderr);
exec("package-integrity.mjs",[]);
// Windows runner TEMP can use a DOS 8.3 alias; use the actual local path.
const temp=fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(),"mdse-operational-test-")));
try{
 const v=path.join(temp,"vault");fs.cpSync(path.join(packageRoot,"base-vault"),v,{recursive:true});
 const marker=path.join(v,".vault.yaml");
 fs.writeFileSync(marker,fs.readFileSync(marker,"utf8").replace("UNINITIALIZED","20261217000000000aaaaaaaaaaaaa").replace("UNINITIALIZED","Synthetic Evaluation").replace("UNINITIALIZED","aaaaaaaaaaaaa"));
 const preview=JSON.parse(exec("toolset-deploy.mjs",["preview",v,"update","aaaaaaaaaaaaa","SYNTHETIC-TEST"]));
 assert.equal(preview.release,manifest.release);
 assert.equal(preview.authorizesRelease,false);
 const backup=path.join(temp,"backup"),restored=path.join(temp,"restored");
 const witness=JSON.parse(exec("vault-checkpoint.mjs",["create",v,backup,"--closed"]));assert(witness.verified);
 assert.equal(JSON.parse(exec("vault-checkpoint.mjs",["verify",backup])).manifestSha256,witness.manifestSha256);
 assert(JSON.parse(exec("vault-checkpoint.mjs",["restore",backup,restored])).restored);
 assert.deepEqual(fs.readFileSync(path.join(restored,".vault.yaml")),fs.readFileSync(marker));
 // Tampering, unlisted files and a missing hidden payload must fail verification.
 const extra=path.join(packageRoot,"unlisted.tmp");
 fs.writeFileSync(extra,"extra");
 try{assert.throws(()=>verifyOperationalPackage(packageRoot),/inventory/);}finally{fs.unlinkSync(extra);}
 const readme=path.join(packageRoot,"README_USER.md"),original=fs.readFileSync(readme);
 try{fs.appendFileSync(readme,"modified");assert.throws(()=>verifyOperationalPackage(packageRoot),/mismatch/);}finally{fs.writeFileSync(readme,original);}
 const hidden=path.join(packageRoot,"base-vault/.obsidian/plugin-lock.yaml"),bytes=fs.readFileSync(hidden);
 try{fs.unlinkSync(hidden);assert.throws(()=>verifyOperationalPackage(packageRoot),/inventory/);}finally{fs.writeFileSync(hidden,bytes);}
 // A recomputed manifest must not hide a missing provider or assert native qualification.
 const manifestPath=path.join(packageRoot,"package-manifest.json"),manifestBytes=fs.readFileSync(manifestPath);
 const github=path.join(packageRoot,"scripts/github-workspace.mjs"),githubBytes=fs.readFileSync(github);
 try{
  fs.unlinkSync(github);
  fs.writeFileSync(manifestPath,JSON.stringify({...manifest,files:inventoryPackage(packageRoot)}));
  assert.throws(()=>verifyOperationalPackage(packageRoot),/Required package file missing/);
 }finally{fs.writeFileSync(github,githubBytes);fs.writeFileSync(manifestPath,manifestBytes);}
 try{
  fs.writeFileSync(manifestPath,JSON.stringify({...manifest,desktopQualified:true}));
  assert.throws(()=>verifyOperationalPackage(packageRoot),/Unsupported operational manifest/);
 }finally{fs.writeFileSync(manifestPath,manifestBytes);}
 verifyOperationalPackage(packageRoot);
 console.log("Operational package smoke passed: isolated command imports, package deployment preview, tamper/extra/missing-file holds.");
}finally{fs.rmSync(temp,{recursive:true,force:true});}
