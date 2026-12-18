import test from "node:test";
import assert from "node:assert/strict";
import {reconcileImportEvidence,validateImportRowEvidence,importRowCounts} from "../src/import_reconciliation.ts";
import {inspectImportHistory,reconcileImportIntent,reviewImportHistory,prepareImportRecovery,reviewImportParentRecovery,previewImportParentResolution,recordImportParentResolution,IMPORT_HISTORY_ROOT} from "../src/import_history.ts";
import {importPackageHash} from "../src/import_package.ts";
const path="BOM/Parent.md",child="BOM/Child.md",uid="20261206120000000abcdefghijklm",uid2="20261206120000001abcdefghijklm";
const note=(id,u,body)=>"---\ntype: Object\nid: "+id+"\nuid: "+u+"\nstatus: Draft\ntags: []\n---\n## SysML v2\n\x60\x60\x60sysml\npackage P {\n    part def Parent {\n"+body+"\n    }\n}\n\x60\x60\x60\n";
const usage=q=>"        part p : OBJ_00002::P_Child ["+q+"] {\n            attribute line = \"1\";\n            attribute childRevision = \"A\";\n        }";
const base=note("OBJ-00001",uid,usage(1)),after=note("OBJ-00001",uid,usage(2)),childText=note("OBJ-00002",uid2,"");
const rowEvidence={decisions:[{id:"change-1",path,category:"LINE_CHANGED",decision:"approved"}],rows:[
 {row:1,disposition:"header",reason:"Header",target:"",proposals:[],evidence:"",required:[],member:null,held:false},
 {row:2,disposition:"generated-part",reason:"Generated",target:path,proposals:["change-1"],evidence:"",required:[{path,id:"OBJ-00001",uid},{path:child,id:"OBJ-00002",uid:uid2}],member:{key:"usage:1",body:usage(2).replace("part p","part _")},held:false},
 {row:3,disposition:"held",reason:"Unknown hierarchy",target:"",proposals:[],evidence:"source value",required:[],member:null,held:false}
]};
test("row reconciliation distinguishes match, changed relationship, missing identity and held rows",()=>{
 const files=new Map([[path,base],[child,childText]]);
 assert.deepEqual(reconcileImportEvidence(rowEvidence,files).map(r=>r.status),["by-rule","differs","held"]);
 files.set(path,after);const rows=reconcileImportEvidence(rowEvidence,files,new Set([path]));
 assert.deepEqual(importRowCounts(rows),{present:1,missing:0,differs:0,held:1,"by-rule":1});assert.deepEqual(rows[1].changedTargets,[path]);
 files.delete(child);assert.equal(reconcileImportEvidence(rowEvidence,files)[1].status,"missing");
});
test("row evidence rejects gaps, unknown proposal IDs, and invalid relationship witness",()=>{
 const missing=structuredClone(rowEvidence);missing.rows[1].row=3;assert.throws(()=>validateImportRowEvidence(missing));
 const bad=structuredClone(rowEvidence);bad.rows[1].proposals=["unknown"];assert.throws(()=>validateImportRowEvidence(bad));
 const noTarget=structuredClone(rowEvidence);noTarget.rows[1].required.shift();assert.throws(()=>validateImportRowEvidence(noTarget));
});
async function fixture(decision="approved"){
 const key="a".repeat(64),txId="TX-123456-1234567890abcdef",prefix=IMPORT_HISTORY_ROOT+"/"+key,records=new Map();
 const intent={schema:2,packageFingerprint:key,txId,decision,actor:"engineer-a",preparer:"engineer-b",at:"2026-12-06T00:00:00Z",sources:[{kind:"BOM",name:"sample.xlsx",sha256:"b".repeat(64)}],vaultFingerprint:"c".repeat(64),targets:[{path,beforeHash:await importPackageHash(base),afterHash:await importPackageHash(after)}],rowEvidence};
 records.set(prefix+".intent.json",JSON.stringify(intent));
 const store={list:async()=>[...records.keys()].filter(p=>p.startsWith(IMPORT_HISTORY_ROOT+"/")).map(p=>p.slice(IMPORT_HISTORY_ROOT.length+1)),read:async p=>records.get(p)??null};
 const files=new Map([[path,decision==="approved"?after:base],[child,childText]]);
 const receiptPath="_ops/Transactions/"+txId+"/receipt.json";
 const complete=()=>{records.set(prefix+".json",JSON.stringify({schema:2,packageFingerprint:key,txId,decision}));records.set(receiptPath,JSON.stringify({id:txId,state:"completed",verified:[prefix+".json",...(decision==="approved"?[path]:[])],conflicts:[]}));};
 return {key,prefix,txId,intent,records,store,files,receiptPath,complete};
}
test("missing terminal receipt or post reconciliation remains unresolved; never infer completion from current files",async()=>{
 const f=await fixture();
 assert.equal((await inspectImportHistory(f.store))[0].state,"unresolved");f.complete();
 assert.equal((await inspectImportHistory(f.store))[0].state,"unresolved");
 const rec=await reconcileImportIntent(f.intent,f.files,"2026-12-06T00:01:00Z");f.records.set(f.prefix+".reconciliation.json",JSON.stringify(rec));
 const h=(await inspectImportHistory(f.store))[0];assert.equal(h.state,"applied");assert.equal(h.counts.present,1);
 f.files.set(path,base);const review=await reviewImportHistory(f.store,f.key,f.files,"2026-12-06T00:02:00Z");assert.equal(review.current.rows[1].status,"differs");assert.equal(review.historical.rows[1].status,"present");assert.deepEqual(review.current.rows[1].changedTargets,[]);
});
test("denial preserves baseline and does not claim a written relationship",async()=>{
 const f=await fixture("denied");f.complete();const rec=await reconcileImportIntent(f.intent,f.files,"2026-12-06T00:01:00Z");f.records.set(f.prefix+".reconciliation.json",JSON.stringify(rec));
 assert.equal((await inspectImportHistory(f.store))[0].state,"denied");assert.equal(rec.rows[1].status,"differs");assert.deepEqual(rec.rows[1].changedTargets,[]);
});
test("rollback receipt distinguished from conflict and contradictory decision evidence",async()=>{
 const f=await fixture();f.records.set(f.receiptPath,JSON.stringify({id:f.txId,state:"recovered",verified:[],conflicts:[]}));
 assert.equal((await inspectImportHistory(f.store))[0].state,"recovered");
 f.records.set(f.receiptPath,JSON.stringify({id:f.txId,state:"conflict",verified:[],conflicts:["target"]}));
 assert.equal((await inspectImportHistory(f.store))[0].state,"unresolved");
});

