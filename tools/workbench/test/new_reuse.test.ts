import test from "node:test";
import assert from "node:assert/strict";
import {buildIndex,outgoing} from "../src/index.ts";
import {classes} from "./harness.ts";
import {flowDef,startFlow,parseFlowNote,planSaveFlow,newPartReuseCandidates} from "../src/flows.ts";
import {captureNewReuse,initializeNewReuse,planNewReuseDraft,planNewChildRequest,NEW_CARRY,NEW_SPECS,newNumberState,planNewNumberRequest,planRequestedPartNumber} from "../src/new_reuse.ts";
import {parseWorkRequest} from "../src/work_requests.ts";
import {NUMBER_POLICY_PATH,renderNumberPolicy,withNumberRegister} from "../src/numbering.ts";
const actor="exampleperson",now=new Date(2026,11,24,12);
const note=(id:number,pn:string,role:string,rev:string,body:string)=>"---\ntype: Object\nsubtype: part\nid: OBJ-"+String(id).padStart(5,"0")+"\nuid: 2026010100000000"+id+actor+"\nstatus: Approved\npartNumber: "+pn+"\nobjectType: "+role+"\n"+(rev?"revision: "+rev+"\n":"")+"description: "+pn+"\nsourceRole: authoritative-model\nprimarySymbol: P"+id+"::D"+id+"\nmanufacturer1: SyntheticVendor\nmfgPn1: SyntheticCode\n---\n# "+pn+"\n\n## SysML v2\n\n```sysml\npackage P"+id+" {\n    part def D"+id+" {\n"+body+"\n    }\n}\n```\n";
const fixture=()=>new Map([
 ["child.md",note(1,"SYN1","Part","A","        attribute rating = 100;")],
 ["sub.md",note(2,"SYN2","Assembly","B","        part child : P1::D1 [3];")],
 ["replacement.md",note(3,"SYN3","Part","C","        attribute rating = 150;")],
 ["source.md",note(4,"SYN4","Product","D",`        attribute partNumber = "SYN4";
        attribute capacity : ScalarValues::Integer = 10;
        attribute label = "wide  gap";
        part child1 : P1::D1 [2] {
            attribute line = 10;
            attribute childRevision = "A";
            attribute refDes = "R1 R2";
        }
        part child2 : P1::D1 {
            attribute line = 20;
            attribute childRevision = "A";
            attribute quantity = 1.5;
            attribute unit = "Meter";
        }
        part subassembly : P2::D2 {
            attribute line = 30;
            attribute childRevision = "B";
        }`)]
]);
const setup=()=>{const files=fixture(),ix=buildIndex(files,{classes}),rec=startFlow(flowDef("NEW")!,ix,"source.md",actor,now,[]);
 assert.equal(initializeNewReuse(rec,ix,files),"");
 rec.vals["n.desc"]="New synthetic product";rec.vals["rs.stmt"]="Different capacity";rec.vals["new.review"]="Yes";return {files,ix,rec};};
