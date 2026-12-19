// Native-created fixture only. The parent CI candidate patches the actual Core lease store.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {createRequire} from "node:module";
import {createHash} from "node:crypto";
import {tmpdir} from "node:os";
import {workspaceCoordination} from "../../../tools/core/src/workspace_coordination.ts";
import {withWorkspaceLease} from "../../../tools/core/src/workspace_lease.ts";
const [binary,hash,name,...extra]=process.argv.slice(2);
assert.equal(extra.length,0);assert.equal(process.env.GITHUB_ACTIONS,"true");assert.equal(process.platform,"win32");
assert.match(hash,/^[a-f0-9]{64}$/);assert.equal(createHash("sha256").update(fs.readFileSync(binary)).digest("hex"),hash);
const addon=createRequire(import.meta.url)(binary);
assert.equal(addon.info().syntheticOnly,true);
const root=fs.realpathSync.native(addon.createCoreFixture());
assert.match(path.basename(root),/^mdse-addon-identity-\{[0-9a-fA-F-]{36}\}$/);
assert.equal(fs.realpathSync.native(path.dirname(root)),fs.realpathSync.native(tmpdir()));
const folder=path.join(root,".mdse"),lock=path.join(folder,"workspace-lease.json"),guard=path.join(folder,"workspace-lease-release.json");
const first={schema:1,id:"lease-fixture-0001",actor:"engineer-a",operation:"test",at:"2026-12-08T00:00:00Z"};
const second={...first,id:"lease-fixture-0002",actor:"engineer-b"};
const relative=p=>{const rel=path.relative(root,fs.realpathSync.native(p)).split(path.sep).join("/")||".";assert(["."," .mdse".trim()].includes(rel));return rel;};
let inject=null;const flushes=[];
const provider=Object.freeze({canonicalRoot:root,registerCreatedDirectory(p){addon.registerCoreDirectory(relative(p));},flushDirectory(p){
 const rel=relative(p);if(inject?.(rel)){inject=null;throw Object.assign(Error("Synthetic boundary refusal"),{code:"MDSE_INJECTED"});}
 try{addon.flushCoreDirectory(rel);flushes.push(rel);}catch(e){throw Object.assign(e,{code:"MDSE_NATIVE_REFUSED"});}
}});
const core=workspaceCoordination(fs,path,root,provider),store=core.store;
const exists=p=>fs.existsSync(p);
const expectHeld=async()=>{assert(exists(guard));await assert.rejects(store.read(),/release held/);await assert.rejects(store.acquire(second),/release held/);};
let passed=false;
try{
 switch(name){
 case "normal":{
  let work=0;await withWorkspaceLease(store,first,async own=>{await own();work++;assert.deepEqual(await store.read(),first);});
  assert.equal(work,1);assert.equal(await store.read(),null);assert(!exists(guard));assert(flushes.includes(".")&&flushes.includes(".mdse"));
  assert(await store.acquire(second));await store.release(second);break;}
 case "competing":{
  await withWorkspaceLease(store,first,async own=>{await assert.rejects(withWorkspaceLease(store,second,async()=>assert.fail("second owner ran")),/occupied/);await own();});
  assert.equal(await store.read(),null);break;}
 case "unavailable":{
  inject=rel=>rel===".";await assert.rejects(withWorkspaceLease(store,first,async()=>assert.fail("work ran")),/MDSE_INJECTED/);assert(!exists(folder));break;}
 case "wrong-root":{
  const foreign=workspaceCoordination(fs,path,root,{...provider,canonicalRoot:path.dirname(root)});
  await assert.rejects(foreign.store.acquire(first),/root mismatch/);assert(!exists(folder));break;}
 case "acquire-flush":{
  inject=rel=>rel===".mdse"&&exists(lock);
  await assert.rejects(withWorkspaceLease(store,first,async()=>assert.fail("work ran")),/MDSE_INJECTED/);
  assert.deepEqual(await store.read(),first);assert(!await store.acquire(second));break;}
 case "release-intent-flush":{
  assert(await store.acquire(first));inject=rel=>rel===".mdse"&&exists(lock)&&exists(guard);
  await assert.rejects(store.release(first),/MDSE_INJECTED/);assert.deepEqual(JSON.parse(fs.readFileSync(lock,"utf8")),first);await expectHeld();break;}
 case "release-unlink-flush":{
  assert(await store.acquire(first));inject=rel=>rel===".mdse"&&!exists(lock)&&exists(guard);
  await assert.rejects(store.release(first),/MDSE_INJECTED/);assert(!exists(lock));await expectHeld();
  const fresh=workspaceCoordination(fs,path,root,provider);await assert.rejects(fresh.store.acquire(second),/release held/);break;}
 case "guard-cleanup-flush":{
  assert(await store.acquire(first));let removed=false;
  inject=rel=>{if(rel!==".mdse")return false;if(!exists(lock)&&exists(guard))removed=true;return removed&&!exists(guard);};
  await assert.rejects(store.release(first),/MDSE_INJECTED/);assert(!exists(lock)&&!exists(guard));
  assert(await store.acquire(second));await store.release(second);break;}
 case "replacement":{
  assert(await store.acquire(first));const retained=folder+"-retained";fs.renameSync(folder,retained);fs.mkdirSync(folder);
  try{await assert.rejects(store.acquire(second),/MDSE_NATIVE_REFUSED/);assert.deepEqual(fs.readdirSync(folder),[]);assert.deepEqual(JSON.parse(fs.readFileSync(path.join(retained,"workspace-lease.json"),"utf8")),first);}
  finally{fs.rmdirSync(folder);fs.renameSync(retained,folder);}break;}
 case "ownership":{
  assert(await store.acquire(first));await assert.rejects(store.release(second),/Lease changed/);assert.deepEqual(await store.read(),first);assert(!exists(guard));await store.release(first);break;}
 default:assert.fail("unknown fixture");
 }
 console.log("MDSE-LEASE-CASE passed "+name+"; native flushes="+JSON.stringify(flushes));passed=true;
}finally{if(passed)fs.rmSync(root,{recursive:true,force:true});else console.error("Failed synthetic lease fixture retained: "+root);}
