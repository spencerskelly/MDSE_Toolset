import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {buildPreMergeEvidence} from "./release-evidence.mjs";
import {openReleaseArchive} from "./release-archive.mjs";
const supported=["linux","darwin"].includes(process.platform);
const opts={skip:!supported};
function fixture(t){
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),"mdse-archive-"));t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
 const root=path.join(fs.realpathSync(tmp),"archive"),repository=path.join(fs.realpathSync(tmp),"repo");fs.mkdirSync(root,{mode:0o700});fs.mkdirSync(repository);
 const expected={provider:"github",host:"github.example.test",projectId:123,observerId:7,requestId:11,baseline:"a".repeat(40),sourceHead:"b".repeat(40)};
 const identity={schema:1,provider:expected.provider,host:expected.host,projectId:123,userId:7,baseline:expected.baseline,authorizesWrite:false,authorizesMerge:false};
 const observation={schema:1,provider:expected.provider,host:expected.host,projectId:123,status:"observations-match",baseline:expected.baseline,sourceHead:expected.sourceHead,sourceBranch:"eco/synthetic",authorId:8,number:11,reviews:[{id:12,userId:9,commit:expected.sourceHead}],checks:[{name:"Synthetic",id:13,appId:14}],authorizesWrite:false,authorizesMerge:false};
 const record=buildPreMergeEvidence(expected,identity,observation,"2026-12-19T12:00:00.000Z"),ref={kind:"pre",sha256:record.sha256,expected};
 const final=path.join(root,"pre-"+record.sha256+".json"),pending=path.join(root,".pending-pre-"+record.sha256+".json");
 return {root,repository,record,ref,final,pending,archive:openReleaseArchive({root,repository})};
}
test("create-only storage is idempotent and retains exact validated bytes",opts,t=>{
 const f=fixture(t);assert.equal(f.archive.inspect(f.ref).state,"absent");
 assert.equal(f.archive.retain(f.ref,f.record.text).state,"retained");
 assert.equal(f.archive.read(f.ref).text,f.record.text);
 assert.equal(fs.statSync(f.final).mode&0o777,0o400);
 const inode=fs.statSync(f.final).ino;
 assert.equal(f.archive.retain(f.ref,f.record.text).state,"already-retained");
 assert.equal(fs.statSync(f.final).ino,inode);assert.deepEqual(fs.readdirSync(f.root),[path.basename(f.final)]);
 assert.throws(()=>f.archive.retain(f.ref,f.record.text+"\n"));
 assert.equal(f.archive.read(f.ref).text,f.record.text);
});
test("complete interrupted staging can be recovered without overwriting",opts,t=>{
 const f=fixture(t);fs.writeFileSync(f.pending,f.record.text,{mode:0o600,flag:"wx"});
 assert.equal(f.archive.inspect(f.ref).state,"pending-valid");
 assert.throws(()=>f.archive.retain(f.ref,f.record.text),/recover explicitly/);
 assert.throws(()=>f.archive.read(f.ref),/Unresolved/);
 assert.equal(f.archive.recover(f.ref).state,"retained");
 assert.equal(f.archive.read(f.ref).text,f.record.text);assert(!fs.existsSync(f.pending));
});
test("interruption after atomic publication preserves the final inode",opts,t=>{
 const f=fixture(t);fs.writeFileSync(f.pending,f.record.text,{mode:0o400,flag:"wx"});fs.linkSync(f.pending,f.final);
 const inode=fs.statSync(f.final).ino;assert.equal(f.archive.inspect(f.ref).state,"linked-pending");
 assert.equal(f.archive.recover(f.ref).state,"retained");assert.equal(fs.statSync(f.final).ino,inode);assert.equal(fs.statSync(f.final).nlink,1);
});
test("truncated staging and corrupted retained records are held, not deleted",opts,t=>{
 const f=fixture(t);fs.writeFileSync(f.pending,"{",{mode:0o600,flag:"wx"});
 assert.equal(f.archive.inspect(f.ref).state,"held");assert.throws(()=>f.archive.recover(f.ref));assert.equal(fs.readFileSync(f.pending,"utf8"),"{");
 fs.unlinkSync(f.pending);fs.writeFileSync(f.final,"invalid",{mode:0o400,flag:"wx"});
 assert.equal(f.archive.inspect(f.ref).state,"held");assert.throws(()=>f.archive.retain(f.ref,f.record.text));assert.equal(fs.readFileSync(f.final,"utf8"),"invalid");
});
test("separate same-content destination and staging files are not mistaken for an atomic link",opts,t=>{
 const f=fixture(t);fs.writeFileSync(f.pending,f.record.text,{mode:0o400});fs.writeFileSync(f.final,f.record.text,{mode:0o400});
 assert.equal(f.archive.inspect(f.ref).state,"held");assert.throws(()=>f.archive.recover(f.ref));
 assert(fs.existsSync(f.pending)&&fs.existsSync(f.final));
});
test("unsafe permissions, paths and symlinks fail closed",opts,t=>{
 const f=fixture(t);fs.chmodSync(f.root,0o755);assert.throws(()=>openReleaseArchive({root:f.root,repository:f.repository}),/0700/);fs.chmodSync(f.root,0o700);
 assert.throws(()=>openReleaseArchive({root:f.repository,repository:f.repository}));
 fs.symlinkSync(f.root,f.repository+"/alias");assert.throws(()=>openReleaseArchive({root:f.repository+"/alias",repository:f.repository}));
 const outside=path.join(f.repository,"outside");fs.writeFileSync(outside,"untouched");fs.symlinkSync(outside,f.final);
 assert.equal(f.archive.inspect(f.ref).state,"held");assert.throws(()=>f.archive.retain(f.ref,f.record.text));assert.equal(fs.readFileSync(outside,"utf8"),"untouched");
 assert.throws(()=>f.archive.inspect({...f.ref,sha256:"../escape"}));
});
test("post-merge records require the independently retained pre-merge record",opts,t=>{
 const f=fixture(t),post={kind:"post",sha256:"c".repeat(64),expected:f.ref.expected,preDigest:f.ref.sha256};
 assert.throws(()=>f.archive.inspect(post));f.archive.retain(f.ref,f.record.text);
 assert.equal(f.archive.inspect(post).state,"absent");assert.throws(()=>f.archive.retain(post,f.record.text));assert.equal(f.archive.inspect(post).state,"absent");
});
test("unsupported platform refuses the candidate archive",{skip:supported},()=>{
 assert.throws(()=>openReleaseArchive({root:"unused",repository:"unused"}),/unavailable/);
});

test("archive directory replacement is detected before further writes",opts,t=>{
 const f=fixture(t),moved=f.root+"-original";fs.renameSync(f.root,moved);fs.mkdirSync(f.root,{mode:0o700});
 assert.throws(()=>f.archive.retain(f.ref,f.record.text),/root changed/);
 assert.deepEqual(fs.readdirSync(f.root),[]);
 assert.deepEqual(fs.readdirSync(moved),[]);
});

test("retained UTF-8 BOM is not silently stripped from canonical evidence",opts,t=>{
 const f=fixture(t);fs.writeFileSync(f.final,"\uFEFF"+f.record.text,{mode:0o400,flag:"wx"});
 assert.equal(f.archive.inspect(f.ref).state,"held");
 assert.throws(()=>f.archive.read(f.ref));
 assert.throws(()=>f.archive.retain(f.ref,f.record.text));
 assert.equal(fs.readFileSync(f.final,"utf8"),"\uFEFF"+f.record.text);
});
