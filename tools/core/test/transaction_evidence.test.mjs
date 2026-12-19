import test from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import {tmpdir} from "node:os";
import {transactionEvidenceStore,assertApplicationWriteReady} from "../src/transaction_evidence.ts";
const id="TX-123-0123456789abcdef",base="_ops/Transactions/"+id,encode=x=>new TextEncoder().encode(JSON.stringify(x));
const fixture=t=>{const root=fs.mkdtempSync(path.join(tmpdir(),"mdse-evidence-"));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));return {root,store:transactionEvidenceStore(fs,path,root)};};
test("durable exclusive journal detects incomplete and conflicting records",t=>{
 const {store}=fixture(t);
 store.assertClear();store.create(base+"/prepared.json",encode({meta:{id},operations:[{path:"Parts/A.md",before:"a",after:"b"}]}));
 assert.throws(()=>store.assertClear(),/Unresolved/);
 assert.throws(()=>store.create(base+"/prepared.json",encode({})),/EEXIST/);
 store.create(base+"/receipt.json",encode({id,state:"completed",attempted:["Parts/A.md"],verified:["Parts/A.md"],conflicts:[]}));
 store.assertClear();assert.equal(store.inspect()[0].state,"completed");
});
test("receipt mismatch fails closed",t=>{
 const {store}=fixture(t);store.create(base+"/prepared.json",encode({meta:{id},operations:[{path:"Parts/A.md"}]}));
 store.create(base+"/receipt.json",encode({id,state:"completed",attempted:[],verified:[],conflicts:[]}));
 assert.throws(()=>store.assertClear(),/Unresolved/);
});
test("reject symlinked transaction folder",t=>{
 const {store,root}=fixture(t);fs.mkdirSync(path.join(root,"_ops"));fs.symlinkSync(root,path.join(root,"_ops","Transactions"),"dir");
 assert.throws(()=>store.assertClear(),/Unsafe/);
});

test("interrupted intent inspection distinguishes current targets and never alters evidence",async t=>{
 const {store,root}=fixture(t);
 fs.mkdirSync(path.join(root,"Parts"));
 fs.writeFileSync(path.join(root,"Parts/A.md"),"before");
 fs.writeFileSync(path.join(root,"Parts/B.md"),"after");
 fs.writeFileSync(path.join(root,"Parts/C.md"),"external");
 const operations=["A","B","C","D"].map(n=>({path:"Parts/"+n+".md",before:"before",after:"after"}));
 store.create(base+"/prepared.json",encode({meta:{id,actor:"fixture"},operations}));
 const original=fs.readFileSync(path.join(root,base,"prepared.json"));
 const review=await store.review(id);
 assert.deepEqual(review.targets.map(r=>r.state),["before","after","other","other"]);
 assert.equal(review.historical.state,"review");
 assert.deepEqual(fs.readFileSync(path.join(root,base,"prepared.json")),original);
 assert.equal(fs.existsSync(path.join(root,base,"receipt.json")),false);
 assert.throws(()=>store.assertClear(),/Unresolved/);
});
test("recovery inspection holds symlinked target or traversal",async t=>{
 const {store,root}=fixture(t);fs.mkdirSync(path.join(root,"Parts"));
 fs.symlinkSync(path.join(root,base),path.join(root,"Parts/A.md"));
 store.create(base+"/prepared.json",encode({meta:{id},operations:[{path:"Parts/A.md",before:null,after:"new"},{path:"../outside.md",before:null,after:"new"}]}));
 assert.deepEqual((await store.review(id)).targets.map(r=>r.state),["held","held"]);
});
test("binary intent is inspected by actual byte hash, not file name",async t=>{
 const {store,root}=fixture(t),bytes=new Uint8Array([1,2,3]),hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),b=>b.toString(16).padStart(2,"0")).join("");
 fs.mkdirSync(path.join(root,"Parts"));fs.writeFileSync(path.join(root,"Parts/A.db"),bytes);
 store.create(base+"/prepared.json",encode({meta:{id},path:"Parts/A.db",beforeHash:null,afterHash:hash}));
 assert.equal((await store.review(id)).targets[0].state,"after");
 fs.writeFileSync(path.join(root,"Parts/A.db"),new Uint8Array([4]));assert.equal((await store.review(id)).targets[0].state,"other");
});

