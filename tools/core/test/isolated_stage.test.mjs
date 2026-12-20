import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,rmSync,mkdirSync,writeFileSync,readFileSync,existsSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {execFileSync} from "node:child_process";
import {isolatedStageHost} from "../../../scripts/isolated-stage-host.mjs";
import {prepareIsolatedStage,verifyPreparedIndex} from "../src/isolated_stage.ts";
import {gitScopeFingerprint} from "../src/git_operation_journal.ts";
import {engineeringNoteReview} from "../src/engineering_conflict.ts";
import {withWorkspaceLease} from "../src/workspace_lease.ts";
import {createDesktopDirectoryHost} from "../src/workspace_coordination.ts";
import * as fs from "node:fs";
import * as nodePath from "node:path";
import {inspectWorkspaceJournalHolds,assertWorkspaceJournalReady} from "../src/workspace_journal_holds.ts";
const policy={roots:["Engineering"],extensions:[".md"]},path="Engineering/Controller.md";
const ancestor="---\ntype: Object\nid: OBJ-00001\nuid: 20261206120000000abcdefghijklm\nstatus: Draft\ntags: []\ndescription: Original controller\nbusinessLine: MHE\n---\n# Controller\n";
async function fixture(t,{bound=false}={}){
 const root=mkdtempSync(join(tmpdir(),"mdse-private-stage-"));t.after(()=>rmSync(root,{recursive:true,force:true}));
 const git=(...args)=>execFileSync("git",["-C",root,...args],{encoding:"utf8",stdio:["ignore","pipe","pipe"]}).trimEnd();
 git("init","--initial-branch=shared");git("config","user.name","Fixture");git("config","user.email","fixture@example.invalid");git("config","commit.gpgsign","false");git("config","core.autocrlf","false");
 mkdirSync(join(root,"Engineering"));writeFileSync(join(root,path),ancestor);writeFileSync(join(root,"Engineering/Unrelated.md"),"Original\n");git("add","--","Engineering");git("commit","-m","base");
 const base=git("rev-parse","HEAD");git("switch","-c","other");writeFileSync(join(root,path),ancestor.replace("Original controller","Second controller"));git("commit","-am","second");
 git("switch","shared");writeFileSync(join(root,path),ancestor.replace("Original controller","First controller"));git("commit","-am","first");
 assert.throws(()=>git("merge","other"));
 const versions=[1,2,3].map(i=>{const oid=git("rev-parse",":"+i+":"+path);return {oid,mode:"100644",text:execFileSync("git",["-C",root,"cat-file","blob",oid],{encoding:"utf8"})};});
 const choices={description:"first"},candidate=engineeringNoteReview(...versions.map(v=>v.text),choices).candidate;assert.ok(candidate);
 const validate=async()=>gitScopeFingerprint({file:readFileSync(join(root,path),"utf8"),other:readFileSync(join(root,"Engineering/Unrelated.md"),"utf8")});
 const data={schema:1,path,actor:"engineer-a",reason:"Reviewed conflict",choices,expectedOids:versions.map(v=>v.oid),versions,candidate,validationFingerprint:await validate()};
 const plan={...data,fingerprint:await gitScopeFingerprint(data)},planPath=join(root,".git","plan.json");writeFileSync(planPath,JSON.stringify(plan));
 fs.mkdirSync(join(root,".mdse"),{recursive:true});fs.writeFileSync(join(root,".mdse","workspace-coordination.json"),JSON.stringify({schema:1,mode:"managed"}));
 const events=[],canonical=fs.realpathSync.native(root);
 const desktopHost=bound?createDesktopDirectoryHost(fs,nodePath,[{scope:"vault",port:{canonicalRoot:canonical,flushDirectory(dir){events.push(["flush",dir]);},registerCreatedDirectory(dir){events.push(["register",dir]);}}}]):undefined;
 const host=bound?isolatedStageHost(canonical,{planPath,validate,desktopHost}):isolatedStageHost(root,{planPath,validate});
 let serial=0;const lease=()=>({schema:1,id:"private-stage-"+String(++serial).padStart(6,"0"),actor:plan.actor,operation:"prepare-stage",at:"2026-12-06T00:00:00Z"});
 return {root,git,plan,host,lease,base,events};
}
test("real Git private index replaces exactly three conflict stages and preserves live index and file bytes",async t=>{
 const f=await fixture(t),idx=readFileSync(join(f.root,".git","index")),working=readFileSync(join(f.root,path)),id=f.lease();
 const outcome=await prepareIsolatedStage(f.host,f.plan,policy,id);
 assert.equal(outcome.state,"prepared-index");assert.deepEqual(readFileSync(join(f.root,".git","index")),idx);assert.deepEqual(readFileSync(join(f.root,path)),working);
 assert.equal(f.git("ls-files","--unmerged").split("\n").length,3);
 const actual=execFileSync("git",["-C",f.root,"ls-files","--stage","-z"],{encoding:"utf8",env:{...process.env,GIT_INDEX_FILE:join(f.root,".git","mdse-private-stage",id.id,"index")}});
 assert.ok(actual.includes(" 0\t"+path+"\0"));assert.equal(f.host.inspect()[0].outcome.state,"prepared-index");
 assert.equal(await f.host.lease.read(),null);
 const recovery=await f.host.inspectRecovery(id.id);assert.equal(recovery.state,"verified-private-index");assert.equal(recovery.liveSnapshotMatches,true);
});
test("cooperative lease blocks a second owner; stale workspace prevents intent",async t=>{
 const f=await fixture(t), first=f.lease();
 await withWorkspaceLease(f.host.lease,first,async()=>{
  await assert.rejects(prepareIsolatedStage(f.host,f.plan,policy,f.lease()),/lease occupied/);
 });
 writeFileSync(join(f.root,"Engineering/Unrelated.md"),"Changed after review");
 await assert.rejects(prepareIsolatedStage(f.host,f.plan,policy,f.lease()),/validation changed/);
 assert.equal(f.host.inspect().length,0);
});
test("failed private preparation retains durable intent and blocks subsequent preparation",async t=>{
 const f=await fixture(t),id=f.lease(),idx=readFileSync(join(f.root,".git","index"));
 const bad={...f.host,buildPrivateIndex:async()=>{throw Error("synthetic failure");}};
 await assert.rejects(prepareIsolatedStage(bad,f.plan,policy,id),/requires review/);
 assert.equal(f.host.inspect()[0].outcome.state,"uncertain");assert.equal((await f.host.inspectRecovery(id.id)).state,"needs-review");assert.deepEqual(readFileSync(join(f.root,".git","index")),idx);
 await assert.rejects(prepareIsolatedStage(f.host,f.plan,policy,f.lease()),/Unresolved private staging/);
});
test("index verification rejects changes outside reviewed path",()=>{
 const a="a".repeat(40),b="b".repeat(40),c="c".repeat(40),d="d".repeat(40);
 const old="100644 "+a+" 1\t"+path+"\0"+"100644 "+b+" 2\t"+path+"\0"+"100644 "+c+" 3\t"+path+"\0"+"100644 "+a+" 0\tOther.md\0";
 const bad="100644 "+d+" 0\t"+path+"\0"+"100644 "+b+" 0\tOther.md\0";
 assert.throws(()=>verifyPreparedIndex(old,bad,path,[a,b,c],d),/outside/);
});

