import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync, readdirSync} from "node:fs";
import {buildIndex} from "../src/index.ts";
import {readNativeDefinition,nativeProcedureReferences,procedureLineageIssue} from "../src/native_definition.ts";
import * as F from "../src/flows.ts";
import * as V from "../src/validation_planning.ts";
const root=new URL("../../../testing/fixtures/public-buck-example/vault/Model/",import.meta.url);
const fixture=()=>new Map<string,string>(readdirSync(root).filter(n=>n.endsWith(".md")).map(n=>["Model/"+n,readFileSync(new URL(encodeURIComponent(n),root),"utf8")]));
const dut="Model/Example regulator.md",setup="Model/Bench setup.md",legacy="Model/Regulation procedure.md",typed="Model/Ripple procedure.md",fm="Model/Filter capacitance loss.md";
const author="trainingauthor",now=new Date("2026-12-25T20:00:00Z");
test("public example is a connected draft-only fixture with exact native section pins",()=>{
 const files=fixture(),ix=buildIndex(files);
 assert.equal(files.size,10);assert.equal(ix.notes.size,10);
 assert.equal(new Set([...ix.notes.values()].map(n=>n.uid)).size,10);
 for(const n of ix.notes.values()){assert.equal(n.status,"Draft");assert.equal(n.warnings.length,0,n.path+":"+n.warnings.join(";"));assert.ok(!n.meta.partNumber);}
 for(const path of [setup,typed,fm,"Model/Input filter fault.md"]){
  const r=readNativeDefinition(files.get(path)!,ix.notes.get(path)!);
  assert.equal(r.state,"valid",path);
  if(r.state==="valid")assert.equal(nativeProcedureReferences(r.value,files),"");
 }
 assert.equal(readNativeDefinition(files.get(legacy)!,ix.notes.get(legacy)!).state,"absent");
 const b=V.captureValidationBasis(files,dut)!;assert.ok(b);
 assert.deepEqual(b.requirements.sort(),["Model/Output regulation.md","Model/Output ripple.md"]);
 assert.equal(b.cases.length,2);assert.equal(b.risks.length,2);// Native Verification owns relationships; mirrored legacy YAML uses stays non-authoritative.
 assert.deepEqual(b.setups,[]);assert.deepEqual(b.procedures,[]);
 assert.equal(b.links.filter(l=>l.kind==="verifies"&&l.via==="sysml").length,2);
 const rec=F.startFlow(F.flowDef("TPL")!,ix,dut,author,now,[]);
 rec.rows.cases=[];rec.rows.reqs=[];assert.equal(F.captureTestPlanContext(rec,files),"");
 assert.ok(V.validationCoverage(rec.validationBases!.at(-1)!,rec.rows.cases!).requirements.every(x=>x.planned.length===0));
 const row=rec.rows.cases![0]!;row.inc="Yes";
 const setupPin=V.validationDefinitionCatalog(files).find(x=>x.path===setup)!;
 assert.equal(V.validationSelectPlanSetup(rec,row,files,setup,setupPin.hash,now),"");
 assert.equal(row.setupAssessment,"Unknown / review needed");
 row.setupRationale="Example context selected; actual capability unknown";
 row.setupPrerequisites="Confirm apparatus and calibration before use";
 assert.equal(V.validationSetupIssue(rec.validationBases!.at(-1)!,row),"");
 assert.equal(V.validationPlanSourceIssue(rec,files),"");
 assert.ok(F.planOwnerIssueReview(rec,files).holds.some(x=>x.includes("Authenticated engineering owner")));
 const prior=files.get(setup)!;files.set(setup,prior+"\nNew source note\n");
 assert.match(V.validationPlanSourceIssue(rec,files),/changed/);
 files.set(setup,prior);
 assert.equal(V.validationWithdrawSetup(rec,row,now),"");
 assert.match(row.setupHistory!,/Example context selected/);
});
test("populated existing Procedure uses exact saved proposal and preserves source, footer, reference and historical section",()=>{
 const files=fixture(),original=files.get(legacy)!,def=F.flowDef("VCS")!,n=buildIndex(files).notes.get(legacy)!;
 let r=F.startFlow(def,buildIndex(files),legacy,author,now,[]);
 assert.equal(F.captureDefinitionContext(r,files,now),"");
 Object.assign(r.vals,{"rs.type":"Other","rs.stmt":"Training exercise only","vcs.kind":"Procedure","vcs.intent":"Revise existing definition","vcs.name":n.title,"vcs.applicability":"Fictional training record","vcs.source":"Document observations, no result","vcs.entry":"Review source context","vcs.exit":"Retain observations and open limit","vcs.safety":"No energized hardware operation","vcs.owner":"Training reviewer","vcs.gaps":"Limit and actual instrument identity unknown","vcs.next":"Review native draft definition"});
 const s=V.validationDefinitionCatalog(files).find(x=>x.path===setup)!;
 assert.equal(V.validationDefinitionSelect(r,files,setup,s.hash),"");r.rows.vcsRefs![0]!.reason="Bench source context only";
 r.rows.vcsSteps=[{stepId:"step-0001",state:"Active",action:"Inspect setup context",expected:"Scope recorded",dependency:"None",evidence:"Checklist"},{stepId:"step-0002",state:"Active",action:"Review illustrative voltage observations",expected:"Data and unresolved limits retained",dependency:"Scope reviewed",evidence:"Observation note"}];
 for(const key of ["driving-reason","define-scope","define-reusable-content","record-review-handoff"]){
  const result=F.submitSection(def,r,key,author,now);assert.ok("rec" in result,"error" in result?result.error:"");if("rec" in result)r=result.rec;
 }
 const save=F.planSaveFlow(def,r,files);assert.deepEqual(save.problems,[]);assert.equal(save.writes.length,1);
 const w=save.writes[0]!;files.set(w.path,w.after);
 const preview=F.procedureDraftPreview(r,files);assert.ok(!("error" in preview),"error" in preview?preview.error:"");if("error" in preview)return;
 assert.equal(preview.before,original);
 assert.equal(preview.after.slice(0,preview.after.indexOf("## MDSE native definition")),original.slice(0,original.indexOf("## Source: EA")));
 assert.equal(preview.after.slice(preview.after.indexOf("## Source: EA")),original.slice(original.indexOf("## Source: EA")));
 const parsed=readNativeDefinition(preview.after,n);assert.equal(parsed.state,"valid");
 if(parsed.state==="valid"){assert.equal(nativeProcedureReferences(parsed.value,files),"");assert.equal(parsed.value.refs[0]!.path,setup);}
 const pin={proposalPath:preview.proposalPath,proposalHash:preview.proposalHash,sourceHash:preview.sourceHash,afterHash:F.flowDraftBaseline(preview.after)!};
 const plan=F.planReviewedRequirementDraft(files,author,pin);assert.deepEqual(plan.problems,[]);assert.equal(plan.writes.length,1);assert.equal(plan.writes[0]!.before,original);
 assert.ok(F.planReviewedRequirementDraft(files,"other-author",pin).problems.length);
 const originalSetup=files.get(setup)!;files.set(setup,originalSetup+"\nNew observation\n");assert.ok(F.planReviewedRequirementDraft(files,author,pin).problems.length);
 files.set(setup,originalSetup);
 // Source-level plan only. Simulate target bytes, not the actual Obsidian writer.
 files.set(legacy,preview.after);assert.ok(F.planReviewedRequirementDraft(files,author,pin).problems.length);
 files.set(legacy,original);assert.deepEqual(F.planReviewedRequirementDraft(files,author,pin).problems,[]);
 const t=readNativeDefinition(files.get(typed)!,buildIndex(files).notes.get(typed)!);
 assert.equal(t.state,"valid");if(t.state==="valid"&&t.value.kind==="Procedure"){assert.deepEqual(t.value.order,["step-0001","step-0003"]);assert.equal(t.value.steps[1]!.state,"Withdrawn");}
 files.set(setup,originalSetup+"\nChanged setup context\n");
 if(t.state==="valid")assert.match(nativeProcedureReferences(t.value,files),/changed/);
});