test("recovery observation is explicit, exclusive, and never clears a blocked transaction",async t=>{
 const {store,root}=fixture(t);fs.mkdirSync(path.join(root,"Parts"));const target=path.join(root,"Parts/A.md");fs.writeFileSync(target,"after");
 store.create(base+"/prepared.json",encode({meta:{id,actor:"fixture"},operations:[{path:"Parts/A.md",before:"before",after:"after"}]}));
 const expected=await store.review(id);
 fs.writeFileSync(target,"unexpected");
 await assert.rejects(store.recordReview(id,expected,"fixture","Reviewed targets"),/changed/);
 fs.writeFileSync(target,"after");
 await assert.rejects(store.recordReview(id,expected,"fixture",""),/reason/);
 const rec=await store.recordReview(id,expected,"fixture","Observed intended content");
 assert.equal(rec.disposition,"observed-after");assert.equal(rec.blocking,true);
 assert.equal((await store.review(id)).disposition.disposition,"observed-after");
 assert.throws(()=>store.assertClear(),/Unresolved/);
 assert.equal(fs.existsSync(path.join(root,base,"receipt.json")),false);
 await assert.rejects(store.recordReview(id,expected,"fixture","Second review"),/not-yet-reviewed/);
});

test("unsupported directory flush blocks before creating any journal entry",t=>{
 const {root}=fixture(t);
 const incapable={...fs,fsyncSync:()=>{const e=Error("unsupported");e.code="EPERM";throw e;}};
 const store=transactionEvidenceStore(incapable,path,root);
 assert.throws(()=>store.assertWritable(),/directory durability unavailable/);
 assert.throws(()=>store.create(base+"/prepared.json",encode({meta:{id},operations:[]})),/directory durability unavailable/);
 assert.deepEqual(fs.readdirSync(root),[]);
 assert.deepEqual(store.inspect(),[]);
});

test("both desktop applications encounter the same held intent without requiring directory flush for inspection",t=>{
 const {root,store}=fixture(t);
 // Provision a retained fixture directly, including on hosts where the
 // production directory durability probe deliberately refuses writes.
 const dir=path.join(root,base);fs.mkdirSync(dir,{recursive:true});
 fs.writeFileSync(path.join(dir,"prepared.json"),encode({meta:{id},operations:[{path:"Parts/A.md",before:"old",after:"new"}]}));
 for(const managed of [false,true])assert.throws(()=>assertApplicationWriteReady(fs,path,root,managed),/Unresolved/);
 assert.equal(store.inspect()[0].state,"review");
 assert.equal(fs.existsSync(path.join(dir,"receipt.json")),false);
});
test("shared gate fails closed for malformed evidence and unsupported durability",t=>{
 const {root}=fixture(t),dir=path.join(root,base);fs.mkdirSync(dir,{recursive:true});
 fs.writeFileSync(path.join(dir,"prepared.json"),"{invalid");
 assert.throws(()=>assertApplicationWriteReady(fs,path,root,false),/Unresolved/);
 fs.rmSync(path.join(root,"_ops"),{recursive:true});
 const incapable={...fs,fsyncSync:()=>{const e=Error("unsupported");e.code="EPERM";throw e;}};
 assert.throws(()=>assertApplicationWriteReady(incapable,path,root,true),/directory durability unavailable/);
 assert.deepEqual(fs.readdirSync(root),[]);
});
test("shared gate permits a consistent prior receipt without claiming legacy durability",t=>{
 const {root}=fixture(t),dir=path.join(root,base);fs.mkdirSync(dir,{recursive:true});
 fs.writeFileSync(path.join(dir,"prepared.json"),encode({meta:{id},operations:[{path:"Parts/A.md",before:"old",after:"new"}]}));
 fs.writeFileSync(path.join(dir,"receipt.json"),encode({id,state:"completed",attempted:["Parts/A.md"],verified:["Parts/A.md"],conflicts:[]}));
 assert.equal(assertApplicationWriteReady(fs,path,root,false).inspect()[0].state,"completed");
});

