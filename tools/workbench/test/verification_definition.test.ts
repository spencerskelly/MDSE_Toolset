import test from "node:test";
import assert from "node:assert/strict";
import {buildIndex} from "../src/index.ts";
import * as F from "../src/flows.ts";
import * as FU from "../src/flows_ui.ts";
import {validationDefinitionCatalog,validationDefinitionSelect,validationDefinitionProblems,validationDefinitionSourceIssue} from "../src/validation_planning.ts";
import {planWorkRequest,parseWorkRequest,validateRequestFlowWrite} from "../src/work_requests.ts";
const author="engineer-test",now=new Date("2026-12-25T20:00:00Z"),def=F.flowDef("VCS")!;
const req="Model/R.md",setup="Model/S.md",proc="Model/P.md",vc="Model/V.md";
function n(type:string,id:string,body="",status="Draft"){return "---\ntype: "+type+"\nid: "+id+"\nuid: uid-"+id+"\nstatus: "+status+"\n---\n# "+id+"\n"+body+"\n";}
const fixture=()=>new Map([[req,n("Requirement","REQ-1","## Requirement\nSynthetic objective")],[setup,n("Setup","SETUP-1","## Capabilities\nRange not defined\n## Equipment\nFixture")],[proc,n("Procedure","PROC-1","## Procedure\nExisting procedure")],[vc,n("Verification","VER-1","## Acceptance criteria\nExisting criterion")]]);
function draft(f:Map<string,string>,p=req){const r=F.startFlow(def,buildIndex(f),p,author,now,[]);assert.equal(F.captureDefinitionContext(r,f,now),"");return r;}
function select(r:F.FlowRecord,f:Map<string,string>,p:string){const c=validationDefinitionCatalog(f).find(x=>x.path===p)!;assert.ok(c);assert.equal(validationDefinitionSelect(r,f,p,c.hash),"");r.rows.vcsRefs!.at(-1)!.reason="Engineer reviewed applicability";}
function filled(r:F.FlowRecord,key:string){const s=F.flowSections(def).find(x=>x.key===key)!;for(const b of s.blocks)if(F.flowShown(def,r,b))for(const f of b.fields??[])if(f.req&&!r.vals[f.id])r.vals[f.id]=f.opts?.find(x=>x)||"reviewed input";}
function submit(r:F.FlowRecord,key:string){filled(r,key);const out=F.submitSection(def,r,key,author,now);if("error" in out)throw Error(out.error);return out.rec;}
test("one native catalog captures exact refs, excludes retired and duplicate UID, never creates relationship",()=>{
 const f=fixture();f.set("Model/Retired.md",n("Setup","SETUP-2","","Retired"));f.set("Model/Duplicate.md",f.get(proc)!);
 const cat=validationDefinitionCatalog(f);assert.deepEqual(cat.map(p=>p.path).sort(),[req,setup,vc].sort());assert.match(cat.find(p=>p.path===setup)!.details,/Range not defined/);
 const r=draft(f);select(r,f,setup);assert.match(validationDefinitionSelect(r,f,setup,cat.find(p=>p.path===setup)!.hash),/active reference/);
 assert.equal(r.validationBases![0]!.links.length,0);assert.equal(r.rows.vcsRefs![0]!.state,"Active");assert.equal(f.size,6);
});
test("verification content validates conditional numerical and qualitative rules; draft never closes",()=>{
 const f=fixture();let r=draft(f);r.vals["vcs.kind"]="Verification case";r.vals["vcs.intent"]="New definition";select(r,f,proc);select(r,f,setup);
 r=submit(r,"driving-reason");r=submit(r,"define-scope");filled(r,"define-reusable-content");
 r.rows.vcsCriteria=[{requirementUid:"uid-REQ-1",kind:"Numeric",quantity:"Voltage",condition:"Condition A",min:"10",max:"5",method:"Instrument",source:"Requirement"}];
 assert.match(validationDefinitionProblems(r,"define-reusable-content").join(),/Criterion 1/);
 r.rows.vcsCriteria[0]!.unit="V";r.rows.vcsCriteria[0]!.unitBasis="Requirement specifies V; engineer reviewed";r.rows.vcsCriteria[0]!.max="15";assert.deepEqual(validationDefinitionProblems(r,"define-reusable-content"),[]);
 r.rows.vcsCriteria.push({requirementUid:"uid-REQ-1",kind:"Qualitative",quantity:"Observation",condition:"Condition A",expected:"Observed",method:"Inspection",source:"Requirement",unit:"V"});
 assert.match(validationDefinitionProblems(r,"define-reusable-content").join(),/Criterion 2/);
 delete r.rows.vcsCriteria[1]!.unit;r.rows.vcsCriteria[1]!.requirementUid="other";assert.match(validationDefinitionProblems(r,"define-reusable-content").join(),/Criterion 2/);r.rows.vcsCriteria[1]!.requirementUid="uid-REQ-1";r=submit(r,"define-reusable-content");r=submit(r,"record-review-handoff");
 assert.equal(r.status,"open");const plan=F.planSaveFlow(def,r,f);assert.deepEqual(plan.problems,[]);assert.equal(plan.writes.length,1);assert.match(plan.writes[0]!.path,/^_ops\/Flows\/VCS-/);assert.equal(validateRequestFlowWrite(plan.writes[0]!.after!,f),"");
 assert.equal(F.parseFlowNote(plan.writes[0]!.after!)?.rows.vcsRefs?.length,2);
 r.status="complete";assert.match(F.planSaveFlow(def,r,f).problems.join(),/cannot be closed/);
});
test("wrong scope for existing definition and missing exact requirement hold",()=>{
 const f=fixture(),r=draft(f,setup);r.vals["vcs.kind"]="Verification case";r.vals["vcs.intent"]="Revise existing definition";
 assert.match(validationDefinitionProblems(r,"define-scope").join(),/existing definition/);
 assert.match(validationDefinitionProblems(r,"define-scope").join(),/requirement objective/);
});
test("stale selected source cannot silently re-pin; history survives withdrawal; duplicate target holds",()=>{
 const f=fixture();let r=draft(f);r.vals["vcs.kind"]="Verification case";r.vals["vcs.intent"]="New definition";select(r,f,setup);
 r=submit(r,"define-scope");const plan=F.planSaveFlow(def,r,f);assert.equal(plan.problems.length,0);f.set(plan.writes[0]!.path,plan.writes[0]!.after!);
 const pin={...r.rows.vcsRefs![0]!};f.set(setup,f.get(setup)!+"changed");
 assert.match(F.planSaveFlow(def,r,f).problems.join(),/stale/);assert.equal(F.captureDefinitionContext(r,f,now),"");assert.equal(r.rows.vcsRefs![0]!.hash,pin.hash);
 r.rows.vcsRefs![0]!.state="Withdrawn";select(r,f,setup);assert.equal(F.planSaveFlow(def,r,f).problems.length,0);assert.equal(F.sectionState(def,r,F.flowSections(def).find(s=>s.key==="define-scope")!),"stale");
 r.rows.vcsRefs!.shift();assert.match(F.planSaveFlow(def,r,f).problems.join(),/Retain all earlier/);
 f.set("Model/R2.md",f.get(req)!);assert.match(F.captureDefinitionContext(r,f,now),/exact non-retired/);
});
test("procedure stable identities and setup explicit unknown vs numeric envelope",()=>{
 const f=fixture();let r=draft(f,proc);r.vals["vcs.kind"]="Procedure";r.vals["vcs.intent"]="Revise existing definition";
 r.rows.vcsSteps=[{stepId:"step-0001",state:"Active",action:"Review fixture",expected:"Documented"}];
 r=submit(r,"define-scope");r=submit(r,"define-reusable-content");const p=F.planSaveFlow(def,r,f);assert.equal(p.problems.length,0);f.set(p.writes[0]!.path,p.writes[0]!.after!);
 r.rows.vcsSteps[0]!.stepId="step-0002";assert.match(validationDefinitionSourceIssue(r,f),/step identity/);
 r=draft(f,setup);r.vals["vcs.kind"]="Setup";r.rows.vcsCapabilities=[{state:"Unknown",quantity:"Precision",source:"Not available"}];assert.deepEqual(validationDefinitionProblems(r,"define-reusable-content"),[]);
 r.rows.vcsCapabilities[0]!.unit="V";assert.match(validationDefinitionProblems(r,"define-reusable-content").join(),/unknown rationale/);
 r.rows.vcsCapabilities=[{state:"Declared",quantity:"Voltage",unit:"V",min:"0",max:"10",precision:"0.01",source:"Fixture data"}];assert.deepEqual(validationDefinitionProblems(r,"define-reusable-content"),[]);
});
test("request uses same flow and retains initial request; source changes require explicit capture",()=>{
 const f=fixture(),request=planWorkRequest("VCS",{description:"Define case",pn:"",revision:"",partWording:"Requirement",urgency:"Routine",urgencyReason:"",neededBy:"",recipient:author,values:{"vcs.kind":"Verification case","vcs.name":"Requested title"}},"requestperson",f,now);
 assert.equal(request.problems.length,0);const w=request.writes[0]!;f.set(w.path,w.after!);
 const drafts=new Map<string,{rec:F.FlowRecord;savedAt:string;baseline:string|null}>();
 const host={files:()=>f,author:()=>author,applyPlan:async()=>{throw Error("not requested");},store:{saveDraft:(r:F.FlowRecord,b?:string|null)=>drafts.set(r.guid,{rec:r,savedAt:now.toISOString(),baseline:b??null}),loadDraft:(g:string)=>drafts.get(g)??null,removeDraft:(g:string)=>{drafts.delete(g);},unsaved:()=>[...drafts].map(([guid])=>({guid,label:"draft",savedAt:now.toISOString()})),openOn:()=>[]}};
 assert.equal(FU.beginFlow("VCS",buildIndex(f),req,host,now,w.path),"");const r=FU.currentFlow()!.rec;
 assert.equal(r.vals["vcs.name"],"Requested title");r.vals["vcs.name"]="Engineer revised";assert.equal(parseWorkRequest(f.get(w.path)!)?.values["vcs.name"],"Requested title");assert.equal(r.requestRef?.path,w.path);
 f.set(req,f.get(req)!+"change");assert.match(F.planSaveFlow(def,r,f).problems.join(),/scope or source changed/);assert.equal(F.captureDefinitionContext(r,f,now),"");assert.equal(r.validationBases!.length,2);FU.closeFlow();
});

