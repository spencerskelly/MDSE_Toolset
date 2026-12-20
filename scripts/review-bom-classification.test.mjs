import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {tmpdir} from "node:os";
import {parseReviewNote,classifyReview,inspectVault} from "./review-bom-classification.mjs";
function row(pn,level,uid,fields={},usage=false){
 const extra=Object.entries(fields).map(([k,v])=>k+": "+JSON.stringify(v)).join("\n");
 const text="---\ntype: Object\npartNumber: "+JSON.stringify(pn)+"\nuid: "+uid+"\n"+extra+"\n---\n# Synthetic\n\n"+String.fromCharCode(96).repeat(3)+"sysml\npackage P { \n part def D {\n"+(usage?"  part child : X::Y {\n  }\n":"")+" }\n}\n"+String.fromCharCode(96).repeat(3)+"\n";
 return {text,rel:"BOM/Parts/"+level+"/Synthetic/"+uid+".md"};
}
const parse=r=>parseReviewNote(r.rel,r.text);
test("standalone BOM root is an assembly candidate; master and revision remain one group",()=>{
 const r=classifyReview([parse(row("SYN-1","Product","master",{bomRole:"final",objectType:"Product",partCategory:"Review"})),parse(row("SYN-1","Product","rev",{revision:"A"},true))]);
 assert.equal(r.summary.partNumbers,1);assert.equal(r.findings[0].candidate,"Assembly");assert.equal(r.findings[0].review,true);assert.equal(r.findings[0].revisionCount,1);assert.equal(r.authorizesWrite,false);
});
test("sales role and family distinguish product from spare and unknown root",()=>{
 const r=classifyReview([parse(row("SYN-1","Product","m1",{salesRole:"product",partCategory:"Kit"},true)),parse(row("SYN-2","Product","m2",{salesRole:"spare",bomRole:"final"},true)),parse(row("SYN-3","Product","m3",{bomRole:"final"})),parse(row("SYN-4","Part","m4",{bomRole:"part",objectType:"Part"}))]);
 assert.deepEqual(r.findings.map(f=>f.candidate),["Product","Assembly","Review","Part"]);
});
test("duplicate master, revision or UID and unsupported frontmatter are held",()=>{
 const r=classifyReview([parse(row("SYN-1","Product","same",{},true)),parse(row("SYN-1","Assembly","same",{},true)),parse(row("SYN-2","Assembly","m2",{},true)),parse(row("SYN-2","Assembly","r2",{revision:"A"})),parse(row("SYN-2","Assembly","r3",{revision:"A"})),parseReviewNote("BOM/Parts/Part/Synthetic/bad.md","invalid")]);
 assert.deepEqual(r.findings.map(f=>f.candidate),["Review","Review"]);assert.equal(r.summary.unresolvedNotes,1);
});
test("audit reads current BOM only, preserves every file and excludes replaced imports",t=>{
 const root=fs.mkdtempSync(path.join(tmpdir(),"mdse-classification-review-"));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const a=row("SYN-1","Product","m",{bomRole:"final"},true),b=row("SYN-2","Part","p",{bomRole:"part"});
 for(const r of [a,b]){const dest=path.join(root,r.rel);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,r.text);}
 const old=path.join(root,"99_System","11_Import","Replaced","BOM","Parts","Product","Synthetic","old.md");fs.mkdirSync(path.dirname(old),{recursive:true});fs.writeFileSync(old,a.text);
 const report=inspectVault(root);assert.equal(report.summary.notes,2);assert.equal(report.summary.groupsForReview,1);
 for(const r of [a,b])assert.equal(fs.readFileSync(path.join(root,r.rel),"utf8"),r.text);assert.equal(fs.readFileSync(old,"utf8"),a.text);
});
