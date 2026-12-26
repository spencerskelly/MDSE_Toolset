import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
import {buildIndex} from "../src/index.ts";
import {readNativeDefinition} from "../src/native_definition.ts";
import type {NativeProcedure} from "../src/native_definition.ts";
import * as F from "../src/flows.ts";
import * as V from "../src/validation_planning.ts";
import * as L from "../src/native_lineage.ts";
import {txExecute} from "../../core/src/transaction.ts";
const root=new URL("../../../testing/fixtures/public-buck-example/vault/Model/",import.meta.url);
const fixture=()=>new Map<string,string>(readdirSync(root).filter(n=>n.endsWith(".md")).map(n=>["Model/"+n,readFileSync(new URL(encodeURIComponent(n),root),"utf8")]));
const typed="Model/Ripple procedure.md",plain="Model/Regulation procedure.md",setup="Model/Bench setup.md",author="trainingauthor",def=F.flowDef("VCS")!;
let tick=0;const now=()=>new Date(Date.UTC(2026,11,26,8,0,tick++));
type Files=Map<string,string>;
const uid=(f:Files,p:string)=>buildIndex(f).notes.get(p)!.uid;
const read=(f:Files,p:string)=>{const r=readNativeDefinition(f.get(p)!,buildIndex(f).notes.get(p)!);assert.equal(r.state,"valid");return (r as {value:NativeProcedure}).value;};
const status=(f:Files,p=typed)=>L.procedureLineageStatus(f,p);
const head=(f:Files,p=typed)=>{const l=status(f,p).lineage;if(l.state!=="valid")throw Error("Expected retained history: "+status(f,p).reason);return l.head;};
/** Start a fresh revision, edit it, check every section and save it exactly as the panel does. */
function propose(f:Files,path:string,edit:(r:F.FlowRecord)=>void,by=author,seed=true){
 let r=F.startFlow(def,buildIndex(f),path,by,now(),F.listFlows(f).map(x=>x.rec));
 assert.equal(F.captureDefinitionContext(r,f,now()),"");
 Object.assign(r.vals,{"rs.type":"Other","rs.stmt":"Public training only","vcs.kind":"Procedure","vcs.intent":"Revise existing definition","vcs.name":buildIndex(f).notes.get(path)!.title,"vcs.owner":"Training reviewer","vcs.gaps":"Unqualified","vcs.next":"Review native draft definition"});
 if(seed){for(const k of ["vcs.source","vcs.applicability"])delete r.vals[k];assert.equal(F.seedNativeProcedureRevision(r,f),"");}
 edit(r);
 for(const key of ["driving-reason","define-scope","define-reusable-content","record-review-handoff"]){
  const out=F.submitSection(def,r,key,by,now());if("error" in out)throw Error(out.error);r=out.rec;
 }
 const save=F.planSaveFlow(def,r,f);assert.deepEqual(save.problems,[]);f.set(save.writes[0]!.path,save.writes[0]!.after);return r;
}
const step=(id:string,action="Added "+id)=>({stepId:id,state:"Active",action,expected:"Observed",dependency:"",evidence:"Note"});
function plan(f:Files,r:F.FlowRecord,by=author){
 const p=F.nativeDraftPreview(r,f);if("error" in p)return {problems:[p.error],writes:[] as {path:string;before:string|null;after:string}[]};
 return F.planReviewedRequirementDraft(f,by,{proposalPath:p.proposalPath,proposalHash:p.proposalHash,sourceHash:p.sourceHash,afterHash:F.flowDraftBaseline(p.after)!});
}
const apply=(f:Files,writes:readonly {path:string;before:string|null;after:string}[])=>{for(const w of writes){assert.equal(f.get(w.path)??null,w.before);f.set(w.path,w.after);}};
function applied(f:Files,r:F.FlowRecord){const p=plan(f,r);assert.deepEqual(p.problems,[]);apply(f,p.writes);return p.writes;}
const firstEncoding=(r:F.FlowRecord)=>{Object.assign(r.vals,{"vcs.applicability":"Fictional","vcs.source":"Observe","vcs.entry":"Reviewed","vcs.exit":"Recorded","vcs.safety":"No hardware"});r.rows.vcsSteps=[step("step-0001")];};