function plainCopy(files:Map<string,string>,path:string):string{
 const raw=files.get(path)!,n=buildIndex(files).notes.get(path)!,read=readNativeDefinition(raw,n);
 assert.equal(read.state,"valid");
 if(read.state!=="valid")throw Error("Expected typed fixture");
 const plain=raw.slice(0,read.start)+raw.slice(read.end);
 files.set(path,plain);return plain;
}
function startDefinition(files:Map<string,string>,flow:string,path:string,kind?:string){
 const def=F.flowDef(flow)!,rec=F.startFlow(def,buildIndex(files),path,author,now,[]);
 assert.equal(F.captureDefinitionContext(rec,files,now),"");
 Object.assign(rec.vals,{"rs.type":"Other","rs.stmt":"Public training only","vcs.intent":"Revise existing definition","vcs.name":buildIndex(files).notes.get(path)!.title,"vcs.applicability":"Fictional example","vcs.source":"Public context, no actual operating authority","vcs.owner":"Training reviewer","vcs.gaps":"Unqualified context and actual evidence","vcs.next":"Review native draft definition"});
 if(kind)rec.vals["vcs.kind"]=kind;
 return rec;
}
function selectRef(rec:F.FlowRecord,files:Map<string,string>,path:string,reason:string){
 const p=V.validationDefinitionCatalog(files).find(x=>x.path===path)!;
 assert.equal(V.validationDefinitionSelect(rec,files,path,p.hash),"");rec.rows.vcsRefs!.at(-1)!.reason=reason;return p;
}
function checkedSave(rec:F.FlowRecord,files:Map<string,string>){
 const def=F.flowDef(rec.flow)!;
 for(const key of ["driving-reason","define-scope","define-reusable-content","record-review-handoff"]){
  const result=F.submitSection(def,rec,key,author,now);assert.ok("rec" in result,"error" in result?result.error:"");if("rec" in result)rec=result.rec;
 }
 const save=F.planSaveFlow(def,rec,files);assert.deepEqual(save.problems,[]);assert.equal(save.writes.length,1);
 files.set(save.writes[0]!.path,save.writes[0]!.after);return rec;
}
function reviewedPlan(rec:F.FlowRecord,files:Map<string,string>){
 const p=F.nativeDraftPreview(rec,files);assert.ok(!("error" in p),"error" in p?p.error:"");if("error" in p)throw Error(p.error);
 const pin={proposalPath:p.proposalPath,proposalHash:p.proposalHash,sourceHash:p.sourceHash,afterHash:F.flowDraftBaseline(p.after)!};
 return {p,pin,plan:F.planReviewedRequirementDraft(files,author,pin)};
}
test("unknown Setup first additive encoding from populated public source: exact before, literal rationale, held declared, stale and existing sections",()=>{
 const files=fixture(),original=plainCopy(files,setup);
 // The other typed notes may have stale references to this temporary legacy variant;
 // those notes remain unmodified and are never repinned automatically.
 let r=startDefinition(files,"VCS",setup,"Setup");
 Object.assign(r.vals,{"vcs.equipment":"Meter, source, load and scope","vcs.connections":"Exact terminal mapping unknown","vcs.calibration":"Actual instruments unknown","vcs.states":"Review only","vcs.safety":"No energization"});
 selectRef(r,files,dut,"Example context");
 r.rows.vcsCapabilities=[{state:"Unknown",quantity:"Input voltage",source:"Reference guide only",rationale:"No identified local instrument"}];
 r=checkedSave(r,files);const {p,pin,plan}=reviewedPlan(r,files);
 assert.equal(plan.writes.length,1);assert.equal(plan.writes[0]!.before,original);assert.ok(p.after.startsWith(original));assert.equal(files.get(setup),original);
 const parsed=readNativeDefinition(p.after,buildIndex(files).notes.get(setup)!);
 assert.equal(parsed.state,"valid");if(parsed.state==="valid"&&parsed.value.kind==="Setup"){assert.deepEqual(parsed.value.capabilities,[{id:"cap-0001",quantity:"Input voltage",state:"Unknown",source:"Reference guide only",rationale:"No identified local instrument"}]);}
 assert.ok(F.planReviewedRequirementDraft(files,"different",pin).problems.length);
 files.set(setup,p.after);assert.ok(F.planReviewedRequirementDraft(files,author,pin).problems.length);
 files.set(setup,original);files.set(dut,files.get(dut)!+"\nEdited");assert.ok(F.planReviewedRequirementDraft(files,author,pin).problems.length);
 const f2=fixture();plainCopy(f2,setup);let d=startDefinition(f2,"VCS",setup,"Setup");Object.assign(d.vals,{"vcs.equipment":"Source","vcs.connections":"Unknown","vcs.calibration":"Unknown","vcs.states":"Draft","vcs.safety":"No energization"});
 d.rows.vcsCapabilities=[{state:"Declared",quantity:"Input voltage",unit:"V",min:"0",max:"30",precision:"0.1",source:"Draft source",rationale:"Not yet qualified"}];d=checkedSave(d,f2);
 const held=F.nativeDraftPreview(d,f2);assert.ok("error" in held);if("error" in held)assert.match(held.error,/Unknown/);
});
test("unrated Failure Mode first additive encoding requires explicit active subject; historical rating and stale pins hold",()=>{
 const files=fixture(),original=plainCopy(files,fm);
 let r=startDefinition(files,"FME",fm);
 Object.assign(r.vals,{"fme.function":"Filter ripple","fme.mode":"Capacitance loss","fme.cause":"Unknown","fme.effect":"Ripple may increase","fme.prevention":"Unknown","fme.detection":"Unknown","fme.evidence":"Historical example only","fme.risk":"Unknown","fme.ratingMode":"Unrated — review pending","fme.mitigation":"Review","fme.trace":"Proposed only"});
 const subject=selectRef(r,files,dut,"Exact affected fictional subject");
 selectRef(r,files,"Model/Output ripple.md","Proposed requirement context");
 r=checkedSave(r,files);assert.ok("error" in F.nativeDraftPreview(r,files)); // never choose automatically
 r.vals["fme.subjectUid"]=subject.uid;r=checkedSave(r,files);
 const {p,pin,plan}=reviewedPlan(r,files);assert.equal(plan.writes.length,1);assert.equal(plan.writes[0]!.before,original);assert.ok(p.after.startsWith(original));
 const parsed=readNativeDefinition(p.after,buildIndex(files).notes.get(fm)!);assert.equal(parsed.state,"valid");
 if(parsed.state==="valid"&&parsed.value.kind==="Failure Mode"){assert.equal(parsed.value.subjectUid,subject.uid);assert.equal(parsed.value.rating,"Unrated");assert.equal(parsed.value.refs.length,2);assert.ok(!("severity" in parsed.value));}
 assert.ok(F.planReviewedRequirementDraft(files,"different",pin).problems.length);
 r.rows.vcsRefs![0]!.state="Withdrawn";assert.ok("error" in F.nativeDraftPreview(r,files));
 files.set(fm,original+"\n## Severity\n\n7\n");assert.ok(F.planReviewedRequirementDraft(files,author,pin).problems.length);
 // Fresh exact proposal against historical rating text: not merely a stale source check.
 const historic=fixture();plainCopy(historic,fm);historic.set(fm,original+"\n## Severity\n\n7\n");let h=startDefinition(historic,"FME",fm);Object.assign(h.vals,{"fme.function":"Filter ripple","fme.mode":"Capacitance loss","fme.cause":"Unknown","fme.effect":"Unknown","fme.prevention":"Unknown","fme.detection":"Unknown","fme.evidence":"Historical context","fme.risk":"Unknown","fme.ratingMode":"Unrated — review pending","fme.mitigation":"Review","fme.trace":"Proposed only","fme.subjectUid":subject.uid});
 selectRef(h,historic,dut,"Exact subject");h=checkedSave(h,historic);const held=F.nativeDraftPreview(h,historic);assert.ok("error" in held);if("error" in held)assert.match(held.error,/historical rating/);
});
test("seed populated Procedure revision; preserve withdrawals and order, append next identity, never produce Apply",()=>{
 const files=fixture(),original=files.get(typed)!;
 let r=startDefinition(files,"VCS",typed,"Procedure");
 // Start a fresh draft before entering reusable content.
 for(const k of ["vcs.source","vcs.applicability"])delete r.vals[k];
 assert.equal(F.seedNativeProcedureRevision(r,files),"");
 assert.deepEqual(r.rows.vcsSteps!.map(x=>x.stepId),["step-0001","step-0003","step-0002"]);
 assert.equal(r.rows.vcsSteps![2]!.state,"Withdrawn");
 r.rows.vcsSteps![0]!.action="Inspect recorded measurement context";
 r.rows.vcsSteps!.push({stepId:"step-0004",state:"Active",action:"Record unresolved acceptance",expected:"Hold verdict",dependency:"Context",evidence:"Review note"});
 r=checkedSave(r,files);const {p,pin,plan}=reviewedPlan(r,files);
 assert.equal(p.previewOnly,true);assert.equal(plan.writes.length,0);assert.match(plan.problems.join(),/preview-only/);
 assert.equal(files.get(typed),original);
 const read=readNativeDefinition(p.after,buildIndex(files).notes.get(typed)!);assert.equal(read.state,"valid");
 if(read.state==="valid"&&read.value.kind==="Procedure"){assert.deepEqual(read.value.order,["step-0001","step-0003","step-0004"]);assert.equal(read.value.steps.find(x=>x.id==="step-0002")!.action,"Record automatic acceptance verdict");}
 files.set(typed,original+"\nDrift");assert.ok(F.planReviewedRequirementDraft(files,author,pin).problems.length);
});

