import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {buildConceptSeed,CONCEPT_REGISTRY} from "../../base-vault/src/concept_seed.ts";
import {buildBom,parseDelimited,parseBom,bomRevisionInventory} from "../src/bom.ts";
import {buildIndex} from "../../workbench/src/index.ts";
import {scanBomUpdate,applyBomUpdate} from "../src/bom_update.ts";
import {bomOwnedHash} from "../../core/src/bom_own.ts";
import {compileFreshBomEnhancements} from "../src/bom_enhancement_compile.ts";
import {ROOT} from "./harness.ts";
const seed=buildConceptSeed(ROOT),registry=JSON.parse(seed[CONCEPT_REGISTRY]!);
const contract=JSON.parse(readFileSync(ROOT+"governance/schemas/enhancement-contract.candidate.json","utf8")),classes=JSON.parse(readFileSync(ROOT+"tools/core/src/classes.json","utf8"));
const sha="a".repeat(64),author="example------",namespace="DEMO";
const grid=parseDelimited("Parent Part Number,Parent CL1,Parent CL2,Parent Part Name,Child Part Number,Child CL1,Child CL2,Child Name,Amount,Unit,Linenumber\nASSY,A,01,Assembly,PART,A,01,Resistor,1,ea,1\nASSY,A,01,Assembly,PART,B,01,Resistor,2,ea,2");
const seedNotes=Object.entries(seed).filter(([p])=>p.endsWith(".md")) as [string,string][];
const r=buildBom(grid,{sourceName:"synthetic.csv",fingerprint:sha,runDate:"2026-12-22T00:00:00",authorCode:author,classes,existing:null,pending:seedNotes,revisionNotes:true});
assert.equal(r.status,"WRITE_READY");
const freshNotes=r.files.filter(f=>f.path.endsWith(".md")).map(f=>[f.path,f.content] as [string,string]);
const inv=new Map([...bomRevisionInventory(parseBom(grid))].map(([pn,rs])=>[pn,new Set(rs.map(x=>x.cl1))]));
const concept=(k:string)=>registry.concepts.find((c:any)=>c.key===k);
function fixture(){
 const input:any={schemaVersion:contract.schemaVersion,dictionaryVersion:registry.schemaVersion,taxonomyVersion:registry.catalogVersion,author,runId:"synthetic-run",createdAtUtc:"2026-12-22T00:00:00Z"};
 for(const t of contract.requiredTables)input[t]=[];
 input.evidence=[{evidenceId:"BOM",sourceName:"synthetic.csv",sha256:sha},{evidenceId:"DATA",sourceName:"synthetic-datasheet.pdf",sha256:"b".repeat(64),pageOrSection:"p. 1",verificationStatus:"verified"}];
 input.parts=[{companyNamespace:namespace,partNumber:"PART",scope:"master",cl1:"",elementKind:"Object",objectType:"Part",abstractUid:concept("Resistor").uid,evidenceId:"BOM",reviewStatus:"approved"},{companyNamespace:namespace,partNumber:"PART",scope:"revision",cl1:"A",elementKind:"Object",objectType:"Part",abstractUid:concept("Resistor").uid,evidenceId:"BOM",reviewStatus:"approved"}];
 input.properties=[{companyNamespace:namespace,partNumber:"PART",scope:"revision",cl1:"A",fieldKey:"nominalResistance",value:100,valueType:"number",unit:"ohm",qualifier:"nominal",conditions:"",evidenceId:"DATA",reviewStatus:"approved"}];
 return input;
}
const compile=(input=fixture(),notes=[...seedNotes,...freshNotes],freshPaths=new Set(freshNotes.map(n=>n[0])))=>compileFreshBomEnhancements({input,contract,registry,shipped:seed,notes,freshPaths,bomSha256:sha,inventory:inv,author,namespace});
test("real synthetic BOM compiles master specialization and revision attribute redefinition, retaining exact BOM ownership",()=>{
 const c=compile();assert.deepEqual(c.findings,[]);assert.equal(c.changes.length,2);
 const master=c.rows.find(x=>x.cl1==="")!,revision=c.rows.find(x=>x.cl1==="A")!;assert.equal(master.parentAdded,true);assert.equal(revision.parentAdded,false);
 assert.match(c.changes.find(x=>x.path===master.path)!.after,/part def P_PART :> MDSEConcept_Resistor::Resistor/);
 assert.match(c.changes.find(x=>x.path===revision.path)!.after,/attribute :>> nominalResistance = 100;/);
 for(const v of c.changes)assert.equal(bomOwnedHash(v.before),bomOwnedHash(v.after));
 const notes=new Map([...seedNotes,...freshNotes]);for(const v of c.changes)notes.set(v.path,v.after);
 const ix=buildIndex(notes,{classes});assert.deepEqual(ix.duplicates,[]);assert.ok(ix.edges.some(e=>e.kind==="specializes"&&e.from===master.path&&e.to===concept("Resistor").path));assert.ok(ix.edges.some(e=>e.kind==="specializes"&&e.from===revision.path&&e.to===master.path));
 assert.ok(c.report?.content.includes("synthetic-datasheet.pdf"));assert.ok(c.report?.content.includes("nominalResistance"));
 assert.equal(c.authorizesWrite,false);assert.ok(!c.rows.some(x=>x.cl1==="B"));
});
test("revision-only classification adds abstract alongside existing master parent",()=>{const x=fixture();x.parts.shift();const c=compile(x);assert.deepEqual(c.findings,[]);assert.equal(c.rows[0].parentAdded,true);assert.match(c.changes[0].after,/:> OBJ_\d+::P_PART, MDSEConcept_Resistor::Resistor/);});
test("role, mismatched concept, mixed namespaces, unknown revision, duplicate fields and existing targets hold whole batch",()=>{
 const mods=[(x:any)=>{x.parts[0].objectType="Assembly";},(x:any)=>{x.parts[1].abstractUid=concept("Thermistor").uid;},(x:any)=>{x.parts[0].companyNamespace="OTHER";},(x:any)=>{x.parts[1].cl1="C";},(x:any)=>{x.properties.push({...x.properties[0]});},(x:any)=>{x.author="other---------";}];
 for(const mod of mods){const x=fixture();mod(x);const c=compile(x);assert.ok(c.findings.length);assert.equal(c.changes.length,0);assert.equal(c.report,null);}
 assert.ok(compile(fixture(),[...seedNotes,...freshNotes],new Set()).findings.length);
});
test("unverified evidence, unit conversion, conditions, qualifier mismatch, duplicate master/revision value hold",()=>{
 const mods=[(x:any)=>{x.evidence[1].verificationStatus="unknown";},(x:any)=>{x.properties[0].unit="kohm";},(x:any)=>{x.properties[0].conditions="at 25 C";},(x:any)=>{x.properties[0].qualifier="maximum";},(x:any)=>{x.properties.push({...x.properties[0],scope:"master",cl1:""});},(x:any)=>{delete x.evidence[1].pageOrSection;}];
 for(const mod of mods){const x=fixture();mod(x);assert.ok(compile(x).findings.length);}
});
test("unknown or drifted concept and nonfresh note identity hold",()=>{const c=concept("Resistor");const altered=[...seedNotes,...freshNotes].map(([p,t])=>[p,p===c.path?t+"changed":t] as [string,string]);assert.ok(compile(fixture(),altered).findings.length);});

