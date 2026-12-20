import test from "node:test";
import * as fs from "node:fs";
import * as pathModule from "node:path";
import {assertWorkspaceJournalReady} from "../src/workspace_journal_holds.ts";
import {sameGitDirectory} from "../src/git_read_adapter.ts";
import assert from "node:assert/strict";
import {mkdtempSync,rmSync,mkdirSync,writeFileSync,existsSync,realpathSync,readFileSync,readdirSync,openSync,writeSync,fsyncSync,closeSync} from "node:fs";
import {tmpdir} from "node:os";
import {join,dirname} from "node:path";
import {execFileSync} from "node:child_process";
import {controlledCommit} from "../src/controlled_commit.ts";
import {gitOperationJournal} from "../src/git_operation_journal.ts";
import {publicationPathProblems,parsePublicationRaw} from "../src/publication_scope.ts";
import {SyncGate} from "../src/sync_controller.ts";
const policy={roots:["Engineering"],extensions:[".md"]}, actor={code:"fixture",name:"Fixture",email:"fixture@example.invalid"};
function fixture(t){
 const dir=mkdtempSync(join(tmpdir(),"mdse-commit-"));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const bare=join(dir,"remote.git"), a=join(dir,"a");
 const git=(cwd,...args)=>execFileSync("git",["-C",cwd,...args],{encoding:"utf8",stdio:["ignore","pipe","pipe"]}).trim();
 git(dir,"init","--bare","--initial-branch=main",bare);git(dir,"clone",bare,a);
 git(a,"config","user.name",actor.name);git(a,"config","user.email",actor.email);
 git(a,"commit","--allow-empty","-m","initial");git(a,"push","origin","main");git(a,"switch","-c","shared");git(a,"push","-u","origin","shared");
 writeFileSync(join(a,".git","info","exclude"),".mdse/\n");
 const f={a,bare,git,gate:new SyncGate(),canUpdate:true,failJournal:false,failRef:false,commands:[]};
 let serial=0;
 const store={read:async p=>existsSync(join(a,p))?readFileSync(join(a,p),"utf8"):null,list:async p=>existsSync(join(a,p))?readdirSync(join(a,p)):[],create:async(p,v)=>{
  if(f.failJournal)throw Error("journal unavailable");
  const dest=join(a,p);mkdirSync(dirname(dest),{recursive:true});
  const fd=openSync(dest,"wx");try{writeSync(fd,v);fsyncSync(fd);}finally{closeSync(fd);}
 }};
 f.store=store;f.journal=gitOperationJournal(store);
 const host={assertWorkspaceReady:async()=>{await assertWorkspaceJournalReady(fs,pathModule,a);},sameRoot:async p=>sameGitDirectory(fs,p,a),exists:async p=>existsSync(p),canUpdateWorktree:()=>f.canUpdate,operationId:()=>"operation-"+String(++serial).padStart(6,"0"),now:()=>new Date(),run:async args=>{
  f.commands.push(args);
  if(args.includes("update-ref")&&f.failRef)return {code:128,stdout:""};
  try{return {code:0,stdout:execFileSync("git",["-C",a,...args],{encoding:"utf8",stdio:["ignore","pipe","pipe"]})};}
  catch(e){return {code:typeof e.status==="number"?e.status:128,stdout:String(e.stdout??"")};}
 }};
 f.ops=controlledCommit(host,{remote:"origin",branch:"shared"},f.gate,policy,f.journal,actor);
 f.stage=(file="record.md",body="synthetic")=>{mkdirSync(join(a,"Engineering"),{recursive:true});writeFileSync(join(a,"Engineering",file),body);git(a,"add","--","Engineering/"+file);};
 return f;
}
test("reviewed staged tree creates attributable local commit, leaves remote unchanged and records verified outcome",async t=>{
 const f=fixture(t);const old=f.git(f.a,"rev-parse","HEAD");f.stage();const p=await f.ops.preview("Engineering update");
 assert.equal(p.changes[0].path,"Engineering/record.md");assert.equal(f.git(f.a,"rev-parse","HEAD"),old);
 const r=await f.ops.apply(p);assert.equal(r.state,"verified");assert.equal(f.git(f.a,"rev-parse","HEAD"),r.head);assert.equal(f.git(f.bare,"rev-parse","refs/heads/shared"),old);
 assert.equal(f.git(f.a,"show","-s","--format=%an <%ae>",r.head),"Fixture <fixture@example.invalid>");assert.match(f.git(f.a,"show","-s","--format=%B",r.head),/MDSE-Actor: fixture/);
 assert.equal((await gitOperationJournal(f.store).pending()).length,0);
});
test("stale staged tree, unstaged/untracked files, sensitive paths and non-quiescent workspace block commit",async t=>{
 const f=fixture(t);f.stage();const p=await f.ops.preview("Update");
 f.stage("record.md","changed");await assert.rejects(f.ops.apply(p),/stale/);
 writeFileSync(join(f.a,"Engineering","record.md"),"unstaged");await assert.rejects(f.ops.preview("Update"),/Unstaged/);
 f.git(f.a,"add","Engineering/record.md");writeFileSync(join(f.a,"untracked.md"),"untracked");await assert.rejects(f.ops.preview("Update"),/Untracked/);
 rmSync(join(f.a,"untracked.md"));f.stage("passwords.md");await assert.rejects(f.ops.preview("Update"),/outside approved scope/);
 f.canUpdate=false;await assert.rejects(f.ops.preview("Update"),/quiescent/);assert.ok(!f.commands.some(x=>x.includes("update-ref")));
});
test("failed journal prevents branch update; uncertain result persists and blocks subsequent commit",async t=>{
 const f=fixture(t);f.stage();const p=await f.ops.preview("Update"), old=f.git(f.a,"rev-parse","HEAD");
 f.failJournal=true;await assert.rejects(f.ops.apply(p),/journal unavailable/);assert.equal(f.git(f.a,"rev-parse","HEAD"),old);
 f.failJournal=false;f.failRef=true;await assert.rejects(f.ops.apply(p),/inspect journal/);
 assert.equal(f.git(f.a,"rev-parse","HEAD"),old);assert.equal((await gitOperationJournal(f.store).pending()).length,1);await assert.rejects(f.ops.preview("Update"),/Unresolved/);
});
test("publication path and raw diff guards reject local state, executable modes and malformed input",()=>{
 for(const p of ["Engineering/.env","Engineering/private/record.md","Engineering/secret.md","Engineering/../record.md","Engineering/record.exe","Outside/record.md"])assert.ok(publicationPathProblems(p,policy).length,p);
 assert.deepEqual(publicationPathProblems("Engineering/record.md",policy),[]);
 const oid="a".repeat(40),zero="0".repeat(40);
 const changes=parsePublicationRaw(":000000 100755 "+zero+" "+oid+" A\0Engineering/script.md\0",policy);
 assert.ok(changes[0].problems.length);assert.throws(()=>parsePublicationRaw("incomplete",policy),/Incomplete/);
});

