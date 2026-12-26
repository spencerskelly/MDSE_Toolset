import test from "node:test";
import assert from "node:assert/strict";
import {buildIndex} from "../src/index.ts";
import * as F from "../src/flows.ts";
import * as V from "../src/validation_planning.ts";
import * as FU from "../src/flows_ui.ts";
const note=(type:string,id:string,uid:string,extra:string,body:string,sysml="")=>"---\ntype: "+type+"\nid: "+id+"\nuid: "+uid+"\nstatus: Draft\n"+extra+"---\n# "+id+"\n\n"+body+(sysml?"\n## SysML v2\n\n"+'~~~sysml\n'+sysml+"\n~~~\n":"");
const p="P.md",r="R.md",r2="R2.md",fm="Risk.md",v="Case.md",s="Setup.md",proc="Procedure.md";
const fixture=()=>new Map<string,string>([
 [p,note("Object","OBJ-1","uP","partNumber: 42000000\nrevision: A01\nprimarySymbol: P1::Part1\n","Part","package P1 {\n part def Part1 {\n  satisfy R1::Req;\n }\n}")],
 [r,note("Requirement","REQ-1","uR","primarySymbol: R1::Req\n","## Acceptance criteria\nVoltage 1–2 V","package R1 {\n requirement def Req;\n}")],
 [r2,note("Requirement","REQ-2","uR2","","Requirement without linked case")],
 [fm,note("Failure Mode","FM-1","uFM",'affects: "[[P]]"\ndrives: "[[R2]]"\n',"## Failure effects\nUnexpected state")],
 [v,note("Verification","VER-1","uV",'subtype: test\nprimarySymbol: V1::Case1\nuses: "[[Setup]], [[Procedure]]"\n',"## Test setup\nBench test\n## Initial state\nOff\n## Final state\nOff\n## Measurement parameters\nVoltage (V)","package V1 {\n verification def Case1 {\n  requirement r : R1::Req;\n  objective o {\n   verify r;\n  }\n }\n}")],
 [s,note("Setup","SETUP-1","uS","","## Capabilities\nRange 1–5 V")],
 [proc,note("Procedure","PROC-1","uProc","","## Procedure\n1. Observe state.")]
].map(([p,n])=>[p,n.replaceAll("~~~","\x60\x60\x60")] as [string,string]));
const now=new Date(2026,11,25),author="testingauthor",d=F.flowDef("TPL")!;
const newPlan=(files:Map<string,string>)=>{const rec=F.startFlow(d,buildIndex(files),p,author,now,[]);rec.rows.cases=[];rec.rows.reqs=[];assert.equal(F.captureTestPlanContext(rec,files),"");return rec;};

