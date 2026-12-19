import test from "node:test";
import assert from "node:assert/strict";
import {engineeringResolution} from "../src/engineering_resolution.ts";
import {SyncGate} from "../src/sync_controller.ts";
const base="---\ntype: Object\nid: OBJ-00001\nuid: 20261206120000000abcdefghijklm\nstatus: Draft\ntags: []\ndescription: Original controller\nbusinessLine: MHE\n---\n## Notes\nOriginal notes\n";
const first=base.replace("Original controller","Controller A"),second=base.replace("Original controller","Controller B").replace("businessLine: MHE","businessLine: GSE");
function fixture(){
 const f={versions:[base,first,second].map((text,i)=>({label:String(i),oid:String(i+1).repeat(40),mode:"100644",size:text.length,text,reason:null})),validation:"workspace-a",issues:[],canStage:false,archives:new Map(),staged:[],failArchive:false,failStage:false,serial:0};
 const gate=new SyncGate();
 const host={assertWorkspaceReady:async()=>{if(f.held)throw Error("Workspace integrity held");},compare:async path=>({path,kind:"index",versions:structuredClone(f.versions),classification:"Both sides changed",checkedAt:"snapshot"}),validate:async()=>({issues:f.issues,fingerprint:f.validation}),archive:async(id,p)=>{if(f.failArchive)throw Error("archive unavailable");if(f.archives.has(id))throw Error("duplicate");f.archives.set(id,structuredClone(p));},readArchive:async id=>f.archives.get(id)??null,operationId:()=>"resolution-"+String(++f.serial).padStart(6,"0"),canStage:()=>f.canStage,compareAndStage:async plan=>{assert.ok([...f.archives.values()].some(p=>p.fingerprint===plan.fingerprint));if(f.failStage)throw Error("uncertain");f.staged.push(plan);}};
 f.service=engineeringResolution(host,gate,{roots:["Engineering"],extensions:[".md"]});f.gate=gate;
 f.request={path:"Engineering/Controller.md",actor:"engineer-a",reason:"Review both engineering changes",choices:{description:"first",businessLine:"second"},expectedOids:f.versions.map(v=>v.oid)};
 return f;
}
test("explicit resolution retains all original versions and selected candidate in exclusive archive",async()=>{
 const f=fixture(), p=await f.service.preview(f.request);
 assert.ok(p.candidate.includes("description: Controller A"));assert.ok(p.candidate.includes("businessLine: GSE"));assert.equal(p.versions[2].text,second);
 assert.equal(f.archives.size,0);const r=await f.service.confirm(p);
 assert.equal(r.state,"recorded");assert.deepEqual(f.archives.get(r.id),p);assert.equal(f.staged.length,0);
});
test("missing choices, protected revision, stale objects and workspace validation block proposal",async()=>{
 const f=fixture();await assert.rejects(f.service.preview({...f.request,choices:{description:"first"}}),/Explicit choices/);
 f.versions[1].text=first.replace("status: Draft","status: Active");await assert.rejects(f.service.preview(f.request),/protected/);
 f.versions[1].text=first;f.versions[2].oid="f".repeat(40);await assert.rejects(f.service.preview(f.request),/versions changed/);
 f.versions[2].oid=f.request.expectedOids[2];f.issues=["Duplicate UID"];await assert.rejects(f.service.preview(f.request),/Duplicate UID/);
});
test("modified plan or workspace fingerprint change cannot be archived",async()=>{
 const f=fixture(),p=await f.service.preview(f.request);await assert.rejects(f.service.confirm({...p,candidate:"tampered"}),/stale/);
 f.validation="workspace-b";await assert.rejects(f.service.confirm(p),/stale/);assert.equal(f.archives.size,0);
});
test("staging capability and archive persistence required before delegated staging",async()=>{
 const f=fixture(),p=await f.service.preview(f.request);await assert.rejects(f.service.confirm(p,true),/quiescent/);assert.equal(f.archives.size,0);
 f.canStage=true;f.failArchive=true;await assert.rejects(f.service.confirm(p,true),/archive unavailable/);assert.equal(f.staged.length,0);
 f.failArchive=false;f.failStage=true;await assert.rejects(f.service.confirm(p,true),/outcome uncertain/);assert.equal(f.archives.size,1);
});

test("workspace hold permits archived conflict review but blocks delegated staging",async()=>{
 const f=fixture(),p=await f.service.preview(f.request);f.canStage=true;f.held=true;
 await assert.rejects(f.service.confirm(p,true),/Workspace integrity held/);
 assert.equal(f.archives.size,0);assert.equal(f.staged.length,0);
 const archived=await f.service.confirm(p,false);assert.equal(archived.state,"recorded");
});