test("catalog UI browses and pins exact definitions, compares retained capabilities, withdraws without model writes and is read-only for reviewer",()=>{
 const f=fixture(),r=draft(f);r.vals["vcs.kind"]="Verification case";r.vals["vcs.intent"]="New definition";select(r,f,vc);select(r,f,setup);const path=F.flowPath(r.flowId);f.set(path,F.renderFlowNote(def,r));
 let currentAuthor=author;
 const host={author:()=>currentAuthor,files:()=>f,applyPlan:async()=>{throw Error("Catalog browsing must not write");}};
 assert.equal(FU.openFlowRecord(path,host),"");
 class El {
  children:(El|string)[]=[];events:Record<string,(e?:{preventDefault():void})=>void>={};attrs:Record<string,string>={};tag:string;value="";disabled=false;textContent="";
  constructor(tag:string){this.tag=tag;}
  append(...v:(El|string)[]){this.children.push(...v);if(this.tag==="select"){const option=this.children.find(c=>typeof c!=="string"&&c.attrs.selected!==undefined)??this.children[0];if(typeof option!=="string"&&option)this.value=option.attrs.value??"";}}
  replaceChildren(...v:(El|string)[]){this.children=[];this.append(...v);}
  setAttribute(k:string,v:string){this.attrs[k]=v;}
  addEventListener(k:string,fn:(e?:{preventDefault():void})=>void){this.events[k]=fn;}
  get text():string{return this.textContent+" "+this.children.map(c=>typeof c==="string"?c:c.text).join(" ");}
  all():El[]{return [this,...this.children.flatMap(x=>typeof x==="string"?[]:x.all())];}
 }
 const previous=globalThis.document;
 try{
  Object.defineProperty(globalThis,"document",{configurable:true,writable:true,value:{createElement:(tag:string)=>new El(tag)}});
  const opened:string[]=[],root=FU.flowView({host,getIx:()=>buildIndex(f),open:p=>opened.push(p),done:()=>{}}) as unknown as El;
  assert.match(root.text,/Browse native catalog/);assert.match(root.text,/Compare selected case/);assert.match(root.text,/Range not defined/);assert.match(root.text,/Unknown \/ not recorded/);
  const search=root.all().find(n=>n.attrs["aria-label"]==="Search native definition catalog")!;search.value="PROC";search.events.input!();
  const selectBtn=root.all().find(n=>n.tag==="button"&&n.text.trim()==="Select exact reference")!;selectBtn.events.click!();
  assert.equal(FU.currentFlow()!.rec.rows.vcsRefs!.length,3);
  const btn=root.all().find(n=>n.tag==="button"&&n.text.trim()==="Withdraw reference (retain pin)")!;btn.events.click!();assert.equal(FU.currentFlow()!.rec.rows.vcsRefs![0]!.state,"Withdrawn");
  assert.equal(f.get(path),F.renderFlowNote(def,r));
  FU.closeFlow();currentAuthor="reviewer-test";assert.equal(FU.openFlowRecord(path,host),"");
  const review=FU.flowView({host,getIx:()=>buildIndex(f),open:p=>opened.push(p),done:()=>{}}) as unknown as El;
  assert.match(review.text,/Other-author or historical draft is read-only/);assert.ok(!review.all().some(n=>n.tag==="button"&&["Select exact reference","Capture current scope","Withdraw reference (retain pin)"].includes(n.text.trim())));
 }finally{Object.defineProperty(globalThis,"document",{configurable:true,writable:true,value:previous});FU.closeFlow();}
});