test("native verification, direct requirements and explicit failure drives are distinct, pinned, and never passing results",()=>{
 const files=fixture(),b=V.captureValidationBasis(files,p)!;
 assert.deepEqual(b.requirements,[r,r2]);assert.deepEqual(b.cases,[v]);assert.deepEqual(b.risks,[fm]);
 assert.ok(b.links.some(l=>l.kind==="verifies"&&l.from===v&&l.to===r&&l.via==="sysml"));
 assert.equal(b.pins.find(x=>x.path===r)?.details.acceptance,"Voltage 1–2 V");
 assert.equal(b.pins.find(x=>x.path===v)?.details.measurements,"Voltage (V)");
 assert.equal(b.pins.find(x=>x.path===p)?.revision,"A01");
 assert.equal(b.pins.find(x=>x.path===r)?.hash.length,64);
 const rec=newPlan(files),cov=V.validationCoverage(b,rec.rows.cases!);assert.equal(cov.requirements[0]?.planned.length,0);
 rec.rows.cases![0]!.inc="Yes";assert.deepEqual(V.validationCoverage(b,rec.rows.cases!).requirements.map(x=>x.planned),[[v],[]]);
 // Wrong identity, duplicate candidate and old labels are not evidence.
 assert.equal(V.validationCoverage(b,[{...rec.rows.cases![0]!,caseUid:"other"}]).unresolved.length,1);
 assert.equal(V.validationCoverage(b,[rec.rows.cases![0]!,rec.rows.cases![0]!]).unresolved.length,2);
});
test("typed setup / procedure link is recorded when explicitly resolved; name-only case text does not create a link",()=>{
 const files=fixture();
 // Direct standalone MDSE links are supported as existing index evidence; never reinterpret hidden mirrored fields.
 const noNative=note("Verification","VER-1","uV",'verifies: "[[R]]"\nuses: "[[Setup]], [[Procedure]]"\n',"## Test setup\nDifferent name");
 files.set(v,noNative);
 const b=V.captureValidationBasis(files,r)!;
 assert.ok(b.cases.includes(v));assert.ok(b.setups.includes(s));assert.ok(b.procedures.includes(proc));assert.equal(b.pins.find(x=>x.path===s)?.details.capabilities,"Range 1–5 V");
 const row:V.ValidationPlanRow={setup:"Legacy"};assert.equal(V.validationAssignSetup(b,row,s),"");assert.equal(row.setupUid,"uS");assert.equal(V.validationSetupIssue(b,row),"");assert.ok(V.validationSetupIssue(b,{...row,setup:"changed"}));
});
test("duplicate target identities refuse capture; ambiguous forward links cannot supply coverage",()=>{
 const f=fixture();f.set("Duplicate.md",f.get(p)!);assert.equal(V.captureValidationBasis(f,p),null);f.delete("Duplicate.md");
 f.set("Other/R2.md",note("Requirement","REQ-3","uOther","","Competing alias"));const b=V.captureValidationBasis(f,p)!;
 assert.ok(!b.requirements.includes(r2));assert.ok(b.issues.some(x=>x.includes("ambiguous")));
});
test("preserve exact previous context, detect changed and new traces, rebase without implicitly selecting new case revision",()=>{
 const f=fixture(),rec=newPlan(f);const original=JSON.stringify(rec.validationBases![0]);
 rec.rows.cases![0]!.inc="Yes";
 f.set(v,f.get(v)!.replace("Voltage (V)","Current (A)"));
 assert.match(V.validationBasisIssue(rec.validationBases!.at(-1),f,p),/changed/);
 assert.equal(F.captureTestPlanContext(rec,f),"");
 assert.equal(JSON.stringify(rec.validationBases![0]),original);assert.equal(rec.validationBases!.length,2);
 assert.equal(rec.rows.cases!.length,2);assert.equal(rec.rows.cases![1]?.inc,"No");
 assert.equal(V.validationCoverage(rec.validationBases![1]!,rec.rows.cases!).unresolved.length,1);
 rec.rows.cases![0]!.inc="No";rec.rows.cases![1]!.inc="Yes";assert.equal(V.validationCoverage(rec.validationBases![1]!,rec.rows.cases!).requirements[0]?.planned.length,1);
 assert.equal(F.captureTestPlanContext(rec,f),"");assert.equal(rec.validationBases!.length,2);
 const rec2=newPlan(f);f.set("Added.md",note("Failure Mode","FM-2","uNew",'affects: "[[P]]"\n',"New risk"));assert.match(V.validationBasisIssue(rec2.validationBases!.at(-1),f,p),/changed/);
});
test("draft measurements and gaps require exact linked cases, explicit unit, ordered bounds and adjacent sequence",()=>{
 const f=fixture(),rec=newPlan(f);rec.rows.cases![0]!.inc="Yes";const b=rec.validationBases![0]!;
 const g={after:"Plan start",before:"uV",kind:"Procedural",action:"Inspect fixture",expected:"Ready"};
 const c={caseUid:"uV",reqUid:"uR",quantity:"Voltage",unit:"V",min:"1",max:"2",reason:"Case-specific example"};
 assert.deepEqual(V.validationDraftProblems(b,rec.rows.cases!,[g],[c]),[]);
 assert.ok(V.validationDraftProblems(b,rec.rows.cases!,[{...g,before:"wrong"}],[{...c,reqUid:"uR2",min:"3",unit:""}]).length>=3);
 const gaps=V.validationGapReview(rec.rows.cases!);assert.ok(gaps.some(x=>x.after==="Plan start"));assert.ok(gaps.some(x=>x.before==="Plan end"));
});
test("draft saves only one record, stale scope or history replacement holds, no issue authority",()=>{
 const f=fixture(),rec=newPlan(f);rec.vals["rs.type"]="Other";rec.vals["rs.stmt"]="Synthetic planning";
 let result=F.submitSection(d,rec,"driving-reason",author,now);assert.ok("rec" in result);if(!("rec" in result))return;
 const saved=F.planSaveFlow(d,result.rec,f);assert.equal(saved.problems.length,0);assert.equal(saved.writes.length,1);
 const path=F.flowPath(rec.flowId);f.set(path,saved.writes[0]!.after!);
 assert.deepEqual(F.parseFlowNote(f.get(path)!)?.validationBases,result.rec.validationBases);
 assert.match((F.submitSection(d,result.rec,"issue-the-plan",author,now) as {error:string}).error,/held/);
 assert.ok(F.planSaveFlow(d,{...result.rec,vals:{...result.rec.vals,"is.status":"Issued"}},f).problems.length);
 f.set(r,f.get(r)!+"\nChanged");assert.ok(F.planSaveFlow(d,result.rec,f).problems.length);
 const rebased=structuredClone(result.rec);assert.equal(F.captureTestPlanContext(rebased,f),"");
 assert.equal(F.planSaveFlow(d,rebased,f).problems.length,0);
 rebased.validationBases!.shift();rebased.validationCaptureInfo!.shift();assert.match(F.planSaveFlow(d,rebased,f).problems[0]!,/history/);
});
test("direct workflow captures fresh model and defaults standalone; no separate tool or automatic authorizations",()=>{
 const f=fixture(),ix=buildIndex(f),host={files:()=>f,author:()=>author,applyPlan:async()=>{throw Error("not requested");}};
 assert.equal(FU.beginFlow("TPL",ix,p,host,now),"");const rec=FU.currentFlow()!.rec;
 assert.equal(rec.vals["rs.eco"],"Standalone (no ECO)");assert.equal(rec.validationBases!.length,1);assert.equal(rec.rows.cases![0]!.inc,"No");FU.closeFlow();
});
test("malformed snapshots cannot be saved or parsed as valid flow evidence",()=>{
 const f=fixture(),rec=newPlan(f);
 rec.validationBases![0]!.pins[0]!.hash="not a SHA";
 assert.equal(F.parseFlowNote(F.renderFlowNote(d,rec)),null);
 assert.match(F.planSaveFlow(d,rec,f).problems[0]!,/malformed/);
});
import {planWorkRequest,parseWorkRequest} from "../src/work_requests.ts";
test("request uses identical pinned planning flow and original request is retained",()=>{
 const f=fixture(),request=planWorkRequest("TPL",{description:"Check new configuration",pn:"42000000",revision:"A01",partWording:"Alternate name",urgency:"Routine",urgencyReason:"",neededBy:"",recipient:author,values:{"pl.name":"Requested plan","rs.type":"Other"}},"requestperson",f,now);
 assert.equal(request.problems.length,0);
 const w=request.writes[0]!;f.set(w.path,w.after!);
 const drafts=new Map<string,{rec:F.FlowRecord;savedAt:string;baseline:string|null}>();
 const host={files:()=>f,author:()=>author,applyPlan:async()=>{throw Error("not requested");},store:{saveDraft:(rec:F.FlowRecord,baseline?:string|null)=>drafts.set(rec.guid,{rec,savedAt:now.toISOString(),baseline:baseline??null}),loadDraft:(guid:string)=>drafts.get(guid)??null,removeDraft:(guid:string)=>{drafts.delete(guid);},unsaved:()=>[...drafts].map(([guid])=>({guid,label:"draft",savedAt:now.toISOString()})),openOn:()=>[]}};
 assert.equal(FU.beginFlow("TPL",buildIndex(f),p,host,now,w.path),"");
 const rec=FU.currentFlow()!.rec;assert.equal(rec.vals["pl.name"],"Requested plan");assert.equal(rec.validationBases!.length,1);
 rec.vals["pl.name"]="Engineer clarified";assert.equal(parseWorkRequest(f.get(w.path)!)?.values["pl.name"],"Requested plan");assert.equal(rec.requestRef?.path,w.path);
 assert.match(FU.beginFlow("TPL",buildIndex(f),p,host,now,w.path),/draft already exists/);FU.closeFlow();
});