test("unresolved deployment blocks real isolated stage host under lease without live mutation",async t=>{
 const f=await fixture(t),idx=readFileSync(join(f.root,".git","index")),working=readFileSync(join(f.root,path));
 const dir=join(f.root,".mdse","deployment-journal"),id="TX-123-0123456789abcdef";mkdirSync(dir,{recursive:true});
 writeFileSync(join(dir,id+".intent.json"),JSON.stringify({schema:1,kind:"vault-update",meta:{id,actor:"fixture"},operations:[{path:".obsidian/app.json",before:"old",after:"new"}]}));
 await assert.rejects(prepareIsolatedStage(f.host,f.plan,policy,f.lease()),/Workspace integrity held: deployment/);
 assert.equal(f.host.inspect().length,0);assert.equal(await f.host.lease.read(),null);
 assert.deepEqual(readFileSync(join(f.root,".git","index")),idx);assert.deepEqual(readFileSync(join(f.root,path)),working);
});

test("reviewed private preparation retains uncertain outcome, never installs index, permits later private preparation",async t=>{
 const f=await fixture(t),id=f.lease(),idx=readFileSync(join(f.root,".git","index")),working=readFileSync(join(f.root,path));
 const interrupted={...f.host,finish:async outcome=>{if(outcome.state==="prepared-index")throw Error("interrupted before terminal receipt");return f.host.finish(outcome);}};
 await assert.rejects(prepareIsolatedStage(interrupted,f.plan,policy,id),/requires review/);
 const dir=join(f.root,".git","mdse-private-stage",id.id),prior=readFileSync(join(dir,"outcome.json"));
 const preview=await f.host.previewRecovery(id.id);
 assert.equal(preview.authorizesInstall,false);assert.equal(preview.sourceWrites,false);
 const lease={...f.lease(),operation:"review-private-stage",actor:"reviewer"};
 let calls=0;
 const result=await f.host.recordRecovery(preview,"reviewer","Exact private index reviewed",lease,async()=>{calls++;});
 assert.equal(calls,2);assert.equal(result.kind,"reviewed-private-stage-v1");
 assert.deepEqual(readFileSync(join(dir,"outcome.json")),prior);
 assert.deepEqual(readFileSync(join(f.root,".git","index")),idx);assert.deepEqual(readFileSync(join(f.root,path)),working);
 assert.equal((await f.host.inspectRecovery(id.id)).state,"reviewed-private-index");
 await assert.rejects(f.host.recordRecovery(preview,"reviewer","Duplicate", {...f.lease(),operation:"review-private-stage",actor:"reviewer"},async()=>{}),/terminal evidence/);
 const next=await prepareIsolatedStage(f.host,f.plan,policy,f.lease());assert.equal(next.state,"prepared-index");
 // A contradictory late receipt cannot erase a reviewed outcome.
 const outcome=JSON.parse(prior.toString());outcome.state="prepared-index";outcome.indexFingerprint=preview.indexFingerprint;
 writeFileSync(join(dir,"outcome.json"),JSON.stringify(outcome));
 assert.equal((await f.host.inspectRecovery(id.id)).state,"needs-review");
 await assert.rejects(prepareIsolatedStage(f.host,f.plan,policy,f.lease()),/Unresolved private staging/);
});
test("private stage recovery rejects stale live state and revoked authority without a resolution",async t=>{
 const f=await fixture(t),id=f.lease();
 const interrupted={...f.host,finish:async outcome=>{if(outcome.state==="prepared-index")throw Error("interrupted");return f.host.finish(outcome);}};
 await assert.rejects(prepareIsolatedStage(interrupted,f.plan,policy,id),/requires review/);
 const preview=await f.host.previewRecovery(id.id),dest=join(f.root,".git","mdse-private-stage",id.id,"resolution.json");
 const lease=()=>({...f.lease(),operation:"review-private-stage",actor:"reviewer"});
 let calls=0;
 await assert.rejects(f.host.recordRecovery(preview,"reviewer","Review",lease(),async()=>{if(++calls===2)throw Error("authority revoked");}),/authority revoked/);
 assert.equal(existsSync(dest),false);assert.equal(await f.host.lease.read(),null);
 writeFileSync(join(f.root,"Engineering/Unrelated.md"),"changed after review");
 await assert.rejects(f.host.recordRecovery(preview,"reviewer","Review",lease(),async()=>{}),/Live workspace or archived plan changed/);
 assert.equal(existsSync(dest),false);assert.equal(await f.host.lease.read(),null);
});
test("missing outcome eligible only with complete private candidate; missing index remains held",async t=>{
 const f=await fixture(t),id=f.lease();
 const interrupted={...f.host,finish:async()=>{throw Error("no outcome");}};
 await assert.rejects(prepareIsolatedStage(interrupted,f.plan,policy,id),/requires review/);
 const preview=await f.host.previewRecovery(id.id);assert.equal(preview.outcomeHash,null);
 const dir=join(f.root,".git","mdse-private-stage",id.id);
 rmSync(join(dir,"index"));
 await assert.rejects(f.host.previewRecovery(id.id),/Private index missing/);
 assert.equal(existsSync(join(dir,"resolution.json")),false);
});