test("hidden index entries and replacement refs block controlled commit",async t=>{
 const f=fixture(t);f.stage();const old=f.git(f.a,"rev-parse","HEAD");
 f.git(f.a,"update-index","--assume-unchanged","Engineering/record.md");
 await assert.rejects(f.ops.preview("Update"),/hidden index/);
 f.git(f.a,"update-index","--no-assume-unchanged","Engineering/record.md");
 f.git(f.a,"update-index","--skip-worktree","Engineering/record.md");
 await assert.rejects(f.ops.preview("Update"),/hidden index/);
 f.git(f.a,"update-index","--no-skip-worktree","Engineering/record.md");
 f.git(f.a,"update-ref","refs/replace/"+old,old);
 await assert.rejects(f.ops.preview("Update"),/Replacement refs/);
 assert.ok(!f.commands.some(x=>x.includes("update-ref")));
});

test("pending deployment after commit review blocks object creation and branch update",async t=>{
 const f=fixture(t);f.stage();const p=await f.ops.preview("Update"),old=f.git(f.a,"rev-parse","HEAD"),id="TX-123-0123456789abcdef";
 const dir=join(f.a,".mdse","deployment-journal");mkdirSync(dir,{recursive:true});
 writeFileSync(join(dir,id+".intent.json"),JSON.stringify({schema:1,kind:"vault-update",meta:{id,actor:"fixture"},operations:[{path:".obsidian/app.json",before:"old",after:"new"}]}));
 await assert.rejects(f.ops.apply(p),/Workspace integrity held: deployment/);
 assert.equal(f.git(f.a,"rev-parse","HEAD"),old);
 assert.ok(!f.commands.some(x=>x.includes("commit-tree")||x.includes("update-ref")));
});
