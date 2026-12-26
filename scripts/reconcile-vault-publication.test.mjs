import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {tmpdir} from "node:os";
import path from "node:path";
import {execFileSync} from "node:child_process";
import MDSE from "../tools/core/src/mdse_core.js";
import {planOfflinePublication,prepareOfflinePublication} from "./reconcile-vault-publication.mjs";
import {validateVaultPublication} from "./validate-vault-publication.mjs";
import {NUMBER_REGISTER_PATH,NUMBER_POLICY_PATH,renderNumberPolicy,renderNumberRegister,parseNumberRegister} from "../tools/workbench/src/numbering.ts";
const policy={schema:1,roots:["Concepts","Parts","_ops/Numbering","_ops/Flows"],extensions:[".md"]};
const id=n=>"OBJ-"+String(n).padStart(5,"0");
const uid=(n,author="aaaaaaaaaaaaa")=>"202612240000000"+String(n).padStart(2,"0")+author;
const note=(n,u,{pn="",revision="",body="",native=true}={})=>{
 const pkg=id(n).replace("-","_");
 return ["---","type: Object","subtype: part","id: "+id(n),"uid: "+u,"status: Draft","tags: []",...(pn?["partNumber: "+JSON.stringify(pn)]:[]),...(revision?["revision: "+JSON.stringify(revision)]:[]),...(native?["sourceRole: authoritative-model","primarySymbol: "+pkg+"::Example"]:[]),"---","# Synthetic element","",body,...(native?["",MDSE.renderSysmlSection("package "+pkg+" {\n    part def Example;\n}\n")]:[])].join("\n")+"\n";
};
function fixture(t,baseExtra){
 const root=fs.mkdtempSync(path.join(tmpdir(),"mdse-offline-test-"));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const git=(...args)=>execFileSync("git",["-C",root,...args],{encoding:"utf8",stdio:"pipe"}).trim();
 const write=(p,s)=>{const f=path.join(root,p);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,s);};
 const commit=()=>{git("add","-A");git("commit","-m","Synthetic");return git("rev-parse","HEAD");};
 git("init","-b","main");git("config","user.name","Synthetic");git("config","user.email","synthetic@example.test");git("config","core.autocrlf","false");
 write("Concepts/OBJ-00001.md",note(1,uid(1)));baseExtra?.(write);const fork=commit();
 git("checkout","-b","offline");return {root,git,write,commit,fork,target(){git("checkout","main");},plan:(target,head)=>planOfflinePublication(root,target,head,policy),prepare:(target,head,sha)=>prepareOfflinePublication(root,target,head,policy,sha)};
}
test("two clones, identical path and provisional ID: existing winner retained, source gets next unclaimed number and generated symbol",async t=>{
 const f=fixture(t);const a=uid(2),b=uid(2,"bbbbbbbbbbbbb");
 const incoming=note(2,a,{body:"Keep this text."});f.write("Concepts/OBJ-00002.md",incoming);const head=f.commit();
 f.target();const winner=note(2,b);f.write("Concepts/OBJ-00002.md",winner);const target=f.commit();
 const before=f.git("status","--porcelain"),index=fs.readFileSync(path.join(f.root,".git/index"));
 const {report}=await f.plan(target,head);
 assert.equal(report.status,"ready-for-review",JSON.stringify(report.issues));
 assert.deepEqual(report.remaps,[{uid:a,oldId:id(2),newId:id(3),oldPath:"Concepts/OBJ-00002.md",newPath:"Concepts/OBJ-00003.md",oldSymbol:"OBJ_00002::Example",newSymbol:"OBJ_00003::Example"}]);
 assert.equal((await f.plan(target,head)).report.planSha256,report.planSha256);
 const r=await f.prepare(target,head,report.planSha256);assert.equal(r.status,"prepared-for-review",JSON.stringify(r));assert.equal(r.check.status,"checks-pass");
 assert.equal(f.git("rev-parse","HEAD"),target);assert.equal(f.git("rev-parse","offline"),head);assert.equal(f.git("status","--porcelain"),before);assert.deepEqual(fs.readFileSync(path.join(f.root,".git/index")),index);
 assert.equal(f.git("show",r.commit+":Concepts/OBJ-00002.md"),winner.trim());
 const moved=f.git("show",r.commit+":Concepts/OBJ-00003.md");assert.equal(MDSE.parse(moved).meta.uid,a);assert.equal(MDSE.parse(moved).meta.id,id(3));assert(moved.includes("Keep this text."));assert(!moved.includes("Former ids"));assert(moved.includes("package OBJ_00003 {"));assert.equal(f.git("rev-parse",r.commit+"^"),target);assert.equal(r.authorizesMerge,false);
 const repeated=await f.plan(r.commit,head);assert.equal(repeated.report.status,"already-current",JSON.stringify(repeated.report.issues));assert.equal(repeated.report.skips.length,1);
});
test("distinct physical parts with a legacy storage-ID conflict keep exact PN, CL1, UID and PN filenames; pending incoming IDs reserved",async t=>{
 const f=fixture(t);
 f.write("Parts/000123-A.md",note(2,uid(2),{pn:"000123",revision:"A"}));f.write("Concepts/OBJ-00003.md",note(3,uid(3)));const head=f.commit();
 f.target();f.write("Parts/000999.md",note(2,uid(2,"bbbbbbbbbbbbb"),{pn:"000999"}));const target=f.commit();
 const {report}=await f.plan(target,head);assert.equal(report.status,"ready-for-review",JSON.stringify(report.issues));
 assert.equal(report.remaps[0].newId,id(4));assert.equal(report.remaps[0].newPath,"Parts/000123-A.md");
 const done=await f.prepare(target,head,report.planSha256);assert.equal(done.status,"prepared-for-review",JSON.stringify(done));
 const m=MDSE.parse(f.git("show",done.commit+":Parts/000123-A.md")).meta;
 assert.equal(m.partNumber,"000123");assert.equal(m.revision,"A");assert.equal(m.uid,uid(2));assert.equal(m.id,id(4));
});
test("same exact PN assigned to separate UIDs is a business conflict, never reassigned",async t=>{
 const f=fixture(t);f.write("Parts/A.md",note(2,uid(2),{pn:"000123"}));const head=f.commit();f.target();f.write("Parts/B.md",note(2,uid(2,"bbbbbbbbbbbbb"),{pn:"000123"}));const target=f.commit();
 const {report}=await f.plan(target,head);assert.equal(report.status,"held");assert(report.issues.some(x=>x.code==="DUPLICATE_PART_MASTER"));
 await assert.rejects(f.prepare(target,head,report.planSha256),/held or unapproved/);
});
test("former reservation and retired high-water skipped; two colliding provisional IDs deterministically advance",async t=>{
 const f=fixture(t);f.write("Concepts/OBJ-00002.md",note(2,uid(2)));f.write("Concepts/OBJ-00003.md",note(3,uid(3)));const head=f.commit();f.target();
 f.write("Concepts/OBJ-00001.md",note(1,uid(1),{body:"## Former ids\n\n- OBJ-00002",native:false}));
 f.write("Concepts/OBJ-00005.md",note(5,uid(5,"bbbbbbbbbbbbb"),{native:false}).replace("status: Draft","status: Retired"));const target=f.commit();
 const {report}=await f.plan(target,head);assert.equal(report.status,"ready-for-review",JSON.stringify(report.issues));assert.deepEqual(report.remaps.map(x=>x.newId),[id(6),id(7)]);
});
test("unresolved direct Markdown or native references to provisional ID hold without editing source",async t=>{
 const f=fixture(t);f.write("Concepts/OBJ-00002.md",note(2,uid(2)));f.write("Concepts/OBJ-00003.md",note(3,uid(3),{body:"[[OBJ-00002]] / OBJ_00002::Example"}));const head=f.commit();f.target();f.write("Concepts/OBJ-00002.md",note(2,uid(2,"bbbbbbbbbbbbb")));const target=f.commit();
 const {report}=await f.plan(target,head);assert.equal(report.status,"held");assert(report.issues.some(x=>x.code==="PROVISIONAL_ID_REFERENCE_REQUIRES_REVIEW"));assert.equal(f.git("rev-parse","HEAD"),target);
});
test("changed protected tip invalidates approved digest; concurrent path edits are held",async t=>{
 const f=fixture(t);f.write("Concepts/OBJ-00002.md",note(2,uid(2)));const head=f.commit();f.target();const {report}=await f.plan(f.fork,head);assert.equal(report.status,"ready-for-review");f.write("Concepts/OBJ-00002.md",note(2,uid(2,"bbbbbbbbbbbbb")));const target=f.commit();await assert.rejects(f.prepare(target,head,report.planSha256),/Stale/);
});
test("existing published UID and ID never automatically renumbered, concurrent content edits held",async t=>{
 const f=fixture(t);f.write("Concepts/OBJ-00001.md",note(1,uid(1),{body:"offline edit"}));const head=f.commit();f.target();f.write("Concepts/OBJ-00001.md",note(1,uid(1),{body:"target edit"}));const target=f.commit();
 const {report}=await f.plan(target,head);assert.equal(report.status,"held");assert.equal(report.remaps.length,0);assert(report.issues.some(x=>x.code==="CONCURRENT_PATH_EDIT"));
});
test("established identity change is held by source publication gate",async t=>{
 const f=fixture(t);f.write("Concepts/OBJ-00001.md",note(2,uid(1)));const head=f.commit();const {report}=await f.plan(f.fork,head);assert.equal(report.status,"held");assert(report.issues.some(x=>x.code==="ESTABLISHED_IDENTITY_CHANGED"));
});
test("unchanged independent publication gate still rejects raw conflicting combined tree",async t=>{
 const f=fixture(t);f.write("Concepts/Offline.md",note(2,uid(2)));const head=f.commit();f.target();f.write("Concepts/Main.md",note(2,uid(2,"bbbbbbbbbbbbb")));const target=f.commit();f.git("cherry-pick",head);const combined=f.git("rev-parse","HEAD");const r=await validateVaultPublication(f.root,target,combined,policy);assert.equal(r.status,"held");assert(r.problems.some(x=>x.code==="DUPLICATE_ID"));
});
test("offline PN mutation is held even if its original spelling is restored in the branch",async t=>{
 const f=fixture(t);f.write("Parts/000123.md",note(2,uid(2),{pn:"000123"}));f.commit();
 f.write("Parts/000123.md",note(2,uid(2),{pn:"000124"}));const bad=f.commit();
 f.write("Parts/000123.md",note(2,uid(2),{pn:"000123"}));const head=f.commit();
 const {report}=await f.plan(f.fork,head);assert.equal(report.status,"held");assert(report.issues.some(x=>x.code==="ASSIGNED_PART_NUMBER_CHANGED_IN_COMMIT"&&x.commit===bad));
});
test("a physical PN spelling like a provisional ID is preserved in its own field and filename",async t=>{
 const f=fixture(t);f.write("Parts/OBJ-00002.md",note(2,uid(2),{pn:"OBJ-00002"}));const head=f.commit();
 f.target();f.write("Concepts/OBJ-00002.md",note(2,uid(2,"bbbbbbbbbbbbb")));const target=f.commit();const {report}=await f.plan(target,head);
 assert.equal(report.status,"ready-for-review",JSON.stringify(report.issues));assert.equal(report.remaps[0].newPath,"Parts/OBJ-00002.md");
 const result=await f.prepare(target,head,report.planSha256);assert.equal(result.status,"prepared-for-review",JSON.stringify(result));const m=MDSE.parse(f.git("show",result.commit+":Parts/OBJ-00002.md")).meta;assert.equal(m.partNumber,"OBJ-00002");assert.equal(m.id,id(3));
});
test("a previously reconciled UID is not duplicated, and newly added references to its old ID hold",async t=>{
 const f=fixture(t);f.write("Concepts/OBJ-00002.md",note(2,uid(2)));const head=f.commit();f.target();f.write("Concepts/OBJ-00002.md",note(2,uid(2,"bbbbbbbbbbbbb")));const target=f.commit();
 const {report}=await f.plan(target,head);const result=await f.prepare(target,head,report.planSha256);assert.equal(result.status,"prepared-for-review");
 f.git("checkout","offline");f.write("Concepts/OBJ-00003.md",note(3,uid(3),{body:"[[OBJ-00002]]"}));const next=f.commit();
 const repeated=await f.plan(result.commit,next);assert.equal(repeated.report.status,"held");assert(repeated.report.issues.some(x=>x.code==="PROVISIONAL_ID_REFERENCE_REQUIRES_REVIEW"&&x.other===id(2)));
});

