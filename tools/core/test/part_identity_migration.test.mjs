import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import M from "../src/mdse_core.js";
import {planPartIdentityMigration} from "../src/part_identity_migration.ts";
import {noteReferences} from "../src/note_refs.ts";
const classes=JSON.parse(readFileSync(new URL("../src/classes.json",import.meta.url)));
const uid=i=>"20261224000000"+String(i).padStart(3,"0")+"example------";
const part=(pn,i,{revision="",id="OBJ-"+String(i).padStart(5,"0"),symbol="OBJ_"+String(i).padStart(5,"0")+"::P_Example",newline="\n"}={})=>{
 const [pkg,def]=symbol.split("::");
 const source=revision?"- BOM revision of: "+pn+"\n- CL1: "+revision:"- BOM Part Number: "+pn;
 return ("---\ntype: Object\nsubtype: part\nid: "+id+"\nuid: "+uid(i)+"\nstatus: Draft\neaType: BOM\ntags: []\npartNumber: "+JSON.stringify(pn)+"\n"+(revision?"revision: "+JSON.stringify(revision)+"\n":"")+"sourceRole: authoritative-model\nprimarySymbol: "+symbol+"\n---\n# Part\n\nEngineer text.\n\n## Source: EA\n\n"+source+"\n\n"+M.renderSysmlSection("package "+pkg+" {\n    part def "+def+";\n}\n")).replaceAll("\n",newline);
};
test("canonical PN keys round-trip exact UTF-8, delimiters and leading zeros; no collisions with numbered model IDs",()=>{
 const cases=[["00012",""],["a@b","C"],["a","b@C"],["ABC A",""],["ABC","A"],["x%20y","#"],["x y","#"],["élément/Ω","A"],["OBJ-00001",""],["x","-0"],["a'b","β"]];
 const ids=cases.map(([p,r])=>M.partStorageId(p,r));assert.equal(new Set(ids).size,cases.length);
 cases.forEach(([partNumber,revision],i)=>assert.deepEqual(M.decodePartStorageId(ids[i]),{partNumber,revision}));
 for(const bad of ["PN:","PN:abc@","PN:abc@@d","PN:%61","PN:%ff","PN:a b","PN:a%2fb","PN:%00","OBJ-00001"])assert.equal(M.decodePartStorageId(bad),null,bad);
 assert.throws(()=>M.partStorageId("a\0b"));assert.throws(()=>M.partStorageId("\ud800"));
});
test("migration changes only legacy ID and adds traceability; UID/path/native symbol and exact CRLF survive",()=>{
 const p="Parts/00012.md",r="Parts/00012 A.md";
 const original=part("00012",1,{newline:"\r\n"}), second=part("00012",2,{revision:"A"});
 const parent=part("PARENT",3).replace("part def P_Example;","part def P_Example { part child : OBJ_00002::P_Example; }");
 const snapshot=new Map([[p,original],[r,second],["Parts/parent.md",parent]]);
 const a=planPartIdentityMigration(snapshot,classes);
 assert.equal(a.report.status,"ready-for-review",JSON.stringify(a.report));assert.equal(a.changes.length,3);assert.equal(a.report.authorizesWrite,false);
 const m=a.changes.find(x=>x.path===p);assert.equal(m.before,original);assert.equal(M.noteIdentity(m.after).modelId,"PN:00012");
 assert.equal(m.after.replace("id: PN:00012","id: OBJ-00001").replace("\r\n## Former ids\r\n\r\n- OBJ-00001\r\n\r\n",""),original);
 assert.equal(M.extractSysml(m.after),M.extractSysml(original));
 const applied=new Map(a.changes.map(x=>[x.path,x.after]));
 assert.equal(M.identityInventory(applied).highest.get("OBJ"),3);
 const deps=noteReferences([...applied].map(([path,text])=>({path,text})));
 assert(deps.get("Parts/parent.md").includes(r));assert(a.report.rows.find(x=>x.path===r).referencedBy.includes("Parts/parent.md"));
 assert.equal(planPartIdentityMigration(applied,classes).changes.length,0);
 assert.notEqual(planPartIdentityMigration(new Map([...snapshot,["Other.md","# new"]]),classes).report.snapshotSha256,a.report.snapshotSha256);
 // No normal import write is ever authorized by migration, even against exact bytes.
 assert(M.identityWriteClashes(snapshot,[{path:p,content:m.after}]).length);
});
test("duplicate legacy ID, UID, native symbol, physical key, incompatible display, malformed/new mismatched ID hold",()=>{
 const a=part("A",1),b=part("A",2);
 for(const snapshot of [
  [["a.md",a],["b.md",b]],
  [["a.md",a],["b.md",part("B",1)]],
  [["a.md",a],["b.md",part("B",2,{symbol:"OBJ_00001::P_Example"})]],
  [["a.md",a],["A.md",part("B",2)]],
  [["a.md",part("A",1,{id:"PN:B"})]],
  [["a.md",part("A",1)],["b.md",part("A",2,{revision:"B"})],["c.md",part("A B",3)]]
 ])assert.equal(planPartIdentityMigration(snapshot,classes).report.status,"held");
 const newPart=part("A",1,{id:"PN:A"});
 assert.deepEqual(M.validate(newPart,classes),[]);
 assert(M.identityWriteClashes([], [{path:"a.md",content:newPart}]).length);
 assert.deepEqual(M.identityWriteClashes([], [{path:"a.md",content:newPart}],{allowPartEncoding:true}),[]);
 assert(M.validate(newPart.replace("id: PN:A","id: PN:B"),classes).some(x=>x.code==="BAD_ID"));
 assert(M.validate(newPart.replace("eaType: BOM","eaType: Class"),classes).some(x=>x.code==="BAD_ID"));
});
test("governed legacy merged BOM records retain matching but are held for explicit migration reconciliation",()=>{
 const merged=part("M-01",1).replace("eaType: BOM","eaType: Class").replace("sourceRole: authoritative-model","importHash: abcdef0123456789\nsourceRole: authoritative-model").replace("## Source: EA","## Former ids\n\n- OBJ-00015\n\n## Source: EA").replace("- BOM Part Number: M-01","- BOM Part Number: M-01\n- BOM source: example.tsv (SHA-256 "+"a".repeat(64)+")");
 assert.equal(M.noteIdentity(merged).kind,"part");
 assert.equal(M.noteIdentity(merged).identifier,"M-01");
 assert.equal(planPartIdentityMigration([["merged.md",merged]],classes).report.status,"held");
 assert.equal(M.noteIdentity(merged.replace("## Former ids","## Notes")).kind,"model");
});