test("explicit recovery requires completed receipt and exact current target; original evidence retained",async()=>{
 const f=await fixture(),at="2026-12-06T00:03:00Z";
 await assert.rejects(prepareImportRecovery(f.store,f.key,f.files,"engineer-a","Review interrupted import",at),/completed transaction/);
 f.complete();f.files.set(path,base);
 await assert.rejects(prepareImportRecovery(f.store,f.key,f.files,"engineer-a","Review interrupted import",at),/Current note states/);
 f.files.set(path,after);
 const prior=new Map(f.records),rec=await prepareImportRecovery(f.store,f.key,f.files,"engineer-a","Review interrupted import",at);
 assert.equal(rec.recovery.kind,"reconstructed-current-evidence");
 assert.deepEqual(f.records,prior);
 f.records.set(f.prefix+".reconciliation.json",JSON.stringify(rec));
 const h=(await inspectImportHistory(f.store))[0];assert.equal(h.state,"applied");assert.match(h.detail,/reconstructed from current evidence/);
 await assert.rejects(prepareImportRecovery(f.store,f.key,f.files,"engineer-a","Review interrupted import",at),/already exists/);
});

test("completed EA note import requires attachment readback evidence; note rollback is not binary rollback",async()=>{
 const f=await fixture(),witness={path:"Attachments/Drawing.pdf",size:10,sha256:"d".repeat(64)};
 f.intent.rowEvidence=null;f.intent.eaEvidence={records:[],attachments:[witness]};
 f.records.set(f.prefix+".intent.json",JSON.stringify(f.intent));f.complete();
 const r=await reconcileImportIntent(f.intent,f.files,"2026-12-06T00:01:00Z",[{path:witness.path,state:"missing"}]);
 f.records.set(f.prefix+".reconciliation.json",JSON.stringify(r));assert.equal((await inspectImportHistory(f.store))[0].state,"unresolved");
 r.attachmentStates[0].state="present";f.records.set(f.prefix+".reconciliation.json",JSON.stringify(r));assert.equal((await inspectImportHistory(f.store))[0].state,"applied");
 f.records.delete(f.prefix+".json");f.records.delete(f.prefix+".reconciliation.json");
 f.records.set(f.receiptPath,JSON.stringify({id:f.txId,state:"recovered",verified:[],conflicts:[]}));
 assert.match((await inspectImportHistory(f.store))[0].detail,/binary recovery/);
});


