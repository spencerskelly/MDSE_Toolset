import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {buildConceptSeed,CONCEPT_REGISTRY} from "../../base-vault/src/concept_seed.ts";
import {buildBaseVault} from "../../base-vault/src/base_vault.ts";
import {buildIndex} from "../../workbench/src/index.ts";
import {planVaultUpdate} from "../src/vault_update.ts";
import {reviewEnhancementForBom} from "../src/enhancement_contract.ts";
import {buildBom,parseDelimited} from "../src/bom.ts";
import {ROOT} from "./harness.ts";
const classes=JSON.parse(readFileSync(ROOT+"tools/core/src/classes.json","utf8"));
const seed=buildConceptSeed(ROOT), registry=JSON.parse(seed[CONCEPT_REGISTRY]!);
const notes=Object.entries(seed).filter(([p])=>p.endsWith(".md"));
test("deterministic generic base vault has valid distinct abstract notes and resolved specialization",()=>{
 const base=buildBaseVault({root:ROOT,release:"candidate",classes,plugins:[]});
 assert.equal(notes.length,119);
 assert.deepEqual(buildConceptSeed(ROOT),seed);
 for(const [p,t] of notes) assert.equal(base[p],t);
 const ix=buildIndex(new Map(notes),{classes});
 assert.equal(ix.notes.size,119);assert.deepEqual(ix.duplicates,[]);
 for(const n of ix.notes.values()){assert.deepEqual(n.issues,[]);assert.equal(n.meta.abstract,"true");assert(!n.meta.partNumber);}
 assert.ok(ix.edges.some(e=>e.kind==="specializes"));
 assert.equal(ix.edges.filter(e=>e.kind==="specializes"&&!e.to).length,0);
 const screw=registry.concepts.find((c:any)=>c.key==="Screw");
 assert.equal(screw.symbol,"MDSEConcept_Screw::Screw");
 assert.equal(screw.features.find((f:any)=>f.name==="threadPitch").declaredBy,"ThreadedFastener");
});
test("existing vault update never adds or replaces concept model notes",async()=>{
 const one=notes[0]!,base={".vault.yaml":"schema: mdse-vault/0.1\nmdse_release: 0.20.130\n",...seed};
 const m=new Map([[".vault.yaml","schema: mdse-vault/0.1\nmdse_release: 0.20.129\n"],[one[0],one[1]+"local change"]]);
 const plan=await planVaultUpdate({base,read:async p=>m.get(p)??null,runDate:"2026-12-21T10:00:00"});
 assert.equal(plan.files.filter(f=>f.path.startsWith("0_Concepts/")).length,0);
 assert.equal(plan.rows.filter(r=>r.path.startsWith("0_Concepts/")&&r.action==="left").length,119);
});
test("new BOM cannot reuse abstract IDs",()=>{
 const grid=parseDelimited("Parent Part Number,Parent CL1,Parent CL2,Parent Part Name,Child Part Number,Child CL1,Child CL2,Child Name,Amount,Unit,Linenumber\nA,A,01,Assembly,B,A,01,Resistor,1,ea,1");
 const r=buildBom(grid,{sourceName:"synthetic.csv",fingerprint:"a".repeat(64),runDate:"2026-12-21T00:00:00",authorCode:"example------",classes,existing:null,pending:notes,revisionNotes:true});
 assert.equal(r.status,"WRITE_READY");
 const ix=buildIndex(new Map([...notes,...r.files.filter(f=>f.path.endsWith(".md")).map(f=>[f.path,f.content] as [string,string])]),{classes});
 assert.deepEqual(ix.duplicates,[]); assert.ok(ix.notes.size>119);
});
test("enhancement is bound to source, unique installed abstract and applicable inherited features",()=>{
 const c=registry.concepts.find((c:any)=>c.key==="Thermistor"),sha="a".repeat(64);
 const contract=JSON.parse(readFileSync(ROOT+"governance/schemas/enhancement-contract.candidate.json","utf8"));
 const i:any={schemaVersion:contract.schemaVersion,dictionaryVersion:registry.schemaVersion,taxonomyVersion:registry.catalogVersion,author:"reviewer",runId:"run",createdAtUtc:"2026-12-21T00:00:00Z"};
 for(const t of contract.requiredTables)i[t]=[];
 i.evidence=[{evidenceId:"E1",sourceName:"synthetic.csv",sha256:sha}];
 i.parts=[{companyNamespace:"DEMO",partNumber:"0001",scope:"revision",cl1:"A",elementKind:"Object",objectType:"Part",abstractUid:c.uid,evidenceId:"E1",reviewStatus:"approved"}];
 i.properties=[{companyNamespace:"DEMO",partNumber:"0001",scope:"revision",cl1:"A",fieldKey:"nominalResistance",value:100,valueType:"number",unit:"ohm",evidenceId:"E1",reviewStatus:"approved"}];
 const inv=new Map([["0001",new Set(["A"])]]);
 const preview=(input:any,actual=notes,hash=sha)=>reviewEnhancementForBom(input,contract,registry,seed,actual,hash,inv);
 assert.deepEqual(preview(i).findings,[]);
 assert.equal(preview(i,notes,"b".repeat(64)).candidates[0]?.action,"hold");
 assert.equal(preview(i,notes.filter(([p])=>p!==c.path)).candidates[0]?.action,"hold");
 assert.equal(preview(i,[...notes,["duplicate.md",seed[c.path]!]]).candidates[0]?.action,"hold");
 const bad=structuredClone(i);bad.properties[0].unit="F";assert.equal(preview(bad).candidates[0]?.action,"hold");
 const bad2=structuredClone(i);bad2.parts[0].cl1="B";assert.equal(preview(bad2).candidates[0]?.action,"hold");
 const bad3=structuredClone(i);bad3.properties[0].fieldKey="capacitance";assert.equal(preview(bad3).candidates[0]?.action,"hold");
});
