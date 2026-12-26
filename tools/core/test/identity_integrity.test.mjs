import test from "node:test";
import assert from "node:assert/strict";
import M from "../src/mdse_core.js";
const uid=i=>"20261223000000"+String(i).padStart(3,"0")+"example------";
const note=(id,i,extra="",body="")=>`---\ntype: Object\nsubtype: part\nid: ${id}\nuid: ${uid(i)}\nstatus: Draft\ntags: []\n${extra}---\n# Synthetic\n${body}`;
const part=(id,i,pn,rev="")=>note(id,i,`eaType: BOM\npartNumber: ${JSON.stringify(pn)}\n${rev?`revision: ${rev}\n`:""}`);
test("physical general identifier is PN or PN+CL1; EA alias is not physical proof",()=>{
 const m=M.noteIdentity(part("OBJ-00001",1,"0001 - X"));
 assert.equal(m.identifier,"0001 - X");assert.equal(m.uid,uid(1));assert.equal(m.modelId,"OBJ-00001");
 const r=M.noteIdentity(part("OBJ-00002",2,"0001 - X","A"));assert.equal(r.identifier,"0001 - X A");assert.notEqual(m.key,r.key);
 assert.equal(M.noteIdentity(note("OBJ-00003",3,'eaType: Class\npartNumber: "0001 - X"\n')).identifier,"OBJ-00003");
 assert.equal(M.noteIdentity(note("OBJ-00004",4,'eaType: BOM\nabstract: true\npartNumber: "0001 - X"\n')).kind,"model");
});
test("allocation reserves frontmatter plus former ID and UID, ignores example body and code heading",()=>{
 const prior=uid(8), text=note('"OBJ-00119"',1,"",`id: OBJ-09999\n\n## Former ids\n- OBJ-00140 / ${prior}\n\n## Notes\n- OBJ-09998\n`);
 const a=M.identityInventory([["Moved/P.md",text]]);
 assert.equal(a.highest.get("OBJ"),140);assert(a.uids.has(prior));assert(a.uids.has(uid(1)));
});
test("whole plan refuses reused IDs, duplicate UIDs, duplicate physical identity and dangerous case aliases",()=>{
 const old=part("OBJ-00001",1,"0012"), base=[["Parts/0012.md",old]];
 const plan=(path,content)=>({path,content});
 assert.deepEqual(M.identityWriteClashes(base,[plan("Parts/0012.md",old+"\nupdated body")]),[]);
 assert(M.identityWriteClashes(base,[plan("Concept/OBJ-00001.md",note("OBJ-00001",2))]).some(x=>x.includes("id OBJ-00001")));
 assert(M.identityWriteClashes(base,[plan("Different.md",note("OBJ-00002",1))]).some(x=>x.includes("uid")));
 assert(M.identityWriteClashes(base,[plan("Different.md",part("OBJ-00002",2,"0012"))]).some(x=>x.includes("identifier")));
 assert(M.identityWriteClashes(base,[plan("parts/0012.md",old)]).some(x=>x.includes("case-equivalent")));
 assert(M.identityWriteClashes([], [plan("A.md",note("OBJ-00002",2)),plan("B.md",note("OBJ-00002",3))]).some(x=>x.includes("id OBJ-00002")));
 assert(M.identityWriteClashes(base,[plan("Parts/0012.md","# no frontmatter")]).length);
 assert(M.identityWriteClashes([["old.md","---\nid: OBJ-00024\n---"]],[plan("new.md",note("OBJ-00024",2))]).length);
});
test("migration inventory is read only and holds actual collisions as well as ambiguous display names",()=>{
 const rows=M.partIdentifierInventory([["part.md",part("OBJ-00001",1,"ABC")],["rev.md",part("OBJ-00002",2,"ABC","A")],["other.md",part("OBJ-00003",3,"ABC A")],["unrelated.md",part("OBJ-00004",4,"00001")]]);
 assert.equal(rows.find(x=>x.path==="part.md").status,"ready-for-review");
 assert.equal(rows.find(x=>x.path==="rev.md").status,"hold");
 assert.equal(rows.find(x=>x.path==="other.md").status,"hold");
 assert(rows.every(x=>x.authorizesWrite===false));
});

