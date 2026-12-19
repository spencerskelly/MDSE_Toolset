import test from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import {tmpdir} from "node:os";
import {workspaceCoordination,WORKSPACE_COORDINATION_MARKER,WORKSPACE_LEASE_PATH} from "../src/workspace_coordination.ts";
function fixture(t,managed=true){
 const root=fs.mkdtempSync(path.join(tmpdir(),"mdse-coordinate-"));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 fs.mkdirSync(path.join(root,".mdse"));if(managed)fs.writeFileSync(path.join(root,WORKSPACE_COORDINATION_MARKER),JSON.stringify({schema:1,mode:"managed"}));
 return {root,a:workspaceCoordination(fs,path,root),b:workspaceCoordination(fs,path,root),lock:path.join(root,WORKSPACE_LEASE_PATH)};
}
test("independent tool instances share exclusive filesystem lease across complete operation",async t=>{
 const f=fixture(t);let writes=0;
 await f.a.run("workbench-local","note-write",async()=>{
  assert.equal((await f.b.store.read()).operation,"note-write");
  await assert.rejects(f.b.run("testbench-local","report-write",async()=>{writes++;}),/lease occupied/);
  writes++;
 });
 assert.equal(writes,1);assert.equal(await f.b.store.read(),null);
 await f.b.run("testbench-local","report-write",async()=>{writes++;});assert.equal(writes,2);
});
test("failed operation releases owned lease; malformed or replaced lease remains blocked",async t=>{
 const f=fixture(t);
 await assert.rejects(f.a.run("workbench-local","write",async()=>{throw Error("synthetic failure");}),/synthetic failure/);
 assert.equal(await f.a.store.read(),null);
 fs.writeFileSync(f.lock,"{partial");
 await assert.rejects(f.b.run("testbench-local","write",async()=>{assert.fail("unexpected write");}),/lease occupied/);
 assert.equal(fs.readFileSync(f.lock,"utf8"),"{partial");
 fs.unlinkSync(f.lock);
 await assert.rejects(f.a.run("workbench-local","write",async()=>{
  fs.writeFileSync(f.lock,JSON.stringify({schema:1,id:"replacement-0001",actor:"other-tool",operation:"review",at:"2026-12-06T00:00:00Z"}));
 }),/ownership lost/);
 assert.equal((await f.b.store.read()).actor,"other-tool");
});
test("legacy vault remains compatible; an existing lease still prevents write",async t=>{
 const f=fixture(t,false);assert.equal(f.a.managed(),false);
 assert.equal(await f.a.run("workbench-local","write",async()=>42),42);
 const record={schema:1,id:"existing-000001",actor:"staging-local",operation:"prepare-stage",at:"2026-12-06T00:00:00Z"};
 assert.equal(await f.a.store.acquire(record),true);
 await assert.rejects(f.b.run("testbench-local","write",async()=>assert.fail()),/lease occupied/);
 await f.a.store.release(record);
});

test("lease diagnostics never acquire or remove a lease and identify malformed evidence",async t=>{
 const f=fixture(t);assert.equal((await f.a.diagnose()).state,"available");
 assert.equal(fs.existsSync(f.lock),false);
 await f.a.run("workbench-local","note-write",async()=>{
  const d=await f.b.diagnose();assert.equal(d.state,"occupied");assert.equal(d.record.actor,"workbench-local");
  assert.equal(fs.existsSync(f.lock),true);
 });
 fs.writeFileSync(f.lock,"{partial");assert.equal((await f.a.diagnose()).state,"review");assert.equal(fs.readFileSync(f.lock,"utf8"),"{partial");
});

