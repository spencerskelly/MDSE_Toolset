import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {createRequire} from "node:module";
import {buildIndex} from "../src/index.ts";
import * as F from "../src/flows.ts";
import * as L from "../src/native_lineage.ts";
/* The generated plugin bundle against a disposable on-disk vault and a minimal
 * Obsidian vault API. This exercises the guarded host route, journal and readback;
 * it is not an actual Obsidian or Windows qualification. */
const load=createRequire(import.meta.url),bundle=fs.readFileSync(new URL("../dist/plugin/main.js",import.meta.url),"utf8");
const obsidian={Plugin:class{},ItemView:class{},PluginSettingTab:class{},FuzzySuggestModal:class{},Modal:class{},Notice:class{},Setting:class{},TFile:class{},TFolder:class{}};
const mod={exports:{} as any};
new Function("module","exports","require",bundle)(mod,mod.exports,(n:string)=>n==="obsidian"?obsidian:load(n));
const Plugin=mod.exports.default??mod.exports;
const model=new URL("../../../testing/fixtures/public-buck-example/vault/Model/",import.meta.url),author="trainingauthor",note="Model/Ripple procedure.md",def=F.flowDef("VCS")!;
function host(t:{after(fn:()=>void):void},desktop:boolean){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),"mdse-lineage-"));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 fs.cpSync(model,path.join(root,"Model"),{recursive:true});
 const abs=(p:string)=>path.join(root,...p.split("/")),state={failOn:""};
 const list=(dir:string):string[]=>fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?list(path.join(dir,e.name)):[path.relative(root,path.join(dir,e.name)).split(path.sep).join("/")]);
 const write=(p:string,s:string)=>{if(state.failOn&&p===state.failOn){state.failOn="";throw Error("Injected interruption");}fs.writeFileSync(abs(p),s);};
 const vault={getName:()=>"Synthetic",getMarkdownFiles:()=>list(root).filter(p=>p.endsWith(".md")).map(p=>({path:p})),getAbstractFileByPath:(p:string)=>fs.existsSync(abs(p))?{path:p}:null,
  read:async(f:{path:string})=>fs.readFileSync(abs(f.path),"utf8"),cachedRead:async(f:{path:string})=>fs.readFileSync(abs(f.path),"utf8"),
  create:async(p:string,s:string)=>{if(fs.existsSync(abs(p)))throw Error("exists");write(p,s);},createFolder:async(p:string)=>{fs.mkdirSync(abs(p),{recursive:true});},delete:async(f:{path:string})=>{fs.unlinkSync(abs(f.path));},
  process:async(f:{path:string},fn:(s:string)=>string)=>{write(f.path,fn(fs.readFileSync(abs(f.path),"utf8")));},adapter:desktop?{getBasePath:()=>root}:{}};
 const p=Object.create(Plugin.prototype);
 Object.assign(p,{app:{vault},txQueue:Promise.resolve(),files:new Map(),laterRebuild:()=>{},withSyncTransaction:async(fn:()=>unknown)=>fn()});
 Object.defineProperty(p,"author",{value:author,writable:true});
 const files=()=>new Map(list(root).filter(x=>x.endsWith(".md")).map(x=>[x,fs.readFileSync(abs(x),"utf8")]));
 return {p,files,state,abs,root};
}
type Host=ReturnType<typeof host>;
async function propose(h:Host,id:string,action="Added"){
 let r=F.startFlow(def,buildIndex(h.files()),note,author,new Date(),F.listFlows(h.files()).map(x=>x.rec));
 assert.equal(F.captureDefinitionContext(r,h.files()),"");
 Object.assign(r.vals,{"rs.type":"Other","rs.stmt":"Training","vcs.kind":"Procedure","vcs.intent":"Revise existing definition","vcs.name":"Ripple procedure","vcs.owner":"Reviewer","vcs.gaps":"Unqualified","vcs.next":"Review native draft definition"});
 for(const k of ["vcs.source","vcs.applicability"])delete r.vals[k];
 assert.equal(F.seedNativeProcedureRevision(r,h.files()),"");r.rows.vcsSteps!.push({stepId:id,state:"Active",action,expected:"Observed",dependency:"",evidence:"Note"});
 for(const key of ["driving-reason","define-scope","define-reusable-content","record-review-handoff"]){const out=F.submitSection(def,r,key,author,new Date());if("error" in out)throw Error(out.error);r=out.rec;}
 await h.p.applyPlan(F.planSaveFlow(def,r,h.files()));return r;
}
function planOf(h:Host,r:F.FlowRecord){
 const f=h.files(),p=F.nativeDraftPreview(r,f);if("error" in p)throw Error(p.error);
 return F.planReviewedRequirementDraft(f,author,{proposalPath:p.proposalPath,proposalHash:p.proposalHash,sourceHash:p.sourceHash,afterHash:F.flowDraftBaseline(p.after)!});
}
const state=(h:Host)=>L.procedureLineageStatus(h.files(),note).state;