test("retained binary journal verifies full archive and reviews non-text evidence",async t=>{
 const {root,store}=fixture(t),dir=path.join(root,base);fs.mkdirSync(dir,{recursive:true});fs.mkdirSync(path.join(root,"Reports"));
 const bytes=new Uint8Array([1,2,3]),afterHash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),b=>b.toString(16).padStart(2,"0")).join("");
 fs.writeFileSync(path.join(dir,"after.bin"),bytes);
 fs.writeFileSync(path.join(dir,"prepared.json"),encode({meta:{id},kind:"binary-create-v1",path:"Reports/evidence.png",beforeHash:null,afterHash,afterSize:3,afterArchive:base+"/after.bin"}));
 assert.equal((await store.review(id)).targets[0].state,"before");
 fs.writeFileSync(path.join(root,"Reports/evidence.png"),bytes);assert.equal((await store.review(id)).targets[0].state,"after");
 fs.writeFileSync(path.join(dir,"receipt.json"),encode({id,state:"completed",attempted:["Reports/evidence.png"],verified:["Reports/evidence.png"],conflicts:[]}));store.assertClear();
 fs.writeFileSync(path.join(dir,"after.bin"),new Uint8Array([9,9,9]));
 assert.throws(()=>store.assertClear(),/Unresolved/);assert.equal((await store.review(id)).targets[0].state,"held");
});

test("shared shard evidence verifies both images, owner scope and actual target",async t=>{
 const {root,store}=fixture(t),dir=path.join(root,base),rel="_ops/Databases/review-observation/owner-a.db";
 fs.mkdirSync(dir,{recursive:true});fs.mkdirSync(path.dirname(path.join(root,rel)),{recursive:true});
 const before=new Uint8Array([1,2,3]),after=new Uint8Array([4,5,6]);
 const hash=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),b=>b.toString(16).padStart(2,"0")).join("");
 const p={meta:{id,actor:"owner-a"},kind:"user-db-append-v1",path:rel,owner:"owner-a",dataType:"review-observation",beforeHash:await hash(before),beforeArchive:base+"/before.db",beforeSize:3,afterHash:await hash(after),afterArchive:base+"/after.bin",afterSize:3};
 const prepared=path.join(dir,"prepared.json");
 fs.writeFileSync(prepared,encode(p));fs.writeFileSync(path.join(dir,"before.db"),before);fs.writeFileSync(path.join(dir,"after.bin"),after);fs.writeFileSync(path.join(root,rel),before);
 assert.equal((await store.review(id)).targets[0].state,"before");
 fs.writeFileSync(path.join(root,rel),after);assert.equal((await store.review(id)).targets[0].state,"after");
 fs.writeFileSync(path.join(dir,"receipt.json"),encode({id,state:"completed",attempted:[rel],verified:[rel],conflicts:[]}));store.assertClear();
 fs.writeFileSync(path.join(dir,"before.db"),after);assert.throws(()=>store.assertClear(),/Unresolved/);
 fs.writeFileSync(path.join(dir,"before.db"),before);store.assertClear();
 fs.writeFileSync(path.join(dir,"after.bin"),before);assert.throws(()=>store.assertClear(),/Unresolved/);
 fs.writeFileSync(path.join(dir,"after.bin"),after);fs.writeFileSync(prepared,encode({...p,owner:"owner-b"}));assert.throws(()=>store.assertClear(),/Unresolved/);
});


