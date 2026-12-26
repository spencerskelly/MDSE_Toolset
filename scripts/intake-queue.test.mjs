import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import {createHash} from "node:crypto";
import {init,enqueue,prepareNext,submit,inbox,review} from "./experimental/intake-queue.mjs";
function fixture(t){
 const root=fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(),"mdse-intake-")));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const source=path.join(root,"source"),q=path.join(root,"queue");fs.mkdirSync(source);init(q);
 for(const f of ["a.txt","b.txt"])fs.writeFileSync(path.join(source,f),"synthetic same");
 fs.writeFileSync(path.join(source,"c.txt"),"synthetic different");
 return {root,source,q};
}
test("intake round trip keeps originals, groups identical bytes, assigns reviewer and retains separate decisions",t=>{
 const {root,source,q}=fixture(t),m=enqueue(q,source,"engineer1",["a.txt","b.txt","c.txt"]);
 assert.throws(()=>enqueue(q,source,"engineer1",["c.txt","b.txt","a.txt"]),/already queued/);
 assert.equal(prepareNext(q,"engineer2"),null);
 const p=prepareNext(q,"engineer1");assert.deepEqual(p.exactDuplicateGroups,[["F1","F2"]]);assert.equal(prepareNext(q,"engineer1"),null);
 const result=JSON.parse(fs.readFileSync(path.join(p.folder,"result-template.json")));
 result.proposals.push({id:"P1",target:"Synthetic part",field:"rating",value:0,evidence:[{fileId:"F1",locator:"line 1"}],rationale:"Example"});
 result.fileReviews.push({id:"D1",fileId:"F2",canonicalFileId:"F3",disposition:"duplicate-candidate",reason:"Example"});
 const f=path.join(root,"result.json"),save=()=>fs.writeFileSync(f,JSON.stringify(result));save();
 assert.throws(()=>submit(q,m.id,f),/identical-byte/);
 result.fileReviews[0].canonicalFileId="F1";save();submit(q,m.id,f);assert.equal(inbox(q,"engineer1")[0].state,"awaiting-review");
 assert.throws(()=>submit(q,m.id,f),/EEXIST/);
 const d=path.join(root,"decision.json"),resultPath=path.join(q,m.id,"result.json");
 const decision={batchId:m.id,resultSha256:createHash("sha256").update(fs.readFileSync(resultPath)).digest("hex"),decisions:[{id:"P1",action:"accept-proposal",comment:"synthetic"},{id:"D1",action:"hold",comment:"check access"}]};
 fs.writeFileSync(d,JSON.stringify(decision));assert.throws(()=>review(q,m.id,"engineer2",d),/Reviewer/);review(q,m.id,"engineer1",d);
 const saved=JSON.parse(fs.readFileSync(path.join(q,m.id,"decision.json")));assert.equal(saved.authorizesDeletion,false);assert.equal(saved.authorizesImport,false);assert.equal(inbox(q,"engineer1")[0].state,"review-recorded");
 assert.deepEqual(fs.readdirSync(source).sort(),["a.txt","b.txt","c.txt"]);assert.equal(fs.readFileSync(path.join(source,"a.txt"),"utf8"),"synthetic same");
});
test("changed source holds preparation; unsupported and traversal inputs refused",t=>{
 const {source,q}=fixture(t);assert.throws(()=>enqueue(q,source,"eng",["../x.txt"]),/Unsafe/);assert.throws(()=>enqueue(q,source,"eng",["x.exe"]),/Unsupported/);
 enqueue(q,source,"eng",["a.txt"]);fs.writeFileSync(path.join(source,"a.txt"),"changed");
 assert.throws(()=>prepareNext(q,"eng"),/Source changed/);assert.equal(inbox(q,"eng")[0].state,"preparation-held");
});
test("result evidence and binding checked, AI approval rejected",t=>{
 const {root,source,q}=fixture(t),m=enqueue(q,source,"eng",["a.txt"]),p=prepareNext(q,"eng");
 const result=JSON.parse(fs.readFileSync(path.join(p.folder,"result-template.json"))),f=path.join(root,"result.json"),save=()=>fs.writeFileSync(f,JSON.stringify(result));
 result.proposals.push({id:"P1",target:"Synthetic",field:"rating",value:1,evidence:[{fileId:"missing",locator:"line 1"}],rationale:"Example"});save();assert.throws(()=>submit(q,m.id,f),/evidence/);
 result.proposals[0].evidence[0].fileId="F1";result.proposals[0].approved=true;save();assert.throws(()=>submit(q,m.id,f),/Unexpected/);
 delete result.proposals[0].approved;result.manifestSha256="bad";save();assert.throws(()=>submit(q,m.id,f),/bind/);
});


