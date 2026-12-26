import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {ROOT} from "./harness.ts";
import {buildConceptSeed,CONCEPT_REGISTRY} from "../../base-vault/src/concept_seed.ts";
import {auditAbstractCatalog} from "../src/abstract_catalog_review.ts";
import {reviewEnhancementForBom} from "../src/enhancement_contract.ts";
const seed=buildConceptSeed(ROOT), registry=JSON.parse(seed[CONCEPT_REGISTRY]!);
const notes=Object.entries(seed).filter(([p])=>p.endsWith(".md"));
const get=(key:string)=>registry.concepts.find((c:any)=>c.key===key)!;
const screw=get("Screw"), parent=get("ThreadedFastener");
const added=(s:string)=>s.replace("    }\n}","        attribute exampleAdded : ScalarValues::Real [0..1]; // review unit: mm\n    }\n}");
const concrete=(s:string)=>["---","type: Object","uid: demo-instance","id: OBJ-98999","partNumber: DEMO-1","revision: A","primarySymbol: Demo::Demo","---","## SysML v2","\x60\x60\x60sysml","package Demo {","    part def Demo :> "+s+" {","    }","}","\x60\x60\x60",""].join("\n");
test("all shipped concepts are eligible, stable under order or line ending changes",()=>{
 const a=auditAbstractCatalog(registry,seed,notes);
 assert.equal(a.summary.eligible,119);assert.equal(a.summary.exact,119);
 assert.equal(a.snapshotSha256,auditAbstractCatalog(registry,seed,[...notes].reverse().map(([p,t])=>[p,t.replace(/\n/g,"\r\n")])).snapshotSha256);
});
test("changed ancestor holds unchanged descendants and identifies affected parts",()=>{
 const live=notes.map(([p,t])=>[p,p===parent.path?added(t):t] as [string,string]);
 live.push(["Parts/Demo.md",concrete(screw.symbol)]);
 const audit=auditAbstractCatalog(registry,seed,live),p=audit.rows.find(r=>r.uid===parent.uid)!,c=audit.rows.find(r=>r.uid===screw.uid)!;
 assert.equal(p.status,"modified");assert.equal(c.status,"exact");assert(c.blockedBy.includes(parent.uid));
 assert.equal(p.changes[0]?.change,"added");assert.equal(p.changes[0]?.after?.key,JSON.stringify([parent.uid,"exampleAdded"]));
 assert.equal(audit.affectedParts.length,1);assert.equal(audit.affectedParts[0]?.revision,"A");
 const contract=JSON.parse(readFileSync(ROOT+"governance/schemas/enhancement-contract.candidate.json","utf8"));
 const i:any={schemaVersion:contract.schemaVersion,dictionaryVersion:registry.schemaVersion,taxonomyVersion:registry.catalogVersion,author:"reviewer",runId:"run",createdAtUtc:"2026-12-22T00:00:00Z"};
 for(const t of contract.requiredTables)i[t]=[];
 const sha="a".repeat(64);i.evidence=[{evidenceId:"E1",sourceName:"synthetic.csv",sha256:sha}];
 i.parts=[{companyNamespace:"DEMO",partNumber:"DEMO-1",scope:"revision",cl1:"A",elementKind:"Object",objectType:"Part",abstractUid:screw.uid,evidenceId:"E1",reviewStatus:"approved"}];
 const r=reviewEnhancementForBom(i,contract,registry,seed,live,sha,new Map([["DEMO-1",new Set(["A"])]]));
 assert.equal(r.candidates[0]?.action,"hold");assert(r.findings.some(f=>f.code==="ABSTRACT_DRIFT"));
});
test("missing UID, duplicate native symbol, relocation and incompatible definitions are distinguished",()=>{
 const dup=seed[parent.path]!.replace(parent.uid,"local-other").replace(parent.id,"OBJ-98998");
 const audit=auditAbstractCatalog(registry,seed,[...notes,["Other.md",dup]]);
 assert.equal(audit.rows.find(r=>r.uid===parent.uid)?.status,"hold"); assert(!audit.eligibleConceptUids.includes(screw.uid));
 const moved=auditAbstractCatalog(registry,seed,notes.map(([p,t])=>[p===parent.path?"0_Concepts/Moved.md":p,t]));
 assert.equal(moved.rows.find(r=>r.uid===parent.uid)?.relocated,true);assert(moved.eligibleConceptUids.includes(screw.uid));
 const removed=auditAbstractCatalog(registry,seed,notes.filter(([p])=>p!==parent.path));
 assert(!removed.eligibleConceptUids.includes(screw.uid));
 const bad=auditAbstractCatalog(registry,seed,notes.map(([p,t])=>[p,p===parent.path?t.replace("attribute","attribute :>>"):t]));
 assert.equal(bad.rows.find(r=>r.uid===parent.uid)?.status,"hold");
});
test("unit edits are not conversion; local abstracts stay local and show impact",()=>{
 const mod=seed[parent.path]!.replace("// review unit: mm","// review unit: cm");
 const local=seed[parent.path]!.replaceAll(parent.key,"LocalExample").replace(parent.uid,"local-example").replace(parent.id,"OBJ-98997");
 const live=notes.map(([p,t])=>[p,p===parent.path?mod:t] as [string,string]);
 live.push(["0_Concepts/Local.md",local],["Parts/Demo.md",concrete("MDSEConcept_LocalExample::LocalExample")]);
 const a=auditAbstractCatalog(registry,seed,live);
 assert(a.rows.find(r=>r.uid===parent.uid)?.changes.some(c=>c.change==="changed"&&c.before?.unit==="mm"&&c.after?.unit==="cm"));
 assert.equal(a.localAbstracts.length,1);assert(a.affectedParts.some(p=>p.affectedBy.includes("local-example")));
 assert.equal(a.authorizesWrite,false);
});

