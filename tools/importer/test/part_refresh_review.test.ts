import test from "node:test";
import assert from "node:assert/strict";
import {buildIndex} from "../../workbench/src/index.ts";
import {buildEffectiveParameterIndex,epRefreshPackage} from "../../workbench/src/effective_parameters.ts";
import {renderExtBlock} from "../../workbench/src/ext_files.ts";
import {Sha256} from "../src/sha256.ts";
import {validatePartRefreshRequest,collectPartRefreshEvidence,makePartRefreshManifest} from "../src/part_refresh_bundle.ts";
import {reviewPartRefreshProposals,compileReviewedPartRefresh} from "../src/part_refresh_review.ts";
import {bomOwnedHash} from "../../core/src/bom_own.ts";
import type {RefreshReadRoot} from "../src/part_refresh_bundle.ts";
const payload=new TextEncoder().encode("%PDF synthetic test content");
const hash=new Sha256().update(payload).hex();
const ref={kind:"datasheet" as const,root:"datasheets",file:"Family/example.pdf",rev:"A",sha256:hash,size:payload.length,mtime:0,added:"",by:""};
const note=(key:string,body:string[],parents:string[]=[],abstract=false,extra="")=>["---","type: Object","id: "+key,"uid: "+key,...(abstract?["abstract: true"]:["partNumber: "+key,"revision: A","status: Draft","sourceRole: authoritative-model","primarySymbol: "+key+"::"+key]), "---","# "+key,extra,"## SysML v2","","```sysml","package "+key+" {","    "+(abstract?"abstract ":"")+"part def "+key+(parents.length?" :> "+parents.join(", "):"")+" {",...body.map(l=>"        "+l),"    }","}","```",""].join("\n");
const a=note("A",["attribute voltage : ScalarValues::Real [0..1]; // review unit: V"],[],true);
const b=note("B",[],["A::A"],false,"\n"+renderExtBlock(ref)+"\n");
const c=note("C",[],["A::A"],false,"\n"+renderExtBlock(ref)+"\n");
const live:[string,string][]=[["Concepts/A.md",a],["Parts/B.md",b],["Parts/C.md",c]];
function request(notes=live,selected=["Parts/B.md","Parts/C.md"],withDocs=true){
 const ix=buildIndex(new Map(notes)),rows=buildEffectiveParameterIndex(ix).rows.filter(r=>selected.includes(r.note.path));
 return JSON.parse(JSON.stringify(epRefreshPackage(rows,ix,new Set(withDocs?selected.map(p=>JSON.stringify([p,0])):[]))));
}
function file(name:string,data=payload,mtime=0){
 return {kind:"file" as const,name,async getFile(){return {size:data.length,lastModified:mtime,async arrayBuffer(){return data.slice().buffer;}}}};
}
function dir(name:string,children:{name:string;kind:"file"|"directory"}[]):RefreshReadRoot{
 return {kind:"directory",name,async *entries(){for(const c of children)yield [c.name,c];}};
}
const mapped=(data=payload)=>new Map([["datasheets",dir("Datasheets",[dir("Family",[file("example.pdf",data)])])]]);