test("Git-backed workspace cannot silently downgrade when the local marker disappears",async t=>{
 const f=fixture(t);fs.mkdirSync(path.join(f.root,".git"));
 assert.equal(f.a.managed(),true);
 fs.unlinkSync(path.join(f.root,WORKSPACE_COORDINATION_MARKER));
 await assert.rejects(f.b.run("engineer","write",async()=>assert.fail()),/enrollment required/);
 assert.equal((await f.b.diagnose()).state,"review");assert.equal(fs.existsSync(f.lock),false);
});
test("shared enrollment binds vault UID and local marker, and either missing witness holds",async t=>{
 const f=fixture(t,false),uid="20261207000000000aaaaaaaaaaaaa",policy=path.join(f.root,".mdse-workspace.json"),marker=path.join(f.root,WORKSPACE_COORDINATION_MARKER);
 const p={schema:1,mode:"managed",vaultUid:uid,enrollmentId:"enrollment-000001"};
 fs.writeFileSync(path.join(f.root,".vault.yaml"),"vault_uid: "+uid+"\n");fs.writeFileSync(policy,JSON.stringify(p));
 assert.throws(()=>f.a.managed(),/local managed marker missing/);
 fs.writeFileSync(marker,JSON.stringify({...p,schema:2}));assert.equal(f.a.managed(),true);
 fs.writeFileSync(path.join(f.root,".vault.yaml"),"vault_uid: "+uid+"\nvault_uid: "+uid+"\n");
 assert.throws(()=>f.a.managed(),/UID differs/);
 fs.writeFileSync(path.join(f.root,".vault.yaml"),"vault_uid: "+uid+"\n");
 fs.unlinkSync(policy);assert.throws(()=>f.a.managed(),/policy missing/);
});
test("local draft checkpoint route is isolated from missing enrollment but honors existing lease",async t=>{
 const f=fixture(t,false);fs.mkdirSync(path.join(f.root,".git"));
 assert.equal(await f.a.runLocalDraft("workbench-local","flow-db-save",async()=>{
  await assert.rejects(f.b.runLocalDraft("testbench-local","test-db-save",async()=>assert.fail()),/lease occupied/);
  return "retained draft";
 }),"retained draft");
 await assert.rejects(f.a.run("engineer","write",async()=>assert.fail()),/enrollment required/);
 await assert.rejects(f.a.runLocalDraft("engineer","note-write",async()=>assert.fail()),/Unsupported local draft/);
});
test("enrollment change while coordinated operation runs is not reported as success",async t=>{
 const f=fixture(t);
 await assert.rejects(f.a.run("engineer","note-write",async()=>fs.unlinkSync(path.join(f.root,WORKSPACE_COORDINATION_MARKER))),/enrollment changed/);
 assert.equal(fs.existsSync(f.lock),false);
});


test("interrupted bound lease release holds both bound and unbound callers",async t=>{
 const f=fixture(t),root=fs.realpathSync(f.root),guard=path.join(root,".mdse","workspace-lease-release.json");
 const record={schema:1,id:"synthetic-lease-0001",actor:"fixture",operation:"review",at:"2026-12-18T00:00:00Z"};
 let fail=false;
 const provider={canonicalRoot:root,registerCreatedDirectory(){assert.fail("existing fixture folder")},flushDirectory(){
  if(fail&&fs.existsSync(guard)&&!fs.existsSync(f.lock))throw Object.assign(Error("synthetic release refusal"),{code:"MDSE_TEST_REFUSAL"});
 }};
 const bound=workspaceCoordination(fs,path,root,provider);
 assert(await bound.store.acquire(record));fail=true;
 await assert.rejects(bound.store.release(record),/MDSE_TEST_REFUSAL/);
 assert(!fs.existsSync(f.lock));assert(fs.existsSync(guard));
 assert.equal(JSON.parse(fs.readFileSync(guard,"utf8")).authorizesWrite,false);
 const second={...record,id:"synthetic-lease-0002"};
 for(const instance of [bound,f.a,f.b]){
  await assert.rejects(instance.store.read(),/release held/);
  await assert.rejects(instance.store.acquire(second),/release held/);
  assert.equal((await instance.diagnose()).state,"review");
 }
 assert(!fs.existsSync(f.lock));assert(fs.existsSync(guard));
});
test("bound lease refuses wrong root before creating any coordination record",async t=>{
 const f=fixture(t),root=fs.realpathSync(f.root);
 const port={canonicalRoot:path.dirname(root),registerCreatedDirectory(){assert.fail()},flushDirectory(){assert.fail("wrong root flushed")}};
 const instance=workspaceCoordination(fs,path,root,port);
 await assert.rejects(instance.store.acquire({schema:1,id:"synthetic-lease-0001",actor:"fixture",operation:"review",at:"2026-12-18T00:00:00Z"}),/root mismatch/);
 assert(!fs.existsSync(f.lock));
});