const terminalMeta={id,actor:"fixture",context:"Synthetic note change",capability:"fixture only",at:"2026-12-07T00:00:00Z"};
const terminalAuthority=async()=>{};
function terminalFixture(t,contents=["after"],operations=[{path:"Parts/A.md",before:"before",after:"after"}]){
 const f=fixture(t),dir=path.join(f.root,base);
 fs.mkdirSync(dir,{recursive:true});fs.mkdirSync(path.join(f.root,"Parts"),{recursive:true});
 const intent={meta:terminalMeta,operations};
 fs.writeFileSync(path.join(dir,"prepared.json"),encode(intent));
 for(let i=0;i<contents.length;i++)if(contents[i]!==null)fs.writeFileSync(path.join(f.root,operations[i].path),contents[i]);
 return {...f,dir,intent};
}
test("missing receipt with exact intended content records separate terminal evidence, no source mutation",async t=>{
 const f=terminalFixture(t),p=await f.store.previewTerminal(id);
 assert.equal(p.disposition,"accept-after");assert.equal(p.targets.length,1);assert.throws(()=>f.store.assertClear(),/Unresolved/);
 const old=fs.readFileSync(path.join(f.dir,"prepared.json")),source=fs.readFileSync(path.join(f.root,"Parts/A.md"));
 const r=await f.store.recordTerminal(id,p,"reviewer-a","Reviewed complete intended state",terminalAuthority);
 assert.equal(r.sourceWrites,false);assert.equal(f.store.inspect()[0].state,"completed");f.store.assertClear();
 assert.deepEqual(fs.readFileSync(path.join(f.dir,"prepared.json")),old);assert.deepEqual(fs.readFileSync(path.join(f.root,"Parts/A.md")),source);
 assert(!fs.existsSync(path.join(f.dir,"receipt.json")));
 await assert.rejects(f.store.recordTerminal(id,p,"reviewer-a","Repeat",terminalAuthority),/missing-receipt/);
 // Historical disposition does not claim later live content still equals it.
 fs.writeFileSync(path.join(f.root,"Parts/A.md"),"later edit");f.store.assertClear();
});
test("complete before state accepts cancellation without replay; previous observation retained",async t=>{
 const f=terminalFixture(t,["before"]),review=await f.store.review(id);
 await f.store.recordReview(id,review,"reviewer-a","Observed original content");
 const original=fs.readFileSync(path.join(f.dir,"review.json")),p=await f.store.previewTerminal(id);
 assert.equal(p.disposition,"accept-before");assert.match(p.reviewHash,/^[a-f0-9]{64}$/);
 await f.store.recordTerminal(id,p,"reviewer-a","Accept unchanged source",terminalAuthority);
 assert.equal(f.store.inspect()[0].state,"recovered");assert.deepEqual(fs.readFileSync(path.join(f.dir,"review.json")),original);
 assert.equal(fs.readFileSync(path.join(f.root,"Parts/A.md"),"utf8"),"before");f.store.assertClear();
 fs.writeFileSync(path.join(f.dir,"review.json"),"{}");assert.throws(()=>f.store.assertClear(),/Unresolved/);
});
test("mixed, unexpected, empty, legacy hash-only and conflicting receipt remain held",async t=>{
 const ops=["A","B"].map(n=>({path:"Parts/"+n+".md",before:"before",after:"after"}));
 const f=terminalFixture(t,["before","after"],ops);
 await assert.rejects(f.store.previewTerminal(id),/Mixed/);
 fs.writeFileSync(path.join(f.root,"Parts/A.md"),"external");await assert.rejects(f.store.previewTerminal(id),/Mixed/);
 fs.writeFileSync(path.join(f.dir,"prepared.json"),encode({meta:terminalMeta,operations:[]}));await assert.rejects(f.store.previewTerminal(id),/Mixed/);
 const sha=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode("after"))),b=>b.toString(16).padStart(2,"0")).join("");
 fs.writeFileSync(path.join(f.dir,"prepared.json"),encode({meta:terminalMeta,path:"Parts/B.md",beforeHash:null,afterHash:sha}));
 await assert.rejects(f.store.previewTerminal(id),/Unsupported/);
 fs.writeFileSync(path.join(f.dir,"prepared.json"),encode(f.intent));
 fs.writeFileSync(path.join(f.root,"Parts/A.md"),"after");
 fs.writeFileSync(path.join(f.dir,"receipt.json"),encode({id,state:"conflict",attempted:[],verified:[],conflicts:["external"]}));
 await assert.rejects(f.store.previewTerminal(id),/missing-receipt/);assert.throws(()=>f.store.assertClear(),/Unresolved/);
 assert(!fs.existsSync(path.join(f.dir,"resolution.json")));
});
test("authority refusal or target edit after review blocks terminal record",async t=>{
 const f=terminalFixture(t),p=await f.store.previewTerminal(id);
 await assert.rejects(f.store.recordTerminal(id,p,"reviewer-a","Review",async()=>{throw Error("Not authorized");}),/Not authorized/);
 let checks=0;
 await assert.rejects(f.store.recordTerminal(id,p,"reviewer-a","Review",async()=>{if(++checks===2)fs.writeFileSync(path.join(f.root,"Parts/A.md"),"before");}),/changed/);
 assert(!fs.existsSync(path.join(f.dir,"resolution.json")));assert.throws(()=>f.store.assertClear(),/Unresolved/);
});
test("terminal witnesses bind prepared bytes; corrupt record or late receipt holds",async t=>{
 const f=terminalFixture(t),p=await f.store.previewTerminal(id);
 await f.store.recordTerminal(id,p,"reviewer-a","Review",terminalAuthority);
 const dest=path.join(f.dir,"resolution.json"),r=JSON.parse(fs.readFileSync(dest,"utf8"));
 fs.writeFileSync(dest,encode({...r,targets:[{path:"Parts/A.md",sha256:"0".repeat(64)}]}));assert.throws(()=>f.store.assertClear(),/Unresolved/);
 fs.writeFileSync(dest,encode(r));f.store.assertClear();
 fs.writeFileSync(path.join(f.dir,"prepared.json"),encode({...f.intent,meta:{...terminalMeta,context:"modified"}}));assert.throws(()=>f.store.assertClear(),/Unresolved/);
 fs.writeFileSync(path.join(f.dir,"prepared.json"),encode(f.intent));f.store.assertClear();
 fs.writeFileSync(path.join(f.dir,"receipt.json"),encode({id,state:"completed",attempted:["Parts/A.md"],verified:["Parts/A.md"],conflicts:[]}));assert.throws(()=>f.store.assertClear(),/Unresolved/);
});
test("overlapping unresolved transaction prevents terminal disposition",async t=>{
 const f=terminalFixture(t),p=await f.store.previewTerminal(id),other="TX-124-1111111111111111",dir=path.join(f.root,"_ops/Transactions",other);
 fs.mkdirSync(dir);fs.writeFileSync(path.join(dir,"prepared.json"),encode({meta:{...terminalMeta,id:other},operations:[{path:"Parts/A.md",before:"after",after:"new"}]}));
 await assert.rejects(f.store.recordTerminal(id,p,"reviewer-a","Review",terminalAuthority),/Overlapping/);
 assert(!fs.existsSync(path.join(f.dir,"resolution.json")));
});
test("binary and shared shard retained images support exact-state preview; corrupt archive blocks terminal",async t=>{
 const f=terminalFixture(t),bytes=new Uint8Array([1,2,3]),sha=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),b=>b.toString(16).padStart(2,"0")).join("");
 fs.writeFileSync(path.join(f.dir,"after.bin"),bytes);
 const prepared=path.join(f.dir,"prepared.json");
 fs.writeFileSync(prepared,encode({meta:terminalMeta,kind:"binary-create-v1",path:"Parts/evidence.png",beforeHash:null,afterHash:sha,afterSize:3,afterArchive:base+"/after.bin"}));
 assert.equal((await f.store.previewTerminal(id)).disposition,"accept-before");
 fs.writeFileSync(path.join(f.root,"Parts/evidence.png"),bytes);
 const p=await f.store.previewTerminal(id);assert.equal(p.disposition,"accept-after");
 fs.writeFileSync(path.join(f.dir,"after.bin"),new Uint8Array([9]));await assert.rejects(f.store.recordTerminal(id,p,"reviewer-a","Review",terminalAuthority),/Mixed/);
 fs.writeFileSync(path.join(f.dir,"after.bin"),bytes);
 const prior=new Uint8Array([4,5]),beforeHash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",prior)),b=>b.toString(16).padStart(2,"0")).join("");
 fs.writeFileSync(path.join(f.dir,"before.db"),prior);
 const shard="_ops/Databases/review-observation/fixture.db";
 fs.mkdirSync(path.dirname(path.join(f.root,shard)),{recursive:true});fs.writeFileSync(path.join(f.root,shard),prior);
 fs.writeFileSync(prepared,encode({meta:terminalMeta,kind:"user-db-append-v1",path:shard,owner:"fixture",dataType:"review-observation",beforeHash,beforeArchive:base+"/before.db",beforeSize:2,afterHash:sha,afterSize:3,afterArchive:base+"/after.bin"}));
 const q=await f.store.previewTerminal(id);assert.equal(q.disposition,"accept-before");assert.equal(q.targets[0].sha256,beforeHash);
});
test("unsupported directory durability prevents terminal record even with exact state",async t=>{
 const f=terminalFixture(t),incapable={...fs,fsyncSync:()=>{const e=Error("unsupported");e.code="EPERM";throw e;}};
 const store=transactionEvidenceStore(incapable,path,f.root),p=await store.previewTerminal(id);
 await assert.rejects(store.recordTerminal(id,p,"reviewer-a","Review",terminalAuthority),/directory durability unavailable/);
 assert(!fs.existsSync(path.join(f.dir,"resolution.json")));assert.throws(()=>store.assertClear(),/Unresolved/);
});


