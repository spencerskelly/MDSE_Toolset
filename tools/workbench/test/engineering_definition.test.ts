import test from "node:test";
import assert from "node:assert/strict";
import {buildIndex} from "../src/index.ts";
import * as F from "../src/flows.ts";
import * as FU from "../src/flows_ui.ts";
import {validationDefinitionCatalog,validationDefinitionSelect} from "../src/validation_planning.ts";
import {planWorkRequest,parseWorkRequest,validateRequestFlowWrite} from "../src/work_requests.ts";
const author="engineer-test",now=new Date("2026-12-25T20:00:00Z"),req="Model/R.md",fm="Model/F.md";
function note(type:string,id:string,body="",status="Draft",subtype=""){return "---\ntype: "+type+"\nsubtype: "+subtype+"\nid: "+id+"\nuid: uid-"+id+"\nstatus: "+status+"\n---\n# "+id+"\n"+body+"\n";}
const fixture=()=>new Map([[req,note("Requirement","REQ-1","\n## SysML v2\n\n```sysml\npackage REQ_1 {\n requirement def Req {\n  doc /* Original wording */\n }\n}\n```","Draft","engineering")],[fm,note("Failure Mode","FM-1","## Failure causes\nUnknown")]]);
function draft(id:string,files:Map<string,string>,path:string){const d=F.flowDef(id)!;const r=F.startFlow(d,buildIndex(files),path,author,now,[]);assert.equal(F.captureDefinitionContext(r,files,now),"");return r;}
function finish(r:F.FlowRecord,keys:string[]){const d=F.flowDef(r.flow)!;for(const key of keys){const s=F.flowSections(d).find(s=>s.key===key)!;for(const b of s.blocks)if(F.flowShown(d,r,b))for(const f of b.fields??[])if(f.req&&!r.vals[f.id])r.vals[f.id]=f.opts?.find(o=>o)||"Engineer reviewed input";const q=F.submitSection(d,r,key,author,now);assert.ok("rec" in q, "error" in q?q.error:"");if("rec" in q)r=q.rec;}return r;}
const keys=["driving-reason","define-scope","define-reusable-content","record-review-handoff"];
test("Requirements and FMEA use one exact proposal each; no native or risk authority",()=>{
 const f=fixture();
 for(const [id,path] of [["RQD",req],["FME",fm]]){
  let r=draft(id!,f,path!);r.vals["vcs.intent"]="Revise existing definition";
  r=finish(r,keys);assert.equal(r.status,"open");
  const d=F.flowDef(id!)!,plan=F.planSaveFlow(d,r,f);assert.deepEqual(plan.problems,[]);assert.equal(plan.writes.length,1);assert.match(plan.writes[0]!.path,/^_ops\/Flows\//);
  assert.equal(validateRequestFlowWrite(plan.writes[0]!.after,f),"");
  const other=F.submitSection(d,r,"record-review-handoff","other--author",now);assert.ok("error" in other);
  r.status="complete";assert.ok(F.planSaveFlow(d,r,f).problems.length);
 }
 assert.equal(f.size,2);
});
test("wrong existing target, retired and ambiguous identity, stale selected source and retained withdrawal",()=>{
 const f=fixture();let r=draft("FME",f,req);r.vals["vcs.intent"]="Revise existing definition";
 assert.ok("error" in F.submitSection(F.flowDef("FME")!,r,"define-scope",author,now));
 r=draft("RQD",f,req);const c=validationDefinitionCatalog(f).find(x=>x.path===fm)!;
 assert.equal(validationDefinitionSelect(r,f,fm,c.hash),"");assert.match(validationDefinitionSelect(r,f,fm,c.hash),/active reference/);r.rows.vcsRefs![0]!.reason="Applicable";
 r=finish(r,keys);const d=F.flowDef("RQD")!,saved=F.planSaveFlow(d,r,f);f.set(saved.writes[0]!.path,saved.writes[0]!.after);
 f.set(fm,f.get(fm)!+"changed");assert.ok(F.planSaveFlow(d,r,f).problems.length);
 r.rows.vcsRefs![0]!.state="Withdrawn";assert.equal(F.planSaveFlow(d,r,f).problems.length,0);
 r.rows.vcsRefs!.shift();assert.match(F.planSaveFlow(d,r,f).problems.join(),/Retain all earlier/);
 f.set("Duplicate.md",f.get(req)!);assert.match(F.captureDefinitionContext(r,f),/exact non-retired/);
 f.delete("Duplicate.md");f.set(req,f.get(req)!.replace("Draft","Retired"));assert.match(F.captureDefinitionContext(r,f),/exact non-retired/);
});
test("native requirement preview is exact, non-applying, and controlled or stale content holds",()=>{
 const f=fixture();let r=draft("RQD",f,req),n=buildIndex(f).notes.get(req)!;
 r.vals["vcs.intent"]="Revise existing definition";r.vals["vcs.name"]=n.title;r.vals["rqd.subtype"]="engineering";r.vals["rqd.statement"]="Changed wording";
 r=finish(r,keys);const d=F.flowDef("RQD")!,plan=F.planSaveFlow(d,r,f);assert.equal(plan.problems.length,0);
 assert.ok("error" in F.requirementDraftPreview(r,f));
 f.set(plan.writes[0]!.path,plan.writes[0]!.after);
 const preview=F.requirementDraftPreview(r,f);assert.ok(!("error" in preview), "error" in preview?preview.error:"");
 if(!("error" in preview)){assert.match(preview.before,/Original wording/);assert.match(preview.after,/Changed wording/);assert.equal(preview.before,f.get(req));assert.equal("writes" in preview,false);}
 f.set(req,f.get(req)!+"New evidence");assert.ok("error" in F.requirementDraftPreview(r,f));
 f.set(req,f.get(req)!.replace("Draft","Released"));assert.ok("error" in F.requirementDraftPreview(r,f));
});
test("request original immutable and editable input separate, one linked work record",()=>{
 const f=fixture(),r=planWorkRequest("RQD",{description:"Review requirement",pn:"",revision:"",partWording:"R",urgency:"Routine",urgencyReason:"",neededBy:"",recipient:author,values:{"rqd.statement":"Requested wording"}},"requestperson",f,now);
 assert.equal(r.problems.length,0);const w=r.writes[0]!;f.set(w.path,w.after);
 const drafts=new Map<string,{rec:F.FlowRecord;savedAt:string;baseline:string|null}>();
 const host={files:()=>f,author:()=>author,applyPlan:async()=>{throw Error("not requested");},store:{saveDraft:(rec:F.FlowRecord,b?:string|null)=>drafts.set(rec.guid,{rec,savedAt:now.toISOString(),baseline:b??null}),loadDraft:(g:string)=>drafts.get(g)??null,removeDraft:(g:string)=>{drafts.delete(g);},unsaved:()=>[...drafts].map(([guid])=>({guid,label:"draft",savedAt:now.toISOString()})),openOn:()=>[]}};
 assert.equal(FU.beginFlow("RQD",buildIndex(f),req,host,now,w.path),"");
 const rec=FU.currentFlow()!.rec;assert.equal(rec.vals["rqd.statement"],"Requested wording");rec.vals["rqd.statement"]="Engineer wording";
 assert.equal(parseWorkRequest(f.get(w.path)!)?.values["rqd.statement"],"Requested wording");assert.ok(rec.requestRef);FU.closeFlow();
});

test("owner-approved unrated FMEA holds rated submissions while retaining legacy bytes",()=>{
 const f=fixture();let r=draft("FME",f,fm);r.vals["vcs.intent"]="Revise existing definition";
 r=finish(r,keys);const d=F.flowDef("FME")!;
 assert.equal(r.vals["fme.ratingMode"],"Unrated — review pending");
 assert.equal(F.planSaveFlow(d,r,f).writes.length,1);
 r.vals["fme.ratingMode"]="AIAG-VDA DFMEA";r.vals["fme.s"]="6";r.vals["fme.ap"]="M";
 assert.ok("error" in F.submitSection(d,r,"define-reusable-content",author,now));
 assert.ok(F.planSaveFlow(d,r,f).problems.length);
 const raw=F.renderFlowNote(d,r),path=F.flowPath(r.flowId);f.set(path,raw);
 const prior=F.parseFlowNote(raw)!;assert.equal(prior.vals["fme.s"],"6");assert.equal(prior.vals["fme.ap"],"M");
 prior.vals["fme.ratingMode"]="Unrated — review pending";assert.ok(F.planSaveFlow(d,prior,f).problems.length);assert.equal(f.get(path),raw);
});
test("reviewed native Draft requirement plan uses exact saved preview, author and route, no model creation",()=>{
 const f=fixture();let r=draft("RQD",f,req);r.vals["vcs.intent"]="Revise existing definition";r.vals["vcs.name"]=buildIndex(f).notes.get(req)!.title;r.vals["rqd.subtype"]="engineering";r.vals["rqd.statement"]="Revised synthetic wording";r.vals["vcs.next"]="Review native draft definition";
 r=finish(r,keys);const saved=F.planSaveFlow(F.flowDef("RQD")!,r,f);f.set(saved.writes[0]!.path,saved.writes[0]!.after);
 const p=F.requirementDraftPreview(r,f);assert.ok(!("error" in p));if("error" in p)return;
 const pin={proposalPath:p.proposalPath,proposalHash:p.proposalHash,sourceHash:p.sourceHash,afterHash:F.flowDraftBaseline(p.after)!};
 const plan=F.planReviewedRequirementDraft(f,author,pin);assert.deepEqual(plan.problems,[]);assert.equal(plan.writes.length,1);assert.equal(plan.writes[0]!.path,req);assert.equal(plan.writes[0]!.before,f.get(req));assert.deepEqual(plan.reviewedRequirementDraft,pin);
 assert.ok(F.planReviewedRequirementDraft(f,"another-author",pin).problems.length);assert.ok(F.planReviewedRequirementDraft(f,author,{...pin,afterHash:"bad"}).problems.length);
 f.set(req,p.after);assert.ok(F.planReviewedRequirementDraft(f,author,pin).problems.length);
});

test("checked requirement edit holds if another note claims the qualified native symbol even when UIDs differ",()=>{
 const f=fixture();let r=draft("RQD",f,req);r.vals["vcs.intent"]="Revise existing definition";r.vals["vcs.name"]=buildIndex(f).notes.get(req)!.title;r.vals["rqd.subtype"]="engineering";r.vals["rqd.statement"]="New wording";r.vals["vcs.next"]="Review native draft definition";
 r=finish(r,keys);const saved=F.planSaveFlow(F.flowDef("RQD")!,r,f);f.set(saved.writes[0]!.path,saved.writes[0]!.after);
 const p=F.requirementDraftPreview(r,f);assert.ok(!("error" in p));if("error" in p)return;
 const pin={proposalPath:p.proposalPath,proposalHash:p.proposalHash,sourceHash:p.sourceHash,afterHash:F.flowDraftBaseline(p.after)!};
 // This unrelated note is outside the captured trace. Only the global
 // native-identity check can discover the competing declaration/claim.
 f.set("Model/Other.md",f.get(req)!.replaceAll("REQ-1","REQ-2"));
 assert.match(F.planReviewedRequirementDraft(f,author,pin).problems.join(),/Ambiguous native identity/);
 f.set("Model/Other.md",note("Failure Mode","FM-2").replace("status: Draft","status: Draft\nprimarySymbol: REQ_1::Req"));
 assert.match(F.planReviewedRequirementDraft(f,author,pin).problems.join(),/Ambiguous native identity/);
 f.set("Model/Other.md",note("Requirement","REQ-1").replace("uid-REQ-1","different-uid"));
 assert.match(F.planReviewedRequirementDraft(f,author,pin).problems.join(),/Ambiguous native identity/);
 f.delete("Model/Other.md");assert.equal(F.planReviewedRequirementDraft(f,author,pin).problems.length,0);
});


test("Procedure authoring is exact, first additive only, author and saved proposal guarded",()=>{
 const path="Model/P.md",f=fixture();
 const original=note("Procedure","PROC-1","Human method and evidence.\n\n## Source: EA\n- preserved source").replaceAll("\n","\r\n");f.set(path,original);
 let r=draft("VCS",f,path);Object.assign(r.vals,{"vcs.kind":"Procedure","vcs.intent":"Revise existing definition","vcs.name":"PROC-1","vcs.next":"Review native draft definition"});
 r.rows.vcsSteps=[{stepId:"step-0001",state:"Active",action:"Observe fixture",expected:"Record observation",evidence:"Photo record",dependency:"No prior step"}];
 r=finish(r,keys);const d=F.flowDef("VCS")!,w=F.planSaveFlow(d,r,f);
 assert.deepEqual(w.problems,[]);assert.ok("error" in F.procedureDraftPreview(r,f));f.set(w.writes[0]!.path,w.writes[0]!.after);
 const p=F.procedureDraftPreview(r,f);assert.ok(!("error" in p), "error" in p?p.error:"");if("error" in p)return;
 assert.equal(p.before,original);assert.match(p.after,/## MDSE native definition/);assert.match(p.after,/"ownerUid": "uid-PROC-1"/);
 assert.equal(p.after.slice(p.after.indexOf("## Source: EA")),original.slice(original.indexOf("## Source: EA")));
 assert.equal(p.after.slice(0,p.after.indexOf("## MDSE native definition")),original.slice(0,original.indexOf("## Source: EA")));
 const pin={proposalPath:p.proposalPath,proposalHash:p.proposalHash,sourceHash:p.sourceHash,afterHash:F.flowDraftBaseline(p.after)!};
 const planned=F.planReviewedRequirementDraft(f,author,pin).writes;// retained version record first, then the note
 assert.deepEqual(planned.map(w=>[w.path,w.before]),[["_ops/DefinitionHistory/uid-PROC-1/v0001.md",null],[path,original]]);assert.equal(planned[1]!.after,p.after);assert.ok(F.planReviewedRequirementDraft(f,"other",pin).problems.length);
 f.set("duplicate.md",original.replaceAll("uid-PROC-1","different"));assert.ok(F.planReviewedRequirementDraft(f,author,pin).problems.length);f.delete("duplicate.md");
 f.set(path,p.after);assert.ok(F.planReviewedRequirementDraft(f,author,pin).problems.length);
});
test("nonpart handoff is exact, read-only, routed to Specify or Change, no fabricated PN",()=>{
 const f=fixture();let r=draft("RQD",f,req);Object.assign(r.vals,{"vcs.intent":"Revise existing definition","vcs.next":"Prepare Change proposal"});
 r=finish(r,keys);const p=F.planSaveFlow(F.flowDef("RQD")!,r,f);assert.deepEqual(p.problems,[]);f.set(p.writes[0]!.path,p.writes[0]!.after);
 const result=F.nativeNonpartHandoffs(f,req,"CHG");assert.equal(result.length,1);assert.equal(result[0]!.target.uid,"uid-REQ-1");assert.equal(result[0]!.target.symbol,"REQ_1::Req");assert.equal("pn" in result[0]!.target,false);assert.match(result[0]!.authorization,/Held/);
 assert.equal(F.nativeNonpartHandoffs(f,req,"SPC").length,0);
 f.set(req,f.get(req)!+"changed");assert.equal(F.nativeNonpartHandoffs(f,req,"CHG").length,0);
});
test("owner issue preparation is always held and does not create or overwrite a plan",()=>{
 const f=fixture(),def=F.flowDef("TPL")!,r=F.startFlow(def,buildIndex(f),req,author,now,[]);
 r.rows.cases=[];r.rows.reqs=[];assert.equal(F.captureTestPlanContext(r,f,now),"");
 const preview=F.planOwnerIssueReview(r,f);assert.ok(preview.holds.some(h=>h.includes("Authenticated engineering owner")));assert.ok(preview.holds.some(h=>h.includes("Save the current")));assert.equal(f.size,2);
 assert.ok("error" in F.submitSection(def,r,"issue-the-plan",author,now));
 r.vals["is.status"]="Issued";assert.ok(F.planOwnerIssueReview(r,f).holds.some(h=>h.includes("Historical")));assert.ok(F.planSaveFlow(def,r,f).problems.length);
});