import {resolveAdditiveCatalog} from "../src/abstract_catalog_review.ts";
const owner="example------",vault="synthetic-vault";
const approvalFor=(live:[string,string][],uid=parent.uid)=>{const a=auditAbstractCatalog(registry,seed,live);return {schema:"mdse-additive-catalog-review/1",reviewer:owner,vaultUid:vault,catalogSha256:a.catalogSha256,snapshotSha256:a.snapshotSha256,selectedUids:[uid]};};
test("reviewed additive field propagates to shipped descendants with unique local dictionary",()=>{
 const live=notes.map(([p,t])=>[p,p===parent.path?added(t):t] as [string,string]),a=approvalFor(live);
 const r=resolveAdditiveCatalog(registry,seed,live,a,vault,owner);
 assert.equal(r.authorizesWrite,false);assert.notEqual(r.registry.schemaVersion,registry.schemaVersion);
 const c=r.registry.concepts.find(c=>c.uid===screw.uid)!;
 assert(c.features.some(f=>f.name==="exampleAdded"&&f.unit==="mm"));
 assert.equal(seed[parent.path]!.includes("exampleAdded"),false);
 assert(auditAbstractCatalog(r.registry,r.shipped,live).eligibleConceptUids.includes(screw.uid));
 assert.throws(()=>resolveAdditiveCatalog(registry,seed,live,a,"other",owner),/scope/);
 assert.throws(()=>resolveAdditiveCatalog(registry,seed,live,a,vault,"different----"),/scope/);
 assert.throws(()=>resolveAdditiveCatalog(registry,seed,notes,a,vault,owner),/snapshot/);
});
test("cannot accept a unit change, nonadditive edit, or conflicting descendant feature",()=>{
 const bad=notes.map(([p,t])=>[p,p===parent.path?added(t).replace("// review unit: mm","// review unit: cm"):t] as [string,string]);
 assert.throws(()=>resolveAdditiveCatalog(registry,seed,bad,approvalFor(bad),vault,owner),/Only new/);
 const desc=notes.map(([p,t])=>[p,p===parent.path?added(t).replace("# "+parent.key,"# Changed"):t] as [string,string]);
 assert.throws(()=>resolveAdditiveCatalog(registry,seed,desc,approvalFor(desc),vault,owner),/outside/);
 const collision=notes.map(([p,t])=>[p,p===parent.path?added(t).replace("exampleAdded","overallLength"):t] as [string,string]);
 const collidingName=screw.features.find((f:any)=>f.kind==="attribute"&&f.declaredBy===screw.key)?.name;
 assert(collidingName);{const live=notes.map(([p,t])=>[p,p===parent.path?added(t).replace("exampleAdded",collidingName):t] as [string,string]);assert.throws(()=>resolveAdditiveCatalog(registry,seed,live,approvalFor(live),vault,owner),/collision/);}
 assert.throws(()=>resolveAdditiveCatalog(registry,seed,collision,approvalFor(collision),vault,owner),/collision|Only new/);
});
test("part-only changes are rechecked without invalidating a safe catalog binding",()=>{
 const live=notes.map(([p,t])=>[p,p===parent.path?added(t):t] as [string,string]);live.push(["Parts/Demo.md",concrete(screw.symbol)]);
 const a=approvalFor(live),r=resolveAdditiveCatalog(registry,seed,live,a,vault,owner);
 const assigned=live.map(([p,t])=>[p,p==="Parts/Demo.md"?t.replace("    }\n}","        attribute :>> exampleAdded = 2; // review unit: mm\n    }\n}"):t] as [string,string]);
 assert.equal(resolveAdditiveCatalog(registry,seed,assigned,a,vault,owner).fingerprint,r.fingerprint);
 const bad=assigned.map(([p,t])=>[p,p==="Parts/Demo.md"?t.replace("review unit: mm","review unit: cm"):t] as [string,string]);
 assert.throws(()=>resolveAdditiveCatalog(registry,seed,bad,a,vault,owner),/incompatibly/);
});