test("read-only eligibility distinguishes exact, mixed and historical terminal state without writing a journal",async t=>{
 const f=terminalFixture(t);
 const original=fs.readFileSync(path.join(f.dir,"prepared.json"));
 const p=await f.store.reviewWithEligibility(id);
 assert.equal(p.eligibility.state,"eligible");assert.equal(p.eligibility.disposition,"accept-after");assert.equal(p.eligibility.authorizesWrite,false);
 assert.deepEqual(fs.readdirSync(f.dir),["prepared.json"]);
 fs.writeFileSync(path.join(f.root,"Parts/A.md"),"external");
 const q=await f.store.reviewWithEligibility(id);
 assert.equal(q.eligibility.state,"held");assert.match(q.eligibility.detail,/Mixed/);
 fs.writeFileSync(path.join(f.dir,"receipt.json"),encode({id,state:"completed",attempted:["Parts/A.md"],verified:["Parts/A.md"],conflicts:[]}));
 const r=await f.store.reviewWithEligibility(id);
 assert.equal(r.eligibility.state,"terminal");assert.equal(r.eligibility.authorizesWrite,false);
 assert.deepEqual(fs.readFileSync(path.join(f.dir,"prepared.json")),original);
 assert(!fs.existsSync(path.join(f.dir,"resolution.json")));
});
test("overlapping or unidentified held intent prevents eligibility before any authority request",async t=>{
 const f=terminalFixture(t),other="TX-124-1111111111111111",dir=path.join(f.root,"_ops/Transactions",other);
 fs.mkdirSync(dir);
 fs.writeFileSync(path.join(dir,"prepared.json"),encode({meta:{...terminalMeta,id:other},operations:[{path:"Parts/A.md",before:"after",after:"new"}]}));
 let p=await f.store.reviewWithEligibility(id);assert.equal(p.eligibility.state,"held");assert.match(p.eligibility.detail,/Overlapping/);
 fs.writeFileSync(path.join(dir,"prepared.json"),encode({meta:{...terminalMeta,id:other},operations:[{path:"Parts/B.md",before:"x",after:"y"}]}));
 p=await f.store.reviewWithEligibility(id);assert.equal(p.eligibility.state,"eligible");assert.throws(()=>f.store.assertClear(),/Unresolved/);
 fs.unlinkSync(path.join(dir,"prepared.json"));
 p=await f.store.reviewWithEligibility(id);assert.equal(p.eligibility.state,"held");assert.match(p.eligibility.detail,/unidentified/);
 assert(!fs.existsSync(path.join(f.dir,"resolution.json")));
});
test("eligibility is available without native directory flush but does not authorize recovery",async t=>{
 const f=terminalFixture(t),incapable={...fs,fsyncSync:()=>{throw Error("must not flush during inspection");}};
 const store=transactionEvidenceStore(incapable,path,f.root),r=await store.reviewWithEligibility(id);
 assert.equal(r.eligibility.state,"eligible");assert.equal(r.eligibility.authorizesWrite,false);
 assert.deepEqual(fs.readdirSync(f.dir),["prepared.json"]);
});