import {inspectFlowDraft} from "../src/flow_db.ts";
test("new and resumed drafts preserve capture history and accept explicit refresh without mutating submitted events",()=>{
 const f=fixture(),rec=newPlan(f);
 const draft=(r:F.FlowRecord,baseline:string|null)=>({guid:r.guid,flow_id:r.flowId,flow:r.flow,pick_title:r.pickTitle,saved_at:now.toISOString(),author:r.author,json:JSON.stringify({...r,localDraftBaseline:baseline})});
 assert.equal(inspectFlowDraft(draft(rec,null),f,author).state,"new");
 rec.vals["rs.type"]="Other";rec.vals["rs.stmt"]="Draft";
 const submitted=F.submitSection(d,rec,"driving-reason",author,now);assert.ok("rec" in submitted);if(!("rec" in submitted))return;
 const saved=F.planSaveFlow(d,submitted.rec,f).writes[0]!;f.set(saved.path,saved.after!);
 const local=structuredClone(submitted.rec);f.set(r,f.get(r)!+"\nChanged.");F.captureTestPlanContext(local,f,now);
 const baseline=F.flowDraftBaseline(saved.after);
 assert.equal(inspectFlowDraft(draft(local,baseline),f,author).state,"resume");
 local.validationBases!.shift();local.validationCaptureInfo!.shift();
 assert.equal(inspectFlowDraft(draft(local,baseline),f,author).state,"review");
});