test("subsequent governed BOM description reconciliation preserves enhanced property and source link",()=>{
 const c=compile();assert.deepEqual(c.findings,[]);
 const files=new Map([...seedNotes,...freshNotes]);for(const change of c.changes)files.set(change.path,change.after);
 const changed=parseDelimited("Parent Part Number,Parent CL1,Parent CL2,Parent Part Name,Child Part Number,Child CL1,Child CL2,Child Name,Amount,Unit,Linenumber\nASSY,A,01,Assembly,PART,A,01,Revised synthetic resistor,1,ea,1\nASSY,A,01,Assembly,PART,B,01,Resistor,2,ea,2");
 const scan=scanBomUpdate(changed,{sourceName:"later.csv",fingerprint:"c".repeat(64),runDate:"2026-12-22T01:00:00",authorCode:author,classes,existing:{hasVault:true,files},pending:[],revisionNotes:true});
 const target=c.rows.find(r=>r.cl1==="A")!.path;
 const item=scan.items.find(i=>i.path===target&&i.category==="DESCRIPTION");assert.ok(item);
 const applied=applyBomUpdate(scan,{approved:new Set([item.id]),sourceName:"later.csv",runDate:"2026-12-22T01:00:00"});
 const updated=applied.writes.find(w=>w.path===target)!.content;
 assert.match(updated,/attribute :>> nominalResistance = 100;/);
 assert.match(updated,/## Enhancement evidence/);
 assert.equal(/^importHash: (\w+)$/m.exec(updated)![1],bomOwnedHash(updated));
});

import {reconcileExistingBomEnhancements} from "../src/bom_enhancement_compile.ts";
import {validateImportReview} from "../../workbench/src/import_review.ts";
import {createImportPackage,importPackageHash,importSnapshotFingerprint,parseImportPackage,verifyImportTarget} from "../../core/src/import_package.ts";
const existingPlan=(input=fixture(),notes=[...seedNotes,...freshNotes])=>reconcileExistingBomEnhancements({input,contract,registry,shipped:seed,notes,bomSha256:sha,inventory:inv,author,namespace,enhancementFileSha256:"d".repeat(64)});
test("existing enhancement proposes exact additive changes, preserves local prose and scalar, replay no-op",()=>{
 const target=freshNotes.find(n=>n[0]===compile().rows.find(r=>r.pn==="PART"&&r.cl1==="A")!.path)!;
 assert.ok(target);
 const current=[...seedNotes,...freshNotes].map(([p,t])=>[p,p===target[0]?t.replace("## Source: EA","Engineer-owned review text.\n\n## Source: EA").replace("    }\n}\n", "        attribute engineerSetting = 42;\n    }\n}\n"):t] as [string,string]);
 const plan=existingPlan(fixture(),current);
 assert.deepEqual(plan.findings,[]);assert.equal(plan.changes.length,2);
 const rev=plan.changes.find(c=>c.path===target[0])!;
 assert.match(rev.after,/Engineer-owned review text/);assert.match(rev.after,/attribute engineerSetting = 42;/);assert.match(rev.after,/attribute :>> nominalResistance = 100;/);assert.match(rev.after,/synthetic-datasheet.pdf/);assert.match(rev.after,/dddddddddddddddddddd/);
 for(const c of plan.changes)assert.equal(bomOwnedHash(c.before),bomOwnedHash(c.after));
 const updated=current.map(([p,t])=>[p,plan.changes.find(c=>c.path===p)?.after??t] as [string,string]);
 const replay=existingPlan(fixture(),updated);assert.deepEqual(replay.findings,[]);assert.equal(replay.changes.length,0);
 const conflict=fixture();conflict.properties[0].value=200;assert.ok(existingPlan(conflict,updated).findings.some(f=>f.code==="VALUE_CONFLICT"));
});
test("existing compilation rejects released descendant, unrelated specialization, conflicting local field, source drift and conflicting namespace",()=>{
 const rev=freshNotes.find(n=>n[1].includes("- CL1: B\n")&&n[1].includes("- BOM revision of: PART\n"))!;
 assert.ok(rev);
 const cases=[(t:string)=>t.replace("status: Draft","status: Released"),(t:string)=>t.replace("    }\n}\n","        attribute nominalResistance = 500;\n    }\n}\n"),(t:string)=>t.replace("sourceRole: authoritative-model","companyNamespace: OTHER\nsourceRole: authoritative-model")];
 for(const edit of cases){const n=[...seedNotes,...freshNotes].map(([p,t])=>[p,p===rev[0]?edit(t):t] as [string,string]);const x=existingPlan(fixture(),n);assert.ok(x.findings.length);assert.equal(x.changes.length,0);}
 const fresh=compile();const updated=[...seedNotes,...freshNotes].map(([p,t])=>[p,fresh.changes.find(c=>c.path===p)?.after??t] as [string,string]);
 const other=fixture();other.parts.forEach((r:any)=>r.abstractUid=concept("Thermistor").uid);other.properties=[];
 assert.ok(existingPlan(other,updated).findings.some(f=>f.code==="MODEL_PARENTS"));
});
test("existing plan reuses previously enhanced 0.20.134 notes and adds a later missing field",()=>{
 const fresh=compile(),notes=[...seedNotes,...freshNotes].map(([p,t])=>[p,fresh.changes.find(c=>c.path===p)?.after??t] as [string,string]);
 const replay=existingPlan(fixture(),notes);assert.deepEqual(replay.findings,[]);assert.equal(replay.changes.length,0);
 const more=fixture();more.properties.push({...more.properties[0],fieldKey:"ratedPower",value:1,unit:"W",qualifier:"exact"});
 const next=existingPlan(more,notes);assert.deepEqual(next.findings,[]);assert.equal(next.changes.length,1);
 assert.match(next.changes[0].after,/attribute :>> nominalResistance = 100;/);assert.match(next.changes[0].after,/attribute :>> ratedPower = 1;/);
});
test("existing plan is compatible with governed BOM import package and rejects stale target snapshot",async()=>{
 const notes=new Map([...seedNotes,...freshNotes]),plan=existingPlan();
 assert.deepEqual(plan.findings,[]);const marker="vault_uid: synthetic-vault\n";
 const p=await createImportPackage({actor:author,createdAt:"2026-12-22T00:00:00Z",sources:[{kind:"BOM",name:"synthetic.csv",sha256:sha}],vaultFingerprint:await importPackageHash(marker),snapshotFingerprint:await importSnapshotFingerprint(notes),writes:plan.changes,proposalReport:plan.report!.content});
 assert.deepEqual(await parseImportPackage(JSON.stringify(p)),p);await verifyImportTarget(p,marker,notes);
 const policy={roots:[...new Set(plan.changes.map(c=>c.path.split("/")[0]))],extensions:[".md"]};
 assert.deepEqual(await validateImportReview(p,marker,notes,policy,{classes}),[]);
 const outside={roots:["Unrelated"],extensions:[".md"]};assert.ok((await validateImportReview(p,marker,notes,outside,{classes})).some(s=>s.includes("Outside configured scope")));
 const changed=new Map(notes);changed.set(plan.changes[0].path,plan.changes[0].before+"\nConcurrent edit");
 await assert.rejects(verifyImportTarget(p,marker,changed),/snapshot changed/);
});

test("existing scope checks reject missing selected BOM witness, catalog ancestor drift, duplicate and non-BOM descendant",()=>{
 const notes=[...seedNotes,...freshNotes],m=compile().rows.find(r=>r.cl1==="")!;
 const target=notes.find(n=>n[0]===m.path)!;
 const drift=notes.map(([p,t])=>[p,p===m.path?t.replace(sha,"f".repeat(64)):t] as [string,string]);
 assert.ok(existingPlan(fixture(),drift).findings.some(x=>x.code==="SOURCE_WITNESS"));
 const ancestor=concept("PassiveComponent");
 const dirty=notes.map(([p,t])=>[p,p===ancestor.path?t+"Changed":t] as [string,string]);
 assert.ok(existingPlan(fixture(),dirty).findings.length);
 assert.ok(existingPlan(fixture(),[...notes,["Structures/Duplicate.md",target[1]]]).findings.length);
 const sym=/^primarySymbol: (.*)$/m.exec(target[1])![1];
 const descendant="```sysml\npackage Other {\n    part def Other :> "+sym+" {\n    }\n}\n```\n";
 assert.ok(existingPlan(fixture(),[...notes,["Structures/Other.md",descendant]]).findings.some(x=>x.code==="DESCENDANT"));
});
test("revision-only existing scope preserves its master and other revisions",()=>{
 const input=fixture();input.parts.shift();
 const plan=existingPlan(input);assert.deepEqual(plan.findings,[]);assert.equal(plan.changes.length,1);assert.equal(plan.rows[0].cl1,"A");
 assert.match(plan.changes[0].after,/:> OBJ_\d+::P_PART, MDSEConcept_Resistor::Resistor/);
});

import {planBomPlacement} from "../src/bom_placement.ts";
const profile=JSON.parse(readFileSync(ROOT+"governance/schemas/workspace-layout.0.2.candidate.json","utf8"));
function placementFixture(input=fixture()){
 const compiled=compile(input);assert.deepEqual(compiled.findings,[]);
 const notes=new Map([...seedNotes,...freshNotes]);for(const c of compiled.changes)notes.set(c.path,c.after);
 return {mode:"fresh" as const,profile,registry,compiled,files:[...notes].map(([path,content])=>({path,content})),freshPaths:new Set(freshNotes.map(n=>n[0])),reviewedInput:input,bomSha256:sha,namespace,options:{classes}};
}
test("fresh placement routes reviewed master and all CL1s, retains paths for unclassified parts and graph meaning",()=>{
 const x=placementFixture(),p=planBomPlacement(x),g=p.groups.find(g=>g.pn==="PART")!;
 assert.equal(g.status,"candidate",JSON.stringify(g.reasons));assert.equal(p.moves.length,3);assert.ok(p.moves.every(n=>n.targetPath.startsWith("1_Structures/17_Components/171_Electronic_Part/")));
 assert.equal(p.groups.find(g=>g.pn==="ASSY")?.status,"unclassified");
 assert.equal(p.authorizesWrite,false);
 const forward=new Map(p.moves.map(n=>[n.sourcePath,n.targetPath]));
 const next=new Map(x.files.map(f=>[forward.get(f.path)??f.path,f.content]));
 for(const move of p.moves)assert.equal(next.get(move.targetPath),x.files.find(f=>f.path===move.sourcePath)?.content);
 const scan=scanBomUpdate(grid,{sourceName:"synthetic.csv",fingerprint:sha,runDate:"2026-12-22T01:00:00",authorCode:author,classes,existing:{hasVault:true,files:next},pending:[],revisionNotes:true});
 assert.ok(!scan.items.some(i=>i.category==="NEW_PART"||i.category==="NEW_REVISION"),JSON.stringify(scan.items));
 for(const m of p.moves){assert.ok(scan.current.has(m.targetPath),"moved note actually scanned");assert.ok(scan.generated.has(m.targetPath));}
 assert.ok(scan.rowChecks?.every(row=>row.status==="present"||row.status==="by-rule"),JSON.stringify(scan.rowChecks));
 const second=buildBom(grid,{sourceName:"synthetic.csv",fingerprint:sha,runDate:"2026-12-22T01:00:00",authorCode:author,classes,existing:{hasVault:true,files:next},pending:[],revisionNotes:true});
 assert.ok(second.files.every(f=>!p.moves.some(m=>m.sourcePath===f.path||m.targetPath===f.path)));
 const changed=parseDelimited("Parent Part Number,Parent CL1,Parent CL2,Parent Part Name,Child Part Number,Child CL1,Child CL2,Child Name,Amount,Unit,Linenumber\nASSY,A,01,Assembly,PART,A,01,Changed description,1,ea,1\nASSY,A,01,Assembly,PART,B,01,Resistor,2,ea,2\nASSY,A,01,Assembly,PART,C,01,Resistor,1,ea,3");
 const nextScan=scanBomUpdate(changed,{sourceName:"synthetic-later.csv",fingerprint:"c".repeat(64),runDate:"2026-12-22T01:00:00",authorCode:author,classes,existing:{hasVault:true,files:next},pending:[],revisionNotes:true});
 const target=p.moves.find(n=>n.cl1==="A")!.targetPath;
 assert.ok(nextScan.items.some(i=>i.path===target&&i.category==="DESCRIPTION"));
 const newRevision=nextScan.items.find(i=>i.pn==="PART"&&i.category==="NEW_REVISION");assert.ok(newRevision);
 assert.ok(newRevision.path.startsWith("1_Structures/17_Components/171_Electronic_Part/"));
 const partChange=nextScan.items.find(i=>i.path===target&&i.category==="DESCRIPTION")!;
 const applied=applyBomUpdate(nextScan,{approved:new Set([partChange.id]),sourceName:"synthetic-later.csv",runDate:"2026-12-22T01:00:00"});
 assert.match(applied.writes.find(f=>f.path===target)!.content,/attribute :>> nominalResistance = 100;/);
});
test("path collision, explicit requested folder conflict, and qualified link hold entire family",()=>{
 const x=placementFixture(),p=planBomPlacement(x),g=p.groups.find(g=>g.pn==="PART")!,n=g.notes[0]!;
 for(const added of [{path:n.targetPath,content:"other file"},{path:"User/Reference.md",content:"[["+n.sourcePath.replace(/\.md$/,"")+"]]"}]){
  const r=planBomPlacement({...x,files:[...x.files,added]});assert.equal(r.groups.find(g=>g.pn==="PART")?.status,"held");assert.equal(r.moves.length,0);
 }
 const input=fixture();input.parts[0].requestedFolder="1_Structures/17_Components/173_Mechanical_Part";
 const r=planBomPlacement(placementFixture(input));assert.equal(r.groups.find(g=>g.pn==="PART")?.status,"held");
});
test("revision-only classification stays in legacy location; existing plan refuses pending enhancements",()=>{
 const x=fixture();x.parts.shift();const p=planBomPlacement(placementFixture(x));assert.equal(p.moves.length,0);assert.match(p.groups.find(g=>g.pn==="PART")!.reasons[0],/Revision-only/);
 const f=placementFixture();assert.throws(()=>planBomPlacement({...f,mode:"existing"}),/Apply and re-review/);
});
test("existing placement is advisory only; a clean applied model yields UID/hash-bound candidate rows",()=>{
 const x=placementFixture(),notes=x.files.map(f=>[f.path,f.content] as [string,string]);
 const compiled=existingPlan(fixture(),notes);assert.deepEqual(compiled.findings,[]);assert.equal(compiled.changes.length,0);
 const p=planBomPlacement({...x,mode:"existing",compiled});assert.equal(p.groups.find(g=>g.pn==="PART")?.status,"candidate");assert.equal(p.moves.length,0);assert.equal(p.existingMoveEnabled,false);
 const moved=new Map(planBomPlacement(x).moves.map(n=>[n.sourcePath,n.targetPath]));
 const newNotes=notes.map(([p,t])=>[moved.get(p)??p,t] as [string,string]);
 const c=existingPlan(fixture(),newNotes);assert.deepEqual(c.findings,[]);
 const again=planBomPlacement({...x,mode:"existing",compiled:c,files:newNotes.map(([path,content])=>({path,content}))});assert.equal(again.groups[0].status,"already-placed");assert.equal(again.moves.length,0);
});

import {buildBaseVault} from "../../base-vault/src/base_vault.ts";
import {initVaultFiles} from "../src/run.ts";
test("full initialized starter payload accepts candidate placement with note bytes and final paths intact",()=>{
 const base=buildBaseVault({root:ROOT,release:"candidate",classes,plugins:[]});
 const baseFiles=initVaultFiles(base,{runDate:"2026-12-22T00:00:00",vaultName:"Synthetic",code:author,release:"candidate",person:{name:"Example",timezone:"UTC"}});
 const x=placementFixture();
 const all=[...baseFiles,...x.files.filter(f=>!f.path.startsWith("0_Concepts/"))];
 const p=planBomPlacement({...x,files:all});assert.equal(p.moves.length,3,JSON.stringify(p.groups));
});
test("generic abstract and unresolved module control hold, and directory collision is never auto-renamed",()=>{
 for(const k of ["Component","PrintedCircuitBoardAssembly"]){
  const input=fixture();input.parts.forEach((r:any)=>r.abstractUid=concept(k).uid);input.properties=[];
  const p=planBomPlacement(placementFixture(input));assert.equal(p.groups.find(g=>g.pn==="PART")?.status,"held");assert.equal(p.moves.length,0);
 }
 const x=placementFixture(),m=planBomPlacement(x).moves[0]!;
 assert.equal(planBomPlacement({...x,directoryPaths:new Set([m.targetPath])}).moves.length,0);
});
test("same basename elsewhere, path-aware markdown and released sibling prevent existing relocation",()=>{
 const x=placementFixture(),m=planBomPlacement(x).moves[0]!;
 const notes=x.files.map(f=>[f.path,f.content] as [string,string]),compiled=existingPlan(fixture(),notes);
 const duplicate={path:"Other/"+m.sourcePath.split("/").at(-1),content:"# Unrelated note"};
 assert.equal(planBomPlacement({...x,mode:"existing",compiled,files:[...x.files,duplicate]}).groups[0].status,"held");
 const b=x.files.find(f=>f.content.includes("- BOM revision of: PART\n")&&f.content.includes("- CL1: B\n"))!;
 const changed=x.files.map(f=>f.path===b.path?{...f,content:f.content.replace("status: Draft","status: Approved")}:f);
 const c=existingPlan(fixture(),changed.map(f=>[f.path,f.content] as [string,string]));assert.deepEqual(c.findings,[]);
 assert.equal(planBomPlacement({...x,mode:"existing",compiled:c,files:changed}).groups[0].status,"held");
});

import {remapFreshPlacementAudit} from "../src/bom_placement.ts";
test("approved assembly relocates despite generated row audit; only structured audit targets change",()=>{
 const input=fixture();input.parts.push({companyNamespace:namespace,partNumber:"ASSY",scope:"master",cl1:"",elementKind:"Object",objectType:"Assembly",abstractUid:concept("ElectricalAssembly").uid,evidenceId:"BOM",reviewStatus:"approved"});
 const x=placementFixture(input),path=r.files.find(f=>f.path.startsWith("99_System/11_Import/BOM Findings "))!.path,generatedAudit={path,rows:r.rowAudit!};
 const p=planBomPlacement({...x,generatedAudit});
 const g=p.groups.find(g=>g.pn==="ASSY")!;assert.equal(g.status,"candidate",JSON.stringify(g.reasons));
 assert.ok(g.notes.every(n=>n.targetPath.startsWith("1_Structures/16_Assemblies/162_Electrical_ASM/")));
 const audit=remapFreshPlacementAudit(x.files,generatedAudit,p.moves);
 assert.ok(audit.after.includes(g.notes.find(n=>n.cl1==="A")!.targetPath));assert.ok(!audit.after.includes(g.notes.find(n=>n.cl1==="A")!.sourcePath));
 assert.deepEqual(audit.rows.map(r=>r.disposition),r.rowAudit!.map(r=>r.disposition));
 assert.throws(()=>remapFreshPlacementAudit(x.files.map(f=>f.path===path?{...f,content:f.content+"unreviewed"}:f),generatedAudit,p.moves),/baseline differs/);
});

import {auditAbstractCatalog,resolveAdditiveCatalog} from "../src/abstract_catalog_review.ts";
test("approved additive live abstract enables exact existing BOM enhancement, no generic or abstract note writes",()=>{
 const res=concept("Resistor"),notes=[...seedNotes,...freshNotes].map(([p,t])=>[p,p===res.path?t.replace("    }\n}","        attribute exampleReviewMetric : ScalarValues::Real [0..1]; // review unit: V\n    }\n}"):t] as [string,string]);
 const audit=auditAbstractCatalog(registry,seed,notes),approval={schema:"mdse-additive-catalog-review/1",reviewer:author,vaultUid:"synthetic-vault",catalogSha256:audit.catalogSha256,snapshotSha256:audit.snapshotSha256,selectedUids:[res.uid]};
 const binding=resolveAdditiveCatalog(registry,seed,notes,approval,"synthetic-vault",author),input=fixture();
 input.dictionaryVersion=binding.registry.schemaVersion;
 input.properties.push({...input.properties[0],fieldKey:"exampleReviewMetric",value:24,unit:"V",qualifier:"exact"});
 const compile=(n:[string,string][])=>reconcileExistingBomEnhancements({input,contract,registry:binding.registry,shipped:binding.shipped,notes:n,bomSha256:sha,inventory:inv,author,namespace,enhancementFileSha256:"a".repeat(64)});
 assert(existingPlan(input,notes).findings.length);
 const plan=compile(notes);assert.deepEqual(plan.findings,[]);assert(plan.changes.some(c=>c.after.includes("attribute :>> exampleReviewMetric = 24;")));
 assert(!plan.changes.some(c=>c.path.startsWith("0_Concepts/")));assert(plan.report!.content.includes(binding.registry.schemaVersion));
 const after=notes.map(([p,t])=>[p,plan.changes.find(c=>c.path===p)?.after??t] as [string,string]);
 assert.equal(resolveAdditiveCatalog(registry,seed,after,approval,"synthetic-vault",author).fingerprint,binding.fingerprint);
 assert.equal(compile(after).changes.length,0);assert.deepEqual(compile(after).findings,[]);
});

import {withExtRef} from "../../workbench/src/ext_files.ts";
import {planRedlineCopy,redlineWorkingCopies,redlineOpenPath} from "../../workbench/src/redlines.ts";
import {buildEffectiveParameterIndex} from "../../workbench/src/effective_parameters.ts";
test("progressive BOMs share one classified part and retain revision-specific engineer data and redline history",()=>{
 const initial=compile(),vault=new Map([...seedNotes,...freshNotes]);
 for(const change of initial.changes)vault.set(change.path,change.after);
 const partA=initial.rows.find(r=>r.pn==="PART"&&r.cl1==="A")!,master=initial.rows.find(r=>r.pn==="PART"&&r.cl1==="")!;
 const flow={flowId:"RDL-2612-0001",guid:"20261222000100000example------",author,at:"2026-12-22T00:01:00Z"};
 const source={kind:"drawing" as const,root:"drawings",file:"PART DWG A.pdf",rev:"A",sha256:"e".repeat(64),size:42,mtime:0,added:flow.at,by:author};
 const note=withExtRef(vault.get(partA.path)!,source);
 const copy=planRedlineCopy(partA.path,note,source,flow);
 const enriched=copy.after.replace("## Enhancement evidence","Engineer-reviewed synthetic text.\n\n## Enhancement evidence");
 vault.set(partA.path,enriched);
 const second=parseDelimited("Parent Part Number,Parent CL1,Parent CL2,Parent Part Name,Child Part Number,Child CL1,Child CL2,Child Name,Amount,Unit,Linenumber\nASSY2,A,01,Second Assembly,PART,A,01,Resistor,3,ea,1");
 const opts=(name:string,fp:string,date:string)=>({sourceName:name,fingerprint:fp,runDate:date,authorCode:author,classes,existing:{hasVault:true,files:vault},pending:[],revisionNotes:true});
 const apply=(grid:string[][],name:string,fp:string,date:string)=>{
  const sc=scanBomUpdate(grid,opts(name,fp,date));
  assert.deepEqual(sc.holds,[]);
  const res=applyBomUpdate(sc,{approved:new Set(sc.items.filter(i=>i.kind==="add").map(i=>i.id)),sourceName:name,runDate:date});
  for(const w of res.writes)if(w.path.endsWith(".md"))vault.set(w.path,w.content);
  return sc;
 };
 const initialMaster=vault.get(master.path)!;
 const secondScan=apply(second,"second.csv","c".repeat(64),"2026-12-22T01:00:00");
 assert.ok(secondScan.items.some(i=>i.category==="NEW_PART"&&i.pn==="ASSY2"));
 assert.ok(!secondScan.items.some(i=>i.category==="NEW_PART"&&i.pn==="PART"));
 assert.equal(vault.get(partA.path),enriched);
 assert.equal(vault.get(master.path),initialMaster);
 const again=scanBomUpdate(second,opts("second.csv","c".repeat(64),"2026-12-22T01:30:00"));
 assert.deepEqual(again.items.filter(i=>i.kind==="add"),[]);
 const revised=parseDelimited("Parent Part Number,Parent CL1,Parent CL2,Parent Part Name,Child Part Number,Child CL1,Child CL2,Child Name,Amount,Unit,Linenumber\nASSY2,B,01,Second Assembly,PART,C,01,Resistor,4,ea,1");
 const scan=apply(revised,"revised.csv","d".repeat(64),"2026-12-22T02:00:00");
 assert.ok(scan.items.some(i=>i.category==="NEW_REVISION"&&i.pn==="PART"));
 assert.equal(vault.get(partA.path),enriched);
 assert.equal(redlineWorkingCopies(vault.get(partA.path)!).length,1);
 assert.ok(redlineOpenPath(vault.get(partA.path)!,flow,copy.copyPath));
 const ix=buildIndex(vault,{classes});assert.deepEqual(ix.duplicates,[]);
 const all=[...ix.notes.values()].filter(n=>n.meta.partNumber==="PART");
 assert.equal(all.filter(n=>!n.meta.revision).length,1);assert.deepEqual(all.filter(n=>n.meta.revision).map(n=>n.meta.revision).sort(),["A","B","C"]);
 const eff=buildEffectiveParameterIndex(ix);assert.ok(eff.all.has(partA.path));
 assert.match(vault.get(partA.path)!,/attribute :>> nominalResistance = 100;/);
});
