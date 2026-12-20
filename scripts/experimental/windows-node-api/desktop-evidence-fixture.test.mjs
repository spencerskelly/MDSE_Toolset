// Native-created disposable fixture only. Exercise the committed desktop writer.
// No native provider installation, actual application vault or authorization.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {tmpdir} from "node:os";
import {createHash} from "node:crypto";
import {createRequire} from "node:module";
import {desktopEvidenceWriter} from "../../../tools/core/src/workspace_coordination.ts";
import {assertCurrentCandidate} from "./current-candidate-context.mjs";

assertCurrentCandidate("stage");
const [binary,hash,...extra]=process.argv.slice(2);
assert.equal(extra.length,0);
assert.match(hash??"",/^[a-f0-9]{64}$/);
assert.equal(createHash("sha256").update(fs.readFileSync(binary)).digest("hex"),hash);
const addon=createRequire(import.meta.url)(path.resolve(binary));
assert.equal(addon.info().syntheticOnly,true);
assert.equal(addon.info().authorizesWrite,false);
const root=fs.realpathSync.native(addon.createCoreFixture());
assert.match(path.basename(root),/^mdse-addon-identity-\{[0-9a-fA-F-]{36}\}$/);
assert.equal(fs.realpathSync.native(path.dirname(root)),fs.realpathSync.native(tmpdir()));
const relative=p=>{
 const rel=path.relative(root,p).split(path.sep).join("/")||".";
 assert([".",".mdse"].includes(rel),"outside synthetic directory allowlist");
 return rel;
};
let refuse=()=>false;
const flushes=[];
const provider=Object.freeze({canonicalRoot:root,registerCreatedDirectory(p){addon.registerCoreDirectory(relative(p));},flushDirectory(p){
 const rel=relative(p);
 if(refuse(rel))throw Object.assign(Error("synthetic boundary refusal"),{code:"MDSE_INJECTED"});
 try{addon.flushCoreDirectory(rel);flushes.push(rel);}catch(e){throw Object.assign(e,{code:"MDSE_NATIVE_REFUSED"});}
}});
const cases=[];
let passed=false;
try{
 assert.throws(()=>desktopEvidenceWriter(fs,path,root,{...provider,canonicalRoot:path.dirname(root)}),/root mismatch/);
 const unbound=desktopEvidenceWriter(fs,path,root);
 assert.throws(()=>unbound.ensureChild(root,".mdse"),/directory durability unavailable/);
 assert.deepEqual(fs.readdirSync(root),[]);
 const writer=desktopEvidenceWriter(fs,path,root,provider);
 refuse=rel=>rel===".";
 assert.throws(()=>writer.ensureChild(root,".mdse"),/MDSE_INJECTED/);
 assert.deepEqual(fs.readdirSync(root),[]);
 cases.push("foreign root, unbound host and preflight refusal before mutation");
 refuse=()=>false;
 const folder=writer.ensureChild(root,".mdse");
 const file=path.join(folder,"evidence.json");
 const bytes=Buffer.alloc(140000).map((_,i)=>i%251);
 await writer.createExclusive(file,bytes);
 assert.deepEqual(fs.readFileSync(file),bytes);
 await assert.rejects(writer.createExclusive(file,"replacement"),e=>e.code==="EEXIST");
 await assert.rejects(writer.createExclusive(path.join(folder,"Evidence.json"),"alias"),/alias/);
 assert.deepEqual(fs.readFileSync(file),bytes);
 cases.push("native parent flush, multi-chunk file readback and exclusive creation");
 const interrupted=path.join(folder,"interrupted.json");
 refuse=rel=>rel===".mdse"&&fs.existsSync(interrupted);
 await assert.rejects(writer.createExclusive(interrupted,"retained bytes"),/MDSE_INJECTED/);
 assert.equal(fs.readFileSync(interrupted,"utf8"),"retained bytes");
 refuse=()=>false;
 await assert.rejects(writer.createExclusive(interrupted,"overwrite"),e=>e.code==="EEXIST");
 cases.push("post-create flush refusal retains bytes");
 // Exercise the exact managed-target persistence primitive on real files,
 // with the genuine native directory port. This is not a vault or application
 // transaction; the staging destination is inside the synthetic allowlist.
 const rel=".mdse/target.bin",stageRel=".mdse/target.bin.mdse-pending-fixture.tmp";
 const target=path.join(root,...rel.split("/")),stage=path.join(root,...stageRel.split("/"));
 const prior=Buffer.from("synthetic prior"),next=Buffer.from("synthetic next");
 writer.verifyTarget(rel,null);
 await writer.createExclusive(target,prior);writer.verifyTarget(rel,prior);
 assert.notEqual(prior.length,next.length);
 assert.throws(()=>writer.verifyTarget(rel,next),/incorrect size/);
 const wrongBytes=Buffer.from(prior);wrongBytes[0]^=1;
 assert.equal(wrongBytes.length,prior.length);
 assert.throws(()=>writer.verifyTarget(rel,wrongBytes),/byte mismatch/);
 assert.throws(()=>writer.verifyTarget(rel,null),/expected absent/);
 assert.deepEqual(fs.readFileSync(target),prior);
 writer.verifyTarget(stageRel,null);
 await writer.createExclusive(stage,next);
 writer.verifyTarget(stageRel,next);
 writer.verifyTarget(rel,prior);
 fs.renameSync(stage,target);
 writer.verifyTarget(rel,next);writer.verifyTarget(stageRel,null);
 assert.deepEqual(fs.readFileSync(target),next);
 assert(!fs.existsSync(stage));
 cases.push("native target pre/postimage and sibling replacement persistence");
 // A post-replacement directory refusal must never be considered completion.
 // Existing bytes survive the refusal. No source restoration or receipt here.
 refuse=rel=>rel===".mdse";
 assert.throws(()=>writer.verifyTarget(rel,next),/MDSE_INJECTED/);
 assert.deepEqual(fs.readFileSync(target),next);
 refuse=()=>false;
 writer.verifyTarget(rel,next);
 cases.push("post-replacement persistence refusal retains target");
 const retained=folder+"-retained";
 fs.renameSync(folder,retained);fs.mkdirSync(folder);
 try{
  await assert.rejects(writer.createExclusive(path.join(folder,"new.json"),"no write"),/directory identity changed/);
  assert.deepEqual(fs.readdirSync(folder),[]);
  assert.deepEqual(fs.readFileSync(path.join(retained,"evidence.json")),bytes);
  assert.throws(()=>addon.flushCoreDirectory(".mdse"));
 }finally{fs.rmdirSync(folder);fs.renameSync(retained,folder);}
 cases.push("replaced registered directory refused by writer and native port");
 writer.flush(folder);
 assert(flushes.includes(".")&&flushes.includes(".mdse"));
 assert.equal(cases.length,6);
 console.log(JSON.stringify({schema:"mdse-native-desktop-evidence-writer/1",sourceCommit:process.env.GITHUB_SHA,binarySha256:hash,cases,nativeFlushes:flushes,syntheticOnly:true,authorizesWrite:false,productionQualified:false,powerLossQualified:false}));
 passed=true;
}finally{if(passed)fs.rmSync(root,{recursive:true,force:true});else console.error("Failed synthetic desktop writer fixture retained: "+root);}