for(const desktop of [true,false])test("guarded host applies, revises and undoes a Procedure on disk with journal evidence · "+(desktop?"desktop":"vault-only"),async t=>{
 const h=host(t,desktop),original=h.files().get(note)!,others=[...h.files()].filter(([p])=>p!==note);
 const first=planOf(h,await propose(h,"step-0004"));await h.p.applyPlan(first);assert.equal(state(h),"current");
 await assert.rejects(h.p.applyPlan(first),/source|Save and check/i); // replay
 const middle=h.files().get(note)!,second=await h.p.applyPlan(planOf(h,await propose(h,"step-0005")));assert.equal(state(h),"current");
 assert.match(await second.undo(),/stay reserved/);assert.equal(h.files().get(note),middle);assert.equal(state(h),"current");
 const kept=[...h.files().keys()].filter(L.isDefinitionHistoryPath).sort();assert.deepEqual(kept.map(p=>p.slice(-8)),["v0001.md","v0002.md","v0003.md"]);
 await assert.rejects(second.undo(),/later Procedure version|cannot be undone/);
 for(const [p,text] of others)assert.equal(h.files().get(p),text,p);assert.notEqual(middle,original);
 const tx=path.join(h.root,"_ops/Transactions"),records=fs.readdirSync(tx);
 for(const id of records)assert.equal(JSON.parse(fs.readFileSync(path.join(tx,id,"receipt.json"),"utf8")).state,"completed");
 assert.ok(records.some(id=>JSON.parse(fs.readFileSync(path.join(tx,id,"prepared.json"),"utf8")).operations.some((w:{before:string|null})=>w.before===middle)));
});
test("host refuses direct history writes, altered plans, foreign authors and drift between preview and Apply",async t=>{
 const h=host(t,true),r=await propose(h,"step-0004"),plan=planOf(h,r),v1=plan.writes[0]!;
 await assert.rejects(h.p.applyPlan({summary:"x",writes:[v1],problems:[]}),/only with a reviewed Procedure version/);
 await assert.rejects(h.p.applyPlan({...plan,writes:[plan.writes[1]]}),/preview changed/);
 await assert.rejects(h.p.applyPlan({...plan,writes:[{...v1,after:v1.after+" "},plan.writes[1]]}),/preview changed/);
 h.p.author="someoneelse--";await assert.rejects(h.p.applyPlan(plan),/author-reviewed/);h.p.author=author;
 const setup=h.abs("Model/Bench setup.md"),raw=fs.readFileSync(setup,"utf8");fs.writeFileSync(setup,raw+"\nDrift\n");await assert.rejects(h.p.applyPlan(plan));fs.writeFileSync(setup,raw);
 assert.equal(state(h),"none");await h.p.applyPlan(plan);
 for(const after of ["edited",null])await assert.rejects(h.p.runNoteTransaction("x",[{path:v1.path,before:v1.after,after}]),/cannot be overwritten or removed/);
 assert.equal(h.files().get(v1.path),v1.after);
});
test("desktop interruption leaves the original note and a blocking journal; vault-only host compensates",async t=>{
 const h=host(t,true),plan=planOf(h,await propose(h,"step-0004")),original=h.files().get(note);
 h.state.failOn=note;await assert.rejects(h.p.applyPlan(plan),/held; preserve prepared evidence/);
 assert.equal(h.files().get(note),original);assert.equal(state(h),"interrupted");
 // Existing journal policy still blocks every further desktop write until that evidence is adjudicated.
 const pin={path:note,action:"complete" as const,headHash:(L.readProcedureLineage(h.files(),"20261225000000006publicexample") as {head:{hash:string}}).head.hash,at:new Date().toISOString()};
 const recovery=L.planProcedureRecovery(h.files(),author,pin);assert.deepEqual(recovery.problems,[]);await assert.rejects(h.p.applyPlan(recovery),/journal|transaction|review|hold/i);
 const m=host(t,false),again=planOf(m,await propose(m,"step-0004")),before=[...m.files()];
 m.state.failOn=note;await assert.rejects(m.p.applyPlan(again),/recovered/);assert.equal(state(m),"none");assert.deepEqual([...m.files()],before);
 await m.p.applyPlan(again);assert.equal(state(m),"current");
});
test("host applies reviewed recovery of a changed section and a changed applied proposal",async t=>{
 const h=host(t,true),r=await propose(h,"step-0004");await h.p.applyPlan(planOf(h,r));
 const good=h.files().get(note)!,flow=F.flowPath(r.flowId),proposal=h.files().get(flow)!,l=L.readProcedureLineage(h.files(),"20261225000000006publicexample");if(l.state!=="valid")throw Error(l.state);
 fs.writeFileSync(h.abs(note),good.replace('"Added"','"Hand edit"'));assert.equal(state(h),"modified");
 const section=await h.p.applyPlan(L.planProcedureRecovery(h.files(),author,{path:note,action:"restore-section",headHash:l.head.hash,at:new Date().toISOString()}));
 assert.equal(h.files().get(note),good);await assert.rejects(section.undo(),/recovery is retained/i);
 fs.writeFileSync(h.abs(flow),proposal.replace("Unqualified","Edited"));assert.equal(state(h),"held");
 const plan=L.planProcedureRecovery(h.files(),author,{path:note,action:"restore-proposal",headHash:l.head.hash,at:new Date().toISOString(),proposalPath:flow});
 await assert.rejects(h.p.applyPlan({...plan,writes:[{...plan.writes[0]!,after:"other"}]}),/preview changed/);
 await h.p.applyPlan(plan);assert.equal(h.files().get(flow),proposal);assert.equal(state(h),"current");
});
test("a complete vault copy restores note, proposals and history together",async t=>{
 const h=host(t,true);await h.p.applyPlan(planOf(h,await propose(h,"step-0004")));
 const backup=h.files(),copy=fs.mkdtempSync(path.join(os.tmpdir(),"mdse-lineage-backup-"));t.after(()=>fs.rmSync(copy,{recursive:true,force:true}));fs.cpSync(h.root,copy,{recursive:true});
 await h.p.applyPlan(planOf(h,await propose(h,"step-0005")));
 for(const e of fs.readdirSync(h.root))fs.rmSync(path.join(h.root,e),{recursive:true});fs.cpSync(copy,h.root,{recursive:true});
 assert.deepEqual([...h.files()],[...backup]);assert.equal(state(h),"current");
 await h.p.applyPlan(planOf(h,await propose(h,"step-0005","After restore")));assert.equal(state(h),"current");
});
for(const desktop of [true,false])test("host adopts a reviewed outside edit for another registered author, refuses drift, and keeps the record · "+(desktop?"desktop":"vault-only"),async t=>{
 const h=host(t,desktop);await h.p.applyPlan(planOf(h,await propose(h,"step-0004")));const good=h.files().get(note)!,edited=good.replace('"Added"','"Hand edit"');
 fs.writeFileSync(h.abs(note),edited);assert.equal(state(h),"modified");h.p.author="someoneelse--";
 const l=L.readProcedureLineage(h.files(),"20261225000000006publicexample");if(l.state!=="valid")throw Error(l.state);
 const plan=L.planProcedureRecovery(h.files(),"someoneelse--",{path:note,action:"adopt-edit",headHash:l.head.hash,at:new Date().toISOString(),reason:"Typo fixed by hand"});assert.deepEqual(plan.problems,[]);
 fs.writeFileSync(h.abs(note),edited.replace("## Existing procedure","Later prose\n\n## Existing procedure"));await assert.rejects(h.p.applyPlan(plan),/preview changed/);fs.writeFileSync(h.abs(note),edited);
 await assert.rejects(h.p.applyPlan({...plan,lineageRecovery:{...plan.lineageRecovery!,reason:"Other"}}),/preview changed/);
 h.p.author=author;await assert.rejects(h.p.applyPlan(plan),/preview changed/);h.p.author="someoneelse--"; // recorded only in the reviewer's own name
 const done=await h.p.applyPlan(plan);assert.equal(h.files().get(note),edited);assert.equal(state(h),"current");
 await assert.rejects(done.undo(),/recovery is retained/i);await assert.rejects(h.p.applyPlan(plan));
 h.p.author=author;await h.p.applyPlan(planOf(h,await propose(h,"step-0005")));assert.equal(state(h),"current");
});
const setupNote="Model/Bench setup.md";
function referencePlan(h:Host,by=author){
 const l=L.readProcedureLineage(h.files(),"20261225000000006publicexample");if(l.state!=="valid")throw Error(l.state);
 return L.planProcedureRecovery(h.files(),by,{path:note,action:"replace-reference",headHash:l.head.hash,at:new Date().toISOString(),reason:"Steps unaffected",refUid:buildIndex(h.files()).notes.get(setupNote)!.uid});
}
for(const desktop of [true,false])test("host updates a changed reference, refuses drift after review, and undoes exactly · "+(desktop?"desktop":"vault-only"),async t=>{
 const h=host(t,desktop);await h.p.applyPlan(planOf(h,await propose(h,"step-0004")));const good=h.files().get(note)!,setup=h.files().get(setupNote)!;
 fs.writeFileSync(h.abs(setupNote),setup+"\nChanged\n");const plan=referencePlan(h);assert.deepEqual(plan.problems,[]);
 fs.writeFileSync(h.abs(setupNote),setup+"\nChanged again\n");await assert.rejects(h.p.applyPlan(plan),/preview changed/);fs.writeFileSync(h.abs(setupNote),setup+"\nChanged\n");
 await assert.rejects(h.p.applyPlan({...plan,writes:[plan.writes[1]!]}),/preview changed/);assert.equal(h.files().get(note),good);
 const done=await h.p.applyPlan(plan);assert.equal(state(h),"current");assert.notEqual(h.files().get(note),good);
 await done.undo();assert.equal(h.files().get(note),good);assert.equal(state(h),"current");
 await h.p.applyPlan(referencePlan(h));await h.p.applyPlan(planOf(h,await propose(h,"step-0005")));assert.equal(state(h),"current");
});
/* Node cannot flush a directory on Windows. A local evaluation vault without Git or enrollment does not take
 * that route; a Git or managed vault must refuse before writing. Simulated on this platform, not Windows evidence. */
