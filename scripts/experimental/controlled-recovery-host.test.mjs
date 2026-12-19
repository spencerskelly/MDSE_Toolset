import test from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import {execFileSync} from "node:child_process";
import {provisionControlledRecoveryFixture} from "./controlled-recovery-host.mjs";
import {assertDirectoryDurability} from "../../tools/core/src/workspace_coordination.ts";
const journal=f=>path.join(f.root,"_ops","Transactions",f.id),lease=f=>path.join(f.root,".mdse","workspace-lease.json");
const resolution=f=>path.join(journal(f),"resolution.json");
function fixture(t,opts){const f=provisionControlledRecoveryFixture(opts);t.after(f.dispose);return f;}
const grant=async f=>f.approve(f.reviewerCredential,await f.preview(),"Reviewed synthetic exact state");
const readTarget=f=>fs.readFileSync(path.join(f.root,f.target),"utf8");
function durable(f){
 try{assertDirectoryDurability(fs,f.root);assertDirectoryDurability(fs,path.join(f.root,".mdse"));assertDirectoryDurability(fs,journal(f));return true;}
 catch(e){if(process.platform!=="win32")throw e;assert.match(e.message,/directory durability unavailable/);return false;}
}
async function assertDurabilityRefusal(f,token){await assert.rejects(f.execute(token),/directory durability unavailable/);assert(!fs.existsSync(resolution(f)));assert(!fs.existsSync(lease(f)));assert.equal((await f.inspect()).state,"held");}
test("approved exact state records only terminal evidence; later application gate sees it",async t=>{
 for(const state of ["before","after"]){
  const f=fixture(t,{state}),token=await grant(f),before=fs.readFileSync(path.join(journal(f),"prepared.json"));
  if(!durable(f)){await assertDurabilityRefusal(f,token);t.diagnostic("Host directory durability unavailable; explicit refusal verified, positive path not qualified");continue;}
  const r=await f.execute(token);assert.equal(r.record.disposition,"accept-"+state);assert.equal(r.record.actor,"fixture-reviewer");assert.equal(r.workspaceState,"clear");
  assert.equal(r.authorizesWrite,false);assert.equal(r.releasesProduct,false);assert.equal(readTarget(f),state);
  assert.deepEqual(fs.readFileSync(path.join(journal(f),"prepared.json")),before);assert(!fs.existsSync(path.join(journal(f),"receipt.json")));assert(!fs.existsSync(lease(f)));
  assert.equal((await f.inspect()).state,"clear");await assert.rejects(f.execute(token),/unused/);
 }
});
test("operator credential, forged approval, foreign approval and revoked reviewer are refused",async t=>{
 const f=fixture(t),other=fixture(t),p=await f.preview();
 await assert.rejects(f.approve(f.operatorCredential,p,"Review"),/authority/);
 await assert.rejects(f.execute({}),/approval/);const token=await grant(f);await assert.rejects(other.execute(token),/approval/);
 f.revokeReviewer();await assert.rejects(f.execute(token),/approval/);assert(!fs.existsSync(resolution(f)));assert(!fs.existsSync(lease(f)));
});
test("approval binds exact reviewed witnesses and detects subsequent source change",async t=>{
 const f=fixture(t),p=await f.preview();await assert.rejects(f.approve(f.reviewerCredential,{...p,disposition:"accept-before"},"Review"),/stale/);
 const token=await grant(f);fs.writeFileSync(path.join(f.root,f.target),"before");
 if(!durable(f)){await assertDurabilityRefusal(f,token);return;}
 await assert.rejects(f.execute(token),/preview changed/);assert(!fs.existsSync(resolution(f)));assert.equal(readTarget(f),"before");assert(!fs.existsSync(lease(f)));
});
test("actual proposed resolution ignore rule and tracked evidence checked before lease",async t=>{
 const f=fixture(t),token=await grant(f);
 fs.writeFileSync(path.join(f.root,".gitignore"),".mdse/\n_ops/Transactions/*/*\n!_ops/Transactions/"+f.id+"/resolution.json\n");
 await assert.rejects(f.execute(token),/not ignored.*resolution/);assert(!fs.existsSync(lease(f)));
 fs.writeFileSync(path.join(f.root,".gitignore"),".mdse/\n_ops/Transactions/\n");
 execFileSync("git",["-C",f.root,"add","-f","--","_ops/Transactions/"+f.id+"/prepared.json"]);
 await assert.rejects(f.execute(await grant(f)),/tracked by Git/);assert(!fs.existsSync(resolution(f)));assert(!fs.existsSync(lease(f)));
});
test("missing managed marker cannot downgrade into uncoordinated recovery",async t=>{
 const f=fixture(t),token=await grant(f);fs.unlinkSync(path.join(f.root,".mdse","workspace-coordination.json"));
 const before=readTarget(f);await assert.rejects(f.execute(token),/Workspace enrollment required: local managed marker missing\. No legacy fallback\./);assert(!fs.existsSync(resolution(f)));assert(!fs.existsSync(lease(f)));assert.equal(readTarget(f),before);
});
test("occupied workspace lease preserved; no terminal record written",async t=>{
 const f=fixture(t),token=await grant(f),existing=JSON.stringify({schema:1,id:"fixture-existing-lease",actor:"other-user",operation:"other",at:"2026-12-07T00:00:00Z"});
 fs.writeFileSync(lease(f),existing);
 if(!durable(f)){await assert.rejects(f.execute(token),/directory durability unavailable/);}
 else await assert.rejects(f.execute(token),/lease occupied/);
 assert.equal(fs.readFileSync(lease(f),"utf8"),existing);assert(!fs.existsSync(resolution(f)));
});
test("lease loss during authority recheck preserves replacement owner and hold",async t=>{
 const replacement={schema:1,id:"fixture-replacement-lease",actor:"other-user",operation:"other",at:"2026-12-07T00:00:00Z"};
 const f=fixture(t,{onCheckpoint:async(n,root)=>{if(n===2)fs.writeFileSync(path.join(root,".mdse","workspace-lease.json"),JSON.stringify(replacement));}}),token=await grant(f);
 if(!durable(f)){await assertDurabilityRefusal(f,token);return;}
 await assert.rejects(f.execute(token),/ownership lost/);assert.deepEqual(JSON.parse(fs.readFileSync(lease(f),"utf8")),replacement);assert(!fs.existsSync(resolution(f)));assert.equal((await f.inspect()).state,"held");
});
test("settling one transaction never clears independent deployment hold",async t=>{
 const f=fixture(t),token=await grant(f),p=path.join(f.root,".mdse","deployment-journal");fs.mkdirSync(p);
 fs.writeFileSync(path.join(p,"TX-456-1111111111111111.intent.json"),JSON.stringify({schema:1,kind:"vault-update",meta:{id:"TX-456-1111111111111111",actor:"fixture"},operations:[{path:".obsidian/app.json",before:"old",after:"new"}]}));
 if(!durable(f)){await assertDurabilityRefusal(f,token);return;}
 const r=await f.execute(token);assert.equal(r.workspaceState,"held");assert.deepEqual(r.remainingHolds.map(x=>x.kind),["deployment"]);assert.equal(r.authorizesWrite,false);
});