test("live comparison distinguishes newly related, source changed, removed trace and unchanged; keeps old snapshot",()=>{
 const f=fixture(),rec=newPlan(f),old=rec.validationBases![0]!,saved=JSON.stringify(old);
 f.set(r,f.get(r)!.replace("Voltage 1–2 V","Voltage 1–3 V"));
 f.delete(r2);f.set("NewRequirement.md",note("Requirement","REQ-3","uNew",'appliesTo: "[[P]]"\n',"New requirement"));
 const live=V.captureValidationBasis(f,p)!,delta=V.compareValidationBases(old,live)!;
 assert.equal(JSON.stringify(old),saved);
 assert.equal(delta.elements.find(x=>x.current?.uid==="uR")?.status,"Source changed");
 assert.deepEqual(delta.elements.find(x=>x.current?.uid==="uR")?.fields.find(x=>x.label==="acceptance"),{label:"acceptance",before:"Voltage 1–2 V",current:"Voltage 1–3 V"});
 assert.equal(delta.elements.find(x=>x.before?.uid==="uR2")?.status,"No longer in trace");
 assert.equal(delta.elements.find(x=>x.current?.uid==="uNew")?.status,"Newly related");
 assert.equal(delta.elements.find(x=>x.current?.uid==="uV")?.status,"Unchanged");
 assert.ok(delta.addedLinks.some(l=>l.from==="NewRequirement.md"));assert.ok(delta.removedLinks.some(l=>l.to===r2));
 assert.equal(rec.validationBases!.length,1);
});
test("documented change/issue model notes directly related to existing plan context are captured, not expanded to unrelated branches",()=>{
 const f=fixture(),old=V.captureValidationBasis(f,p)!;
 f.set("Change.md",note("Info","ECO-1","uChange",'subtype: change\ndrives: "[[R]]"\n',"## Change description\nRevisit requirement"));
 f.set("Issue.md",note("Issue","ISS-1","uIssue",'affects: "[[Case]]"\n',"Issue evidence"));
 f.set("Other.md",note("Info","ECO-2","uOther",'subtype: change\ndrives: "[[Missing]]"\n',"Unrelated change"));
 const cur=V.captureValidationBasis(f,p)!,delta=V.compareValidationBases(old,cur)!;
 assert.ok(delta.elements.some(x=>x.status==="Newly related"&&x.current?.uid==="uChange"));
 assert.ok(cur.links.some(l=>l.from==="Change.md"&&l.to===r));
 assert.ok(cur.links.some(l=>l.from==="Issue.md"&&l.to===v));
 assert.equal(cur.pins.find(x=>x.uid==="uChange")?.details.change,"Revisit requirement");
 assert.ok(!cur.pins.some(x=>x.uid==="uOther"));
});
test("comparison pairs a moved UID but not a reused same path or ID, and prevents target replacement on refresh",()=>{
 const f=fixture(),rec=newPlan(f),old=rec.validationBases![0]!;
 f.set("Moved.md",f.get(r)!);f.delete(r);
 const moved=V.captureValidationBasis(f,p)!,comp=V.compareValidationBases(old,moved)!;
 assert.equal(comp.elements.find(x=>x.before?.uid==="uR")?.status,"Path changed");
 f.set(r,note("Requirement","REQ-1","otheruid",'primarySymbol: R1::Req\n',"Different record","package R1 {\n requirement def Req;\n}"));f.delete("Moved.md");
 const replaced=V.compareValidationBases(old,V.captureValidationBasis(f,p)!)!;
 assert.equal(replaced.elements.find(x=>x.before?.uid==="uR")?.status,"No longer in trace");
 assert.equal(replaced.elements.find(x=>x.current?.uid==="otheruid")?.status,"Newly related");
 f.set(p,f.get(p)!.replace("uid: uP","uid: different"));
 assert.equal(V.compareValidationBases(old,V.captureValidationBasis(f,p)!),null);
 assert.match(F.captureTestPlanContext(rec,f),/different target UID/);
 assert.equal(rec.validationBases!.length,1);
});
test("documented Change record discovery uses exact UID overlap, labels scope-only evidence and never claims approval",()=>{
 const f=fixture(),b=V.captureValidationBasis(f,p)!;
 const draft=F.startFlow(F.flowDef("CHG")!,buildIndex(f),p,author,now,[]);
 const base={...draft,changeBasis:{path:p,uid:"uP",revision:"A01",pn:"42000000",scope:[]}} as unknown as F.FlowRecord;
 const scope={...draft,changeBasis:{path:"Other.md",uid:"unrelated",revision:"A01",scope:[{path:r,uid:"uR",revision:""}]},changeProposal:{at:now.toISOString(),by:author,hash:"recorded"}} as unknown as F.FlowRecord;
 const unrelated={...draft,changeBasis:{path:p,uid:"different",revision:"A01",scope:[]}} as unknown as F.FlowRecord;
 const found=V.validationRelatedChanges([b],[{path:"a.md",rec:base},{path:"b.md",rec:scope},{path:"c.md",rec:unrelated}]);
 assert.deepEqual(found.map(x=>x.path),["a.md","b.md"]);
 assert.equal(found[0]?.matches[0]?.kind,"Recorded target");
 assert.equal(found[1]?.matches[0]?.kind,"Recorded scope overlap");
 assert.match(found[1]?.recordState??"",/review not verified/);
});

