/* Synthetic-only investigation of a native SQLite evidence journal.
 * This is not the application backend and does not qualify power-loss behavior.
 * Run with Node 22: node --experimental-sqlite scripts/durable-journal-probe.mjs
 * No actual engineering vault, supplied database, or network is used. */
import assert from "node:assert/strict";
import {inspectRecoveryLedger,recoveryHash,recoveryIntentHash} from "./experimental/recovery-ledger.mjs";
import {DatabaseSync} from "node:sqlite";
import {spawnSync} from "node:child_process";
import {mkdtempSync,readFileSync,writeFileSync,openSync,fsyncSync,closeSync,rmSync,existsSync,realpathSync} from "node:fs";
import {join,basename} from "node:path";
import {tmpdir} from "node:os";
import {fileURLToPath} from "node:url";
const modes=["before-commit","after-intent","after-target","after-receipt"];
const before="synthetic before\n",after="synthetic after\n";
const marker="MDSE synthetic journal probe v1";
const intent=JSON.stringify({before,after});
function fixturePaths(dir){
 const root=realpathSync.native(dir);
 if(!basename(root).startsWith("mdse-durable-probe-")||readFileSync(join(root,"probe.marker"),"utf8")!==marker)throw Error("Synthetic probe fixture required");
 return {db:join(root,"journal.sqlite"),target:join(root,"target.txt")};
}
function open(db){
 if(!existsSync(db))throw Error("Journal not provisioned");
 const d=new DatabaseSync(db);
 const mode=d.prepare("PRAGMA journal_mode=DELETE").get().journal_mode;
 d.exec("PRAGMA synchronous=EXTRA; PRAGMA busy_timeout=5000;");
 assert.equal(mode,"delete");assert.equal(d.prepare("PRAGMA synchronous").get().synchronous,3);
 return d;
}
function provision(dir){
 const file=join(dir,"journal.sqlite");
 const d=new DatabaseSync(file);
 d.exec("PRAGMA journal_mode=DELETE; PRAGMA synchronous=EXTRA; CREATE TABLE evidence (op TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('intent','receipt')), payload TEXT NOT NULL, PRIMARY KEY(op,kind)); CREATE TRIGGER immutable_update BEFORE UPDATE ON evidence BEGIN SELECT RAISE(ABORT,'immutable evidence'); END; CREATE TRIGGER immutable_delete BEFORE DELETE ON evidence BEGIN SELECT RAISE(ABORT,'immutable evidence'); END;");
 d.close();
 writeFileSync(join(dir,"probe.marker"),marker,{flag:"wx"});
 writeFileSync(join(dir,"target.txt"),before,{flag:"wx"});
}
function add(d,kind,payload){d.prepare("INSERT INTO evidence(op,kind,payload) VALUES(?,?,?)").run("operation-1",kind,payload);}
function abrupt(mode){
 // Witness goes to stderr synchronously before forced process termination.
 writeFileSync(2,"CRASH-POINT:"+mode+"\n");
 process.kill(process.pid,"SIGKILL");
 throw Error("Forced termination did not occur");
}
if(process.argv[2]==="--child"){
 const mode=process.argv[3];assert.ok(modes.includes(mode));
 const {db,target}=fixturePaths(process.argv[4]);
 const d=open(db);
 d.exec("BEGIN IMMEDIATE");add(d,"intent",intent);
 if(mode==="before-commit")abrupt(mode);
 d.exec("COMMIT");
 if(mode==="after-intent")abrupt(mode);
 assert.equal(readFileSync(target,"utf8"),before);
 const fd=openSync(target,"w");try{writeFileSync(fd,after);fsyncSync(fd);}finally{closeSync(fd);}
 assert.equal(readFileSync(target,"utf8"),after);
 if(mode==="after-target")abrupt(mode);
 d.exec("BEGIN IMMEDIATE");add(d,"receipt",JSON.stringify({state:"verified",after}));d.exec("COMMIT");
 abrupt(mode);
}else{
 assert.equal(process.argv.length,2,"No external paths accepted");
 const results=[];
 for(const mode of modes){
  const dir=mkdtempSync(join(tmpdir(),"mdse-durable-probe-"));
  try{
   provision(dir);
   const child=spawnSync(process.execPath,["--experimental-sqlite",fileURLToPath(import.meta.url),"--child",mode,dir],{encoding:"utf8",timeout:20000});
   if(child.error)throw child.error;
   assert.ok(child.signal||child.status!==0,"Child must terminate abnormally");
   assert.ok(child.stderr.includes("CRASH-POINT:"+mode),"Expected interruption point not reached: "+child.stderr);
   const {db,target}=fixturePaths(dir),d=open(db);
   try{
    assert.equal(d.prepare("PRAGMA integrity_check").get().integrity_check,"ok");
    const rows=d.prepare("SELECT kind,payload FROM evidence ORDER BY kind").all();
    const expected=mode==="before-commit"?[]:mode==="after-receipt"?["intent","receipt"]:["intent"];
    assert.deepEqual(rows.map(r=>r.kind),expected);
    if(rows.length)assert.equal(rows[0].payload,intent);
    const text=readFileSync(target,"utf8");
    assert.equal(text,["after-target","after-receipt"].includes(mode)?after:before);
    if(rows.length){
     assert.throws(()=>add(d,"intent","replacement"),/UNIQUE/);
     assert.throws(()=>d.exec("UPDATE evidence SET payload='replacement'"),/immutable/);
     assert.throws(()=>d.exec("DELETE FROM evidence"),/immutable/);
    }
    assert.deepEqual(d.prepare("SELECT kind,payload FROM evidence ORDER BY kind").all(),rows);
    assert.equal(readFileSync(target,"utf8"),text);
    // Convert the synthetic DB witnesses into the shared recovery contract.
    const i={schema:1,vaultId:"synthetic-vault",seq:1,id:"operation-1",targets:[{path:"target.txt",before:recoveryHash(before),after:recoveryHash(after)}]};
    const entries=rows.length?[{intent:i,receipt:rows.length===2?{schema:1,id:i.id,intentHash:recoveryIntentHash(i),state:"completed",verified:[{path:"target.txt",hash:recoveryHash(after)}]}:null}]:[];
    const inspect=()=>inspectRecoveryLedger({vaultId:i.vaultId,entries,readHash:async()=>recoveryHash(readFileSync(target))});
    const assessment=await inspect();
    assert.equal(assessment.state,rows.length===1?"blocked":"consistent");
    if(rows.length===1)assert.equal(assessment.pending.state,text===before?"before":"after");
    // A committed receipt cannot hide a subsequent unexpected file change.
    if(rows.length===2){writeFileSync(target,"synthetic divergence");const changed=await inspect();assert.equal(changed.state,"blocked");assert.equal(changed.targets[0].state,"unexpected");assert.equal(readFileSync(target,"utf8"),"synthetic divergence");}
    results.push({mode,records:expected,target:text===before?"before":"after",reviewRequired:assessment.state==="blocked",postReceiptDivergenceChecked:rows.length===2});
   }finally{d.close();}
  }finally{rmSync(dir,{recursive:true,force:true});}
 }
 console.log(JSON.stringify({platform:process.platform,node:process.version,sqlite:"native",journalMode:"DELETE",synchronous:"EXTRA",scope:"process termination only; no power-loss or production qualification",results},null,2));
}