test("parent child witness requires validated terminal evidence and fresh exact after state",async t=>{
 const f=terminalFixture(t),p=await f.store.previewTerminal(id);
 await assert.rejects(f.store.inspectCompletedChild(id),/terminal evidence/);
 await f.store.recordTerminal(id,p,"reviewer-a","Review",terminalAuthority);
 const c=await f.store.inspectCompletedChild(id);
 assert.equal(c.terminalKind,"reviewed-resolution");assert.equal(c.targets[0].path,"Parts/A.md");
 assert.equal(c.authorizesWrite,false);assert.match(c.terminalHash,/^[a-f0-9]{64}$/);
 fs.writeFileSync(path.join(f.root,"Parts/A.md"),"later edit");
 await assert.rejects(f.store.inspectCompletedChild(id),/current targets/);
});


test("historical child witness survives later legitimate source edits but not changed retained evidence",async t=>{
 const f=terminalFixture(t),p=await f.store.previewTerminal(id);
 await f.store.recordTerminal(id,p,"reviewer-a","Review",terminalAuthority);
 const w=f.store.inspectHistoricalCompletedChild(id);
 assert.deepEqual(w,await f.store.inspectCompletedChild(id));
 fs.writeFileSync(path.join(f.root,"Parts/A.md"),"later");
 assert.deepEqual(f.store.inspectHistoricalCompletedChild(id),w);
 await assert.rejects(f.store.inspectCompletedChild(id),/current targets/);
 fs.writeFileSync(path.join(f.dir,"resolution.json"),"{}");
 assert.throws(()=>f.store.inspectHistoricalCompletedChild(id),/terminal evidence/);
});