function simulateWindows(t:{after(fn:()=>void):void}){
 const platform=Object.getOwnPropertyDescriptor(process,"platform")!,native=load("fs"),sync=native.fsyncSync;
 Object.defineProperty(process,"platform",{...platform,value:"win32"});
 native.fsyncSync=(fd:number)=>{if(native.fstatSync(fd).isDirectory())throw Object.assign(Error("EPERM: operation not permitted, fsync"),{code:"EPERM"});return sync(fd);};
 t.after(()=>{Object.defineProperty(process,"platform",platform);native.fsyncSync=sync;});
}
test("simulated Windows: local evaluation vault can apply, undo, adopt and update a reference; a Git vault refuses unchanged",async t=>{
 const h=host(t,true);fs.writeFileSync(path.join(h.root,".vault.yaml"),"vault_uid: 20261226051219000examplepat---\nvault_name: Test\ncollaboration: git\nauthor: examplepat---\n");simulateWindows(t);
 const original=h.files().get(note)!,done=await h.p.applyPlan(planOf(h,await propose(h,"step-0004")));assert.equal(state(h),"current");
 await done.undo();assert.equal(h.files().get(note),original);
 await h.p.applyPlan(planOf(h,await propose(h,"step-0005")));fs.writeFileSync(h.abs(note),h.files().get(note)!.replace('"Added"','"Hand edit"'));
 const l=L.readProcedureLineage(h.files(),"20261225000000006publicexample");if(l.state!=="valid")throw Error(l.state);
 await h.p.applyPlan(L.planProcedureRecovery(h.files(),author,{path:note,action:"adopt-edit",headHash:l.head.hash,at:new Date().toISOString(),reason:"Reviewed"}));assert.equal(state(h),"current");
 fs.appendFileSync(h.abs(setupNote),"\nChanged\n");await h.p.applyPlan(referencePlan(h));assert.equal(state(h),"current");
 const next=planOf(h,await propose(h,"step-0006")),before=[...h.files()];fs.mkdirSync(path.join(h.root,".git"));
 await assert.rejects(h.p.applyPlan(next),/enrollment required/);assert.deepEqual([...h.files()],before);
});
