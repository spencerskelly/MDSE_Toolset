import test from "node:test";
import assert from "node:assert/strict";
import {captureChangeContext} from "../src/change_context.ts";
import {captureSpecBasis} from "../src/specify.ts";
import {buildIndex} from "../src/index.ts";
import {flowDef,startFlow,flowPath,renderFlowNote} from "../src/flows.ts";
const node=(k:string,pn:string,rev:string,body="",control="revision",extra="")=>[
 "---","type: Object","subtype: part","id: "+k,"uid: "+k,"status: Released","partNumber: "+pn,...(rev?["revision: "+rev]:[]),"controlMethod: "+control,extra,"---","# "+k,"## SysML v2","", "```sysml","package "+k+" {","part def "+k+" {",body,"}","}","```",""].filter((x,i)=>x!==""||i>8).join("\n");
const f=()=>new Map([
 ["T.md",node("T","1001","A")],
 ["T_B.md",node("TB","1001","B")],
 ["P.md",node("P","1002","A",[
  'part first : T::T [2] { attribute line = "10"; attribute childRevision = "A03"; attribute unit = "ea"; attribute refDes = "R1,R2"; }',
  'part second : T::T { attribute line = "20"; attribute childRevision = "A03"; attribute quantity = 0.25; attribute unit = "m"; }',
  'part other : TB::TB { attribute childRevision = "B04"; }'
 ].join("\n"))],
 ["Q.md",node("Q","1003","C",'part item : P::P { attribute childRevision = "A01"; }')]
]);
test("context traverses all indexed parent levels and keeps repeated exact occurrence pins, quantity and reference designators",()=>{
 const files=f(),before=[...files],c=captureChangeContext(files,"T.md")!;
 assert.equal(c.control,"revision");
 assert.deepEqual(c.parents.map(x=>x.path),["P.md","Q.md"]);
 assert.deepEqual(c.family.map(x=>x.revision).sort(),["A","B"]);
 assert.deepEqual(c.uses.map(r=>[r.owner.path,r.member,r.pin,r.quantity,r.unit,r.refDes,r.depth]),[
  ["P.md","first","A03","2","ea","R1,R2",1],
  ["P.md","second","A03","0.25","m","",1],
  ["Q.md","item","A01","1","","",2]
 ]);
 assert.deepEqual([...files],before);
 assert.ok(c.target.hash.length===64);
});
test("master and duplicate identities are observed, never mapped to latest; missing explicit pin stays blank",()=>{
 const files=f();files.set("M.md",node("M","1001","","","revision"));
 const m=captureChangeContext(files,"M.md")!;
 assert.match(m.issues.join(" "),/not an exact affected revision/);
 files.set("D.md",files.get("T.md")!);
 assert.match(captureChangeContext(files,"T.md")!.issues.join(" "),/ambiguous/);
 files.delete("D.md");
 files.set("P.md",files.get("P.md")!.replace('attribute childRevision = "A03";',""));
 assert.equal(captureChangeContext(files,"T.md")!.uses[0]!.pin,"");
 assert.match(captureChangeContext(files,"T.md")!.uses[0]!.issues.join(" "),/No explicit/);
 files.set("M.md",node("M","1001","","","specification"));
 assert.equal(captureChangeContext(files,"T.md")!.control,"review");
});
test("unsupported or unresolved direct occurrence is reported rather than pretending exact coverage",()=>{
 const files=f();files.set("P.md",files.get("P.md")!.replace("TB::TB","Absent::Part"));
 const c=captureChangeContext(files,"P.md")!;
 assert.ok(c.direct.some(x=>x.member==="other"&&!x.target));
 assert.match(c.issues.join(" "),/Unresolved|unresolved|coverage/i);
});
test("source record candidates distinguish pinned SPC from legacy and stale content without modifying any inputs",()=>{
 const files=f(),ix=buildIndex(files),d=flowDef("SPC")!,r=startFlow(d,ix,"T.md","abcdefghijklm",new Date("2026-12-25T00:00:00Z"),[]);
 r.specBasis=captureSpecBasis(ix,files,"T.md")!;
 const path=flowPath(r.flowId);files.set(path,renderFlowNote(d,r));
 let c=captureChangeContext(files,"T.md")!;
 assert.match(c.candidates[0]!.relationship,/Exact current target/);
 assert.equal(c.candidates[0]!.hash.length,64);
 assert.equal(c.candidates[0]!.guid,r.guid);
 files.set("T.md",files.get("T.md")!+"\nextra note");
 c=captureChangeContext(files,"T.md")!;assert.match(c.candidates[0]!.relationship,/stale/);
 delete r.specBasis;files.set(path,renderFlowNote(d,r));
 assert.match(captureChangeContext(files,"T.md")!.candidates[0]!.relationship,/Same path only/);
 assert.equal(captureChangeContext(files,"missing.md"),null);
});