// These tests exercise the contract and call ordering only. They do not claim
// native directory persistence; the real provider tests run on Windows separately.
test("explicit directory port refuses foreign root and never falls back on refusal",t=>{
 const {root}=fixture(t),canonical=fs.realpathSync(root);
 const incapable={...fs,openSync:()=>assert.fail("fallback filesystem open")};
 const provider={canonicalRoot:canonical,registerCreatedDirectory:()=>assert.fail("unexpected creation"),
  flushDirectory:()=>{throw Object.assign(Error("synthetic refusal"),{code:"MDSE_PROVIDER_UNAVAILABLE"});}};
 assert.throws(()=>transactionEvidenceStore(incapable,path,root,{...provider,canonicalRoot:canonical+"-other"}),/provider root mismatch/);
 const store=transactionEvidenceStore(incapable,path,root,provider);
 assert.deepEqual(store.inspect(),[]);
 assert.throws(()=>assertApplicationWriteReady(incapable,path,root,true,provider),/MDSE_PROVIDER_UNAVAILABLE/);
 assert.throws(()=>store.create(base+"/prepared.json",encode({meta:{id}})),/MDSE_PROVIDER_UNAVAILABLE/);
 assert.deepEqual(fs.readdirSync(root),[]);
});
test("explicit directory port preserves flush and exclusive evidence ordering; failed final flush retains hold",t=>{
 const {root}=fixture(t),canonical=fs.realpathSync(root),events=[],registered=new Set(["."]);
 const relative=p=>path.relative(canonical,p).split(path.sep).join("/")||".";
 const provider={canonicalRoot:canonical,registerCreatedDirectory(p){
  const rel=relative(p);assert(fs.statSync(p).isDirectory());assert(registered.has(relative(path.dirname(p))));
  assert(!registered.has(rel));registered.add(rel);events.push("register:"+rel);
 },flushDirectory(p){
  const rel=relative(p);assert(registered.has(rel));events.push("flush:"+rel);
  if(rel===base&&fs.existsSync(path.join(canonical,base,"prepared.json")))throw Object.assign(Error("synthetic final refusal"),{code:"MDSE_FINAL_FLUSH"});
 }};
 const store=assertApplicationWriteReady(fs,path,root,true,provider),bytes=encode({meta:{id},operations:[{path:"Parts/A.md",before:"before",after:"after"}]});
 assert.throws(()=>store.create(base+"/prepared.json",bytes),/MDSE_FINAL_FLUSH/);
 assert.deepEqual(events,["flush:.","flush:.","flush:.","register:_ops","flush:_ops","register:_ops/Transactions","flush:_ops/Transactions","register:"+base,"flush:"+base,"flush:"+base]);
 assert.deepEqual(fs.readFileSync(path.join(root,base,"prepared.json")),Buffer.from(bytes));
 assert.throws(()=>store.assertClear(),/Unresolved/);
 assert.equal(fs.existsSync(path.join(root,base,"receipt.json")),false);
});

test("saved canvas retained text can be reviewed without rewriting it; scratch stays held",async t=>{
 const pathName="Parts/View.canvas",before='{"nodes":[],"edges":[]}',after='{"nodes":[{"id":"a"}],"edges":[]}';
 const f=terminalFixture(t,[after],[{path:pathName,before,after}]);
 const review=await f.store.review(id);assert.equal(review.targets[0].state,"after");
 const preview=await f.store.previewTerminal(id);assert.equal(preview.disposition,"accept-after");
 fs.writeFileSync(path.join(f.dir,"prepared.json"),encode({meta:terminalMeta,operations:[{path:"99_System/22_Views/Workbench Preview.canvas",before:null,after}]}));
 await assert.rejects(f.store.previewTerminal(id));
 assert.equal((await f.store.review(id)).targets[0].state,"held");
});