async function setup(notes=live,selected=["Parts/B.md"]){
 const model=validatePartRefreshRequest(request(notes,selected),notes),e=await collectPartRefreshEvidence(model,mapped());
 const manifest=makePartRefreshManifest(model,e,{vaultUid:"synthetic-vault",reviewer:"example------",locationMapSha256:"b".repeat(64),requestFileSha256:"c".repeat(64)});
 const owner=(model.request as any).parts[0],assoc=manifest.associations[0]!;
 const row={ownerUid:owner.uid,ownerPath:owner.path,ownerRevision:owner.revision,modelSha256:owner.modelSha256,fieldName:"voltage",operation:"add-value",currentValue:null,proposedValue:0,valueType:"number",unit:"V",evidenceSha256:assoc.sha256,evidencePackagePath:assoc.packagePath,locator:"page 2, table 1",conditions:"",confidence:"high",rationale:"Synthetic evidence"};
 const pack={schema:"mdse-part-refresh-proposals/1",modelSelectionSha256:model.modelSelectionSha256,proposals:[row]};
 return {model,manifest,pack,notes};
}
test("selected missing inherited numeric value compiles a private candidate including zero, not a write",async()=>{
 const {model,manifest,pack,notes}=await setup();
 const rev=reviewPartRefreshProposals(pack,model,manifest,manifest,notes);
 assert.equal(rev.rows[0]!.disposition,"eligible",rev.rows[0]!.reason);
 const cand=compileReviewedPartRefresh(pack,model,manifest,manifest,notes,[1],"example------");
 assert.equal(cand.authorizesWrite,false);assert.equal(cand.changes.length,1);
 const c=cand.changes[0]!;assert.equal(c.before,b);assert.match(c.after,/attribute :>> voltage = 0; \/\/ review unit: V/);assert.match(c.after,/Reviewed parameter refresh/);
 assert.equal(bomOwnedHash(c.before),bomOwnedHash(c.after));
 assert.equal(notes[1]![1],b);
});
test("wrong evidence, wrong unit, type, conditional, low confidence and wrong target are not eligible",async()=>{
 const {model,manifest,pack,notes}=await setup();
 for(const change of [{evidenceSha256:"a".repeat(64)},{unit:"mV"},{proposedValue:"0"},{conditions:"at room temperature"},{confidence:"low"},{ownerPath:"Parts/C.md"},{currentValue:12}]){
  const bad={...pack,proposals:[{...pack.proposals[0],...change}]};
  assert.notEqual(reviewPartRefreshProposals(bad,model,manifest,manifest,notes).rows[0]!.disposition,"eligible");
  assert.throws(()=>compileReviewedPartRefresh(bad,model,manifest,manifest,notes,[1],"example------"),/eligible/);
 }
});
test("duplicate rows, stale manifest and changed selected note are held",async()=>{
 const {model,manifest,pack,notes}=await setup();
 assert.equal(reviewPartRefreshProposals({...pack,proposals:[...pack.proposals,...pack.proposals]},model,manifest,manifest,notes).counts.hold,2);
 assert.throws(()=>reviewPartRefreshProposals(pack,model,manifest,{...manifest,reviewer:"other"},notes),/manifest differs/);
 assert.throws(()=>reviewPartRefreshProposals(pack,model,manifest,manifest,notes.map(([p,t])=>[p,t+"changed"])),/notes changed/);
});
test("existing value correction and missing declaration remain manual, never compiled",async()=>{
 const assigned=b.replace("    }\n}","        attribute :>> voltage = 12; // review unit: V\n    }\n}");
 const {model,manifest,pack,notes}=await setup(live.map(([p,t])=>[p,p==="Parts/B.md"?assigned:t]));
 const rows=[{...pack.proposals[0],operation:"propose-correction",currentValue:12},{...pack.proposals[0],operation:"propose-local-field",fieldName:"unmodeled"}];
 const r=reviewPartRefreshProposals({...pack,proposals:rows},model,manifest,manifest,notes);
 assert.equal(r.counts["manual-review"],2);
 assert.throws(()=>compileReviewedPartRefresh({...pack,proposals:rows},model,manifest,manifest,notes,[1],"example------"),/eligible/);
});
test("release and nonleaf revisions are excluded",async()=>{
 for(const notes of [live.map(([p,t])=>[p,p==="Parts/B.md"?t.replace("status: Draft","status: Released"):t] as [string,string]),[...live,["Parts/D.md",note("D",[],["B::B"])] as [string,string]]]){
  const {model,manifest,pack}=await setup(notes);
  assert.equal(reviewPartRefreshProposals(pack,model,manifest,manifest,notes).counts["manual-review"],1);
 }
});