test("ordinary and reviewed private staging history participate in the common desktop gate",async t=>{
 const f=await fixture(t),id=f.lease(),native=()=>({execFileSync}),inspect=()=>inspectWorkspaceJournalHolds(fs,nodePath,f.root,native);
 const interrupted={...f.host,finish:async o=>{if(o.state==="prepared-index")throw Error("interrupted");return f.host.finish(o);}};
 await assert.rejects(prepareIsolatedStage(interrupted,f.plan,policy,id),/requires review/);
 assert.deepEqual((await inspect()).holds.map(h=>h.kind),["private-stage"]);
 await assert.rejects(assertWorkspaceJournalReady(fs,nodePath,f.root,native),/private-stage/);
 const preview=await f.host.previewRecovery(id.id);
 await f.host.recordRecovery(preview,"reviewer","Reviewed private evidence",{...f.lease(),actor:"reviewer",operation:"review-private-stage"},async()=>{});
 assert.equal((await inspect()).state,"clear");
 const second=f.lease();await prepareIsolatedStage(f.host,f.plan,policy,second);
 assert.equal((await inspect()).state,"clear");
 const index=join(f.root,".git","mdse-private-stage",id.id,"index");
 fs.appendFileSync(index,Buffer.from([1]));
 assert.equal((await inspect()).holds[0].kind,"private-stage");
});