const allocation=(number,path,by)=>({kind:"part",number,path,at:"2026-12-24T00:00:00.000Z",by,status:"issued"});
test("concurrent append-only PN registers merge distinct fixed PNs without changing their values or established rows",async t=>{
 const prior=allocation("50000","Parts/50000.md","aaaaaaaaaaaaa");
 const f=fixture(t,write=>{write(NUMBER_POLICY_PATH,renderNumberPolicy({partStart:"50000",partEnd:"59999",status:"approved"}));write("Parts/50000.md",note(10,uid(10),{pn:"50000"}));write(NUMBER_REGISTER_PATH,renderNumberRegister([prior]));});
 const offline=allocation("50002","Parts/50002.md","aaaaaaaaaaaaa");
 f.write("Parts/50002.md",note(11,uid(11),{pn:"50002"}));f.write(NUMBER_REGISTER_PATH,renderNumberRegister([prior,offline]));const head=f.commit();
 f.target();const targetRow=allocation("50001","Parts/50001.md","bbbbbbbbbbbbb");
 f.write("Parts/50001.md",note(11,uid(11,"bbbbbbbbbbbbb"),{pn:"50001"}));f.write(NUMBER_REGISTER_PATH,renderNumberRegister([prior,targetRow]));const target=f.commit();
 const {report}=await f.plan(target,head);assert.equal(report.status,"ready-for-review",JSON.stringify(report.issues));
 const result=await f.prepare(target,head,report.planSha256);assert.equal(result.status,"prepared-for-review",JSON.stringify(result));
 assert.deepEqual(parseNumberRegister(f.git("show",result.commit+":"+NUMBER_REGISTER_PATH)),[prior,targetRow,offline]);
 assert.equal(MDSE.parse(f.git("show",result.commit+":Parts/50002.md")).meta.partNumber,"50002");
});
test("controlled PN below published high-water is held, not changed or bypassed",async t=>{
 const f=fixture(t,write=>{write(NUMBER_POLICY_PATH,renderNumberPolicy({partStart:"50000",partEnd:"59999",status:"approved"}));write(NUMBER_REGISTER_PATH,renderNumberRegister([]));});
 const offline=allocation("50000","Parts/50000.md","aaaaaaaaaaaaa");f.write("Parts/50000.md",note(2,uid(2),{pn:"50000"}));f.write(NUMBER_REGISTER_PATH,renderNumberRegister([offline]));const head=f.commit();
 f.target();const published=allocation("50001","Parts/50001.md","bbbbbbbbbbbbb");f.write("Parts/50001.md",note(2,uid(2,"bbbbbbbbbbbbb"),{pn:"50001"}));f.write(NUMBER_REGISTER_PATH,renderNumberRegister([published]));const target=f.commit();
 const {report}=await f.plan(target,head);assert.equal(report.status,"held");assert(report.issues.some(x=>x.code==="PART_NUMBER_NOT_MONOTONIC"));assert.equal(MDSE.parse(f.git("show",head+":Parts/50000.md")).meta.partNumber,"50000");
});