test("parent import diagnostic requires exact completed child decision and note witnesses",async()=>{
 const f=await fixture(),d=JSON.stringify({schema:2,packageFingerprint:f.key,txId:f.txId,decision:"approved",actor:f.intent.actor,vaultFingerprint:f.intent.vaultFingerprint});
 f.records.set(f.prefix+".json",d);
 const child={id:f.txId,actor:f.intent.actor,preparedHash:"b".repeat(64),terminalHash:"c".repeat(64),terminalKind:"reviewed-resolution",targets:[...f.intent.targets,{path:f.prefix+".json",beforeHash:null,afterHash:await importPackageHash(d)}],authorizesWrite:false};
 const old=new Map(f.records),inspect=async()=>child;
 const r=await reviewImportParentRecovery(f.store,f.key,f.files,undefined,inspect);
 assert.equal(r.state,"eligible");assert.equal(r.authorizesWrite,false);assert.deepEqual(f.records,old);
 assert.equal((await inspectImportHistory(f.store))[0].state,"unresolved");
 const bad=structuredClone(child);bad.targets[0].afterHash="0".repeat(64);
 assert.match((await reviewImportParentRecovery(f.store,f.key,f.files,undefined,async()=>bad)).detail,/witnesses differ/);
 f.files.set(path,base);assert.match((await reviewImportParentRecovery(f.store,f.key,f.files,undefined,inspect)).detail,/Current note states/);
});
test("parent EA import holds without independently verified attachments",async()=>{
 const f=await fixture(),w={path:"Attachments/Drawing.pdf",size:10,sha256:"d".repeat(64)};
 f.intent.rowEvidence=null;f.intent.eaEvidence={records:[],attachments:[w]};
 f.records.set(f.prefix+".intent.json",JSON.stringify(f.intent));
 const d=JSON.stringify({schema:2,packageFingerprint:f.key,txId:f.txId,decision:"approved",actor:f.intent.actor,vaultFingerprint:f.intent.vaultFingerprint});
 f.records.set(f.prefix+".json",d);
 const child={id:f.txId,actor:f.intent.actor,preparedHash:"b".repeat(64),terminalHash:"c".repeat(64),terminalKind:"receipt",targets:[...f.intent.targets,{path:f.prefix+".json",beforeHash:null,afterHash:await importPackageHash(d)}],authorizesWrite:false};
 const inspect=async()=>child;
 assert.match((await reviewImportParentRecovery(f.store,f.key,f.files,[{path:w.path,state:"missing"}],inspect)).detail,/attachment verification/);
 assert.equal((await reviewImportParentRecovery(f.store,f.key,f.files,[{path:w.path,state:"present"}],inspect)).state,"eligible");
 assert(!f.records.has(f.prefix+".reconciliation.json"));
});