test("legacy BOM provenance retains the same general identifier when PN property is added",()=>{
 const legacy=note("OBJ-00001",1,"eaType: BOM\n","## Source: EA\n\n- BOM Part Number: 011 - X\n");
 const normalized=legacy.replace("eaType: BOM\n",'eaType: BOM\npartNumber: "011 - X"\n');
 assert.equal(M.noteIdentity(legacy).identifier,"011 - X");
 assert.deepEqual(M.identityWriteClashes([["p.md",legacy]],[{path:"p.md",content:normalized}]),[]);
});

test("fixture range does not exhaust real allocation; former IDs and retired UIDs remain reserved on writes",()=>{
 const prior=uid(9), stored=part("OBJ-00001",1,"0001")+"\n## Former ids\n\n- OBJ-00025 / "+prior+"\n";
 const fixture=note("OBJ-99000",2,"fixture: true\n");
 const base=[["p.md",stored],["fixture.md",fixture]];
 assert.equal(M.identityInventory(base).highest.get("OBJ"),25);
 assert(M.identityWriteClashes(base,[{path:"p.md",content:part("OBJ-00001",1,"0001")}]).some(x=>x.includes("lose former id")));
 assert(M.identityWriteClashes(base,[{path:"new.md",content:note("OBJ-00026",9)}]).some(x=>x.includes("uid")&&x.includes("previously allocated")));
});

test("one sequence per class, reserves immediately, ignores fixture range and known recovery copies",()=>{
 const live=note("OBJ-00042",1)+"\n## Former ids\n\n- OBJ-00050\n";
 const inv=M.identityInventory([["A.md",live],["B.md",note("REQ-00009",2)],["Fixture.md",note("OBJ-99000",3,"fixture: true\n")],["99_System/11_Import/old/Replaced/X.md",note("OBJ-00888",4)]]);
 assert.equal(M.reserveNextNumberedId(inv.highest,"OBJ"),"OBJ-00051");
 assert.equal(M.reserveNextNumberedId(inv.highest,"REQ"),"REQ-00010");
 assert.equal(M.reserveNextNumberedId(inv.highest,"OBJ"),"OBJ-00052");
 assert.equal(M.reserveNextNumberedId(inv.highest,"DOC"),"DOC-00001");
 assert.throws(()=>M.reserveNextNumberedId(new Map([["OBJ",98999]]),"OBJ"),/ID_RANGE_EXHAUSTED/);
});
test("fresh gate rejects a stale free gap and duplicate ID on a different path before a write",()=>{
 const baseline=[["Elsewhere.md",note("OBJ-00042",1)]];
 const stale={path:"Folder/OBJ-00041.md",content:note("OBJ-00041",2)};
 assert(M.identityWriteClashes(baseline,[stale],{consecutiveNewIds:true}).some(x=>x.includes("next available is OBJ-00043")));
 assert(M.identityWriteClashes(baseline,[{path:"Other.md",content:note("OBJ-00042",2)}]).length);
 assert.deepEqual(M.identityWriteClashes(baseline,[{path:"b.md",content:note("OBJ-00044",3)},{path:"a.md",content:note("OBJ-00043",2)}],{consecutiveNewIds:true}),[]);
});
test("undo leaves a retired ID and UID reserved; ungoverned artifacts still delete normally",()=>{
 const text=note("OBJ-00081",1),stub=M.retiredNumberedIdentity(text);
 assert.equal(M.parse(stub).meta.status,"Retired");
 assert.equal(M.noteIdentity(stub).modelId,"OBJ-00081");assert.equal(M.noteIdentity(stub).uid,uid(1));
 assert.equal(M.reserveNextNumberedId(M.identityInventory([["Retired.md",stub]]).highest,"OBJ"),"OBJ-00082");
 assert.equal(M.retiredNumberedIdentity("# plain note"),null);
});