test("NEW product carries all distinct occurrences, quantities, pins, hierarchy and supported scalars into one unnumbered draft",()=>{
 const {files,ix,rec}=setup(),before=[...files];assert.equal(rec.vals["n.type"],"Product");
 assert.equal(rec.rows[NEW_CARRY]!.length,3);assert.equal(rec.rows[NEW_SPECS]!.length,2);
 const spec=rec.rows[NEW_SPECS]!.find(s=>s.key==="capacity")!;spec.action="Change";spec.value="20";spec.change="Capacity increase";
 const {plan,rec:saved}=planNewReuseDraft(rec,ix,files,classes,actor,now);assert.deepEqual(plan.problems,[]);assert.ok(saved);assert.equal(plan.writes.length,2);
 const w=plan.writes[0]!;assert.equal(w.before,null);assert.match(w.after,/objectType: "Product"/);assert.match(w.after,/numberingStatus: "Review"/);
 assert.doesNotMatch(w.after,/^partNumber:|^revision:|^manufacturer1:|^mfgPn1:|status: Approved/m);
 assert.match(w.after,/part child1 : P1::D1 \[2\]/);assert.match(w.after,/attribute refDes = "R1 R2";/);
 assert.match(w.after,/attribute quantity = 1.5;/);assert.match(w.after,/attribute label = "wide  gap";/);assert.match(w.after,/attribute capacity : ScalarValues::Integer = 20;/);
 assert.match(w.after,/part subassembly : P2::D2/);
 const staged=new Map(files);for(const w of plan.writes)staged.set(w.path,w.after);
 assert.deepEqual(outgoing(buildIndex(staged,{classes}),w.path).filter(e=>e.kind==="hasPart").map(e=>e.to),["child.md","child.md","sub.md"]);
 assert.equal(parseFlowNote(plan.writes[1]!.after)?.vals["new.draftUid"],saved!.vals["new.draftUid"]);
 assert.deepEqual([...files],before);assert.equal(plan.readChecks?.length,3);
 assert.ok(planNewReuseDraft(saved!,ix,staged,classes,actor,now).plan.problems.length);
});
test("multiple selective line actions and immutable child PN request; never issue PN or silently substitute",()=>{
 const {files,ix,rec}=setup(),lines=rec.rows[NEW_CARRY]!;
 lines[0]!.action="Remove";lines[1]!.action="Request new PN";lines[1]!.change="Increase rating 100 to 150; change tolerance";
 const r=planNewChildRequest(rec,ix,files,lines[1]!.key!,actor,now);assert.deepEqual(r.plan.problems,[]);
 const req=parseWorkRequest(r.plan.writes[0]!.after)!;assert.equal(req.flow,"NEW");assert.equal(req.pn,"SYN1");assert.match(req.description,/Increase rating/);
 const staged=new Map(files);for(const w of r.plan.writes)staged.set(w.path,w.after);
 assert.ok(planNewChildRequest(r.rec!,ix,staged,lines[1]!.key!,actor,now).plan.problems.length);
 assert.match(planNewReuseDraft(r.rec!,ix,staged,classes,actor,now).plan.problems[0]!,/Resolve/);
 const row=r.rec!.rows[NEW_CARRY]![1]!;row.action="Replace existing";row.replacement="replacement.md";
 const next=planNewReuseDraft(r.rec!,ix,staged,classes,actor,now);assert.deepEqual(next.plan.problems,[]);
 const text=next.plan.writes[0]!.after;assert.doesNotMatch(text,/part child1 :/);assert.match(text,/part child2 : P3::D3/);assert.match(text,/attribute childRevision = "C"/);assert.match(text,/part subassembly : P2::D2/);
 assert.equal(next.plan.readChecks?.some(c=>c.path===row.request),true);
});
test("changed source or child, unsupported BOM and invalid scalar are held",()=>{
 const {files,ix,rec}=setup();let modified=new Map(files);modified.set("source.md",modified.get("source.md")!+"\nChanged");
 assert.ok(planNewReuseDraft(rec,ix,modified,classes,actor,now).plan.problems.length);
 modified=new Map(files);modified.set("child.md",modified.get("child.md")!+"\nChanged");
 assert.ok(planNewReuseDraft(rec,ix,modified,classes,actor,now).plan.problems.length);
 const spec=rec.rows[NEW_SPECS]![0]!;spec.action="Change";spec.value="20.2";spec.change="Change type";
 assert.ok(planNewReuseDraft(rec,ix,files,classes,actor,now).plan.problems.length);
 modified=new Map(files);modified.set("source.md",modified.get("source.md")!.replace("P2::D2","Unresolved::Part"));
 assert.ok(captureNewReuse(buildIndex(modified,{classes}),modified,"source.md").issues.length);
});
test("blank NEW supports each role and uses a separate guarded draft without PN",()=>{
 for(const role of ["Product","Assembly","Part"]){const files=new Map<string,string>(),ix=buildIndex(files,{classes}),rec=startFlow(flowDef("NEW")!,ix,"",actor,now,[]);Object.assign(rec.vals,{"n.desc":"New "+role,"n.type":role,"rs.stmt":"new design","new.review":"Yes"});const p=planNewReuseDraft(rec,ix,files,classes,actor,now);assert.deepEqual(p.plan.problems,[]);assert.match(p.plan.writes[0]!.after,new RegExp('objectType: "'+role+'"'));assert.doesNotMatch(p.plan.writes[0]!.after,/^partNumber:/m);}
});
test("NEW carries more than a preview page of occurrences without deduplication or truncation",()=>{
 const files=fixture();files.set("source.md",note(4,"SYN4","Assembly","D",Array.from({length:135},(_,i)=>"        part member_"+i+" : P1::D1 [2];").join("\n")));
 const ix=buildIndex(files,{classes}),rec=startFlow(flowDef("NEW")!,ix,"source.md",actor,now,[]);assert.equal(initializeNewReuse(rec,ix,files),"");
 Object.assign(rec.vals,{"n.desc":"Many lines","rs.stmt":"New configuration","new.review":"Yes"});assert.equal(rec.rows[NEW_CARRY]!.length,135);
 const plan=planNewReuseDraft(rec,ix,files,classes,actor,now).plan;assert.deepEqual(plan.problems,[]);assert.equal([...plan.writes[0]!.after.matchAll(/part member_\d+ :/g)].length,135);
});


