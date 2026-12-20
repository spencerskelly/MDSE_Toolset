import test from "node:test";
import assert from "node:assert/strict";
import {analyzeImpactSnapshots,inspectAreaOfEffect} from "./release-impact-review.mjs";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {execFileSync} from "node:child_process";
const uid=n=>"2026121912000000"+n+"engineera----";
function note(n,{type="Object",subtype="part",id="PRT",symbol="P"+n,extra=[],sysml=""}={}){
 return ["---","type: "+type,"subtype: "+subtype,"id: "+id+"-"+String(n).padStart(5,"0"),"uid: "+uid(n),"status: Draft","tags: []","primarySymbol: "+symbol,...extra,"---","# Synthetic "+n,"",...(sysml?["## SysML v2","","\x60\x60\x60sysml",sysml,"\x60\x60\x60",""]:[])].join("\n");
}
const child=(n,revision)=>note(n,{extra:["partNumber: SYNTHETIC-PART","revision: "+revision],sysml:"part def P"+n+" {}"});
const parent=target=>note(3,{extra:["partNumber: SYNTHETIC-ASSEMBLY","revision: A"],sysml:"part def P3 { part child : "+target+"; }"});
function run(before,after,paths,limit){
 return analyzeImpactSnapshots({base:"a".repeat(40),head:"b".repeat(40),before:new Map(before),after:new Map(after),changedPaths:paths,problems:[]},limit===undefined?{}:{limit});
}
test("where-used follows the exact referenced revision and preserves removed relationships",()=>{
 const a=[["A.md",child(1,"A")],["B.md",child(2,"B")],["Parent.md",parent("P1")]];
 const b=[["A.md",child(1,"A")+"\nChanged."],["B.md",child(2,"B")],["Parent.md",parent("P2")]];
 const r=run(a,b,["A.md"]);
 assert(r.before.nodes.some(n=>n.path==="Parent.md"));
 assert(!r.before.nodes.some(n=>n.path==="B.md"));
 assert(!r.after.nodes.some(n=>n.path==="Parent.md"));
 assert(r.affected.some(n=>n.base?.path==="Parent.md"&&n.head===null));
 assert.equal(r.authorizesRelease,false);assert.equal(r.complete,false);
});
test("impact follows satisfaction and verification relationships in both directions",()=>{
 const object=note(1,{sysml:"part def P1 { satisfy requirement R4; }"});
 const requirement=note(4,{type:"Requirement",subtype:"",id:"REQ",symbol:"R4",sysml:"requirement def R4 {}"});
 const verify=note(5,{type:"Verification",subtype:"",id:"VER",symbol:"V5",sysml:"verification def V5 { objective { verify R4; } }"});
 const a=[["Object.md",object],["Req.md",requirement],["Verify.md",verify]];
 const r=run(a,a,["Object.md"]);
 assert(r.after.nodes.some(n=>n.path==="Req.md"));
 assert(r.after.nodes.some(n=>n.path==="Verify.md"));
});
test("ambiguous names, unresolved references, limits and nonmodel files remain explicit",()=>{
 const a=[["A.md",child(1,"A")],["Folder/A.md",child(2,"B")],["Parent.md",parent("Missing")]];
 const r=run(a,a,["Parent.md","file.pdf"]);
 assert(r.diagnostics.some(x=>x.code==="AMBIGUOUS_NOTE_NAME"));
 assert(r.diagnostics.some(x=>x.code==="UNRESOLVED_RELATIONSHIP"));
 assert.equal(r.unclassified[0].path,"file.pdf");
 const capped=run(a,a,["A.md","Folder/A.md"],1);
 assert(capped.diagnostics.some(x=>x.code==="IMPACT_LIMIT_REACHED"));
});
test("UID-preserving move is represented as one identity across snapshots",()=>{
 const n=child(1,"A"),r=run([["old.md",n]],[["new.md",n]],["old.md","new.md"]);
 assert.equal(r.affected.length,1);assert.equal(r.affected[0].base.path,"old.md");assert.equal(r.affected[0].head.path,"new.md");
});

test("pinned Git snapshot review ignores uncommitted working tree edits",t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"mdse-impact-"));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const git=(...args)=>execFileSync("git",["-C",dir,...args],{encoding:"utf8",stdio:["ignore","pipe","pipe"]}).trim();
 const write=(p,s)=>fs.writeFileSync(path.join(dir,p),s);
 git("init","-b","main");git("config","user.name","Synthetic");git("config","user.email","synthetic@example.test");git("config","commit.gpgsign","false");git("config","core.autocrlf","false");
 write("A.md",child(1,"A"));write("B.md",child(2,"B"));write("Parent.md",parent("P1"));git("add",".");git("commit","-m","base");const base=git("rev-parse","HEAD");
 write("A.md",child(1,"A")+"\nChanged.");git("add",".");git("commit","-m","review");const head=git("rev-parse","HEAD");
 write("Parent.md",parent("P2"));
 const r=inspectAreaOfEffect(dir,base,head);
 assert.deepEqual(r.changedPaths,["A.md"]);
 assert(r.after.nodes.some(n=>n.path==="Parent.md"));
 assert(!r.after.nodes.some(n=>n.path==="B.md"));
 assert.equal(fs.readFileSync(path.join(dir,"Parent.md"),"utf8"),parent("P2"));
});
