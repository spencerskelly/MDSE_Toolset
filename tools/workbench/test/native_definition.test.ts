import test from "node:test";
import assert from "node:assert/strict";
import {buildIndex} from "../src/index.ts";
import {readNativeDefinition,previewNativeProcedure,nativeProcedureReferences,previewNativeProcedureRevision} from "../src/native_definition.ts";
import type {NativeProcedure} from "../src/native_definition.ts";
import {sha256Text} from "../../importer/src/sha256.ts";
const path="P.md",source="S.md";
const raw="---\ntype: Procedure\nuid: p\nid: PROC-1\nstatus: Draft\n---\n# Procedure\nHuman prose.\n";
const sRaw="---\ntype: Setup\nuid: s\nid: SETUP-1\nstatus: Draft\n---\n# Setup\n";
const fixture=()=>new Map([[path,raw],[source,sRaw]]);
const value:NativeProcedure={schema:1,ownerUid:"p",kind:"Procedure",purpose:"Review",applicability:"Synthetic",entry:"Before",exit:"After",safety:"Review hold",refs:[{ownerUid:"s",kind:"Setup",path:source,sha256:sha256Text(sRaw),purpose:"Fixture source"}],order:["step-0001"],steps:[{id:"step-0001",state:"Active",action:"observe",expected:"literal",prerequisite:"none",evidence:"photo"}]};
const section=(v:unknown)=>"\n## MDSE native definition\n\n```mdse-definition\n"+JSON.stringify(v,null,2)+"\n```\n";
test("legacy absent vs one valid section, references exact and no rewrite",()=>{
 const f=fixture(),n=buildIndex(f).notes.get(path)!;
 assert.equal(readNativeDefinition(raw,n).state,"absent");
 const p=previewNativeProcedure(f,path,value);assert.ok(!("error" in p));if("error" in p)return;
 assert.ok(p.after.startsWith(raw));assert.equal(f.get(path),raw);
 assert.equal(readNativeDefinition(p.after,n).state,"valid");
 f.set(source,sRaw+"drift");assert.match(nativeProcedureReferences(value,f),/changed source/);
 f.set(source,sRaw);f.set("duplicate.md",sRaw);assert.match(nativeProcedureReferences(value,f),/ambiguous/);
});
test("strict section rejects duplicate JSON keys including escaped, identity, versions, duplicate IDs, wrong order, fences",()=>{
 const n=buildIndex(fixture()).notes.get(path)!;
 const valid=raw+section(value);
 for(const bad of [
  valid.replace('"schema": 1','"schema": 1, "\\u0073chema": 1'),
  valid.replace('"action": "observe"','"action": "observe", "action": "observe"'),
  raw+section({...value,schema:2}),raw+section({...value,ownerUid:"another"}),
  raw+section({...value,steps:[...value.steps,...value.steps]}),
  raw+section({...value,order:["step-0002"]}),
  valid+section(value),valid.replace(/\n```\n$/,"\n"),
  raw+"~~~text\n"+section(value)+"~~~\n",raw+"~~~mdse-definition\n{}\n~~~\n"
 ])assert.equal(readNativeDefinition(bad,n).state,"held",bad);
});
test("existing section, missing/duplicate identity, retired, controlled and incomplete Procedure held",()=>{
 const f=fixture();
 for(const altered of [raw+section(value),raw.replace("Draft","Released"),raw.replace("Draft","Draft\nrevision: A"),raw.replace("uid: p","uid: p\nuid: p"),raw+"~~~\n"]){
  f.set(path,altered);assert.ok("error" in previewNativeProcedure(f,path,value));
 }
 f.set(path,raw);assert.ok("error" in previewNativeProcedure(f,path,{...value,steps:[{...value.steps[0]!,evidence:""}]}));
});
test("read-only Setup unknown capability and unrated FM; declared quantity and rated FM held",()=>{
 const f=fixture(),setup=buildIndex(f).notes.get(source)!;
 const shape={schema:1,ownerUid:"s",kind:"Setup",applicability:"Fixture",equipment:"Fixture",connections:"Unresolved",calibration:"Unknown",preconditions:"Check",safety:"Hold",refs:[],capabilities:[{id:"cap-0001",quantity:"Voltage",state:"Unknown",source:"Not known",rationale:"Review"}]};
 assert.equal(readNativeDefinition(sRaw+section(shape),setup).state,"valid");
 assert.equal(readNativeDefinition(sRaw+section({...shape,capabilities:[{...shape.capabilities[0],state:"Declared",unit:"V"}]}),setup).state,"held");
 const fmRaw=raw.replace("Procedure","Failure Mode").replace("uid: p","uid: risk");f.set("FM.md",fmRaw);const fm=buildIndex(f).notes.get("FM.md")!;
 const risk={schema:1,ownerUid:"risk",kind:"Failure Mode",applicability:"Synthetic",subjectUid:"p",function:"Observe",mode:"Failure",cause:"Unknown",effects:"Unknown",prevention:"None",detection:"Unknown",evidence:"Pending",mitigation:"Review",rating:"Unrated",refs:[{ownerUid:"p",kind:"Procedure",path,sha256:sha256Text(raw),purpose:"Subject"}]};
 assert.equal(readNativeDefinition(fmRaw+section(risk),fm).state,"valid");
 assert.equal(readNativeDefinition(fmRaw+section({...risk,rating:"H"}),fm).state,"held");
});

test("Procedure revision preview rejects member removal, resurrection, changed withdrawal, order and recycled IDs",()=>{
 const f=fixture(),oldValue:NativeProcedure={...value,steps:[
  {...value.steps[0]!,id:"step-0003",action:"Prior active"},
  {...value.steps[0]!,id:"step-0001",action:"Prior retained withdrawal",state:"Withdrawn"},
  {...value.steps[0]!,id:"step-0005",action:"Another active"}
 ],order:["step-0005","step-0003"]};
 const oldRaw=raw+section(oldValue);f.set(path,oldRaw);const seed=sha256Text(oldRaw);
 const run=(v:NativeProcedure)=>previewNativeProcedureRevision(f,path,v,seed);
 const active=oldValue.steps[0]!;
 const added={...active,id:"step-0006",action:"New"};
 const good:NativeProcedure={...oldValue,order:["step-0005","step-0003","step-0006"],steps:[...oldValue.steps,added]};
 assert.ok(!("error" in run(good)));
 for(const bad of [
  {...good,steps:good.steps.filter(x=>x.id!=="step-0001")},
  {...good,steps:good.steps.map(x=>x.id==="step-0001"?{...x,state:"Active" as const}:x),order:[...good.order,"step-0001"]},
  {...good,steps:good.steps.map(x=>x.id==="step-0001"?{...x,action:"Overwrite"}:x)},
  {...good,order:["step-0003","step-0005","step-0006"]},
  {...good,order:["step-0005","step-0003","step-0004"],steps:[...oldValue.steps,{...added,id:"step-0004"}]},
  {...good,refs:[]},
 ] as NativeProcedure[])assert.ok("error" in run(bad),JSON.stringify(bad));
 f.set(source,sRaw+"drift");assert.ok("error" in run(good));f.set(source,sRaw);
 f.set(path,oldRaw+"\n## Later context\n");assert.ok("error" in run(good));
});
