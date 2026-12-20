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
