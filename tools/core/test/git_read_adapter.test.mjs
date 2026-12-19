import test from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {gitReadAdapter,sameGitDirectory} from "../src/git_read_adapter.ts";
const head="a".repeat(40), ref="refs/heads/shared", tracking="refs/remotes/origin/shared";
function fixture(){
 const f={commands:[],branch:"shared",upstream:tracking,root:true,remoteCode:0,remoteText:head+"\t"+ref+"\n",dirty:false,operation:false};
 f.host={sameRoot:async()=>f.root,exists:async p=>f.operation&&p.endsWith("/MERGE_HEAD"),run:async a=>{
  const args=a.slice(7);f.commands.push(args);
  const key=args.join(" ");
  const values={"rev-parse --is-inside-work-tree":"true","rev-parse --show-toplevel":"/vault",
   "symbolic-ref --quiet --short HEAD":f.branch,"rev-parse --verify HEAD":head,
   "rev-parse --symbolic-full-name @{upstream}":f.upstream,"rev-parse --verify @{upstream}":head,
   "config --get branch.shared.remote":"origin","config --get branch.shared.merge":ref,
   "status --porcelain=v1 -z --untracked-files=all --ignore-submodules=none":f.dirty?" M a.md\0":"",
   "ls-files --unmerged -z":"","rev-list --left-right --count HEAD...@{upstream}":"0\t0"};
  if(args[0]==="ls-remote")return {code:f.remoteCode,stdout:f.remoteText};
  if(args.includes("--git-path"))return {code:0,stdout:"/vault/.git/"+args.at(-1)};
  if(!(key in values))throw Error("Unexpected command: "+key);
  return {code:0,stdout:values[key]};
 }};
 f.adapter=gitReadAdapter(f.host,{remote:"origin",branch:"shared"});return f;
}
test("explicit target, exact remote ref and read-only commands",async()=>{
 const f=fixture(), local=await f.adapter.inspect();assert.deepEqual(local.blockers,[]);
 assert.equal(local.ahead,0);assert.equal(local.behind,0);
 assert.deepEqual(await f.adapter.observe(local),{kind:"observed",head});
 assert.deepEqual(f.commands.at(-1),["ls-remote","--exit-code","--refs","origin",ref]);
 assert.ok(f.commands.every(a=>["rev-parse","symbolic-ref","config","status","ls-files","rev-list","ls-remote"].includes(a[0])));
});
test("wrong root and branch prevent remote access",async()=>{
 const f=fixture();f.root=false;await assert.rejects(f.adapter.inspect(),/root/);
 f.root=true;f.branch="main";const local=await f.adapter.inspect();assert.ok(local.blockers.length);
 assert.equal((await f.adapter.observe(local)).kind,"review");
 assert.ok(!f.commands.some(a=>a[0]==="ls-remote"));
});
test("remote missing, unavailable, or unexpected response stays noncurrent",async()=>{
 const f=fixture(), local=await f.adapter.inspect();
 f.remoteCode=2;assert.equal((await f.adapter.observe(local)).kind,"review");
 f.remoteCode=128;assert.equal((await f.adapter.observe(local)).kind,"unreachable");
 f.remoteCode=0;f.remoteText=head+"\trefs/heads/main";assert.equal((await f.adapter.observe(local)).kind,"review");
 f.remoteText=head+"\t"+ref+"\n"+head+"\t"+ref;assert.equal((await f.adapter.observe(local)).kind,"review");
});
test("dirty state, Git operation and invalid targets",async()=>{
 const f=fixture();f.dirty=true;f.operation=true;const local=await f.adapter.inspect();
 assert.equal(local.dirty,true);assert.deepEqual(local.operations,["MERGE_HEAD"]);
 for(const target of [{remote:"--upload-pack",branch:"shared"},{remote:"https://example.invalid",branch:"shared"},{remote:"origin",branch:"../main"},{remote:"origin",branch:"shared.lock"}]){
  assert.throws(()=>gitReadAdapter(f.host,target),/explicit/);
 }
});

test("filesystem identity accepts native path spellings and rejects sibling and child roots",t=>{
 const root=fs.mkdtempSync(join(tmpdir(),"mdse-root-"));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const a=join(root,"Vault"),b=join(root,"Other"),child=join(a,"Child");
 fs.mkdirSync(a);fs.mkdirSync(b);fs.mkdirSync(child);
 assert.equal(sameGitDirectory(fs,a,fs.realpathSync.native(a)),true);
 if(process.platform==="win32")assert.equal(sameGitDirectory(fs,a,a.replaceAll("\\","/")),true);
 assert.equal(sameGitDirectory(fs,a,b),false);assert.equal(sameGitDirectory(fs,a,child),false);
 fs.writeFileSync(join(root,"file"),"x");assert.equal(sameGitDirectory(fs,a,join(root,"file")),false);
});
