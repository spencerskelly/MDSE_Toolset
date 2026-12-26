import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {parseReviewNote,classifyReview} from "./review-bom-classification.mjs";
import {projectHybridPlacement,inspectHybridPlacement} from "./review-hybrid-placement.mjs";
const profile=JSON.parse(fs.readFileSync(new URL("../governance/schemas/workspace-layout.0.2.candidate.json",import.meta.url),"utf8"));
const row=(pn,uid,{level="Part",type="Electronic Component",category="Resistor",revision="",...extra}={})=>{
 const fields={type:"Object",partNumber:pn,uid,bomType:type,bomCategory:category,bomRole:"part",objectType:level,...(revision?{revision}:{}),...extra};
 return {rel:"BOM/Parts/"+level+"/Synthetic/"+uid+".md",text:"---\n"+Object.entries(fields).map(([k,v])=>k+": "+JSON.stringify(v)).join("\n")+"\n---\n# Synthetic\n\n```sysml\npackage P { part def D; }\n```\n"};
};
const parse=r=>parseReviewNote(r.rel,r.text);
const review=rows=>projectHybridPlacement(classifyReview(rows.map(parse)),profile);
test("known leaf classification suggests only an existing profile folder and retains revisions",()=>{
 const r=review([row("SYN-1","m"),row("SYN-1","r",{revision:"A"})]);
 assert.equal(r.groups[0].targetFolder,"1_Structures/17_Components/171_Electronic_Part");
 assert.deepEqual(r.groups[0].notes.map(n=>n.uid),["m","r"]);
 assert.equal(r.authorizesWrite,false);
});
test("missing type and ambiguous module or marking data are held; type mismatch does not infer route",()=>{
 const r=review([row("SYN-1","m",{type:""}),row("SYN-2","n",{type:"PCBA",category:"PCBA"}),row("SYN-3","o",{type:"Label & Packaging",category:"Label"}),row("SYN-4","p",{type:"Mechanical"})]);
 assert.equal(r.summary.candidateGroups,0);assert.equal(r.summary.heldGroups,4);
});
test("malformed duplicate PN and UID are explicit holds, even when other notes parse",()=>{
 const bad=row("SYN-1","other");bad.text=bad.text.replace('bomType: "Electronic Component"','bomType: [bad]');
 const r=classifyReview([parse(row("SYN-1","m")),parse(bad)]);
 assert.equal(r.findings[0].candidate,"Review");assert.match(r.findings[0].reason.join(" "),/unresolved note with same part number/);
 const uidBad=row("SYN-2","m");uidBad.text=uidBad.text.replace('bomType: "Electronic Component"','bomType: [bad]');
 assert.equal(classifyReview([parse(row("SYN-1","m")),parse(uidBad)]).findings[0].candidate,"Review");
});
test("unresolved scan holds placement of otherwise classifiable groups",()=>{
 const r=review([row("SYN-1","m"),{rel:"BOM/Parts/Part/bad.md",text:"not a note"}]);
 assert.equal(r.summary.unresolvedNotes,1);assert.equal(r.groups[0].targetFolder,null);
});
test("profile mismatch does not create a new destination",()=>{
 const candidate=classifyReview([parse(row("SYN-1","m"))]);
 const incomplete=structuredClone(profile);incomplete.engineeringFolders["1_Structures"]["17_Components"]=[];
 assert.throws(()=>projectHybridPlacement(candidate,incomplete),/Destination missing/);
});
test("filesystem inspection leaves legacy notes byte-identical and does not create target folders",t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),"mdse-hybrid-"));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const n=row("SYN-1","m"),file=path.join(root,n.rel);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,n.text);
 const r=inspectHybridPlacement(root);assert.equal(r.summary.candidateGroups,1);
 assert.equal(fs.readFileSync(file,"utf8"),n.text);assert.equal(fs.existsSync(path.join(root,"1_Structures")),false);
});
test("product routing requires recognized sales evidence and packaging is distinct from labels",()=>{
 const r=review([
  row("SYN-1","m",{level:"Product",category:"Charger",partCategory:"Charger",salesRole:"product"}),
  row("SYN-2","n",{level:"Product",category:"Charger",partCategory:"Charger",salesRole:"spare"}),
  row("SYN-3","o",{type:"Label & Packaging",category:"Box Carton"}),
  row("SYN-4","p",{type:"Label & Packaging",category:"Label"})
 ]);
 assert.deepEqual(r.groups.map(g=>g.targetFolder),["1_Structures/11_Charger",null,"1_Structures/17_Components/178_Shipped_Part",null]);
});