test("Procedure lineage candidate links two exact versions and retains proposal bytes; missing, stale, competing and altered history hold",()=>{
 const files=fixture(),origin=files.get(typed)!;
 const build=(action:string)=>{
  let r=startDefinition(files,"VCS",typed,"Procedure");
  // Distinct fresh identity, even on the same day.
  r.flowId=F.nextFlowId("VCS",now,F.listFlows(files).map(x=>x.rec));
  r.guid=r.guid.slice(0,-3)+r.flowId.slice(-3);
  for(const k of ["vcs.source","vcs.applicability"])delete r.vals[k];
  assert.equal(F.seedNativeProcedureRevision(r,files),"");
  r.rows.vcsSteps![0]!.action=action;
  r=checkedSave(r,files);
  const {p,pin,plan}=reviewedPlan(r,files);
  assert.ok(p.lineage);assert.equal(p.previewOnly,true);assert.equal(plan.writes.length,0);
  assert.ok(F.retainedProcedureProposal(files.get(p.proposalPath)!));
  const edited=structuredClone(r);edited.vals["vcs.gaps"]="Changed after final review";
  assert.match(F.planSaveFlow(F.flowDef("VCS")!,edited,files).problems.join(),/retained read-only/);
  return {r,p,pin};
 };
 const a=build("First revised literal observation");
 const competing=build("Competing literal observation");
 assert.equal(a.p.lineage!.version,1);
 // Simulate exact paired candidate writes only. Production plugin refuses this.
 files.set(typed,a.p.after);files.set(a.p.lineage!.witnessPath,a.p.lineage!.witness);
 assert.equal(procedureLineageIssue(files,typed),"");
 assert.ok("error" in F.nativeDraftPreview(competing.r,files));
 const b=build("Second revised literal observation");
 assert.equal(b.p.lineage!.version,2);
 files.set(typed,b.p.after);files.set(b.p.lineage!.witnessPath,b.p.lineage!.witness);
 assert.equal(procedureLineageIssue(files,typed),"");
 const fresh=new Map(files);
 for(const [key,changed] of [[a.p.lineage!.witnessPath,null],[a.p.lineage!.witnessPath,a.p.lineage!.witness+"\n"],[a.p.proposalPath,files.get(a.p.proposalPath)!+"\n"],[typed,a.p.after],[typed,origin],[typed,b.p.after+"\n"]] as [string,string|null][]){
  const altered=new Map(fresh);if(changed===null)altered.delete(key);else altered.set(key,changed);
  assert.ok(procedureLineageIssue(altered,typed),key);
 }
 const fork=new Map(fresh);fork.set(competing.p.lineage!.witnessPath,competing.p.lineage!.witness);
 assert.match(procedureLineageIssue(fork,typed),/competing/);
 assert.equal(files.get(a.p.proposalPath),fresh.get(a.p.proposalPath));
});
