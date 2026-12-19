// Real filesystem, existing 0.20.65 Core and app DB schemas. Synthetic only.
// This is not an Obsidian runtime test or a managed-write capability grant.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {tmpdir} from "node:os";
import {workspaceCoordination,WORKSPACE_COORDINATION_MARKER} from "../tools/core/src/workspace_coordination.ts";
import {assertApplicationWriteReady} from "../tools/core/src/transaction_evidence.ts";
import {assertWorkspaceJournalReady} from "../tools/core/src/workspace_journal_holds.ts";
import {localDbSnapshots,localDbDesktopHost,localDbRecoveryRoot,inspectLocalDbCheckpoint} from "../tools/core/src/local_db_snapshots.ts";
import {loadSqlJsNode} from "../tools/core/src/sqljs_node.ts";
import {buildIndex} from "../tools/workbench/src/index.ts";
import {classes} from "../tools/workbench/test/harness.ts";
import * as F from "../tools/workbench/src/flows.ts";
import * as W from "../tools/workbench/src/flow_db.ts";
import * as R from "../tools/testbench/src/tb_run.ts";
import * as T from "../tools/testbench/src/tb_db.ts";
import {txExecute} from "../tools/core/src/transaction.ts";
const SQL=await loadSqlJsNode();
const now=new Date("2026-12-08T12:00:00Z"),actor="PilotEngineer";
const notePath="Parts/PILOT-001.md",casePath="Verification/Pilot case.md";
const notes=new Map([
 [notePath,"---\ntype: Object\nsubtype: part\nid: OBJ-00001\nuid: 20261208120000000aaaaaaaaaaaaa\nstatus: Draft\npartNumber: PILOT-001\nrevision: A\n---\n# Pilot component\n"],
 [casePath,"---\ntype: Verification\nsubtype: test\nid: VER-00001\nuid: 20261208120000001aaaaaaaaaaaaa\nstatus: Draft\n---\n# Pilot case\n\nProcedure:\n\n1. Observe fixture -> indication present\n2. Record observation\n"]
]);
function fixture(t){
 const root=fs.mkdtempSync(path.join(tmpdir(),"mdse-standalone-evaluation-"));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const locate=rel=>{assert(rel.split("/").every(p=>p&&p!=="."&&p!==".."&&!p.includes("\\")));return path.join(root,...rel.split("/"));};
 const read=async rel=>{try{return new Uint8Array(fs.readFileSync(locate(rel)));}catch(e){if(e.code==="ENOENT")return null;throw e;}};
 const write=async(rel,b,exclusive=false)=>{const dest=locate(rel);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,b,{flag:exclusive?"wx":"w"});};
 for(const [rel,text] of notes){const dest=locate(rel);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,text,{flag:"wx"});}
 const host={read,write,retain:(rel,b)=>write(rel,b,true)};
 const coordination=()=>workspaceCoordination(fs,path,root);
 assert.equal(coordination().requiresCoordination(),false);
 assert.equal(coordination().managed(),false);
 return {root,locate,read,write,host,coordination};
}
for(const spec of [
 {name:"Workbench",dbPath:W.WB_DB_PATH,operation:"flow-db-save",open:W.openWorkbenchDb,
  make:()=>F.startFlow(F.flowDef("RDL"),buildIndex(notes,{classes}),notePath,actor,now,[]),
  change:(r,v)=>{r.vals["d.summary"]=v;},save:W.saveDraft,load:(db,id)=>W.loadDraft(db,id)?.rec,
  value:r=>r.vals["d.summary"]},
 {name:"Testbench",dbPath:T.TB_DB_PATH,operation:"test-db-save",open:T.openTestbenchDb,
  make:()=>R.startRun(buildIndex(notes,{classes}),casePath,actor,now,[]),
  change:(r,v)=>{assert(r.steps.length>=2);r.steps[0].measured=v;},save:T.saveRunDraft,load:(db,id)=>T.loadRunDraft(db,id)?.run,
  value:r=>r.steps[0].measured}
]){
 for(const mode of ["legacy adapter","desktop staged adapter"])test(spec.name+" standalone draft survives save, close, reopen and stale writer ("+mode+")",async t=>{
  const f=fixture(t),db=spec.open(SQL),rec=spec.make(),guid=rec.guid;
  const host=mode==="desktop staged adapter"?localDbDesktopHost(fs,path,f.root,spec.dbPath):f.host;
  spec.change(rec,"first observation");spec.save(db,rec,now);
  const checkpoints=localDbSnapshots(host,spec.dbPath,null,"empty");
  await f.coordination().runLocalDraft(actor,spec.operation,()=>checkpoints.save(db.export(),db.keptState()));
  const original=await f.read(spec.dbPath);assert(original?.length);db.close();
  const reopened=spec.open(SQL,original);assert.equal(reopened.opened,"opened");
  const resumed=spec.load(reopened,guid);assert.equal(spec.value(resumed),"first observation");assert.equal(resumed.guid,guid);
  const fresh=localDbSnapshots(host,spec.dbPath,original,reopened.keptState());
  const stale=localDbSnapshots(host,spec.dbPath,original,reopened.keptState());
  spec.change(resumed,"second observation");spec.save(reopened,resumed,now);
  await f.coordination().runLocalDraft(actor,spec.operation,()=>fresh.save(reopened.export(),reopened.keptState()));
  const current=await f.read(spec.dbPath);assert(current?.length);assert.notDeepEqual(current,original);
  await assert.rejects(f.coordination().runLocalDraft(actor,spec.operation,()=>stale.save(original,"stale")),/changed since load/);
  assert.deepEqual(await f.read(spec.dbPath),current);reopened.close();
  const final=spec.open(SQL,current);assert.equal(spec.value(spec.load(final,guid)),"second observation");final.close();
  const root=localDbRecoveryRoot(spec.dbPath),files=fs.readdirSync(f.locate(root));
  assert(files.length>=2);
  for(const name of files){const report=await inspectLocalDbCheckpoint(host,spec.dbPath,root+"/"+name,b=>spec.open(SQL,b));assert.equal(report.authorizesWrite,false);assert.equal(report.drafts,1);}
  for(const [rel,text] of notes)assert.equal(fs.readFileSync(f.locate(rel),"utf8"),text);
  assert(!fs.existsSync(f.locate(".git")));assert(!fs.existsSync(f.locate(WORKSPACE_COORDINATION_MARKER)));
  assert(!fs.existsSync(f.locate("_ops")));
 });
}
test("standalone guarded text transaction retains intent and verifies exact edited bytes",async t=>{
 const f=fixture(t),coord=f.coordination(),before=notes.get(notePath),after=before.replace("# Pilot component","# Pilot component updated");
 const read=async rel=>{const b=await f.read(rel);return b===null?null:Buffer.from(b).toString("utf8");};
 const write=(rel,text,exclusive=false)=>f.write(rel,Buffer.from(text),exclusive);
 const id="TX-123-0123456789abcdef",journal="_ops/Transactions/"+id;
 const meta={id,actor,context:"Standalone synthetic test",capability:"readback-only; not power-loss qualified",at:now.toISOString()};
 await coord.run(actor,"note-write",async()=>{
  assertApplicationWriteReady(fs,path,f.root,coord.managed());
  await assertWorkspaceJournalReady(fs,path,f.root);
  const receipt=await txExecute({read,equal:(a,b)=>a===b,
   prepare:async(meta,operations)=>{const raw=JSON.stringify({meta,operations});await write(journal+"/prepared.json",raw,true);assert.equal(await read(journal+"/prepared.json"),raw);},
   compareWrite:async(rel,expected,next)=>{assert.equal(await read(rel),expected);assert.notEqual(next,null);await write(rel,next);},
   finish:async value=>{const raw=JSON.stringify(value);await write(journal+"/receipt.json",raw,true);assert.equal(await read(journal+"/receipt.json"),raw);}
  },meta,[{path:notePath,before,after}],"hold");
  assert.equal(receipt.state,"completed");
 });
 assert.equal(await read(notePath),after);assert.equal(await read(casePath),notes.get(casePath));
 assert.equal(JSON.parse(await read(journal+"/prepared.json")).operations[0].before,before);
 assert.equal(JSON.parse(await read(journal+"/receipt.json")).state,"completed");
 assert.equal(f.coordination().managed(),false);
});
test("a Git-backed workspace without enrollment does not acquire standalone write permission",async t=>{
 const f=fixture(t);fs.mkdirSync(f.locate(".git"));
 let work=false;
 await assert.rejects(f.coordination().run(actor,"note-write",async()=>{work=true;}),/enrollment required/);
 assert.equal(work,false);assert.equal(fs.readFileSync(f.locate(notePath),"utf8"),notes.get(notePath));
 assert(!fs.existsSync(f.locate("_ops")));
});