import {captureChangeBasis,changeImpactRows,changeReference,changeProposalIssues,CHG_IMPACT,CHG_REFS} from "../src/change_proposal.ts";
import {prepareChangeProposal,planSaveFlow,parseFlowNote,submitSection,changeFlowIssue} from "../src/flows.ts";
import {validateRequestFlowWrite,validateRequestFlowRecord,planWorkRequest,parseWorkRequest,seedRequestWork,requestReference} from "../src/work_requests.ts";
import {engineeringWorkQueue} from "../src/engineering_work_queue.ts";
const chg=flowDef("CHG")!,actor="abcdefghijklm",when=new Date("2026-12-25T00:00:00Z");
function prep(files:Map<string,string>,path="T.md"){
 const r=startFlow(chg,buildIndex(files),path,actor,when,[]);
 r.changeBasis=captureChangeBasis(files,path)!;assert.ok(r.changeBasis);
 r.rows[CHG_IMPACT]=changeImpactRows(r.changeBasis).map(row=>({...row,decision:"Excluded",reason:"Synthetic impact review; no change to this usage"}));r.rows[CHG_REFS]=[];
 Object.assign(r.vals,{"rs.type":"Other","rs.stmt":"Candidate intent","eco.scope":"Proposed scope only","chg.route":"Same PN — CL2","chg.routeReason":"Non-FFF correction","chg.compat":"Interchangeable in applicable contexts","chg.compatReason":"Synthetic review","eco.fff":"No","chg.effectivity":"Next build; confirm under review","chg.priorLabel":"A03","chg.priorEvidence":"Synthetic drawing observation","p.new":"A04","chg.owner":actor,"chg.impactReason":"No model/requirement change; review evidence","chg.verify":"Inspection of exact proposed revision","chg.operations":"No change to sourcing or manufacturing","chg.documents":"Document drawing revision correction"});
 return r;
}
test("submit exact Change proposal once without mutating model, assigning number, approving or closing legacy flow",()=>{
 const files=f(),r=prep(files),before=[...files];
 assert.deepEqual(changeProposalIssues(r),[]);
 const result=prepareChangeProposal(r,actor,when,files);if(!("rec" in result))throw Error(result.error);
 const next=result.rec;assert.equal(next.status,"open");assert.equal(next.changeProposal?.hash.length,64);
 const plan=planSaveFlow(chg,next,files);assert.deepEqual(plan.problems,[]);assert.equal(plan.writes.length,1);const w=plan.writes[0]!;
 assert.equal(w.path,flowPath(r.flowId));assert.deepEqual([...files],before);
 assert.match(w.after,/Submitted for review — NOT approved, released or published/);assert.match(w.after,/A03/);
 assert.deepEqual(parseFlowNote(w.after),next);assert.equal(validateRequestFlowWrite(w.after,files),"");
 files.set(w.path,w.after);
 assert.ok(planSaveFlow(chg,{...next,changeProposal:undefined},files).problems.length);
 assert.ok("error" in submitSection(chg,next,"driving-reason",actor,when));
 const q=engineeringWorkQueue(files,buildIndex(files),actor,"T.md");
 assert.equal(q.items[0]?.next,"Proposal submitted · Review & approve");assert.equal(q.items[0]?.handoff,false);
});
test("route and effectivity decisions never infer classification; CL1/CL2 rules hold incompatible and invalid routes",()=>{
 const files=f(),r=prep(files);
 r.vals["chg.compat"]="Not interchangeable";assert.match(changeProposalIssues(r).join(" "),/CL2 requires/);
 r.vals["chg.route"]="Same PN — CL1";r.vals["eco.fff"]="Yes";r.vals["p.new"]="B01";assert.match(changeProposalIssues(r).join(" "),/without reset/);
 r.vals["p.new"]="B04";assert.deepEqual(changeProposalIssues(r),[]);
 r.vals["chg.route"]="Review required";assert.match(changeProposalIssues(r).join(" "),/explicit/);
 r.vals["chg.route"]="NEW — distinct PN";r.vals["chg.effectivity"]="";assert.match(changeProposalIssues(r).join(" "),/effectivity/);
 const spec=f();spec.set("M.md",node("M","2001","","","specification"));const s=prep(spec,"M.md");
 assert.match(changeProposalIssues(s).join(" "),/requires revision-controlled/);
 s.vals["chg.route"]="NEW — distinct PN";s.vals["chg.compat"]="Not interchangeable";s.vals["eco.fff"]="Yes";assert.deepEqual(changeProposalIssues(s),[]);
});
test("stale parent, new where-used, stale evidence, edited proposal and wrong-author submission hold",()=>{
 const files=f(),r=prep(files);assert.ok("error" in prepareChangeProposal(r,"zyxwvutsrqpon",when,files));
 files.set("Evidence.md","# Synthetic source");const ref=changeReference(files,"Evidence.md","Other")!;
 Object.assign(ref,{decision:"Use as evidence",purpose:"Reviewed issue evidence",applicability:"Synthetic A revision"});r.rows[CHG_REFS]=[ref];
 const result=prepareChangeProposal(r,actor,when,files);if(!("rec" in result))throw Error(result.error);
 const next=result.rec;
 files.set("Evidence.md","# Changed evidence");assert.match(changeFlowIssue(next,files),/source reference/);
 files.set("Evidence.md","# Synthetic source");files.set("P.md",files.get("P.md")!.replace("R1,R2","R1"));
 assert.match(changeFlowIssue(next,files),/changed/);
 const more=f();more.set("Evidence.md","# Synthetic source");more.set("Z.md",node("Z","1010","A","part used : T::T;"));
 assert.match(changeFlowIssue(next,more),/changed/);
 const copy=f();copy.set("Evidence.md","# Synthetic source");const altered=structuredClone(next);altered.vals["chg.routeReason"]="Changed decision";
 assert.match(changeFlowIssue(altered,copy),/hash/);
 const identity=structuredClone(next);identity.pickTitle="Altered title";assert.match(changeFlowIssue(identity,copy),/hash/);
 const saved=planSaveFlow(chg,r,copy).writes[0]!;copy.set(saved.path,saved.after);const reauth={...r,author:"zyxwvutsrqpon"};assert.ok(planSaveFlow(chg,reauth,copy).problems.length);
 assert.match(validateRequestFlowRecord(reauth,copy),/immutable/);
});
test("request exact original retained; excluded occurrence needs rationale; legacy release is held with historical data intact",()=>{
 const files=f(),r=prep(files),p=planWorkRequest("CHG",{description:"Original problem",pn:"asserted",revision:"Z",partWording:"wording",urgency:"Routine",urgencyReason:"",neededBy:"",recipient:"",values:{"cr.problem":"Original issue"}},actor,files,when);
 const w=p.writes[0]!,req=parseWorkRequest(w.after)!;files.set(w.path,w.after);seedRequestWork(r,req,requestReference(w.path,w.after));
 assert.equal(r.changeBasis?.pn,"1001");assert.equal(r.vals["rs.stmt"],"Original problem");assert.equal(req.pn,"asserted");
 r.rows[CHG_IMPACT]![0]!.reason="";assert.match(changeProposalIssues(r).join(" "),/occurrence/);
 r.rows[CHG_IMPACT]![0]!.reason="Review retained";
 const next=prepareChangeProposal(r,actor,when,files);if(!("rec" in next))throw Error(next.error);
 const plan=planSaveFlow(chg,next.rec,files);assert.deepEqual(plan.problems,[]);assert.equal(files.get(w.path),w.after);
 assert.ok("error" in submitSection(chg,r,"release-and-close-the-loop",actor,when));
 const legacy={...r,status:"complete" as const,changeBasis:undefined};legacy.vals["rel.dec"]="Approved";
 assert.match(planSaveFlow(chg,legacy,files).problems.join(" "),/Historical/);
});