test("NEW historical draft path tied to exact remapped UID is provenance, never an engineering connection",async t=>{
 const f=fixture(t),old="Concepts/OBJ-00002.md",flow="_ops/Flows/NEW-2612-0001.md";
 const state={schema:1,flow:"NEW",flowId:"NEW-2612-0001",vals:{"new.draftPath":old,"new.draftUid":uid(2)}};
 const record="# Synthetic NEW\n\n```mdse-flow\n"+JSON.stringify(state,null,1)+"\n```\n";
 f.write(old,note(2,uid(2)));f.write(flow,record);const head=f.commit();
 f.target();f.write(old,note(2,uid(2,"bbbbbbbbbbbbb")));const target=f.commit();
 const {report}=await f.plan(target,head);assert.equal(report.status,"ready-for-review",JSON.stringify(report.issues));
 const result=await f.prepare(target,head,report.planSha256);assert.equal(result.status,"prepared-for-review");assert.equal(f.git("show",result.commit+":"+flow),record.trim());
 f.git("checkout","offline");f.write(flow,record+"\nActual reference [[OBJ-00002]]\n");const extra=f.commit();
 const held=await f.plan(target,extra);assert.equal(held.report.status,"held");assert(held.report.issues.some(x=>x.code==="PROVISIONAL_ID_REFERENCE_REQUIRES_REVIEW"));
});