test("successive guarded revisions retain identity, order, pins, withdrawals and exact predecessors",()=>{
 const f=fixture(),original=f.get(typed)!,others=new Map([...f].filter(([p])=>p!==typed)),old=read(f,typed);
 assert.equal(status(f).state,"none");
 const r1=propose(f,typed,r=>{r.rows.vcsSteps!.push(step("step-0004"));}),w1=applied(f,r1);
 assert.deepEqual(w1.map(w=>w.path),["_ops/DefinitionHistory/"+uid(f,typed)+"/v0001.md",typed]);
 assert.equal(head(f).witness.predecessor,"Unwitnessed typed section");assert.equal(head(f).witness.before.content,original);
 // Prose may change between versions; the section may not.
 f.set(typed,f.get(typed)!.replace("Existing text must remain intact.","Existing text must remain intact. Later context."));assert.equal(status(f).state,"current");
 const second=f.get(typed)!,r2=propose(f,typed,r=>{r.rows.vcsSteps!.find(s=>s.stepId==="step-0003")!.state="Withdrawn";r.rows.vcsSteps!.push(step("step-0005"));});
 applied(f,r2);const v=read(f,typed);
 assert.deepEqual(v.order,["step-0001","step-0004","step-0005"]);assert.deepEqual(v.refs,old.refs);
 for(const id of ["step-0002","step-0003"]){const a=v.steps.find(s=>s.id===id)!;assert.deepEqual({...a,state:""},{...old.steps.find(s=>s.id===id)!,state:""});assert.equal(a.state,"Withdrawn");}
 const l=status(f);assert.equal(l.state,"current");assert.equal(l.lineage.state==="valid"&&l.lineage.entries.length,2);
 assert.equal(head(f).witness.before.content,second);assert.equal(head(f).witness.after.content,f.get(typed));
 assert.equal(head(f).witness.proposal!.content,f.get(F.flowPath(r2.flowId)));assert.equal(L.highestProcedureMember(l.lineage),"step-0005");
 for(const [p,t] of others)assert.equal(f.get(p),t,p);
 // Human text around the section is untouched.
 assert.equal(f.get(typed)!.slice(0,f.get(typed)!.indexOf("## MDSE")),second.slice(0,second.indexOf("## MDSE")));
 assert.equal(buildIndex(f).notes.size,10); // retained records never become model notes
});
test("later proposals cannot reuse, resurrect, reorder, drop or repin members",()=>{
 const f=fixture();applied(f,propose(f,typed,r=>{r.rows.vcsSteps!.find(s=>s.stepId==="step-0003")!.state="Withdrawn";r.rows.vcsSteps!.push(step("step-0004"));}));
 const rejects=(edit:(r:F.FlowRecord)=>void,why:RegExp)=>{const c=new Map(f),r=propose(c,typed,edit),p=plan(c,r);assert.equal(p.writes.length,0);assert.match(p.problems.join(),why);};
 const at=(r:F.FlowRecord,id:string)=>r.rows.vcsSteps!.find(s=>s.stepId===id)!;
 rejects(r=>{at(r,"step-0003").state="Active";},/Withdrawn member/);
 rejects(r=>{at(r,"step-0002").action="Rewritten";},/Withdrawn member/);
 rejects(r=>{r.rows.vcsSteps=r.rows.vcsSteps!.filter(s=>s.stepId!=="step-0002");},/withdraw rather than delete/);
 rejects(r=>{r.rows.vcsSteps!.push(step("step-0009"));},/consecutive/);
 rejects(r=>{r.rows.vcsSteps!.reverse();},/order/);
 rejects(r=>{r.rows.vcsRefs![0]!.reason="Different purpose";},/reference context/);
 rejects(()=>{},/No Procedure change/);
});
test("stale and conflicting proposals are rejected; an applied proposal is frozen",()=>{
 const f=fixture(),a=propose(f,typed,r=>{r.rows.vcsSteps!.push(step("step-0004","A"));}),b=propose(f,typed,r=>{r.rows.vcsSteps!.push(step("step-0004","B"));});
 assert.notEqual(a.flowId,b.flowId);assert.deepEqual(plan(f,b).problems,[]);
 const writes=applied(f,a);assert.ok(plan(f,b).problems.length);assert.ok(plan(f,a).problems.length);
 const edited=structuredClone(a);edited.vals["vcs.gaps"]="Changed later";assert.match(F.planSaveFlow(def,edited,f).problems.join(),/retained evidence for Procedure version 1/);
 // Undo returns the exact source bytes, yet neither old proposal may be replayed on the advanced history.
 apply(f,L.planProcedureUndo(f,writes,author,now().toISOString()));
 assert.match(plan(f,b).problems.join(),/history changed/i);assert.match(plan(f,a).problems.join(),/history changed/i);
 // Losing the history also holds a proposal that was based on it.
 const c=propose(f,typed,r=>{r.rows.vcsSteps!.push(step("step-0005"));});assert.deepEqual(plan(f,c).problems,[]);
 for(const p of [...f.keys()])if(L.isDefinitionHistoryPath(p))f.delete(p);assert.match(plan(f,c).problems.join(),/history changed/i);
});
test("Undo restores exact bytes, appends evidence and keeps undone member IDs reserved",()=>{
 const f=fixture(),original=f.get(typed)!,w=applied(f,propose(f,typed,r=>{r.rows.vcsSteps!.push(step("step-0004"));})),version=f.get(w[0]!.path);
 apply(f,L.planProcedureUndo(f,w,"otherperson",now().toISOString()));
 assert.equal(f.get(typed),original);assert.equal(f.get(w[0]!.path),version);assert.equal(status(f).state,"current");assert.equal(head(f).witness.event,"Undo");assert.equal(head(f).witness.author,"otherperson");
 const reuse=propose(f,typed,r=>{r.rows.vcsSteps!.push(step("step-0004","Different meaning"));});assert.match(plan(f,reuse).problems.join(),/consecutive/);
 applied(f,propose(f,typed,r=>{assert.equal(r.vals["vcs.nativeLineageMember"],"step-0004");r.rows.vcsSteps!.push(step("step-0005"));}));
 assert.deepEqual(read(f,typed).order,["step-0001","step-0003","step-0005"]);
 assert.throws(()=>L.planProcedureUndo(f,w,author,now().toISOString()),/later Procedure version/);
});
test("first encoding is version 1; after Undo its members stay reserved for the plain note",()=>{
 const f=fixture(),original=f.get(plain)!,r=propose(f,plain,firstEncoding,author,false),w=applied(f,r);
 assert.equal(head(f,plain).witness.event,"First encoding");assert.equal(head(f,plain).witness.predecessor,"Unstructured note");
 apply(f,L.planProcedureUndo(f,w,author,now().toISOString()));assert.equal(f.get(plain),original);
 assert.match(plan(f,r).problems.join(),/history changed/i);
 const again=propose(f,plain,x=>{firstEncoding(x);x.rows.vcsSteps=[step("step-0002")];});applied(f,again);
 assert.equal(status(f,plain).state,"current");assert.deepEqual(read(f,plain).order,["step-0002"]);
});
test("any later change to retained evidence is detected and holds further revision",()=>{
 const f=fixture();for(const id of ["step-0004","step-0005"])applied(f,propose(f,typed,r=>{r.rows.vcsSteps!.push(step(id));}));
 const dir="_ops/DefinitionHistory/"+uid(f,typed)+"/",v1=dir+"v0001.md",v2=dir+"v0002.md";
 const held=(change:(c:Files)=>void,why:RegExp)=>{const c=new Map(f);change(c);const s=status(c);assert.ok(["held","modified","interrupted"].includes(s.state),s.state);assert.match(s.reason,why);
  const r=F.startFlow(def,buildIndex(c),typed,author,now(),[]);F.captureDefinitionContext(r,c,now());Object.assign(r.vals,{"vcs.kind":"Procedure","vcs.intent":"Revise existing definition"});assert.match(F.seedNativeProcedureRevision(r,c),why);};
 const edit=(p:string,a:string,b:string)=>(c:Files)=>{assert.ok(c.get(p)!.includes(a));c.set(p,c.get(p)!.replace(a,b));};
 held(edit(v1,"Added step-0004","Edited step-0004"),/changed after/);held(edit(v1,"Do not edit","Edit freely"),/changed after/);held(edit(v2,"trainingauthor","someoneelse---"),/changed after/);
 held(c=>{c.delete(v1);},/missing/);held(c=>{c.set(dir+"v0002 (conflict).md",c.get(v2)!);},/unexpected/);held(c=>{c.set(v2,c.get(v1)!);},/changed after/);
 // A self-consistent rewrite of an older version still breaks the next link.
 held(c=>{const w=L.parseProcedureWitness(c.get(v1)!)!;c.set(v1,L.renderProcedureWitness({...w,author:"someoneelse"}));},/does not follow/);
 held(c=>{c.delete(v2);},/outside the reviewed/);
 held(edit(typed,"Added step-0005","Hand edit"),/outside the reviewed/);held(edit(typed,'"state": "Withdrawn"','"state": "Active"'),/outside the reviewed/);
 const flow=[...f.keys()].find(p=>p.startsWith("_ops/Flows/"))!;held(edit(flow,"Public training only","Rewritten reason"),/proposal changed after Apply/);
 // Line-ending conversion of shared records is not an edit.
 const crlf=new Map([...f].map(([p,t])=>p.startsWith("_ops/")?[p,t.replace(/\n/g,"\r\n")]:[p,t]));assert.equal(status(crlf).state,"current");
 assert.equal(L.definitionHistoryWriteIssue([{path:v1,before:null,after:"x"}]),"");
 for(const w of [{path:v1,before:"x",after:"y"},{path:v1.toUpperCase(),before:"x",after:null},{path:v1,before:null,after:null}])assert.match(L.definitionHistoryWriteIssue([w]),/cannot be overwritten/);
});
test("explicit recovery restores a changed section, a changed or missing proposal and nothing else",()=>{
 const f=fixture(),r=propose(f,typed,x=>{x.rows.vcsSteps!.push(step("step-0004"));});applied(f,r);
 const good=f.get(typed)!,flow=F.flowPath(r.flowId),proposal=f.get(flow)!,hash=head(f).hash,at=now().toISOString();
 const recover=(c:Files,action:L.LineageRecoveryPin["action"],by=author)=>L.planProcedureRecovery(c,by,{path:typed,action,headHash:hash,at,...(action==="restore-proposal"?{proposalPath:flow}:{})});
 for(const damage of [good.replace("Added step-0004","Hand edit"),good.replace('"schema": 1','"schema": 1,, broken'),good.replace(/## MDSE native definition[\s\S]*?\n```\n/,"")]){
  const c=new Map(f);c.set(typed,damage.replace("## Existing procedure","Later prose.\n\n## Existing procedure"));assert.equal(status(c).state,"modified");
  const p=recover(c,"restore-section");assert.deepEqual(p.problems,[]);assert.equal(p.writes.length,1);apply(c,p.writes);assert.equal(status(c).state,"current");assert.match(c.get(typed)!,/Later prose\./);
 }
 const twice=new Map(f);twice.set(typed,good+good.slice(good.indexOf("## MDSE")));assert.match(recover(twice,"restore-section").problems.join(),/manually/);
 for(const change of [(c:Files)=>c.set(flow,proposal.replace("Unqualified","Edited")),(c:Files)=>c.delete(flow)]){
  const c=new Map(f);change(c);const p=recover(c,"restore-proposal");assert.deepEqual(p.problems,[]);apply(c,p.writes);assert.equal(c.get(flow),proposal);assert.equal(status(c).state,"current");
 }
 const other=new Map(f);other.set(flow,proposal.replaceAll(r.guid,"20260101000000000someoneelse-"));assert.match(recover(other,"restore-proposal").problems.join(),/Another flow/);
 for(const action of ["complete","withdraw","restore-section","restore-proposal"] as const)assert.ok(recover(f,action).problems.length,action);
 assert.ok(L.planProcedureRecovery(f,author,{path:typed,action:"restore-section",headHash:"0".repeat(64),at}).problems.length);
});
test("interrupted writes compensate or stay visible, then complete or withdraw explicitly",async()=>{
 const run=async(f:Files,writes:readonly {path:string;before:string|null;after:string|null}[],failAt:number,policy:"hold"|"guarded-compensation")=>{
  let n=0;const adapter={read:async(p:string)=>f.get(p)??null,equal:(a:string,b:string)=>a===b,prepare:async()=>{},finish:async()=>{},
   compareWrite:async(p:string,before:string|null,next:string|null)=>{assert.equal(f.get(p)??null,before);if(n++===failAt)throw Error("Injected interruption");if(next===null)f.delete(p);else f.set(p,next);}};
  await assert.rejects(txExecute(adapter,{id:"TX-1",actor:author,context:"test",capability:"test",at:now().toISOString()},writes,policy),/Injected/);
 };
 const base=fixture(),r=propose(base,typed,x=>{x.rows.vcsSteps!.push(step("step-0004"));}),writes=plan(base,r).writes,original=base.get(typed)!;
 const compensated=new Map(base);await run(compensated,writes,1,"guarded-compensation");assert.deepEqual([...compensated],[...base]);applied(compensated,r);
 const none=new Map(base);await run(none,writes,0,"hold");assert.equal(status(none).state,"none");
 const f=new Map(base);await run(f,writes,1,"hold");assert.equal(f.get(typed),original);assert.equal(status(f).state,"interrupted");assert.ok(plan(f,r).problems.length);
 const pin=(action:L.LineageRecoveryPin["action"]):L.LineageRecoveryPin=>({path:typed,action,headHash:head(f).hash,at:now().toISOString()});
 const complete=new Map(f),p=L.planProcedureRecovery(complete,author,pin("complete"));assert.deepEqual(p.problems,[]);apply(complete,p.writes);assert.equal(complete.get(typed),writes[1]!.after);assert.equal(status(complete).state,"current");
 assert.match(L.planProcedureRecovery(f,"otherperson",pin("complete")).problems.join(),/recorded author/);
 const drift=new Map(f);drift.set(setup,drift.get(setup)!+"\nChanged.\n");assert.match(L.planProcedureRecovery(drift,author,pin("complete")).problems.join(),/changed source/);
 const w=L.planProcedureRecovery(drift,"otherperson",pin("withdraw"));assert.deepEqual(w.problems,[]);apply(drift,w.writes);assert.equal(drift.get(typed),original);assert.equal(status(drift).state,"current");assert.equal(head(drift).witness.event,"Undo");
 // An interrupted Undo completes to the exact restored note.
 const undo=L.planProcedureUndo(complete,writes,author,now().toISOString());await run(complete,undo,1,"hold");assert.equal(status(complete).state,"interrupted");
 const q=L.planProcedureRecovery(complete,author,{path:typed,action:"complete",headHash:head(complete).hash,at:now().toISOString()});assert.deepEqual(q.problems,[]);apply(complete,q.writes);assert.equal(complete.get(typed),original);assert.equal(status(complete).state,"current");
});
test("0.20.170 drafts keep their behavior: first encoding applies, seeded revision stays preview-only",()=>{
 const f=fixture(),r=propose(f,typed,x=>{for(const k of ["vcs.nativeLineageHead","vcs.nativeLineageMember"])delete x.vals[k];x.rows.vcsSteps!.push(step("step-0004"));});
 const p=F.nativeDraftPreview(r,f);assert.ok(!("error" in p)&&p.previewOnly&&!p.history);assert.match(plan(f,r).problems.join(),/preview-only/);
 const saved=F.parseFlowNote(f.get(F.flowPath(r.flowId))!)!;saved.vals["vcs.nativeLineageHead"]="unwitnessed";
 for(const s of F.flowSections(def).filter(F.submittable).slice(1))assert.equal(F.sectionState(def,saved,s),"stale"); // cannot be upgraded without a new check
});
test("CRLF Procedure keeps its line endings through revision, Undo and history checks",()=>{
 const f=fixture();f.set(typed,f.get(typed)!.replace(/\n/g,"\r\n"));const original=f.get(typed)!;
 const w=applied(f,propose(f,typed,r=>{r.rows.vcsSteps!.push(step("step-0004"));}));assert.ok(!/[^\r]\n/.test(f.get(typed)!));assert.equal(status(f).state,"current");
 apply(f,L.planProcedureUndo(f,w,author,now().toISOString()));assert.equal(f.get(typed),original);assert.equal(status(f).state,"current");
});
test("any registered author can adopt a reviewed outside edit; member rules and evidence stay intact",()=>{
 const f=fixture();applied(f,propose(f,typed,r=>{r.rows.vcsSteps!.find(s=>s.stepId==="step-0003")!.state="Withdrawn";r.rows.vcsSteps!.push(step("step-0004"));}));
 const good=f.get(typed)!,v1=head(f),other="otherperson";
 const adopt=(c:Files,by=other,reason:string|undefined="Typo corrected by hand",headHash=head(c).hash)=>L.planProcedureRecovery(c,by,{path:typed,action:"adopt-edit",headHash,at:now().toISOString(),...(reason===undefined?{}:{reason})});
 const edit=(a:string,b:string)=>{assert.ok(good.includes(a));const c=new Map(f);c.set(typed,good.replace(a,b));return c;};
 const c=edit("Added step-0004","Corrected step-0004"),edited=c.get(typed)!,before=new Map(c),pending=propose(new Map(f),typed,r=>{r.rows.vcsSteps!.push(step("step-0005"));});
 assert.equal(status(c).state,"modified");const p=adopt(c);assert.deepEqual(p.problems,[]);assert.equal(p.writes.length,1);assert.ok(L.isDefinitionHistoryPath(p.writes[0]!.path));apply(c,p.writes);
 for(const [k,t] of before)assert.equal(c.get(k),t,k);
 const w=head(c).witness;assert.equal(status(c).state,"current");assert.equal(w.event,"Adopted edit");assert.equal(w.author,other);assert.equal(w.reason,"Typo corrected by hand");assert.equal(w.proposal,null);assert.equal(w.before.content,good);assert.equal(w.after.content,edited);assert.equal(w.priorWitness,v1.hash);
 assert.match(c.get(p.writes[0]!.path)!,/does not know who made it/);
 // A draft based on the version before adoption is stale; a fresh one continues normally.
 c.set(F.flowPath(pending.flowId),F.planSaveFlow(def,pending,f).writes[0]!.after);assert.ok(plan(c,pending).problems.length);c.delete(F.flowPath(pending.flowId));
 applied(c,propose(c,typed,r=>{r.rows.vcsSteps!.push(step("step-0005"));}));assert.equal(status(c).state,"current");assert.equal(head(c).witness.sequence,3);
 // Tampering with the recorded reason is detected.
 const bad=new Map(c),v2=p.writes[0]!.path;bad.set(v2,bad.get(v2)!.replaceAll("Typo corrected","Reason rewritten"));assert.match(status(bad).reason,/changed after it was recorded/);
 const rejects=(c:Files,why:RegExp)=>{assert.equal(status(c).state,"modified");const p=adopt(c);assert.equal(p.writes.length,0);assert.match(p.problems.join(),why);};
 rejects(edit('"state": "Withdrawn"','"state": "Active"'),/cannot be read exactly|must remain unchanged|cannot be adopted/);
 rejects(edit("Record automatic acceptance verdict","Rewritten withdrawn text"),/must remain unchanged/);
 rejects(edit('"schema": 1','"schema": 1,, broken'),/cannot be read exactly/);
 rejects(new Map(f).set(typed,good.replace(/## MDSE native definition[\s\S]*?\n```\n/,"")),/missing or cannot be read/);
 const renumber=new Map(f);renumber.set(typed,good.replaceAll("step-0004","step-0006"));rejects(renumber,/Retain prior member step-0004/);
 const drift=edit("Added step-0004","Corrected");drift.set(setup,drift.get(setup)!+"\nChanged.\n");rejects(drift,/changed source/);
 for(const r of [undefined,""," padded ","x".repeat(2001)])if(r===undefined)assert.match(L.planProcedureRecovery(edit("Added step-0004","Corrected"),other,{path:typed,action:"adopt-edit",headHash:v1.hash,at:now().toISOString()}).problems.join(),/reason/);else assert.match(adopt(edit("Added step-0004","Corrected"),other,r).problems.join(),/reason/);
 assert.match(adopt(edit("Added step-0004","Corrected"),"").problems.join(),/Registered author/);
 assert.match(adopt(edit("Added step-0004","Corrected"),other,"x","0".repeat(64)).problems.join(),/history changed/);
 assert.match(adopt(f).problems.join(),/No outside Procedure edit/);
});
test("adoption after Undo cannot reuse the undone member and never starts history by itself",()=>{
 const f=fixture(),original=f.get(typed)!,w=applied(f,propose(f,typed,r=>{r.rows.vcsSteps!.push(step("step-0004"));})),withFour=f.get(typed)!;
 apply(f,L.planProcedureUndo(f,w,author,now().toISOString()));assert.equal(f.get(typed),original);
 const adopt=(text:string)=>{const c=new Map(f);c.set(typed,text);assert.equal(status(c).state,"modified");return L.planProcedureRecovery(c,author,{path:typed,action:"adopt-edit",headHash:head(c).hash,at:now().toISOString(),reason:"Reviewed"});};
 assert.match(adopt(withFour.replace("Added step-0004","Different step")).problems.join(),/consecutive after the highest/);
 assert.deepEqual(adopt(withFour.replaceAll("step-0004","step-0005")).problems,[]);
 const g=fixture();g.set(typed,g.get(typed)!.replace("Configuration recorded","Edited"));assert.equal(status(g).state,"none");
 assert.match(L.planProcedureRecovery(g,author,{path:typed,action:"adopt-edit",headHash:"0".repeat(64),at:now().toISOString(),reason:"x"}).problems.join(),/No retained/);
 // An encoding undone back to plain text has no typed predecessor to adopt onto.
 const h=fixture(),x=applied(h,propose(h,plain,firstEncoding,author,false)),encoded=h.get(plain)!;apply(h,L.planProcedureUndo(h,x,author,now().toISOString()));h.set(plain,encoded.replaceAll("step-0001","step-0002").replace("Fictional","Hand written"));
 assert.equal(status(h,plain).state,"modified");assert.match(L.planProcedureRecovery(h,author,{path:plain,action:"adopt-edit",headHash:head(h,plain).hash,at:now().toISOString(),reason:"x"}).problems.join(),/no typed section/);
});
test("a changed reference is updated only after comparing the exact earlier note, one reference per version",()=>{
 const f=fixture(),old=f.get(setup)!;applied(f,propose(f,typed,r=>{r.rows.vcsSteps!.push(step("step-0004"));}));
 assert.deepEqual(head(f).witness.references!.map(r=>[r.path,r.content]),[[setup,old]]);assert.deepEqual(L.procedureReferenceReviews(f,typed),[]);
 const before=read(f,typed),first=head(f).hash,update=(c:Files,extra:Partial<L.LineageRecoveryPin>={},by="otherperson")=>{const l=status(c).lineage;return L.planProcedureRecovery(c,by,{path:typed,action:"replace-reference",headHash:l.state==="valid"?l.head.hash:"unwitnessed",at:now().toISOString(),reason:"Wiring text only; steps unaffected",refUid:uid(c,setup),...extra});};
 assert.match(update(f).problems.join(),/current or is not used/);
 f.set(setup,old+"\nNew connector.\n");
 // The change blocks an ordinary revision and is never accepted silently.
 const r=F.startFlow(def,buildIndex(f),typed,author,now(),F.listFlows(f).map(x=>x.rec));F.captureDefinitionContext(r,f,now());Object.assign(r.vals,{"vcs.kind":"Procedure","vcs.intent":"Revise existing definition"});assert.match(F.seedNativeProcedureRevision(r,f),/changed source.*Review and update/);
 const review=L.procedureReferenceReviews(f,typed);assert.equal(review.length,1);assert.equal(review[0]!.before.content,old);assert.equal(review[0]!.after!.content,f.get(setup));assert.equal(review[0]!.issue,"");
 for(const reason of [undefined,""," padded "])assert.match(update(f,{reason} as Partial<L.LineageRecoveryPin>).problems.join(),/still applies/);
 assert.match(update(f,{},"").problems.join(),/Registered author/);assert.match(update(f,{headHash:"0".repeat(64)}).problems.join(),/history changed/i);assert.match(update(f,{refUid:"other"}).problems.join(),/not used/);
 const snapshot=new Map(f),p=update(f);assert.deepEqual(p.problems,[]);assert.equal(p.writes.length,2);apply(f,p.writes);
 const w=head(f).witness,after=read(f,typed);assert.equal(status(f).state,"current");assert.equal(w.event,"Reference update");assert.equal(w.author,"otherperson");assert.equal(w.priorWitness,first);assert.equal(w.reference!.before.content,old);assert.equal(w.reference!.after.content,f.get(setup));assert.equal(w.references,undefined);
 assert.deepEqual({...after,refs:[]},{...before,refs:[]});assert.equal(after.refs[0]!.purpose,before.refs[0]!.purpose);assert.notEqual(after.refs[0]!.sha256,before.refs[0]!.sha256);
 for(const [k,t] of snapshot)if(k!==typed)assert.equal(f.get(k),t,k);
 // Undo returns to the earlier exact note, where the change is again visible and can be reviewed again.
 const u=new Map(f);apply(u,L.planProcedureUndo(u,p.writes,author,now().toISOString()));assert.equal(u.get(typed),snapshot.get(typed));assert.equal(L.procedureReferenceReviews(u,typed).length,1);assert.deepEqual(update(u).problems,[]);
 applied(f,propose(f,typed,x=>{x.rows.vcsSteps!.push(step("step-0005"));}));assert.equal(head(f).witness.sequence,3);assert.equal(head(f).witness.references,undefined);
 // A rewritten comparison, or an update that also touches a step, is not valid history.
 const v2=p.writes[0]!.path,bad=new Map(f);bad.set(v2,bad.get(v2)!.replaceAll("New connector","No change"));assert.match(status(bad).reason,/changed after it was recorded/);
 const forged=new Map(snapshot),note=p.writes[1]!.after.replace("Added step-0004","Slipped in"),sha=L.parseProcedureWitness(p.writes[0]!.after)!;
 const image={sha256:F.flowDraftBaseline(note)!,content:note};forged.set(v2,L.renderProcedureWitness({...sha,after:image}));forged.set(typed,note);assert.match(status(forged).reason,/only the reviewed reference/);
});
test("without retained text the exact backup copy is required; a renamed note keeps its identity",()=>{
 const f=fixture(),old=f.get(setup)!,refUid=uid(f,setup);f.set(setup,old+"\nChanged before any version.\n");
 const update=(c:Files,extra:Partial<L.LineageRecoveryPin>={})=>L.planProcedureRecovery(c,author,{path:typed,action:"replace-reference",headHash:"unwitnessed",at:now().toISOString(),reason:"Checked",refUid,...extra});
 assert.equal(L.procedureReferenceReviews(f,typed)[0]!.before.content,null);
 assert.match(update(f).problems.join(),/not retained/);assert.match(update(f,{priorText:old+" "}).problems.join(),/not retained/);
 const c=new Map(f),p=update(c,{priorText:old.replace(/\n/g,"\r\n")});assert.deepEqual(p.problems,[]);apply(c,p.writes);assert.equal(status(c).state,"current");assert.equal(head(c).witness.predecessor,"Unwitnessed typed section");assert.equal(head(c).witness.reference!.before.content,old);
 applied(c,propose(c,typed,r=>{r.rows.vcsSteps!.push(step("step-0004"));}));
 const moved=fixture(),to="Model/Bench setup renamed.md";moved.delete(setup);moved.set(to,old);const q=update(moved);assert.deepEqual(q.problems,[]);apply(moved,q.writes);assert.equal(read(moved,typed).refs[0]!.path,to);assert.equal(status(moved).state,"current");
 for(const change of [(m:Files)=>m.delete(setup),(m:Files)=>m.set("Model/Copy.md",m.get(setup)!),(m:Files)=>m.set(setup,old.replace(/^status: .*$/m,"status: Retired"))]){
  const m=fixture();change(m);assert.match(L.procedureReferenceReviews(m,typed)[0]!.issue,/cannot be replaced here/);assert.match(update(m,{priorText:old}).problems.join(),/cannot be replaced here/);
 }
});
test("two changed references stay separate, and an interrupted update completes or withdraws",()=>{
 const f=fixture(),other="Model/Example regulator.md";
 applied(f,propose(f,typed,r=>{const n=V.validationDefinitionCatalog(f).find(x=>x.path===other)!;r.rows.vcsRefs!.push({...n,state:"Active",reason:"Item under test"});}));
 for(const p of [setup,other])f.set(p,f.get(p)!+"\nChanged.\n");
 assert.equal(L.procedureReferenceReviews(f,typed).length,2);
 const pin=(p:string)=>({path:typed,action:"replace-reference" as const,headHash:head(f).hash,at:now().toISOString(),reason:"Checked",refUid:uid(f,p)});
 const one=L.planProcedureRecovery(f,author,pin(setup));assert.deepEqual(one.problems,[]);
 const cut=new Map(f);cut.set(one.writes[0]!.path,one.writes[0]!.after);assert.equal(status(cut).state,"interrupted");
 const act=(c:Files,action:"complete"|"withdraw")=>{const p=L.planProcedureRecovery(c,author,{path:typed,action,headHash:head(c).hash,at:now().toISOString()});assert.deepEqual(p.problems,[]);apply(c,p.writes);assert.equal(status(c).state,"current");return c;};
 assert.equal(act(new Map(cut),"complete").get(typed),one.writes[1]!.after);assert.equal(act(new Map(cut),"withdraw").get(typed),f.get(typed));
 apply(f,one.writes);assert.deepEqual(L.procedureReferenceReviews(f,typed).map(r=>r.after!.path),[other]);
 // An interrupted Undo of a reference update can also be completed.
 const undo=L.planProcedureUndo(f,one.writes,author,now().toISOString()),half=new Map(f);half.set(undo[0]!.path,undo[0]!.after);assert.equal(act(half,"complete").get(typed),one.writes[1]!.before);
 apply(f,L.planProcedureRecovery(f,author,pin(other)).writes);assert.deepEqual(L.procedureReferenceReviews(f,typed),[]);applied(f,propose(f,typed,r=>{r.rows.vcsSteps!.push(step("step-0004"));}));
});