test("bound desktop stage verifies loose object, private index and shared lease without publishing", async t=>{
 const f=await fixture(t,{bound:true}),id=f.lease(),idx=readFileSync(join(f.root,".git","index")),working=readFileSync(join(f.root,path));
 const result=await prepareIsolatedStage(f.host,f.plan,policy,id);
 assert.equal(result.state,"prepared-index");
 assert.deepEqual(readFileSync(join(f.root,".git","index")),idx);assert.deepEqual(readFileSync(join(f.root,path)),working);
 assert(!existsSync(join(f.root,".mdse","workspace-lease.json")));
 const root=fs.realpathSync.native(f.root);
 const candidate=await f.host.hashBlob(f.plan.candidate);
 assert(existsSync(join(root,".git","objects",candidate.slice(0,2),candidate.slice(2))));
 const record=join(root,".git","mdse-private-stage",id.id,"intent.json"),intent=JSON.parse(readFileSync(record,"utf8"));
 assert.equal(intent.schema,2);assert.equal(intent.candidateText,f.plan.candidate);assert.equal(intent.candidateOid,candidate);
 assert.equal((await inspectWorkspaceJournalHolds(fs,nodePath,root,()=>({execFileSync}))).state,"clear");
 writeFileSync(record,JSON.stringify({...intent,candidateText:"tampered"}));
 assert.equal((await inspectWorkspaceJournalHolds(fs,nodePath,root,()=>({execFileSync}))).state,"held");
 writeFileSync(record,JSON.stringify(intent));
 for(const dir of [join(root,".mdse"),join(root,".git","objects"),join(root,".git","objects",candidate.slice(0,2)),join(root,".git","mdse-private-stage",id.id)])
  assert(f.events.some(([op,p])=>op==="flush"&&p===dir),"Missing scoped flush: "+dir);
});