import {readFileSync} from "node:fs";
import {buildConceptSeed,CONCEPT_REGISTRY} from "../../base-vault/src/concept_seed.ts";
import {buildBom,parseDelimited,parseBom,bomRevisionInventory} from "../src/bom.ts";
import {compileFreshBomEnhancements} from "../src/bom_enhancement_compile.ts";
import {ROOT} from "./harness.ts";
test("generated BOM revision preserves owned hash and original note during reviewed refresh",async()=>{
 const seed=buildConceptSeed(ROOT),registry=JSON.parse(seed[CONCEPT_REGISTRY]!);
 const contract=JSON.parse(readFileSync(ROOT+"governance/schemas/enhancement-contract.candidate.json","utf8")),classes=JSON.parse(readFileSync(ROOT+"tools/core/src/classes.json","utf8"));
 const sha="a".repeat(64),author="example------",namespace="DEMO";
 const grid=parseDelimited("Parent Part Number,Parent CL1,Parent CL2,Parent Part Name,Child Part Number,Child CL1,Child CL2,Child Name,Amount,Unit,Linenumber\nASSY,A,01,Assembly,PART,A,01,Resistor,1,ea,1");
 const seedNotes=Object.entries(seed).filter(([p])=>p.endsWith(".md")) as [string,string][];
 const built=buildBom(grid,{sourceName:"synthetic.csv",fingerprint:sha,runDate:"2026-12-22T00:00:00",authorCode:author,classes,existing:null,pending:seedNotes,revisionNotes:true});
 assert.equal(built.status,"WRITE_READY");
 const fresh=built.files.filter(f=>f.path.endsWith(".md")).map(f=>[f.path,f.content] as [string,string]);
 const input:any={schemaVersion:contract.schemaVersion,dictionaryVersion:registry.schemaVersion,taxonomyVersion:registry.catalogVersion,author,runId:"synthetic-run",createdAtUtc:"2026-12-22T00:00:00Z"};
 for(const t of contract.requiredTables)input[t]=[];
 input.evidence=[{evidenceId:"BOM",sourceName:"synthetic.csv",sha256:sha}];
 input.parts=[{companyNamespace:namespace,partNumber:"PART",scope:"master",cl1:"",elementKind:"Object",objectType:"Part",abstractUid:registry.concepts.find((c:any)=>c.key==="Resistor").uid,evidenceId:"BOM",reviewStatus:"approved"}];
 const inv=new Map([...bomRevisionInventory(parseBom(grid))].map(([pn,rs])=>[pn,new Set(rs.map(x=>x.cl1))]));
 const plan=compileFreshBomEnhancements({input,contract,registry,shipped:seed,notes:[...seedNotes,...fresh],freshPaths:new Set(fresh.map(n=>n[0])),bomSha256:sha,inventory:inv,author,namespace});
 assert.deepEqual(plan.findings,[]);
 const files=new Map([...seedNotes,...fresh]);for(const c of plan.changes)files.set(c.path,c.after);
 const part=[...buildIndex(files).notes.values()].find(n=>n.meta.partNumber==="PART"&&n.meta.revision==="A")!;
 assert.ok(part);
 files.set(part.path,files.get(part.path)!.replace("## Source: EA",renderExtBlock(ref)+"\n\n## Source: EA"));
 const notes=[...files],{model,manifest,pack}=await setup(notes,[part.path]);
 const proposals={...pack,proposals:[{...pack.proposals[0],fieldName:"nominalResistance",unit:"ohm",proposedValue:100}]};
 const review=reviewPartRefreshProposals(proposals,model,manifest,manifest,notes);
 assert.equal(review.rows[0]!.disposition,"eligible",review.rows[0]!.reason);
 const candidate=compileReviewedPartRefresh(proposals,model,manifest,manifest,notes,[1],author),change=candidate.changes[0]!;
 assert.equal(bomOwnedHash(change.after),bomOwnedHash(change.before));
 assert.equal(/^importHash: (\w+)$/m.exec(change.after)![1],bomOwnedHash(change.after));
 assert.match(change.after,/attribute :>> nominalResistance = 100;/);
});
