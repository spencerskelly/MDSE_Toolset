import test from "node:test";
import assert from "node:assert/strict";
import {buildIndex} from "../src/index.ts";
import {captureSpecBasis,SPC_ROWS,SPC_REFS,specProposalRow,specifyProposalIssues,specifyBasisIssue} from "../src/specify.ts";
import {startFlow,flowDef,flowSections,submitSection,planSaveFlow,parseFlowNote,flowPath,sectionState} from "../src/flows.ts";
import {beginFlow,currentFlow,closeFlow} from "../src/flows_ui.ts";
import {planWorkRequest,parseWorkRequest,requestReference,seedRequestWork,validateRequestFlowWrite} from "../src/work_requests.ts";
const n=(key:string,body:string,parents:string[]=[],abs=false,status="Draft",pn="",life="")=>["---","type: Object","subtype: part","id: "+key,"uid: "+key,"status: "+status,...(pn?["partNumber: "+pn,"revision: A"]:[]),...(life?["partLifecycle: "+life]:[]),...(abs?["abstract: true"]:[]),"---","# "+key,"## SysML v2","","```sysml","package "+key+" {","    "+(abs?"abstract ":"")+"part def "+key+(parents.length?" :> "+parents.join(", "):"")+" {",body,"    }","}","```",""].join("\n");
const files=()=>new Map([["A.md",n("A","        attribute rating : ScalarValues::Real [0..1]; // review unit: V",[],true)],["B.md",n("B","        attribute :>> rating = 0;",["A::A"],true)],["T.md",n("T","",["B::B"],false,"Draft","","proposed")],["S.md",n("S","        attribute :>> rating = 5;",["A::A"],false,"Released","1001","current")]]);
const d=flowDef("SPC")!,now=new Date("2026-12-25T12:00:00Z"),actor="abcdefghijklm";
function work(f=files(),path="T.md"){
 const ix=buildIndex(f),r=startFlow(d,ix,path,actor,now,[]);r.specBasis=captureSpecBasis(ix,f,path)!;
 r.vals["sp.route"]="Draft definition";r.vals["sp.routeReason"]="Proposed concept only";
 return r;
}
test("three-level effective property provenance, zero, pin and no authoritative writes",()=>{
 const f=files(),r=work(f),b=r.specBasis!;
 assert.equal(b.properties[0]?.value,0);assert.equal(b.properties[0]?.declaration,"A.md");assert.equal(b.properties[0]?.assignment,"B.md");
 assert.equal(b.sources.length,3);
 const p=specProposalRow(b.properties[0]!);Object.assign(p,{applicability:"Required",action:"Propose value",value:"2",min:"0",max:"4",tolerance:"0.2",reason:"Test envelope",evidence:"Reviewed synthetic source"});r.rows[SPC_ROWS]=[p];
 assert.deepEqual(specifyProposalIssues(r),[]);
 const result=submitSection(d,r,"propose-specifications",actor,now);if(!("rec" in result))throw Error(result.error);
 const plan=planSaveFlow(d,result.rec,f);assert.deepEqual(plan.problems,[]);assert.equal(plan.writes.length,1);assert.equal(plan.writes[0]?.path,flowPath(r.flowId));assert.deepEqual(parseFlowNote(plan.writes[0]!.after)?.specBasis,b);
 p.max="1";assert.match(specifyProposalIssues(r).join(" "),/outside/);
 p.max="4";p.unit="A";assert.match(specifyProposalIssues(r).join(" "),/unit differs/);
});
test("conditional, inherited conflict, stale parent, duplicate UID, and controlled identity routes hold",()=>{
 const f=files(),r=work(f),p=specProposalRow(r.specBasis!.properties[0]!);r.rows[SPC_ROWS]=[p];Object.assign(p,{applicability:"Conditional",action:"Keep",reason:"Existing value"});
 assert.match(specifyProposalIssues(r).join(" "),/condition/);p.condition="Optional configuration";assert.deepEqual(specifyProposalIssues(r),[]);
 f.set("A.md",f.get("A.md")!.replace("review unit: V","review unit: A"));assert.match(specifyBasisIssue(r,f),/changed/);
 const released=work(files(),"S.md");assert.match(specifyProposalIssues(released).join(" "),/Draft route/);
 released.vals["sp.route"]="Change — same PN or controlled element";assert.deepEqual(specifyProposalIssues(released),[]);
 const dup=files();dup.set("duplicate.md",dup.get("T.md")!);assert.equal(captureSpecBasis(buildIndex(dup),dup,"T.md"),null);
 const conflict=files();conflict.set("C.md",n("C","        attribute rating : ScalarValues::Real [0..1]; // review unit: V",[],true));conflict.set("T.md",n("T","",["B::B","C::C"],false,"Draft","","proposed"));
 assert.match(specifyProposalIssues(work(conflict)).join(" "),/conflicting/);
});
test("reuse exact provenance and separate abstract proposal, no stale reference or concrete parent",()=>{
 const f=files(),r=work(f),s=captureSpecBasis(buildIndex(f),f,"S.md")!;
 const ref={path:s.path,uid:s.uid,snapshot:JSON.stringify(s),purpose:"Reuse reference",reason:"Compare source"};r.rows[SPC_REFS]=[ref];
 assert.equal(specifyBasisIssue(r,f),"");ref.purpose="Proposed abstract parent";assert.match(specifyBasisIssue(r,f),/abstract parent/);
 ref.purpose="Reuse reference";f.set("S.md",f.get("S.md")!.replace("rating = 5","rating = 6"));assert.match(specifyBasisIssue(r,f),/stale/);
});
test("requirement quality negative, empty, duplicate or untraced rows cannot submit",()=>{
 const r=work();for(const k of ["q.one","q.ver","q.trace"])r.vals[k]="No";
 assert.ok("error" in submitSection(d,r,"write-the-requirements",actor,now));
 for(const k of ["q.one","q.ver","q.trace"])r.vals[k]="Yes";
 assert.ok("error" in submitSection(d,r,"write-the-requirements",actor,now));
 r.rows.reqs=[{id:"REQ-X",st:"The unit shall report.",sub:"functional",vm:"test",src:"Stakeholder need"}];
 assert.ok("rec" in submitSection(d,r,"write-the-requirements",actor,now));
 r.rows.reqs.push({...r.rows.reqs[0]!});assert.ok("error" in submitSection(d,r,"write-the-requirements",actor,now));
});
test("request retains exact intent, direct and requester inputs are not authoritative",()=>{
 const f=files(),p=planWorkRequest("SPC",{description:"Specify this",pn:"asserted",revision:"X",partWording:"wording",urgency:"Routine",urgencyReason:"",neededBy:"",recipient:"",values:{"sp.intent":"Need 2 V"}},actor,f,now);
 assert.deepEqual(p.problems,[]);const w=p.writes[0]!,req=parseWorkRequest(w.after)!;f.set(w.path,w.after);
 const r=work(f);seedRequestWork(r,req,requestReference(w.path,w.after));assert.equal(r.vals["sp.intent"],"Need 2 V");assert.equal(r.specBasis?.pn,"");assert.equal(req.pn,"asserted");
 const result=submitSection(d,r,"propose-specifications",actor,now);if(!("rec" in result))throw Error(result.error);
 const plan=planSaveFlow(d,result.rec,f);assert.deepEqual(plan.problems,[]);assert.equal(validateRequestFlowWrite(plan.writes[0]!.after,f),"");
 f.set("A.md",f.get("A.md")!.replace("rating","other"));assert.match(validateRequestFlowWrite(plan.writes[0]!.after,f),/changed/);
});
test("old section keys preserved; earlier work is not rewritten or completed by upgrade",()=>{
 const f=files(),r=work(f);delete r.specBasis;assert.ok("error" in submitSection(d,r,"driving-reason",actor,now));
 assert.deepEqual(flowSections(d).map(s=>s.key),["driving-reason","choose-what-to-specify","propose-specifications","define-the-function","define-the-design","write-the-requirements","files-and-evidence"]);
 const host={files:()=>f,author:()=>actor,applyPlan:async()=>{throw Error("not invoked");}};
 assert.ok(beginFlow("SPC",buildIndex(f),"",host,now));assert.equal(beginFlow("SPC",buildIndex(f),"T.md",host,now),"");assert.equal(currentFlow()?.rec.specBasis?.uid,"T");closeFlow();
});
test("completion stays proposal-only and pinned history cannot silently be changed",()=>{
 const f=files();let r=work(f);r.vals["rs.type"]="Other";r.vals["rs.stmt"]="Definition review";
 for(const [k,v] of Object.entries({"f.name":"Function","f.stmt":"Reports status","f.perf":"2 s","d.name":"Design","d.how":"Use input","q.one":"Yes","q.ver":"Yes","q.trace":"Yes"}))r.vals[k]=v;
 r.rows.reqs=[{id:"REQ-X",st:"The unit shall report within 2 s.",sub:"functional",vm:"test",src:"Stakeholder need"}];
 for(const s of flowSections(d).filter(s=>s.key!=="files-and-evidence")){
  const result=submitSection(d,r,s.key,actor,now);if(!("rec" in result))throw Error(result.error);r=result.rec;
 }
 assert.equal(r.status,"complete");
 const plan=planSaveFlow(d,r,f);assert.deepEqual(plan.problems,[]);assert.equal(plan.writes.length,1);
 f.set(plan.writes[0]!.path,plan.writes[0]!.after);
 const other=captureSpecBasis(buildIndex(f),f,"S.md")!;
 const altered={...r,pick:"S.md",specBasis:other,status:"open" as const};
 assert.match(planSaveFlow(d,altered,f).problems.join(" "),/immutable/);
 assert.match(validateRequestFlowWrite(JSON.stringify(altered),f),/Unreadable/);
 r.vals["q.one"]="No";assert.equal(sectionState(d,r,flowSections(d).find(s=>s.key==="write-the-requirements")!),"stale");
 assert.ok(planSaveFlow(d,r,f).problems.length);
});
test("recorded manufacturer alternatives and per-MPN mapped documents stay read-only and scoped",()=>{
 const f=files(),sha="a".repeat(64);
 f.set("T.md",f.get("T.md")!.replace("status: Draft", "status: Draft\nmanufacturer1: Vendor A\nmfgPn1: SAME\nmanufacturer2: Vendor B\nmfgPn2: SAME")+
  "\n```mdse-file\nkind: datasheet\nroot: sharepoint\nfile: synthetic.pdf\nrev: A\nsha256: "+sha+"\nmanufacturerParts: [{\"manufacturer\":\"Vendor A\",\"mpn\":\"SAME\"}]\n```\n");
 const r=work(f),b=r.specBasis!;
 assert.equal(b.manufacturers.length,2);assert.equal(b.documents.length,1);
 assert.equal(b.documents[0]?.sha256,sha);assert.deepEqual(b.documents[0]?.manufacturerParts,[{manufacturer:"Vendor A",mpn:"SAME"}]);
 const result=submitSection(d,r,"propose-specifications",actor,now);if(!("rec" in result))throw Error(result.error);
 assert.equal(planSaveFlow(d,result.rec,f).writes.length,1);
 f.set("T.md",f.get("T.md")!.replace("synthetic.pdf","changed.pdf"));assert.match(specifyBasisIssue(r,f),/changed/);
});