test("incorporating a completed pinned Specify proposal requires exact target and matching route; it does not copy fields or approval",()=>{
 const files=f(),sd=flowDef("SPC")!,sr=startFlow(sd,buildIndex(files),"T.md",actor,when,[]);
 sr.specBasis=captureSpecBasis(buildIndex(files),files,"T.md")!;
 Object.assign(sr.vals,{"rs.type":"Other","rs.stmt":"New spec review","sp.route":"NEW — distinct permanent PN","sp.routeReason":"Incompatible","f.name":"Function","f.stmt":"Report status","f.perf":"2 s","d.name":"Design","d.how":"Use input","q.one":"Yes","q.ver":"Yes","q.trace":"Yes"});
 sr.rows.reqs=[{id:"REQ-X",st:"The unit shall report within 2 s.",sub:"functional",vm:"test",src:"Synthetic need"}];
 let current=sr;for(const s of ["driving-reason","choose-what-to-specify","propose-specifications","define-the-function","define-the-design","write-the-requirements"]){const x=submitSection(sd,current,s,actor,when);if(!("rec" in x))throw Error(x.error);current=x.rec;}
 assert.equal(current.status,"complete");const path=flowPath(current.flowId);files.set(path,renderFlowNote(sd,current));
 const r=prep(files),ref=changeReference(files,path,"Specify")!;Object.assign(ref,{decision:"Use as evidence",purpose:"Review requested change",applicability:"Exact target A"});r.rows[CHG_REFS]=[ref];
 assert.match(changeFlowIssue(r,files),/requires NEW/);
 r.vals["chg.route"]="NEW — distinct PN";r.vals["chg.compat"]="Not interchangeable";r.vals["eco.fff"]="Yes";assert.equal(changeFlowIssue(r,files),"");
 const next=prepareChangeProposal(r,actor,when,files);if(!("rec" in next))throw Error(next.error);assert.equal(next.rec.vals["rel.dec"],"Pending");assert.equal(next.rec.rows.reqs,undefined);
 const bad=structuredClone(r);bad.rows[CHG_REFS]![0]!.kind="Redline";assert.match(changeFlowIssue(bad,files),/declared flow/);
});

