import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {tmpdir} from "node:os";
import {execFileSync} from "node:child_process";
import {observeDesktopBinding} from "./git-workspace-binding.mjs";
const uid="20261218000000000aaaaaaaaaaaaa",enrollmentId="synthetic-enrollment-01";
const expected={schema:1,vaultUid:uid,enrollmentId,userId:7,authorCode:"engineera----"};
function fixture(t,provider="github"){
 const root=fs.mkdtempSync(path.join(tmpdir(),"mdse-binding-"));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const git=(...a)=>execFileSync("git",["-C",root,...a],{encoding:"utf8",stdio:"pipe"}).trim();
 const host=provider+".example.test",remote="https://"+host+"/engineering/vault.git";
 git("init","-b","main");git("config","user.name","Synthetic");git("config","user.email","synthetic@example.test");git("config","core.autocrlf","false");git("remote","add","origin",remote);
 fs.writeFileSync(path.join(root,".vault.yaml"),"vault_uid: "+uid+"\n");
 fs.writeFileSync(path.join(root,".mdse-workspace.json"),JSON.stringify({schema:1,mode:"managed",vaultUid:uid,enrollmentId})+"\n");
 fs.writeFileSync(path.join(root,".gitignore"),".mdse/\n");
 git("add","-A");git("-c","commit.gpgsign=false","commit","-m","Synthetic");const baseline=git("rev-parse","HEAD");
 git("update-ref","refs/remotes/origin/main",baseline);git("checkout","-b","eco/test");
 fs.mkdirSync(path.join(root,".mdse"));fs.writeFileSync(path.join(root,".mdse/workspace-coordination.json"),JSON.stringify({schema:2,mode:"managed",vaultUid:uid,enrollmentId})+"\n");
 const observation={provider,host,projectId:123,userId:7,authorCode:expected.authorCode,previousCodes:[],remoteUrls:[remote],baseline,projectUrl:remote.slice(0,-4)};
 const adapter={provider,host,projectId:123,identity:async()=>structuredClone(observation)};
 return {root,git,adapter,observation,baseline};
}
test("both providers bind actual local enrolled Git clones without write authority",async t=>{
 for(const name of ["github","gitlab"]){
  const f=fixture(t,name),r=await observeDesktopBinding(f.adapter,f.root,expected);
  assert.equal(r.provider,name);assert.equal(r.authorizesWrite,false);assert.equal(r.authorizesMerge,false);assert.equal(r.vaultUid,uid);
  fs.writeFileSync(path.join(f.root,"draft.md"),"synthetic local draft");
  assert.equal((await observeDesktopBinding(f.adapter,f.root,expected)).clean,false);
 }
});
test("account pins, enrollment, wrong origin and missing tracking baseline refuse",async t=>{
 const f=fixture(t);
 for(const e of [{...expected,userId:8},{...expected,authorCode:"engineerb----"},{...expected,enrollmentId:"other-enrollment-01"}])await assert.rejects(observeDesktopBinding(f.adapter,f.root,e));
 f.git("remote","set-url","origin","https://wrong.example.test/engineering/vault.git");
 await assert.rejects(observeDesktopBinding(f.adapter,f.root,expected),/Origin/);
 f.git("remote","set-url","origin",f.observation.remoteUrls[0]);f.git("update-ref","-d","refs/remotes/origin/main");
 await assert.rejects(observeDesktopBinding(f.adapter,f.root,expected));
});
test("changed provider identity or committed policy holds",async t=>{
 const f=fixture(t);let n=0;
 await assert.rejects(observeDesktopBinding({...f.adapter,identity:async()=>({...f.observation,userId:++n===2?8:7})},f.root,expected),/changed/);
 fs.appendFileSync(path.join(f.root,".vault.yaml"),"# altered\n");
 await assert.rejects(observeDesktopBinding(f.adapter,f.root,expected),/differs/);
});