test("retained plan comparison UI lists live changes and supports filtering and refresh without mutating records",()=>{
 const f=fixture(),rec=newPlan(f);rec.status="complete";
 const path=F.flowPath(rec.flowId);f.set(path,F.renderFlowNote(d,rec));
 f.set(r,f.get(r)!.replace("Voltage 1–2 V","Voltage 1–3 V"));
 f.set("NewRequirement.md",note("Requirement","REQ-3","uNew",'appliesTo: "[[P]]"\n',"New requirement"));
 const host={author:()=>author,files:()=>f,applyPlan:async()=>{throw Error("Comparison must not write");}};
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
  assert.match(root.text,/Changes since planning/);assert.match(root.text,/Newly related.*REQ-3/);assert.match(root.text,/Voltage 1–3 V/);
  assert.ok(!root.all().some(n=>n.tag==="button"&&n.text.trim()==="Capture current scope"));
  const filter=root.all().find(n=>n.attrs["aria-label"]==="Filter comparison by change")!;
  filter.value="Newly related";filter.events.change!();assert.match(root.text,/Newly related.*REQ-3/);
  assert.ok(!root.all().some(n=>n.tag==="summary"&&n.text.includes("Source changed · Requirement")));
  const link=root.all().find(n=>n.tag==="a"&&n.text.includes("REQ-3"))!;link.events.click!({preventDefault(){}});assert.deepEqual(opened,["NewRequirement.md"]);
  root.all().find(n=>n.tag==="button"&&n.text.trim()==="Refresh comparison (no write)")!.events.click!();
  assert.equal(f.get(path),F.renderFlowNote(d,rec));assert.equal(FU.currentFlow()!.rec.validationBases!.length,1);
 }finally{Object.defineProperty(globalThis,"document",{configurable:true,writable:true,value:previous});FU.closeFlow();}
});

test("native attribute declarations and explicit specialization sources are visible without inferring inherited criteria",()=>{
 const f=fixture();
 f.set("Abstract.md",note("Object","OBJ-2","uAbstract",'primarySymbol: A1::Base\nabstract: true\n',"Abstract design","package A1 {\n abstract part def Base {\n  attribute maximumVoltage : Real = 80;\n }\n}").replaceAll("~~~","\x60\x60\x60"));
 f.set(p,f.get(p)!.replace("part def Part1 {","part def Part1 :> A1::Base {\n  attribute ratedCurrent : Real = 10;"));
 const old=V.captureValidationBasis(f,p)!;
 assert.ok(old.links.some(l=>l.kind==="specializes"&&l.to==="Abstract.md"));
 assert.match(old.pins.find(x=>x.path===p)?.details["native attribute source lines"]??"",/ratedCurrent/);
 assert.match(old.pins.find(x=>x.path==="Abstract.md")?.details["native attribute source lines"]??"",/maximumVoltage/);
 f.set("Abstract.md",f.get("Abstract.md")!.replace("Real = 80","Real = 90"));
 const delta=V.compareValidationBases(old,V.captureValidationBasis(f,p)!)!;
 assert.equal(delta.elements.find(x=>x.current?.uid==="uAbstract")?.status,"Source changed");
 assert.ok(delta.elements.find(x=>x.current?.uid==="uAbstract")?.fields.some(x=>x.current.includes("90")));
 assert.deepEqual(old.requirements,[r,r2]);
});

