import test from "node:test";
import * as fs from "node:fs";
import * as pathModule from "node:path";
import {assertWorkspaceJournalReady} from "../src/workspace_journal_holds.ts";
import {sameGitDirectory} from "../src/git_read_adapter.ts";
import assert from "node:assert/strict";
import {mkdtempSync,rmSync,writeFileSync,realpathSync,existsSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {execFileSync} from "node:child_process";
import {gitSyncOperations} from "../src/git_sync_operations.ts";
import {SyncGate} from "../src/sync_controller.ts";
import {gitOperationJournal} from "../src/git_operation_journal.ts";
import {mkdirSync} from "node:fs";
import {compareConflict,conflictClassification} from "../src/conflict_comparison.ts";
import {operationRecovery} from "../src/operation_recovery.ts";
import {collaborationReview,parseReviewStatus,parseCollaborationPolicy} from "../src/collaboration_review.ts";

// Real Git history and local bare remotes only. The test runner translates the
// synthetic HTTPS endpoint into a temporary local path; production never allows file transport.
function fixture(t){
 const dir=mkdtempSync(join(tmpdir(),"mdse-sync-"));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const bare=join(dir,"remote.git"), a=join(dir,"a"), b=join(dir,"b"), endpoint="https://example.invalid/synthetic.git";
 const git=(cwd,...args)=>execFileSync("git",["-C",cwd,...args],{encoding:"utf8",stdio:["ignore","pipe","pipe"]}).trim();
 git(dir,"init","--bare","--initial-branch=main",bare);
 git(dir,"clone",bare,a);git(a,"config","user.name","Fixture");git(a,"config","user.email","fixture@example.invalid");
 git(a,"config","commit.gpgsign","false");git(a,"commit","--allow-empty","-m","initial");git(a,"push","origin","main");
 git(a,"switch","-c","shared");git(a,"push","-u","origin","shared");
 git(dir,"clone","-b","shared",bare,b);git(b,"config","user.name","Fixture");git(b,"config","user.email","fixture@example.invalid");git(b,"config","commit.gpgsign","false");
 const f={a,b,bare,git,gate:new SyncGate(),canUpdate:false,commands:[],endpoint,failPush:false,remoteChangeBeforePush:false};
 const host={assertWorkspaceReady:async()=>{await assertWorkspaceJournalReady(fs,pathModule,a);},sameRoot:async p=>sameGitDirectory(fs,p,a),exists:async p=>existsSync(p),canUpdateWorktree:()=>f.canUpdate,run:async args=>{
  const cmd=args.find(x=>["rev-parse","symbolic-ref","config","status","ls-files","rev-list","ls-remote","remote","fetch","merge-base","push","merge"].includes(x));
  f.commands.push(cmd);
  if(cmd==="remote")return {code:0,stdout:f.endpoint+"\n"};
  if(cmd==="push"&&f.failPush)return {code:128,stdout:""};
  if(cmd==="push"&&f.remoteChangeBeforePush){git(b,"commit","--allow-empty","-m","racing remote");git(b,"push","origin","shared");}
  const translated=args.map(x=>x==="protocol.file.allow=never"?"protocol.file.allow=always":x===f.endpoint?bare:x);
  try{return {code:0,stdout:execFileSync("git",["-C",a,...translated],{encoding:"utf8",stdio:["ignore","pipe","pipe"]})};}
  catch(e){return {code:typeof e.status==="number"?e.status:128,stdout:String(e.stdout??"")};}
 }};
 const records=new Map();let serial=0;
 f.records=records;
 f.host=host;
 f.store={read:async p=>records.get(p)??null,list:async p=>[...records.keys()].filter(k=>k.startsWith(p+"/")).map(k=>k.slice(p.length+1)),create:async(p,v)=>{if(f.failJournal)throw Error("journal unavailable");if(records.has(p))throw Error("exists");records.set(p,v);}};
 f.journal=gitOperationJournal(f.store);
 f.ops=gitSyncOperations(host,{remote:"origin",branch:"shared"},f.gate,{policy:{roots:["Engineering"],extensions:[".md"]},journal:f.journal,actor:"fixture",operationId:()=>"operation-"+String(++serial).padStart(6,"0"),now:()=>new Date()});
 return f;
}
test("matching commits require no action; committed fast-forward publication is explicit",async t=>{
 const f=fixture(t);assert.equal((await f.ops.preview()).action,"none");
 f.git(f.a,"commit","--allow-empty","-m","local work");
 const p=await f.ops.preview();assert.equal(p.action,"publish");assert.ok(p.endpointFingerprint);
 assert.ok(!f.commands.includes("push"));
 const r=await f.ops.apply(p);assert.equal(r.state,"current",r.detail);
 assert.equal(f.git(f.bare,"rev-parse","refs/heads/shared"),f.git(f.a,"rev-parse","HEAD"));
});
test("incoming fast-forward requires independent workspace capability",async t=>{
 const f=fixture(t);f.git(f.b,"commit","--allow-empty","-m","remote work");f.git(f.b,"push","origin","shared");
 const base=f.git(f.a,"rev-parse","HEAD"),p=await f.ops.preview();assert.equal(p.action,"fast-forward",p.reason);
 assert.equal((await f.ops.apply(p)).state,"review");assert.equal(f.git(f.a,"rev-parse","HEAD"),base);
 f.canUpdate=true;const r=await f.ops.apply(p);assert.equal(r.state,"current",r.detail);
 assert.equal(f.git(f.a,"rev-parse","HEAD"),f.git(f.b,"rev-parse","HEAD"));
});
test("divergent commits and dirty worktree require review without merge or push",async t=>{
 const f=fixture(t);f.git(f.a,"commit","--allow-empty","-m","local work");f.git(f.b,"commit","--allow-empty","-m","remote work");f.git(f.b,"push","origin","shared");
 assert.equal((await f.ops.preview()).action,"review");assert.ok(!f.commands.includes("merge"));assert.ok(!f.commands.includes("push"));
 writeFileSync(join(f.a,"untracked.md"),"preserve");const count=f.commands.length;
 assert.equal((await f.ops.preview()).action,"review");assert.ok(!f.commands.slice(count).includes("fetch"));
});
test("stale preview, changed endpoint, active transaction prevent mutation",async t=>{
 const f=fixture(t);f.git(f.a,"commit","--allow-empty","-m","local work");const p=await f.ops.preview();
 const release=f.gate.tryAcquire("transaction");assert.equal((await f.ops.apply(p)).state,"deferred");release();
 f.endpoint="https://example.invalid/other.git";assert.equal((await f.ops.apply(p)).state,"review");
 f.endpoint="https://example.invalid/synthetic.git";f.git(f.a,"commit","--allow-empty","-m","new local work");assert.equal((await f.ops.apply(p)).state,"review");
 assert.ok(!f.commands.includes("push"));
});
test("remote advances immediately before push; lease preserves remote history",async t=>{
 const f=fixture(t);f.git(f.a,"commit","--allow-empty","-m","local work");
 const p=await f.ops.preview();f.remoteChangeBeforePush=true;
 const r=await f.ops.apply(p);assert.equal(r.state,"uncertain");assert.equal(f.git(f.bare,"rev-parse","refs/heads/shared"),f.git(f.b,"rev-parse","HEAD"));assert.equal(f.gate.active,null);
});
test("failed push reports uncertain and never silently retries",async t=>{
 const f=fixture(t);f.git(f.a,"commit","--allow-empty","-m","local work");const p=await f.ops.preview();f.failPush=true;
 const r=await f.ops.apply(p);assert.equal(r.state,"uncertain");assert.equal(f.commands.filter(c=>c==="push").length,1);
});

test("scope review catches deleted historical sensitive path and prevents publication",async t=>{
 const f=fixture(t);mkdirSync(join(f.a,"Engineering"));
 writeFileSync(join(f.a,"Engineering","passwords.md"),"synthetic");
 f.git(f.a,"add","Engineering/passwords.md");f.git(f.a,"commit","-m","introduce");
 f.git(f.a,"rm","Engineering/passwords.md");f.git(f.a,"commit","-m","remove");
 const p=await f.ops.preview();assert.equal(p.action,"review",p.reason);assert.equal(p.scope.commits.length,2);assert.ok(p.scope.problems.some(x=>x.includes("passwords.md")));
 assert.equal((await f.ops.apply(p)).state,"review");assert.ok(!f.commands.includes("push"));
});
test("scope fingerprints and durable intent gate publication; uncertain receipt blocks retry",async t=>{
 const f=fixture(t);mkdirSync(join(f.a,"Engineering"));
 writeFileSync(join(f.a,"Engineering","record.md"),"synthetic");f.git(f.a,"add","Engineering/record.md");f.git(f.a,"commit","-m","engineering");
 const p=await f.ops.preview();assert.equal(p.action,"publish",p.reason);assert.equal(p.scope.commits[0].changes[0].path,"Engineering/record.md");
 const modified=structuredClone(p);modified.scope.commits[0].changes[0].path="Engineering/other.md";
 assert.equal((await f.ops.apply(modified)).state,"review");assert.ok(!f.commands.includes("push"));
 f.failJournal=true;assert.equal((await f.ops.apply(p)).state,"review");assert.ok(!f.commands.includes("push"));
 f.failJournal=false;f.failPush=true;assert.equal((await f.ops.apply(p)).state,"uncertain");
 assert.equal((await f.journal.pending()).length,1);assert.equal((await f.ops.preview()).action,"review");
});

const reviewPolicy={roots:["Engineering"],extensions:[".md"]};
const reviewTarget={remote:"origin",branch:"shared"};
test("collaboration status parses staged, unstaged, untracked and conflicted paths without rename ambiguity",()=>{
 const r=parseReviewStatus("M  Engineering/staged.md\0 M Engineering/working.md\0?? Engineering/New file.md\0UU Engineering/conflict.md\0?? .mdse/local.md\0",reviewPolicy);
 assert.equal(r.length,5);assert.equal(r[0].index,"M");assert.equal(r[1].worktree,"M");assert.equal(r[2].path,"Engineering/New file.md");assert.ok(r[3].conflict);assert.ok(r[4].problems.length);
 assert.throws(()=>parseReviewStatus("?? incomplete.md",reviewPolicy),/Incomplete/);
 assert.throws(()=>parseReviewStatus("R  a.md\0b.md\0",reviewPolicy),/Unsupported/);
 assert.equal(parseCollaborationPolicy("",""),null);
 assert.deepEqual(parseCollaborationPolicy("Engineering; Design"," .MD, .pdf "),{roots:["Engineering","Design"],extensions:[".md",".pdf"]});
 assert.throws(()=>parseCollaborationPolicy("../outside",".md"),/Invalid/);
});
test("local review reports cached comparison and local changes without accessing remote",async t=>{
 const f=fixture(t);mkdirSync(join(f.a,"Engineering"));
 writeFileSync(join(f.a,"Engineering","staged.md"),"synthetic");f.git(f.a,"add","Engineering/staged.md");
 writeFileSync(join(f.a,"Engineering","draft.md"),"synthetic");
 const r=await collaborationReview(f.host,reviewTarget,f.gate,reviewPolicy,f.store);
 assert.equal(r.source,"cached");assert.equal(r.changes.length,2);assert.equal(r.localHistory.commits.length,0);assert.equal(r.remoteHistory.commits.length,0);
 assert.ok(!f.commands.includes("ls-remote"));assert.ok(!f.commands.includes("fetch"));assert.equal(f.gate.active,null);
});
test("explicit remote review shows both sides of divergent history without moving refs or altering local files",async t=>{
 const f=fixture(t);mkdirSync(join(f.a,"Engineering"));mkdirSync(join(f.b,"Engineering"));
 writeFileSync(join(f.a,"Engineering","local.md"),"local");f.git(f.a,"add","Engineering/local.md");f.git(f.a,"commit","-m","local");
 writeFileSync(join(f.b,"Engineering","shared.md"),"shared");f.git(f.b,"add","Engineering/shared.md");f.git(f.b,"commit","-m","shared");f.git(f.b,"push","origin","shared");
 const head=f.git(f.a,"rev-parse","HEAD"),tracking=f.git(f.a,"rev-parse","origin/shared"),status=f.git(f.a,"status","--porcelain");
 const r=await collaborationReview(f.host,reviewTarget,f.gate,reviewPolicy,f.store,true);
 assert.equal(r.source,"observed");assert.equal(r.localHistory.commits[0].changes[0].path,"Engineering/local.md");assert.equal(r.remoteHistory.commits[0].changes[0].path,"Engineering/shared.md");assert.ok(r.issues.some(i=>i.includes("Divergent")));
 assert.equal(f.git(f.a,"rev-parse","HEAD"),head);assert.equal(f.git(f.a,"rev-parse","origin/shared"),tracking);assert.equal(f.git(f.a,"status","--porcelain"),status);
 assert.ok(!existsSync(join(f.a,"Engineering","shared.md")));assert.ok(!f.commands.includes("push"));assert.ok(!f.commands.includes("merge"));
});
test("collaboration review surfaces uncertain journal and respects shared gate",async t=>{
 const f=fixture(t);f.git(f.a,"commit","--allow-empty","-m","local");
 const p=await f.ops.preview();f.failPush=true;assert.equal((await f.ops.apply(p)).state,"uncertain");
 const r=await collaborationReview(f.host,reviewTarget,f.gate,reviewPolicy,f.store);
 assert.equal(r.pending.length,1);assert.equal(r.journal[0].state,"uncertain");assert.ok(r.issues.some(i=>i.includes("Unresolved")));
 const release=f.gate.tryAcquire("transaction");await assert.rejects(collaborationReview(f.host,reviewTarget,f.gate,reviewPolicy,f.store),/Another transaction/);release();
});

test("competing history comparison preserves both working and committed versions",async t=>{
 const f=fixture(t);mkdirSync(join(f.a,"Engineering"));writeFileSync(join(f.a,"Engineering","record.md"),"base\n");f.git(f.a,"add","Engineering/record.md");f.git(f.a,"commit","-m","base");f.git(f.a,"push","origin","shared");f.git(f.b,"pull","--ff-only");
 writeFileSync(join(f.a,"Engineering","record.md"),"local\n");f.git(f.a,"commit","-am","local");
 writeFileSync(join(f.b,"Engineering","record.md"),"remote\n");f.git(f.b,"commit","-am","remote");f.git(f.b,"push","origin","shared");
 const r=await collaborationReview(f.host,reviewTarget,f.gate,reviewPolicy,f.store,true);
 const before=f.git(f.a,"rev-parse","HEAD"), status=f.git(f.a,"status","--porcelain");
 const x=await compareConflict(f.host,reviewTarget,f.gate,"Engineering/record.md","history",{local:before,comparison:r.comparisonHead});
 assert.equal(x.classification,"Both sides changed");assert.deepEqual(x.versions.map(v=>v.text),["base\n","local\n","remote\n"]);
 assert.equal(f.git(f.a,"rev-parse","HEAD"),before);assert.equal(f.git(f.a,"status","--porcelain"),status);
 assert.equal(conflictClassification(null,"a","b"),"Competing additions");
 assert.equal(conflictClassification("a",null,"b"),"Deletion versus modification");
});
test("index conflict comparison does not resolve or stage conflict",async t=>{
 const f=fixture(t);mkdirSync(join(f.a,"Engineering"));writeFileSync(join(f.a,"Engineering","record.md"),"base\n");f.git(f.a,"add","Engineering/record.md");f.git(f.a,"commit","-m","base");f.git(f.a,"push","origin","shared");f.git(f.b,"pull","--ff-only");
 writeFileSync(join(f.a,"Engineering","record.md"),"first\n");f.git(f.a,"commit","-am","first");
 writeFileSync(join(f.b,"Engineering","record.md"),"second\n");f.git(f.b,"commit","-am","second");f.git(f.b,"push","origin","shared");f.git(f.a,"fetch","origin");
 assert.throws(()=>f.git(f.a,"merge","origin/shared"));
 const before=f.git(f.a,"ls-files","--unmerged");
 const x=await compareConflict(f.host,reviewTarget,f.gate,"Engineering/record.md","index");
 assert.deepEqual(x.versions.map(v=>v.text),["base\n","first\n","second\n"]);assert.equal(f.git(f.a,"ls-files","--unmerged"),before);
});
test("recovery requires exact intended state, explicit confirmation, and preserves the original journal",async t=>{
 const f=fixture(t);f.git(f.a,"commit","--allow-empty","-m","local");const p=await f.ops.preview();f.failPush=true;assert.equal((await f.ops.apply(p)).state,"uncertain");
 const [id]=await f.journal.pending();const service=operationRecovery(f.host,reviewTarget,f.gate,f.store);
 const no=await service.preview(id);assert.equal(no.eligible,false);await assert.rejects(service.resolve(no,"fixture"),/not eligible/);
 const original=[...f.records.entries()];f.git(f.a,"push","origin","shared");
 const yes=await service.preview(id);assert.equal(yes.eligible,true,yes.reason);
 await assert.rejects(service.resolve({...yes,intendedHead:"b".repeat(40)},"fixture"),/stale/);
 await service.resolve(yes,"fixture");assert.deepEqual(await f.journal.pending(),[]);
 for(const [k,v] of original)assert.equal(f.records.get(k),v);
 const r=await collaborationReview(f.host,reviewTarget,f.gate,reviewPolicy,f.store);assert.equal(r.journal[0].state,"recovered");
});

test("replacement history introduced after preview blocks publish",async t=>{
 const f=fixture(t);f.git(f.a,"commit","--allow-empty","-m","local work");const p=await f.ops.preview();assert.equal(p.action,"publish");
 const old=f.git(f.a,"rev-parse","HEAD");f.git(f.a,"update-ref","refs/replace/"+old,old);
 const result=await f.ops.apply(p);assert.equal(result.state,"review");assert.ok(!f.commands.includes("push"));
});

test("unresolved engineering or deployment evidence blocks approved publication and fast-forward",async t=>{
 const f=fixture(t);f.git(f.a,"commit","--allow-empty","-m","local work");const p=await f.ops.preview();
 assert.equal(p.action,"publish");const old=f.git(f.bare,"rev-parse","refs/heads/shared");
 const dir=join(f.a,".mdse","deployment-journal"),id="TX-123-0123456789abcdef";mkdirSync(dir,{recursive:true});
 writeFileSync(join(dir,id+".intent.json"),JSON.stringify({schema:1,kind:"vault-update",meta:{id,actor:"fixture"},operations:[{path:".obsidian/app.json",before:"old",after:"new"}]}));
 const r=await f.ops.apply(p);assert.equal(r.state,"review");assert.match(r.detail,/Workspace integrity held: deployment/);assert.ok(!f.commands.includes("push"));assert.equal(f.git(f.bare,"rev-parse","refs/heads/shared"),old);
});
test("fast-forward rechecks workspace holds before Git mutation",async t=>{
 const f=fixture(t);f.canUpdate=true;f.git(f.b,"commit","--allow-empty","-m","incoming");f.git(f.b,"push","origin","shared");
 const p=await f.ops.preview(),old=f.git(f.a,"rev-parse","HEAD");assert.equal(p.action,"fast-forward");
 const dir=join(f.a,"_ops","Transactions","TX-123-0123456789abcdef");mkdirSync(dir,{recursive:true});
 writeFileSync(join(dir,"prepared.json"),JSON.stringify({meta:{id:"TX-123-0123456789abcdef"},operations:[{path:"Engineering/A.md",before:"old",after:"new"}]}));
 const r=await f.ops.apply(p);assert.equal(r.state,"review");assert.match(r.detail,/Workspace integrity held: transaction/);assert.ok(!f.commands.includes("merge"));assert.equal(f.git(f.a,"rev-parse","HEAD"),old);
});