function contextFixture(t){
 const f=fixture(t),vault=path.join(f.root,"vault");fs.mkdirSync(vault);fs.writeFileSync(path.join(vault,".vault.yaml"),"name: example\nvault_uid: 20260101000000000fixture------\n");
 for(const folder of ["Engineering","Other","99_System","Engineering/private"])fs.mkdirSync(path.join(vault,folder),{recursive:true});
 const uid="20260101000000000"+"reviewer-----",uid2="20260101000000001"+"reviewer-----",uid3="20260101000000002"+"reviewer-----",uid4="20260101000000003"+"reviewer-----";
 const note=(id,pn,rev,text)=>"---\ntype: Object\nuid: "+id+"\npartNumber: '"+pn+"'\nrevision: "+rev+"\nstatus: draft\n---\n"+text+"\n";
 const primary=path.join(vault,"Engineering","selected.md"),unrelated=path.join(vault,"Engineering","unrelated.md");
 fs.writeFileSync(primary,note(uid,"0001","A","prior value"));
 fs.writeFileSync(unrelated,note(uid2,"9999","A","unrelated"));
 fs.writeFileSync(path.join(vault,"Other","restricted.md"),note(uid3,"0001","B","out of scope"));
 fs.writeFileSync(path.join(vault,"Engineering","private","restricted.md"),note(uid4,"0001","C","private"));
 const config={schema:"mdse-intake-context-request/0.1",vaultRoot:vault,approvedRoots:["Engineering"],partNumbers:["0001","0002"],uids:[]};
 return {...f,vault,uid,uid2,primary,unrelated,note,config};
}
test("automatic scoped context reads live manual edits; exact matches are separate and unrelated edits do not invalidate",t=>{
 const {root,source,q,primary,unrelated,uid,uid2,note,config}=contextFixture(t);
 const m=enqueue(q,source,"eng",["a.txt"],config);
 fs.writeFileSync(primary,note(uid,"0001","A","manual edit before preparation"));
 const p=prepareNext(q,"eng"),cpath=path.join(p.folder,"vault-context.json"),raw=fs.readFileSync(cpath),c=JSON.parse(raw);
 assert.equal(p.requiresPrivateContextReview,true);assert.equal(c.notes.length,1);assert.equal(c.notes[0].uid,uid);assert.match(c.notes[0].content,/manual edit/);assert.deepEqual(c.unmatchedPartNumbers,["0002"]);
 assert.ok(!raw.toString().includes(root)&&!raw.toString().includes("out of scope")&&!raw.toString().includes("unrelated")&&!raw.toString().includes("private\n"));
 const result=JSON.parse(fs.readFileSync(path.join(p.folder,"result-template.json"))),f=path.join(root,"context-result.json"),save=()=>fs.writeFileSync(f,JSON.stringify(result));
 const noteRef={uid,noteSha256:c.notes[0].noteSha256},fact={target:uid,field:"description",value:"manual edit before preparation",evidence:[{fileId:"F1",locator:"line 1"}],rationale:"reported match"};
 result.alreadyPresent.push({id:"M1",...fact,noteRef});
 result.proposals.push({id:"P1",...fact,comparison:{state:"differs",noteRefs:[noteRef]}});save();assert.throws(()=>submit(q,m.id,f),/both a proposal/);
 result.proposals=[];result.alreadyPresent[0].noteRef={...noteRef,noteSha256:"bad"};save();assert.throws(()=>submit(q,m.id,f),/context note reference/);
 result.alreadyPresent[0].noteRef=noteRef;save();
 fs.writeFileSync(unrelated,note(uid2,"9999","A","unrelated edited later"));
 assert.equal(submit(q,m.id,f).state,"awaiting-review");
 const d=path.join(root,"context-decision.json");
 fs.writeFileSync(d,JSON.stringify({batchId:m.id,resultSha256:createHash("sha256").update(fs.readFileSync(path.join(q,m.id,"result.json"))).digest("hex"),decisions:[{id:"M1",action:"accept-proposal",comment:"reviewed reported match only"}]}));
 assert.equal(review(q,m.id,"eng",d).state,"review-recorded");
 assert.match(fs.readFileSync(primary,"utf8"),/manual edit before preparation/);
});
test("new matching notes or manual edits hold stale AI result; renewal preserves original evidence and captures fresh context",async t=>{
 const {renewContext}=await import("./experimental/intake-queue.mjs");
 const {root,source,q,vault,primary,uid,note,config}=contextFixture(t);
 const m=enqueue(q,source,"eng",["a.txt"],config),p=prepareNext(q,"eng");
 const result=JSON.parse(fs.readFileSync(path.join(p.folder,"result-template.json"))),f=path.join(root,"result.json");fs.writeFileSync(f,JSON.stringify(result));
 const originalContext=fs.readFileSync(path.join(p.folder,"vault-context.json"));
 fs.writeFileSync(primary,note(uid,"0001","A","new manual value"));
 fs.writeFileSync(path.join(vault,"Engineering","new.md"),note("20260101000000005"+"reviewer-----","0002","A","newly created"));
 assert.equal(submit(q,m.id,f).state,"context-held");assert.equal(inbox(q,"eng")[0].state,"context-held");
 assert.ok(fs.existsSync(path.join(q,m.id,"stale-result.json")));assert.ok(!fs.existsSync(path.join(q,m.id,"result.json")));
 const next=renewContext(q,m.id,"eng");assert.notEqual(next.id,m.id);assert.equal(next.renewsBatch,m.id);assert.throws(()=>renewContext(q,m.id,"eng"),/already renewed/);
 const np=prepareNext(q,"eng"),fresh=JSON.parse(fs.readFileSync(path.join(np.folder,"vault-context.json")));
 assert.equal(fresh.notes.length,2);assert.deepEqual(fresh.unmatchedPartNumbers,[]);assert.deepEqual(fs.readFileSync(path.join(p.folder,"vault-context.json")),originalContext);
 const nr=JSON.parse(fs.readFileSync(path.join(np.folder,"result-template.json")));fs.writeFileSync(f,JSON.stringify(nr));assert.equal(submit(q,next.id,f).state,"awaiting-review");
 const d=path.join(root,"decision.json");fs.writeFileSync(d,JSON.stringify({batchId:next.id,resultSha256:createHash("sha256").update(fs.readFileSync(path.join(q,next.id,"result.json"))).digest("hex"),decisions:[]}));
 fs.writeFileSync(primary,note(uid,"0001","A","edit after result"));
 assert.throws(()=>review(q,next.id,"eng",d),/context changed/);assert.ok(!fs.existsSync(path.join(q,next.id,"decision.json")));
});
test("explicit scope and context fingerprint required; ambiguous selected UID held",t=>{
 const {source,q,vault,primary,config}=contextFixture(t);
 assert.throws(()=>enqueue(q,source,"eng",["a.txt"],{...config,approvedRoots:["99_System"]}),/sensitive/);
 assert.throws(()=>enqueue(q,source,"eng",["a.txt"],{...config,partNumbers:[],uids:[]}),/selectors/);
 enqueue(q,source,"eng",["a.txt"],config);
 fs.copyFileSync(primary,path.join(vault,"Other","duplicate.md"));
 assert.throws(()=>prepareNext(q,"eng"),/not unique/);assert.equal(inbox(q,"eng")[0].state,"preparation-held");
});
test("external workbook review uses the same scoped export and returned digest, without source copies",async t=>{
 const {exportContext,checkExportedContext}=await import("./experimental/intake-queue.mjs");
 const {root,config,primary,uid,note,vault}=contextFixture(t),file=path.join(root,"export.json");
 // The output folder must not contain or be contained by the vault.
 assert.throws(()=>exportContext(config,file),/separate/);
 const target=path.join(root,"external-task");fs.mkdirSync(target);
 const output=path.join(target,"export.json"),r=exportContext(config,output);
 assert.equal(r.notes,1);assert.equal(checkExportedContext(config,output,r.contextSha256).state,"context-current");
 assert.throws(()=>checkExportedContext(config,output,"bad"),/digest/);
 fs.writeFileSync(primary,note(uid,"0001","A","later manual edit"));
 assert.equal(checkExportedContext(config,output,r.contextSha256).state,"context-held");
 assert.throws(()=>exportContext(config,path.join(vault,"export.json")),/separate/);
});
test("AI result submission and review reverify original sources, without granting authority",t=>{
 const {root,source,q}=fixture(t),m=enqueue(q,source,"eng",["a.txt"]),p=prepareNext(q,"eng");
 const f=path.join(root,"result.json"),result=JSON.parse(fs.readFileSync(path.join(p.folder,"result-template.json")));fs.writeFileSync(f,JSON.stringify(result));
 fs.writeFileSync(path.join(source,"a.txt"),"new source");
 assert.throws(()=>submit(q,m.id,f),/Original source changed/);
 assert.equal(inbox(q,"eng")[0].state,"awaiting-ai");
 fs.writeFileSync(path.join(source,"a.txt"),"synthetic same");
 assert.equal(submit(q,m.id,f).state,"awaiting-review");
 const d=path.join(root,"decision.json");
 fs.writeFileSync(d,JSON.stringify({batchId:m.id,resultSha256:createHash("sha256").update(fs.readFileSync(path.join(q,m.id,"result.json"))).digest("hex"),decisions:[]}));
 fs.writeFileSync(path.join(source,"a.txt"),"changed again");
 assert.throws(()=>review(q,m.id,"eng",d),/Original source changed/);
 assert.ok(!fs.existsSync(path.join(q,m.id,"decision.json")));
});
test("context export binds initialized vault identity, so identical selected notes in another vault cannot replay",async t=>{
 const {root,vault,config}=contextFixture(t);
 const {exportContext,checkExportedContext}=await import("./experimental/intake-queue.mjs");
 const target=path.join(root,"external-task");fs.mkdirSync(target);
 const output=path.join(target,"export.json"),r=exportContext(config,output);
 const marker=path.join(vault,".vault.yaml"),original=fs.readFileSync(marker,"utf8");
 fs.writeFileSync(marker,original.replace("20260101000000000fixture------","20260101000000001fixture------"));
 assert.equal(checkExportedContext(config,output,r.contextSha256).state,"context-held");
 fs.writeFileSync(marker,"name: no identity\n");
 assert.throws(()=>checkExportedContext(config,output,r.contextSha256),/Initialized vault UID/);
});
test("AI result cannot remove a source from a prepared manifest and recalculate digest",t=>{
 const {root,source,q}=fixture(t),m=enqueue(q,source,"eng",["a.txt","b.txt"]),p=prepareNext(q,"eng");
 const manifestPath=path.join(p.folder,"manifest.json"),manifest=JSON.parse(fs.readFileSync(manifestPath));manifest.files.pop();
 fs.writeFileSync(manifestPath,JSON.stringify(manifest));
 const digest=createHash("sha256").update(fs.readFileSync(manifestPath)).digest("hex");
 fs.writeFileSync(path.join(p.folder,"ready.json"),JSON.stringify({manifestSha256:digest}));
 const result=JSON.parse(fs.readFileSync(path.join(p.folder,"result-template.json")));result.manifestSha256=digest;
 const f=path.join(root,"result.json");fs.writeFileSync(f,JSON.stringify(result));
 assert.throws(()=>submit(q,m.id,f),/Manifest source set mismatch/);
});