test("repeated case occurrences have explicit stable keys, distinct config/sample and exact gap/check references",()=>{
 const f=fixture(),r=newPlan(f),first=r.rows.cases![0]!,b=r.validationBases![0]!;
 first.inc="Yes";assert.equal(V.validationRepeatCase(r,first),"");const second=r.rows.cases![1]!;
 assert.equal(second.inc,"No");assert.notEqual(first.occurrenceId,second.occurrenceId);second.inc="Yes";
 assert.equal(V.validationCoverage(b,r.rows.cases!).unresolved.length,2);
 first.applicability="Configuration A";first.sampleContext="Sample 1";second.applicability="Configuration A";second.sampleContext="Sample 1";
 assert.equal(V.validationCoverage(b,r.rows.cases!).unresolved.length,2);
 second.sampleContext="Sample 2";assert.equal(V.validationCoverage(b,r.rows.cases!).selected.length,2);
 const g={after:first.occurrenceId!,before:second.occurrenceId!,kind:"Procedural",action:"Record transition",expected:"Ready"};
 const c={caseUid:second.occurrenceId!,reqUid:"uR",quantity:"Voltage",unit:"V",min:"1",max:"2",reason:"Exact occurrence"};
 assert.deepEqual(V.validationDraftProblems(b,r.rows.cases!,[g],[c]),[]);
 assert.ok(V.validationDraftProblems(b,r.rows.cases!,[g],[{...c,caseUid:"uV"}]).length);
 const before=structuredClone(r);r.rows.cases!.reverse();assert.equal(V.validationPlanHistoryIssue(before,r),"");
 r.rows.cases!.pop();assert.match(V.validationPlanHistoryIssue(before,r),/Retain exact/);
});
test("manual setup catalog permits explicit outside-trace selection, stores literal evidence, and retains withdrawn pins",()=>{
 const f=fixture(),r=newPlan(f),row=r.rows.cases![0]!,b=r.validationBases![0]!;
 const path="OtherSetup.md";f.set(path,note("Setup","SETUP-2","uOutside","","## Capabilities\nCurrent range 0–5 A"));
 assert.ok(!b.setups.includes(path));const p=V.validationDefinitionCatalog(f).find(p=>p.path===path)!;
 row.inc="Yes";assert.equal(V.validationSelectPlanSetup(r,row,f,path,p.hash),"");
 assert.match(row.setupPin!,/Current range/);
 assert.match(V.validationSetupIssue(b,row),/rationale/);
 row.setupAssessment="Reviewed incompatible";row.setupRationale="Different measurement quantity";row.setupPrerequisites="Unknown fixture wiring";
 assert.equal(V.validationSetupIssue(b,row),"");assert.ok(V.validationGapReview([row]).some(g=>g.reason.includes("incompatible")));
 assert.equal(V.validationPlanSourceIssue(r,f),"");
 const prior=structuredClone(r);f.set(path,f.get(path)!+"changed");assert.match(V.validationPlanSourceIssue(r,f),/changed/);
 assert.equal(V.validationWithdrawSetup(r,row),"");assert.equal(V.validationPlanSourceIssue(r,f),"");
 assert.match(row.setupHistory!,/Current range/);assert.equal(V.validationPlanHistoryIssue(prior,r),"");
 row.setupHistory="[]";assert.match(V.validationPlanHistoryIssue(prior,r),/Retain (prior|exact)/);
});
test("wrong kind, retired, duplicate and changed manual setup selections hold",()=>{
 const f=fixture(),r=newPlan(f),row=r.rows.cases![0]!;
 assert.match(V.validationSelectPlanSetup(r,row,f,r.pick,V.validationDefinitionCatalog(f).find(p=>p.path===r.pick)!.hash),/non-retired Setup/);
 const selected=V.validationDefinitionCatalog(f).find(p=>p.path===s)!;f.set("Duplicate.md",f.get(s)!);assert.ok(V.validationSelectPlanSetup(r,row,f,s,selected.hash));f.delete("Duplicate.md");
 f.set(s,f.get(s)!.replace("Draft","Retired"));assert.ok(V.validationSelectPlanSetup(r,row,f,s,selected.hash));
});