import {reviewSource,reviewRoles,prepareReviewRecommendation,reviewFlowIssue,reviewRecordHash} from "../src/flows.ts";
const rev=flowDef("REV")!,reviewer="zyxwvutsrqpon",otherReviewer="mnopqrstuvwxy";
function reviewFixture(){
 const files=f(),r=prep(files);r.vals["chg.owner"]=reviewer;
 r.rows.appr=[{d:"Electrical",a:otherReviewer,n:"Yes"},{d:"Mechanical",a:reviewer,n:"No"}];
 const result=prepareChangeProposal(r,actor,when,files);if("error" in result)throw Error(result.error);
 const w=planSaveFlow(chg,result.rec,files).writes[0]!;files.set(w.path,w.after);
 const ref=reviewSource(files,w.path);if("error" in ref)throw Error(ref.error);
 function draft(who=reviewer,role="Engineering owner"){
  const d=startFlow(rev,buildIndex(files),"T.md",who,new Date(when.getTime()+1000),[result.rec]);d.reviewBasis=ref.basis;
  Object.assign(d.vals,{"rev.role":role,"rev.read":"Yes","rev.decision":"Recommend authorization","rev.rationale":"Synthetic review of exact evidence"});return d;
 }
 return {files,source:result.rec,path:w.path,ref,draft};
}
test("proposal-first review records one immutable recommendation; no ECO, model write, release, approval or handoff",()=>{
 const {files,draft,source,path}=reviewFixture(),d=draft(),before=[...files];
 assert.deepEqual(reviewRoles(source,reviewer),["Independent critique","Engineering owner"]);
 const r=prepareReviewRecommendation(d,reviewer,new Date(when.getTime()+2000),files);if("error" in r)throw Error(r.error);
 assert.equal(r.rec.status,"open");assert.deepEqual(r.rec.sub,{});assert.equal(r.rec.reviewRecommendation?.hash,reviewRecordHash(r.rec));
 const p=planSaveFlow(rev,r.rec,files);assert.deepEqual(p.problems,[]);assert.equal(p.writes.length,1);assert.equal(p.writes[0]?.before,null);
 assert.deepEqual([...files],before);assert.match(p.writes[0]!.after,/AUTHORIZATION HELD/);assert.equal(validateRequestFlowWrite(p.writes[0]!.after,files),"");
 files.set(p.writes[0]!.path,p.writes[0]!.after);assert.equal(files.get(path),before.find(x=>x[0]===path)![1]);
 assert.ok(planSaveFlow(rev,r.rec,files).problems.length);assert.ok(validateRequestFlowWrite(p.writes[0]!.after,files));
 assert.ok("error" in submitSection(rev,r.rec,"approve",reviewer,when));const queue=engineeringWorkQueue(files,buildIndex(files),reviewer,"T.md");
 const item=queue.items.find(i=>i.flowId===r.rec.flowId)!;assert.equal(item.handoff,false);assert.match(item.next,/Authorization held/);
});
test("wrong local role, wrong author, self-review and partial positive advice hold",()=>{
 const {files,draft,source}=reviewFixture(),now=new Date(when.getTime()+2000);
 assert.deepEqual(reviewRoles(source,actor),[]);assert.ok("error" in prepareReviewRecommendation(draft(actor),actor,now,files));
 assert.ok("error" in prepareReviewRecommendation(draft(),otherReviewer,now,files));
 assert.ok("error" in prepareReviewRecommendation(draft(otherReviewer),otherReviewer,now,files));
 const odd=draft(otherReviewer,"Discipline: Electrical");odd.vals["rev.read"]="Partly";assert.ok("error" in prepareReviewRecommendation(odd,otherReviewer,now,files));
 odd.vals["rev.decision"]="Return for changes";assert.ok("rec" in prepareReviewRecommendation(odd,otherReviewer,now,files));
});
test("stale bytes, scope, duplicate proposal and tampered recommendation are held",()=>{
 const {files,draft,path}=reviewFixture(),d=draft(),now=new Date(when.getTime()+2000);
 const r=prepareReviewRecommendation(d,reviewer,now,files);if("error" in r)throw Error(r.error);
 const raw=files.get(path)!;files.set(path,raw+"\n");assert.ok(reviewFlowIssue(r.rec,files));files.set(path,raw);
 files.set("Z.md",node("Z","1010","A","part used : T::T;"));assert.ok(reviewFlowIssue(r.rec,files));files.delete("Z.md");
 files.set("_ops/Flows/duplicate.md",raw);assert.ok(reviewFlowIssue(r.rec,files));files.delete("_ops/Flows/duplicate.md");
 const altered=structuredClone(r.rec);altered.vals["rev.decision"]="Hold";assert.match(reviewFlowIssue(altered,files),/hash/);
 const changed=structuredClone(r.rec);changed.reviewRecommendation!.at=new Date(now.getTime()+1000).toISOString();assert.match(reviewFlowIssue(changed,files),/hash/);
});
test("return/reject/hold recommendations remain open, immutable and conflict-held; historical Review cannot submit",()=>{
 for(const decision of ["Return for changes","Reject proposal","Hold"]){
  const {files,draft}=reviewFixture(),d=draft(),now=new Date(when.getTime()+2000);d.vals["rev.decision"]=decision;d.vals["rev.read"]="Partly";
  const r=prepareReviewRecommendation(d,reviewer,now,files);if("error" in r)throw Error(r.error);
  assert.equal(r.rec.status,"open");const plan=planSaveFlow(rev,r.rec,files);files.set(plan.writes[0]!.path,plan.writes[0]!.after);
  const newDraft=draft();newDraft.guid=newDraft.guid.replace(/^\d{17}/,"20261225000100000");newDraft.flowId="REV-2612-0002";
  assert.ok("error" in prepareReviewRecommendation(newDraft,reviewer,now,files));
  const legacy=startFlow(rev,null,"",reviewer,now,[]);assert.ok(planSaveFlow(rev,legacy,files).problems.length);assert.ok("error" in submitSection(rev,legacy,"approve",reviewer,now));
 }
});
test("Review request origin is retained and assigned reviewer mismatch holds final guard",()=>{
 const {files,draft}=reviewFixture(),d=draft(),now=new Date(when.getTime()+2000);
 const req=planWorkRequest("REV",{description:"Original review request",pn:"",revision:"",partWording:"",urgency:"Routine",urgencyReason:"",neededBy:"",recipient:otherReviewer,values:{}},actor,files,when).writes[0]!;
 files.set(req.path,req.after);seedRequestWork(d,parseWorkRequest(req.after)!,requestReference(req.path,req.after));
 const r=prepareReviewRecommendation(d,reviewer,now,files);if("error" in r)throw Error(r.error);
 assert.match(validateRequestFlowWrite(renderFlowNote(rev,r.rec),files),/different local reviewer/);
});
test("legacy typed approval cannot be smuggled into a new local review record",()=>{
 const {files,draft}=reviewFixture(),d=draft();d.vals["a.final"]="Approve";
 assert.ok("error" in prepareReviewRecommendation(d,reviewer,new Date(when.getTime()+2000),files));
});
