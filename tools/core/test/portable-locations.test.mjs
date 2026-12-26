import test from "node:test";
import assert from "node:assert/strict";
import {portableLocationMap,desktopMappedLocations,PORTABLE_DOCUMENT_ROOTS,validateRetainedDocumentRoots,portableDocumentRootIds} from "../src/portable_locations.ts";
const uid="20261222000000000pilot--------";
function fixture(base="C:\\Pilot"){
 const roots=[{id:"vault",effectivePath:base+"\\Vault"},...Object.keys(PORTABLE_DOCUMENT_ROOTS).map(id=>({id,effectivePath:base+"\\"+id})),{id:"capture-inbox",effectivePath:base+"\\Capture Inbox"}];
 return {schema:"mdse-portable-locations/1",vaultUid:uid,roots};
}
test("all three tools resolve the same private locations, including a synced external root",()=>{
 const m=fixture(),r=m.roots.find(x=>x.id==="drawings");r.effectivePath="D:\\Synced Share\\Drawings";
 assert.equal(portableLocationMap(m,uid,["drawings"]).get("drawings"),r.effectivePath);
 assert.equal(desktopMappedLocations(m,uid,"C:\\Pilot\\Vault",Object.keys(PORTABLE_DOCUMENT_ROOTS)).get("drawings"),r.effectivePath);
 assert.equal(desktopMappedLocations(m,uid,"C:\\Pilot\\Vault",["capture-inbox"]).get("capture-inbox"),"C:\\Pilot\\Capture Inbox");
});
test("old location map is held after relocation until remapped; existing root IDs unchanged",()=>{
 assert.throws(()=>desktopMappedLocations(fixture(),uid,"D:\\Moved\\Vault",["drawings"]),/differs/);
 const m=fixture("D:\\Moved");
 assert.equal(desktopMappedLocations(m,uid,"D:\\Moved\\Vault",["drawings"]).get("drawings"),"D:\\Moved\\drawings");
});
test("foreign UID, duplicate IDs, overlap, traversal and missing capture root are held",()=>{
 assert.throws(()=>portableLocationMap(fixture(),"20261222000000001pilot--------",["drawings"]),/does not belong/);
 let m=fixture();m.roots.push(m.roots[0]);assert.throws(()=>portableLocationMap(m,uid,["drawings"]),/duplicate/);
 m=fixture();m.roots.find(x=>x.id==="drawings").effectivePath="C:\\Pilot\\Vault\\Drawings";assert.throws(()=>portableLocationMap(m,uid,["drawings"]),/Overlapping/);
 m=fixture();m.roots.find(x=>x.id==="drawings").effectivePath="C:\\Pilot\\..\\Drawings";assert.throws(()=>portableLocationMap(m,uid,["drawings"]),/Invalid mapped/);
 m=fixture();m.roots=m.roots.filter(x=>x.id!=="capture-inbox");assert.throws(()=>portableLocationMap(m,uid,["capture-inbox"]),/Missing/);
});
test("every mapped root participates in overlap and alias review regardless of requested subset",()=>{
 for(const id of ["ai-evidence","work","capture-inbox","pdm-drawings"]){
  const m=fixture();m.roots=m.roots.filter(r=>r.id!==id);
  m.roots.push({id,effectivePath:"c:\\pilot\\DRAWINGS\\same"});
  assert.throws(()=>portableLocationMap(m,uid,["datasheets"]),/Overlapping/);
 }
 let m=fixture();
 m.roots.push({id:"Drawings",effectivePath:"D:\\Different"});
 assert.throws(()=>portableLocationMap(m,uid,["datasheets"]),/duplicate/);
 for(const p of ["C:\\Pilot\\CON.txt","C:\\PILOT\\AUX","C:\\PILOT\\PROGRA~1","C:\\Pilot\\folder：stream","\\\\?\\C:\\Pilot","C:\\Pilot\\trailing."]){
  const m=fixture();m.roots.push({id:"ai-work",effectivePath:p});
  assert.throws(()=>portableLocationMap(m,uid,["datasheets"]),/Invalid mapped/);
 }
});

test("retained legacy custom roots cannot alias proposal or other workspace roots",()=>{
 const m=fixture();
 m.roots.push({id:"ai-work",effectivePath:"D:\\AIWork"},{id:"work",effectivePath:"C:\\Pilot\\Work"},{id:"pdm-design",effectivePath:"\\\\host\\share\\CAD"});
 assert.ok(portableDocumentRootIds(m,uid).includes("pdm-design"));
 for(const id of ["ai-work","work"])assert.throws(()=>portableLocationMap(m,uid,[id]),/not an engineering/);
 assert.throws(()=>validateRetainedDocumentRoots(m,uid,[{name:"legacy",path:"D:\\AIWork"}]),/Overlapping/);
 assert.throws(()=>validateRetainedDocumentRoots(m,uid,[{name:"AI-Work",path:""}]),/Reserved/);
 assert.doesNotThrow(()=>validateRetainedDocumentRoots(m,uid,[{name:"legacy",path:"D:\\Distinct"}]));
});