async function parentFixture(decision="approved"){
 const f=await fixture(decision),d=JSON.stringify({schema:2,packageFingerprint:f.key,txId:f.txId,decision,actor:f.intent.actor,vaultFingerprint:f.intent.vaultFingerprint});
 f.records.set(f.prefix+".json",d);
 const child={id:f.txId,actor:f.intent.actor,preparedHash:"b".repeat(64),terminalHash:"c".repeat(64),terminalKind:"reviewed-resolution",targets:[...(decision==="approved"?f.intent.targets:[]),{path:f.prefix+".json",beforeHash:null,afterHash:await importPackageHash(d)}],authorizesWrite:false};
 const host={...f.store,inspectChild:async()=>structuredClone(child),inspectHistoricalChild:async()=>structuredClone(child),snapshot:async()=>new Map(f.files),createExclusive:async(p,s)=>{assert(!f.records.has(p));f.records.set(p,s);}};
 const preview=()=>previewImportParentResolution(host,f.key,"2026-12-07T00:00:00Z");
 return {...f,host,child,preview};
}
test("reviewed parent disposition retains complete current reconciliation without fabricating receipt",async()=>{
 for(const decision of ["approved","denied"]){
  const f=await parentFixture(decision),p=await f.preview(),old=new Map(f.records),notes=new Map(f.files);
  assert.equal(p.reconciliation.rows[2].status,"held");assert.deepEqual(p.reconciliation.rows[1].changedTargets,[]);
  const r=await recordImportParentResolution(f.host,p,"reviewer-a","Accept observed row findings",async()=>{});
  assert.equal(r.sourceWrites,false);assert.equal(r.releasesProduct,false);
  assert.equal((await inspectImportHistory(f.host))[0].state,decision==="approved"?"applied":"denied");
  for(const [k,v] of old)assert.equal(f.records.get(k),v);
  assert.deepEqual(f.files,notes);assert(!f.records.has(f.receiptPath));assert(!f.records.has(f.prefix+".reconciliation.json"));
  await assert.rejects(recordImportParentResolution(f.host,p,"reviewer-a","Repeat",async()=>{}),/Existing parent/);
  // A later edit is not a change to historical evidence.
  f.files.set(path,"later");assert.equal((await inspectImportHistory(f.host))[0].state,decision==="approved"?"applied":"denied");
  assert.equal((await inspectImportHistory(f.store))[0].state,"unresolved");
 }
});
test("parent resolution refuses stale findings and revoked authority",async()=>{
 const f=await parentFixture(),p=await f.preview();
 await assert.rejects(recordImportParentResolution(f.host,p,"reviewer-a","Review",async()=>{throw Error("Denied");}),/Denied/);
 let calls=0;
 await assert.rejects(recordImportParentResolution(f.host,p,"reviewer-a","Review",async()=>{if(++calls===2)f.files.delete(child);}),/preview changed/);
 assert(!f.records.has(f.prefix+".resolution.json"));
});
test("parent gate refuses modified child, intent, contradictory reconciliation and malformed resolution",async()=>{
 const f=await parentFixture(),p=await f.preview(),r=await recordImportParentResolution(f.host,p,"reviewer-a","Review",async()=>{}),key=f.prefix+".resolution.json";
 f.child.terminalHash="0".repeat(64);assert.equal((await inspectImportHistory(f.host))[0].state,"unresolved");f.child.terminalHash=p.child.terminalHash;
 const raw=f.records.get(f.prefix+".intent.json");f.records.set(f.prefix+".intent.json",raw+" ");assert.equal((await inspectImportHistory(f.host))[0].state,"unresolved");f.records.set(f.prefix+".intent.json",raw);
 f.records.set(f.prefix+".reconciliation.json",JSON.stringify(r.reconciliation));assert.equal((await inspectImportHistory(f.host))[0].state,"unresolved");f.records.delete(f.prefix+".reconciliation.json");
 f.records.set(key,JSON.stringify({...r,reconciliation:{...r.reconciliation,rows:[]}}));assert.equal((await inspectImportHistory(f.host))[0].state,"unresolved");
 f.records.set(key,JSON.stringify(r));assert.equal((await inspectImportHistory(f.host))[0].state,"applied");
});
test("approved EA attachments remain held even with completed note child",async()=>{
 const f=await parentFixture();f.intent.rowEvidence=null;f.intent.eaEvidence={records:[],attachments:[{path:"Attachments/Drawing.pdf",size:10,sha256:"d".repeat(64)}]};
 f.records.set(f.prefix+".intent.json",JSON.stringify(f.intent));await assert.rejects(f.preview(),/attachment transactions lack explicit/);
 assert(!f.records.has(f.prefix+".resolution.json"));
});
test("schema-3 import records are finished entries; an invalid one is unresolved",async()=>{
 const {renderImportReceipt}=await import("../src/import_receipt.ts");
 const id="IMP-261209-231500-spencerkelly",text=renderImportReceipt({schema:3,importId:id,actor:"spencerkelly",at:"2026-12-09T23:15:00-08:00",tool:"0.20.72",vaultMode:"sharepoint",sources:[{kind:"bom",name:"A.xlsx",sha256:"c".repeat(64)}],written:["BOM/A.md"],held:[],entries:[]});
 const files=new Map([[IMPORT_HISTORY_ROOT+"/"+id+".json",text],[IMPORT_HISTORY_ROOT+"/IMP-261209-231600-spencerkelly.json","{\"schema\":3}"]]);
 const store={list:async()=>[...files.keys()].map(p=>p.split("/").pop()),read:async p=>files.get(p)??null};
 const rows=await inspectImportHistory(store);
 assert.deepEqual(rows.map(r=>[r.fingerprint,r.state]),[[id,"applied"],["IMP-261209-231600-spencerkelly","unresolved"]]);
 assert.equal(rows[0].targetCount,1);assert.equal(rows[0].source,"A.xlsx");
});
test("rows kept as source history in a note are accounted for; a missing note is not (D-0205)",()=>{
 const ev={decisions:[],rows:[
  {row:1,disposition:"revision-history",reason:"Alternate child revision; not selected structure pin",target:path,proposals:[],evidence:"",required:[],member:null,held:false},
  {row:2,disposition:"historical-structure",reason:"Not selected for generated CL1 structure; source row retained here",target:path,proposals:[],evidence:"",required:[],member:null,held:false},
  {row:3,disposition:"held",reason:"Specification-controlled assembly requires review",target:path,proposals:[],evidence:"",required:[],member:null,held:false}]};
 const files=new Map([[path,base]]);
 assert.deepEqual(reconcileImportEvidence(ev,files).map(r=>r.status),["by-rule","by-rule","held"],"a real hold still counts");
 files.delete(path);assert.deepEqual(reconcileImportEvidence(ev,files).map(r=>r.status).slice(0,2),["missing","missing"]);
});
