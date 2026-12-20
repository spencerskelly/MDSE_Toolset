// Compatibility gate: actual historical source and built base payload, synthetic
// populated vault, current update planner/transaction and current app readers.
// Not a Windows native deployment or Obsidian runtime qualification.
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import {tmpdir} from "node:os";
import {pathToFileURL} from "node:url";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {loadSqlJsNode} from "../tools/core/src/sqljs_node.ts";
import {buildBaseVault,allPayloads} from "../tools/base-vault/src/base_vault.ts";
import {assertCompatibleVaultUpdate,applyVaultDeployment,classifyBasePath} from "../tools/importer/src/vault_update.ts";
import {buildIndex} from "../tools/workbench/src/index.ts";
import * as F from "../tools/workbench/src/flows.ts";
import * as W from "../tools/workbench/src/flow_db.ts";
import * as R from "../tools/testbench/src/tb_run.ts";
import * as T from "../tools/testbench/src/tb_db.ts";
import {userDbQuery} from "../tools/core/src/user_databases.ts";
import {localDbSnapshots,localDbRecoveryRoot,inspectLocalDbCheckpoint} from "../tools/core/src/local_db_snapshots.ts";
import {redlineOpenPath} from "../tools/workbench/src/redlines.ts";
const [oldRootArg,oldPin,...extra]=process.argv.slice(2);
assert.equal(extra.length,0);assert(oldRootArg&&/^[a-f0-9]{40}$/.test(oldPin??""));
const oldRoot=fs.realpathSync(oldRootArg),root=process.cwd();
assert.equal(execFileSync("git",["-C",oldRoot,"rev-parse","HEAD"],{encoding:"utf8"}).trim(),oldPin);
const readJson=p=>JSON.parse(fs.readFileSync(p,"utf8"));
const oldRelease=readJson(path.join(oldRoot,"package.json")).version,newRelease=readJson("package.json").version;
const oldImport=rel=>import(pathToFileURL(path.join(oldRoot,rel)).href);
const [OB,OI,OF,OW,OR,OT,OU,OC,OX]=await Promise.all(["tools/base-vault/src/base_vault.ts","tools/workbench/src/index.ts","tools/workbench/src/flows.ts","tools/workbench/src/flow_db.ts","tools/testbench/src/tb_run.ts","tools/testbench/src/tb_db.ts","tools/core/src/user_databases.ts","tools/core/src/local_db_snapshots.ts","tools/workbench/src/ext_files.ts"].map(oldImport));
const oldClasses=readJson(path.join(oldRoot,"tools/core/src/classes.json")),classes=readJson("tools/core/src/classes.json"),SQL=await loadSqlJsNode();
const oldBase=OB.buildBaseVault({root:oldRoot,release:oldRelease,classes:oldClasses,plugins:OB.allPayloads(oldRoot)});
const newBase=buildBaseVault({root,release:newRelease,classes,plugins:allPayloads(root)});
const temp=fs.mkdtempSync(path.join(tmpdir(),"mdse-pilot-upgrade-"));
let passed=false;
try{
 const locate=rel=>{assert(rel.split("/").every(x=>x&&x!=="."&&x!==".."&&!x.includes("\\")));return path.join(temp,...rel.split("/"));};
 const write=(rel,bytes,flag="w")=>{const p=locate(rel);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,bytes,{flag});};
 const binary=async rel=>{try{return new Uint8Array(fs.readFileSync(locate(rel)));}catch(e){if(e.code==="ENOENT")return null;throw e;}};
 const read=async rel=>{const b=await binary(rel);return b===null?null:Buffer.from(b).toString("utf8");};
 const hash=b=>createHash("sha256").update(b).digest("hex");
 const inventory=()=>{const map=new Map();function walk(dir){for(const e of fs.readdirSync(dir,{withFileTypes:true})){const p=path.join(dir,e.name);if(e.isDirectory())walk(p);else{assert(e.isFile());map.set(path.relative(temp,p).split(path.sep).join("/"),hash(fs.readFileSync(p)));}}}walk(temp);return map;};
 for(const [p,v] of Object.entries(oldBase))write(p,v,"wx");
 const marker=(await read(".vault.yaml")).replace(/^vault_uid: .*$/m,"vault_uid: 20261208000000000aaaaaaaaaaaaa").replace(/^vault_name: .*$/m,"vault_name: SyntheticPilot").replace(/^author: .*$/m,"author: pilotengineer");
 write(".vault.yaml",marker);
 const now=new Date("2026-12-08T12:00:00Z"),actor="pilotengineer",uid="20261208120000000aaaaaaaaaaaaa",part="Parts/PILOT-001 A.md",casePath="Verification/Pilot case.md";
 const drawing="Drawings/PILOT-001 A.pdf",drawingBytes=new TextEncoder().encode("%PDF-1.7\nsynthetic drawing");
 const ref={kind:"drawing",root:"vault",file:drawing,rev:"A",sha256:hash(drawingBytes),size:drawingBytes.length,mtime:0,added:now.toISOString(),by:actor};
 let partText=OX.withExtRef("---\ntype: Object\nsubtype: part\nid: OBJ-00001\nuid: "+uid+"\nstatus: Draft\npartNumber: PILOT-001\nrevision: A\n---\n# Pilot component\n",ref);
 const caseText="---\ntype: Verification\nsubtype: test\nid: VER-00001\nuid: 20261208120000001aaaaaaaaaaaaa\nstatus: Draft\n---\n# Pilot case\n\nProcedure:\n\n1. Observe fixture -> indication present\n2. Record observation\n";
 const notes=new Map([[part,partText],[casePath,caseText]]),ix=OI.buildIndex(notes,{classes:oldClasses}),flow=OF.startFlow(OF.flowDef("RDL"),ix,part,actor,now,[]),run=OR.startRun(ix,casePath,actor,now,[]);
 flow.vals["d.summary"]="Retained engineer draft";
 write("BOM/Parts/Legacy/PILOT-MASTER.md","---\ntype: Object\nsubtype: part\nuid: 20261208120000002aaaaaaaaaaaaa\npartNumber: PILOT-MASTER\nrevision: A\n---\n# Collected data\n\nEngineer-authored BOM revision history\n\n## SysML v2\n\n"+String.fromCharCode(96,96,96)+"sysml\npart def Pilot;\n"+String.fromCharCode(96,96,96)+"\n");
 assert(run.steps.length>=2);run.steps[0].measured="Retained measurement";
 write(drawing,drawingBytes);write(casePath,caseText);
 // Actual prior redline planner when available. Its edited bytes must survive.
 let redline="";
 if(fs.existsSync(path.join(oldRoot,"tools/workbench/src/redlines.ts"))){
  const oldRed=await oldImport("tools/workbench/src/redlines.ts"),identity={flowId:flow.flowId,guid:flow.guid,author:flow.author,at:flow.created},plan=oldRed.planRedlineCopy(part,partText,ref,identity);
  redline=plan.copyPath;partText=plan.after;flow.vals["m.link"]=redline;write(redline,new TextEncoder().encode("%PDF-1.7\nredline edited by engineer"));
 }
 // Additional protected evidence: a completed export and a pending export intent.
 const exportedPath="ExternalRedlines/PILOT-001/PILOT-001 DWG A RL1.pdf",exportedBytes=new TextEncoder().encode("%PDF-1.7\npreviously exported redline");
 write(exportedPath,exportedBytes);
 const intentPath="_ops/RedlineExports/"+flow.guid+".json";
 if(redline)write(intentPath,JSON.stringify({schema:1,guid:flow.guid,targetUid:uid,sourceSha256:ref.sha256,copyPath:redline,copySha256:hash(await binary(redline)),root:"redlines",file:"PILOT-001/PILOT-001 DWG A RL2.pdf",size:(await binary(redline)).length,by:actor,at:now.toISOString()}));
 partText=OX.withExtRef(partText,{...ref,root:"redlines",file:"PILOT-001/PILOT-001 DWG A RL1.pdf",sha256:hash(exportedBytes),size:exportedBytes.length,drawingRole:"redline",baseline:"A",flow:"RDL-2612-9999"});
 write(part,partText);notes.set(part,partText);
 const flowPath=OF.flowPath(flow.flowId),reportPath="Verification/Submitted-example.md";
 write(flowPath,OF.renderFlowNote(OF.flowDef("RDL"),flow));write(reportPath,OR.renderReport(run));
 write(".obsidian/plugins/mdse-workbench/data.json",'{"defaultFolder":"MyViews","dbOwner":"pilot"}');
 write(".obsidian/plugins/mdse-testbench/data.json",'{"personalSetting":"retain"}');
 write("MyViews/Work.canvas",'{"nodes":[],"edges":[]}');
 write("Imports/Pilot-observation.json",JSON.stringify({schema:1,kind:"private fixture",before:"old",observed:"different",decision:"denied",authorizesWrite:false}));
 const obsPath=OU.userDbPath("review-observation","pilot"),obs={id:"pilot-observation-1",targetUid:uid,notePath:part,text:"Review retained",at:now.toISOString(),author:"pilot"};
 write(obsPath,OU.userDbAppend(SQL,"review-observation","pilot",null,obs));
 const oldW=OW.openWorkbenchDb(SQL),oldT=OT.openTestbenchDb(SQL);OW.saveDraft(oldW,flow,now);OT.saveRunDraft(oldT,run,now);
 const checkpointHost={read:binary,write:async(p,b)=>write(p,b),retain:async(p,b)=>write(p,b,"wx")};
 await OC.localDbSnapshots(checkpointHost,OW.WB_DB_PATH,null,"empty").save(oldW.export(),oldW.keptState());oldW.close();
 await OC.localDbSnapshots(checkpointHost,OT.TB_DB_PATH,null,"empty").save(oldT.export(),oldT.keptState());oldT.close();
 const pre=inventory(),protectedPaths=[...pre.keys()].filter(p=>!(p in newBase)||classifyBasePath(p)==="seed");
 for(const p of [part,casePath,drawing,flowPath,reportPath,obsPath,OW.WB_DB_PATH,OT.TB_DB_PATH,".obsidian/plugins/mdse-workbench/data.json","Imports/Pilot-observation.json"])assert(protectedPaths.includes(p),p);
 const runDate="2026-12-09T12:00:00",plan=await assertCompatibleVaultUpdate({base:newBase,read,runDate});
 assert(protectedPaths.includes(exportedPath));if(redline)assert(protectedPaths.includes(intentPath));
 const targets=new Set(plan.files.map(x=>x.path));for(const p of protectedPaths)assert(!targets.has(p),"Updater targeted user data: "+p);
 const host={read,record:async(p,s)=>write(p,s,"wx"),compareWrite:async(p,b,a)=>{assert.equal(await read(p),b);write(p,a,b===null?"wx":"w");}};
 if(plan.status==="WRITE_READY"){const receipt=await applyVaultDeployment(host,newBase,runDate,plan,{id:"TX-123-0123456789abcdef",actor:"pilot",context:"Synthetic compatibility",capability:"fixture compare/readback",at:now.toISOString()});assert.equal(receipt.state,"completed");}
 assert.equal((await assertCompatibleVaultUpdate({base:newBase,read,runDate:"2026-12-09T12:01:00"})).status,"NO_CHANGES");
 const post=inventory();for(const p of protectedPaths)assert.equal(post.get(p),pre.get(p),"User bytes changed: "+p);
 const m=await read(".vault.yaml");for(const line of marker.split("\n").filter(x=>/^(vault_uid|vault_name|author):/.test(x)))assert(m.includes(line));
 const currentIx=buildIndex(new Map(await Promise.all([...notes.keys()].map(async p=>[p,await read(p)]))),{classes});assert(currentIx.notes.has(part));assert(currentIx.notes.has(casePath));
 assert.equal(F.parseFlowNote(await read(flowPath))?.guid,flow.guid);assert.equal(R.parseReport(await read(reportPath))?.guid,run.guid);
 assert.equal(R.parseReport(await read(reportPath))?.steps[0]?.measured,"Retained measurement");
 const nextW=W.openWorkbenchDb(SQL,await binary(W.WB_DB_PATH)),nextT=T.openTestbenchDb(SQL,await binary(T.TB_DB_PATH));
 assert.equal(nextW.opened,"opened");assert.equal(nextT.opened,"opened");
 const nextFlow=W.loadDraft(nextW,flow.guid)?.rec,nextRun=T.loadRunDraft(nextT,run.guid)?.run;
 assert.equal(nextFlow?.vals["d.summary"],"Retained engineer draft");assert.equal(nextRun?.steps[0]?.measured,"Retained measurement");
 assert.equal(nextFlow?.guid,flow.guid);assert.equal(nextRun?.guid,run.guid);
 if(redline){assert.equal(nextFlow.vals["m.link"],redline);assert(redlineOpenPath(await read(part),{flowId:flow.flowId,guid:flow.guid,author:flow.author,at:flow.created},redline));}
 // Resume and save with new readers/writers (in memory; original stored bytes still checked).
 nextFlow.vals["d.summary"]="Resumed in next version";W.saveDraft(nextW,nextFlow,now);
 nextRun.steps[0].measured="Resumed measurement";T.saveRunDraft(nextT,nextRun,now);
 const againW=W.openWorkbenchDb(SQL,nextW.export()),againT=T.openTestbenchDb(SQL,nextT.export());
 assert.equal(W.loadDraft(againW,flow.guid)?.rec.vals["d.summary"],"Resumed in next version");assert.equal(T.loadRunDraft(againT,run.guid)?.run.steps[0]?.measured,"Resumed measurement");
 for(const db of [nextW,nextT,againW,againT])db.close();
 for(const [p,open] of [[W.WB_DB_PATH,b=>W.openWorkbenchDb(SQL,b)],[T.TB_DB_PATH,b=>T.openTestbenchDb(SQL,b)]]){
  const dir=localDbRecoveryRoot(p),names=fs.readdirSync(locate(dir));assert(names.length);
  for(const n of names){const r=await inspectLocalDbCheckpoint(checkpointHost,p,dir+"/"+n,open);assert.equal(r.drafts,1);assert.equal(r.authorizesWrite,false);}
 }
 const shared=userDbQuery(SQL,"review-observation",[{path:obsPath,bytes:await binary(obsPath)}]);assert.equal(shared.issues.length,0);assert.equal(shared.rows[0]?.text,obs.text);assert.equal(shared.rows[0]?.targetUid,uid);
 console.log(JSON.stringify({kind:"pilot-upgrade-regression",oldPin,oldRelease,newRelease,protectedFiles:protectedPaths.length,redlineCovered:!!redline,passed:true,desktopQualified:false,productionApproved:false}));
 passed=true;
}finally{if(passed)fs.rmSync(temp,{recursive:true,force:true});else console.error("Synthetic failure fixture retained in runner: "+temp);}
