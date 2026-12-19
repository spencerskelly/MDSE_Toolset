import test from "node:test";
import assert from "node:assert/strict";
import {reviewEcoScopeSnapshots} from "./release-eco-scope.mjs";
const uid=n=>"2026121912000000"+n+"engineera----";
const ecoPath="ECO/ECO-261219.md",expected={ecoUid:uid(1),ecoNumber:"ECO-261219",ecoPath};
function note(n,type,subtype,extra=[]){
 return ["---","type: "+type,"subtype: "+subtype,"id: "+(type==="Info"?"ECO":"OBJ")+"-"+String(n).padStart(5,"0"),"uid: "+uid(n),"status: Draft","tags: []",...extra,"---","# Synthetic "+n,""].join("\n");
}
const part=(n,rev,body="")=>note(n,"Object","part",["partNumber: SYNTHETIC-PART","revision: "+rev])+body;
const change=(n,links,extra=[])=>note(n,"Info","change",["ecoNumber: ECO-261219"+(n===1?"":"-02"),"drives: "+JSON.stringify(links),...extra]);
function run(a,b,paths){
 return reviewEcoScopeSnapshots({base:"a".repeat(40),head:"b".repeat(40),before:new Map(a),after:new Map(b),changedPaths:paths,problems:[]},expected);
}
test("exact revision drive required; other revisions never substituted",()=>{
 const a=[["A.md",part(2,"A")],["B.md",part(3,"B")]];
 const b=[["A.md",part(2,"A","changed")],["B.md",part(3,"B")],[ecoPath,change(1,["[[B|Revision B]]"])]];
 const r=run(a,b,["A.md",ecoPath]);
 assert.equal(r.changed[0].review,"missing-part-drive");assert.equal(r.changed[0].after.revision,"A");
 assert.equal(r.extraTargets[0].revision,"B");assert.equal(r.authorizesEcoClosure,false);
});
test("UID-preserving moves count once and a correct drive is reconciled",()=>{
 const r=run([["old.md",part(2,"A")]],[["new.md",part(2,"A")],[ecoPath,change(1,["[[new|Synthetic]]"])]],["old.md","new.md",ecoPath]);
 assert.equal(r.changed.length,1);assert.equal(r.changed[0].review,"driven");assert.equal(r.changed[0].before.path,"old.md");
});
test("duplicates, ambiguous basenames, unresolved links and malformed lists hold visibly",()=>{
 const a=[["A.md",part(2,"A")],["other/A.md",part(3,"B")],["B.md",part(4,"C")]];
 const b=[...a,[ecoPath,change(1,["[[A]]","[[Missing]]","[[B]]","[[B]]"])]];
 const r=run(a,b,[ecoPath,"A.md","B.md"]);
 for(const code of ["AMBIGUOUS_DRIVE_TARGET","UNRESOLVED_DRIVE_TARGET","DUPLICATE_DRIVE"])assert(r.findings.some(f=>f.code===code));
 const invalid=run(a,[...a,[ecoPath,change(1,["[[B]]"]).replace("drives:","DRIVES:")]], [ecoPath]);
 assert(invalid.findings.some(f=>f.code==="INVALID_DRIVES_LIST"));
});
test("historical approvals do not suppress competing ECO review",()=>{
 const a=[["A.md",part(2,"A")],["ECO/ECO-261219-02.md",change(3,["[[A]]"],["approvedOn: 2026-12-01"])]];
 const b=[...a.slice(1),["A.md",part(2,"A","changed")],[ecoPath,change(1,["[[A]]"])]];
 const r=run(a,b,["A.md",ecoPath]);
 assert.equal(r.overlaps.length,2);assert(r.overlaps.every(o=>o.historicalApprovalPresent&&o.review==="git-authority-review-required"));
});
test("removed identities, additional ECOs, and external changes remain visible",()=>{
 const a=[["A.md",part(2,"A")]],b=[[ecoPath,change(1,["[[B]]"])],["B.md",part(3,"B")],["ECO/other.md",change(4,["[[B]]"])]];
 const r=run(a,b,["A.md","B.md",ecoPath,"ECO/other.md","drawing.pdf"]);
 assert(r.changed.some(n=>n.review==="removed-governed-identity"));
 assert(r.changed.some(n=>n.review==="additional-eco"));
 assert.deepEqual(r.unclassified,["drawing.pdf"]);assert.equal(r.complete,false);
});