test("concept PN request keeps a stable searchable UID reference, consumes no number, and refreshes changed draft evidence",()=>{
 const {files,ix,rec}=setup();const created=planNewReuseDraft(rec,ix,files,classes,actor,now);
 assert.deepEqual(created.plan.problems,[]);for(const w of created.plan.writes)files.set(w.path,w.after);
 const saved=created.rec!,current=buildIndex(files,{classes}),state=newNumberState(saved,current,files);
 assert.equal(state.status,"concept");assert.equal(state.reference,"PRE-"+saved.vals["new.draftUid"]);
 assert.equal(newPartReuseCandidates(current,files,state.reference).hits[0]!.note.uid,state.draft!.uid);
 const req=planNewNumberRequest(saved,current,files,actor,now);assert.deepEqual(req.plan.problems,[]);assert.equal(req.plan.writes.length,1);
 assert.ok(!req.plan.writes[0]!.path.includes("Number Register"));for(const w of req.plan.writes)files.set(w.path,w.after);
 assert.equal(newNumberState(req.rec!,current,files).status,"requested");
 assert.ok(planNewNumberRequest(req.rec!,current,files,actor,now).plan.problems.length);
 const w=created.plan.writes[0]!;files.set(w.path,w.after+"\nConcept changed");const updated=buildIndex(files,{classes});
 assert.equal(newNumberState(req.rec!,updated,files).status,"stale");assert.ok(planRequestedPartNumber(req.rec!,updated,files).problems.length);
 const refreshed=planNewNumberRequest(req.rec!,updated,files,actor,new Date(now.getTime()+1000));assert.deepEqual(refreshed.plan.problems,[]);assert.equal(refreshed.rec!.rows["newNumberRequests"]!.length,2);
 const damaged=JSON.parse(JSON.stringify(refreshed.rec));damaged.rows.newNumberRequests.shift();
 assert.ok(planSaveFlow(flowDef("NEW")!,damaged,files).problems.length);
});
test("coordinator preview uses next consecutive register number and preserves UID and native definition",()=>{
 const {files,ix,rec}=setup(),created=planNewReuseDraft(rec,ix,files,classes,actor,now);for(const w of created.plan.writes)files.set(w.path,w.after);
 const current=buildIndex(files,{classes}),req=planNewNumberRequest(created.rec!,current,files,actor,now);for(const w of req.plan.writes)files.set(w.path,w.after);
 assert.ok(planRequestedPartNumber(req.rec!,current,files).problems.length,"draft policy held");
 files.set(NUMBER_POLICY_PATH,renderNumberPolicy({partStart:"42000000",partEnd:"99999999",status:"approved"}));
 const issued=planRequestedPartNumber(req.rec!,current,files);assert.deepEqual(issued.problems,[]);assert.equal(issued.writes.length,1);
 assert.match(issued.writes[0]!.after,/partNumber: "42000000"/);
 assert.equal(issued.readChecks?.length,3);
 const writes=withNumberRegister(files,issued.writes,actor,now);for(const w of writes)files.set(w.path,w.after);
 const final=buildIndex(files,{classes}),state=newNumberState(req.rec!,final,files);assert.equal(state.status,"assigned");assert.equal(state.draft!.uid,created.rec!.vals["new.draftUid"]);
 assert.equal(state.draft!.block,current.notes.get(state.draft!.path)!.block);
 assert.equal(newPartReuseCandidates(final,files,state.reference).hits[0]!.note.uid,state.draft!.uid);
 assert.ok(planRequestedPartNumber(req.rec!,final,files).problems.length);
});
