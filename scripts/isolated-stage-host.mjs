/* Node-only local staging preparation, not bundled in Obsidian. Trusted local
 * filesystem and Git configuration required. Never install a private index. */
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {withWorkspaceLease} from "../tools/core/src/workspace_lease.ts";
import {closeSync,existsSync,fsyncSync,lstatSync,mkdirSync,openSync,readFileSync,realpathSync,readdirSync,unlinkSync,writeFileSync} from "node:fs";
import {join,dirname} from "node:path";
import * as fs from "node:fs";
import * as pathModule from "node:path";
import {workspaceCoordination,assertDirectoryDurability,resolveDesktopDirectoryPort} from "../tools/core/src/workspace_coordination.ts";
import {sameGitDirectory} from "../tools/core/src/git_read_adapter.ts";
import {verifyPreparedIndex,parseStageEntries} from "../tools/core/src/isolated_stage.ts";
import {engineeringNoteReview} from "../tools/core/src/engineering_conflict.ts";
import {documentSafeRelative} from "../tools/core/src/document_identity.ts";
import {gitScopeFingerprint} from "../tools/core/src/git_operation_journal.ts";
import {assertWorkspaceJournalReady} from "../tools/core/src/workspace_journal_holds.ts";
const validId=id=>typeof id==="string"&&/^[A-Za-z0-9_-]{12,100}$/.test(id);
const stageHash=b=>createHash("sha256").update(b).digest("hex");
const stageActor=a=>typeof a==="string"&&/^[A-Za-z0-9_-]{3,80}$/.test(a);
const stageReason=r=>typeof r==="string"&&!!r.trim()&&r.length<=1000&&!/[\x00-\x1f\x7f]/.test(r);
const stageOid=o=>typeof o==="string"&&/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(o);
const stageDigest=o=>typeof o==="string"&&/^[a-f0-9]{64}$/.test(o);
const sameStage=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function stageStat(p){try{return lstatSync(p);}catch(e){if(e.code==="ENOENT")return null;throw e;}}
function stageRead(p,max=32*1024*1024){
 const st=stageStat(p);if(!st)return null;
 if(!st.isFile()||st.isSymbolicLink()||st.nlink!==1||st.size>max)throw Error("Unsafe or oversized private stage record");
 const bytes=readFileSync(p),end=lstatSync(p);
 if(st.dev!==end.dev||st.ino!==end.ino||st.size!==end.size||st.mtimeMs!==end.mtimeMs||st.ctimeMs!==end.ctimeMs||end.nlink!==1||bytes.length!==st.size)throw Error("Private stage record changed during read");
 return bytes;
}
function stageRecord(p){
 const b=stageRead(p);if(b===null)return {value:null,hash:null};
 const text=new TextDecoder("utf-8",{fatal:true}).decode(b);
 const value=JSON.parse(text);if(!value||typeof value!=="object"||Array.isArray(value))throw Error("Invalid private stage record");
 return {value,hash:stageHash(b)};
}
function safeDir(p,syncDir,provider){
 if(!existsSync(p)){syncDir(dirname(p));mkdirSync(p,{mode:0o700});syncDir(dirname(p));provider?.registerCreatedDirectory(p);}
 const st=lstatSync(p);if(!st.isDirectory()||st.isSymbolicLink())throw Error("Unsafe local staging directory");syncDir(p);
}
function exclusive(p,bytes,syncDir){
 syncDir(dirname(p));const fd=openSync(p,"wx",0o600);try{writeFileSync(fd,bytes);fsyncSync(fd);}finally{closeSync(fd);}syncDir(dirname(p));
}
function readJson(p){
 if(!existsSync(p))return null;
 const st=lstatSync(p);if(!st.isFile()||st.isSymbolicLink()||st.size>32*1024*1024)throw Error("Unsafe or oversized local record");
 return JSON.parse(readFileSync(p,"utf8"));
}
export function isolatedStageHost(root,{planPath,validate,directoryProvider,desktopHost}){
 const requestedRoot=root;
 root=fs.realpathSync.native(root);
 if(desktopHost&&(directoryProvider||requestedRoot!==root))throw Error("Explicit canonical vault host required; do not combine staging providers");
 const env={...process.env,GIT_TERMINAL_PROMPT:"0",GCM_INTERACTIVE:"Never"};
 for(const k of Object.keys(env))if(k.startsWith("GIT_")&&!["GIT_TERMINAL_PROMPT"].includes(k))delete env[k];
 const git=(args,{index,input}={})=>execFileSync("git",["--no-optional-locks","--literal-pathspecs","-c","core.fsmonitor=false","-c","core.splitIndex=false","-c","core.sparseCheckout=false",...(desktopHost?["-c","core.fsync=loose-object,index","-c","core.fsyncMethod=fsync"]:[]),"-c","protocol.ext.allow=never","-c","protocol.file.allow=never","-C",root,...args],{encoding:"utf8",env:index?{...env,GIT_INDEX_FILE:index}:env,input,timeout:15000,maxBuffer:32*1024*1024,stdio:["pipe","pipe","pipe"]});
 if(!sameGitDirectory(fs,git(["rev-parse","--show-toplevel"]).trim(),root))throw Error("Workspace must be Git root");
 // Store under the actual per-worktree Git directory, never a publishable vault path.
 const gitDir=fs.realpathSync.native(git(["rev-parse","--absolute-git-dir"]).trim()),base=join(gitDir,"mdse-private-stage");
 const vaultPort=desktopHost?resolveDesktopDirectoryPort(fs,pathModule,root,"vault",process.platform,desktopHost):undefined;
 if(directoryProvider&&!sameGitDirectory(fs,directoryProvider.canonicalRoot,gitDir))throw Error("Private stage provider root mismatch");
 // First pilot supports an ordinary local .git directory only. Linked
 // worktrees, external object stores and alternate repositories need distinct
 // enrollment; do not silently extend a vault capability to them.
 const objects=join(gitDir,"objects");
 if(vaultPort){
  const common=fs.realpathSync.native(git(["rev-parse","--path-format=absolute","--git-common-dir"]).trim());
  if(gitDir!==join(root,".git")||common!==gitDir||fs.realpathSync.native(objects)!==objects||stageStat(join(objects,"info","alternates"))||stageStat(join(objects,"info","http-alternates")))throw Error("Private stage requires a self-contained enrolled Git object store");
 }
 const provider=vaultPort??directoryProvider??resolveDesktopDirectoryPort(fs,pathModule,gitDir,"vault",process.platform);
 const syncDir=p=>{if(directoryProvider&&!sameGitDirectory(fs,directoryProvider.canonicalRoot,gitDir))throw Error("Private stage provider root mismatch");assertDirectoryDurability(fs,p,provider);};
 syncDir(gitDir); // private preparation needs durable intent
 safeDir(base,syncDir,provider);if(existsSync(join(base,"workspace-lease.json")))throw Error("Legacy staging lease exists; inspect before migration");
 const opDir=id=>{
  if(!validId(id))throw Error("Invalid operation ID");
  const parent=lstatSync(base);if(!parent.isDirectory()||parent.isSymbolicLink())throw Error("Unsafe private staging root");
  if(readdirSync(base).some(n=>n!==id&&n.normalize("NFKC").toLowerCase()===id.toLowerCase()))throw Error("Private stage ID alias");
  const p=join(base,id),st=stageStat(p);
  if(st&&(!st.isDirectory()||st.isSymbolicLink()))throw Error("Unsafe private staging operation directory");
  return p;
 };
 const record=(id,name)=>join(opDir(id),name+".json");
 const indexPath=git(["rev-parse","--path-format=absolute","--git-path","index"]).trim();
 const assertSafeIndex=()=>{const st=lstatSync(indexPath);if(!st.isFile()||st.isSymbolicLink()||st.size>32*1024*1024||existsSync(indexPath+".lock"))throw Error("Index unavailable or locked");};
 const readIndex=()=>{assertSafeIndex();return readFileSync(indexPath);};
 const safeText=p=>{
  let at=root;for(const part of p.split("/")){if(!part||part==="."||part===".."||part.includes("\\")||/[\x00-\x1f]/.test(part))throw Error("Unsafe target path");at=join(at,part);const st=lstatSync(at);if(st.isSymbolicLink())throw Error("Symlink target not supported");}
  const st=lstatSync(at);if(!st.isFile()||st.size>1024*1024)throw Error("Unsupported working file");
  const b=readFileSync(at),s=b.toString("utf8");if(!Buffer.from(s).equals(b))throw Error("Unsupported text encoding");return s;
 };
 const liveIndex=()=>git(["ls-files","--stage","-z"]);
 const snapshot=async path=>{
  const index=liveIndex(),worktreeText=safeText(path);
  const head=git(["rev-parse","HEAD"]).trim(),branch=git(["symbolic-ref","--short","HEAD"]).trim();
  const mergePath=git(["rev-parse","--path-format=absolute","--git-path","MERGE_HEAD"]).trim();
  const mergeHeads=existsSync(mergePath)?readFileSync(mergePath,"utf8").trim().split(/\s+/):[];
  for(const name of ["rebase-merge","rebase-apply","CHERRY_PICK_HEAD","REVERT_HEAD","sequencer","BISECT_START"]){if(existsSync(git(["rev-parse","--path-format=absolute","--git-path",name]).trim()))throw Error("Unsupported concurrent Git operation");}
  const archived=readJson(planPath);if(!archived||archived.path!==path)throw Error("Resolution archive target mismatch");
  const workspaceFingerprint=await validate(archived);
  return {head,branch,mergeHeads,index,worktreeText,workspaceFingerprint};
 };
 const coordination=workspaceCoordination(fs,pathModule,root,vaultPort),lease=coordination.store;
 // Private-stage reconciliation is NOT installation, Git approval, or live
 // workspace recovery. Only an intact candidate with an unchanged reviewed
 // live snapshot can be accepted; incomplete/missing indexes remain held.
 function stageInventory(){
  const st=lstatSync(base);if(!st.isDirectory()||st.isSymbolicLink())throw Error("Unsafe private staging root");
  const names=readdirSync(base);if(names.length>2000||names.some(n=>!validId(n)))throw Error("Unexpected private staging inventory");
  for(const id of names)opDir(id);
  return names.sort();
 }
 async function retainedStage(id){
  const dir=opDir(id),names=readdirSync(dir);
  if(names.some(n=>!["intent.json","outcome.json","resolution.json","index"].includes(n)))throw Error("Unexpected private staging record or index lock");
  const intentRecord=stageRecord(record(id,"intent")),outcomeRecord=stageRecord(record(id,"outcome")),resolutionRecord=stageRecord(record(id,"resolution"));
  const i=intentRecord.value,o=outcomeRecord.value;
  if(!i||![1,2].includes(i.schema)||i.id!==id||!stageActor(i.actor)||typeof i.at!=="string"||!Number.isFinite(Date.parse(i.at))||typeof i.path!=="string"||!documentSafeRelative(i.path)||!i.path.toLowerCase().endsWith(".md")||!stageDigest(i.planFingerprint)||!stageOid(i.candidateOid)||!i.before||!stageOid(i.before.head)||typeof i.before.branch!=="string"||!i.before.branch||/^(main|master|trunk|release|production)(\/|$)/i.test(i.before.branch)||!Array.isArray(i.before.mergeHeads)||i.before.mergeHeads.length!==1||!i.before.mergeHeads.every(stageOid)||typeof i.before.index!=="string"||typeof i.before.worktreeText!=="string"||!stageDigest(i.before.workspaceFingerprint))throw Error("Invalid retained private staging intent");
  if(o!==null&&(!o||o.schema!==1||o.id!==id||!["prepared-index","uncertain"].includes(o.state)||typeof o.detail!=="string"||!o.detail.trim()||(o.state==="prepared-index"?!stageDigest(o.indexFingerprint):o.indexFingerprint!==null)))throw Error("Invalid retained private staging outcome");
  if(i.schema===2){
   if(typeof i.candidateText!=="string"||Buffer.byteLength(i.candidateText)>1024*1024||git(["hash-object","--no-filters","--stdin"],{input:i.candidateText}).trim()!==i.candidateOid||git(["cat-file","blob",i.candidateOid])!==i.candidateText)throw Error("Retained candidate source or Git object differs");
  }else if(Object.hasOwn(i,"candidateText"))throw Error("Unexpected legacy candidate source");
  const stages=parseStageEntries(i.before.index).filter(e=>e.path===i.path).sort((a,b)=>a.stage-b.stage);
  if(stages.length!==3||stages.some((e,n)=>e.stage!==n+1||e.mode!=="100644"))throw Error("Invalid retained conflict stages");
  const privateIndex=join(dir,"index"),bytes=stageRead(privateIndex);
  if(bytes===null)throw Error("Private index missing");
  const entries=git(["ls-files","--stage","-z"],{index:privateIndex});
  verifyPreparedIndex(i.before.index,entries,i.path,stages.map(e=>e.oid),i.candidateOid);
  const after=stageRead(privateIndex);if(after===null||!after.equals(bytes)||stageStat(privateIndex+".lock"))throw Error("Private index changed during inspection");
  const indexFingerprint=await gitScopeFingerprint(entries),indexHash=stageHash(bytes);
  if(o?.state==="prepared-index"&&o.indexFingerprint!==indexFingerprint)throw Error("Prepared index fingerprint mismatch");
  return {i,o,intentRecord,outcomeRecord,resolutionRecord,indexFingerprint,indexHash,stages};
 }
 function stageWitness(id,w){
  return {schema:1,kind:"reviewed-private-stage-v1",id,intentHash:w.intentRecord.hash,outcomeHash:w.outcomeRecord.hash,planFingerprint:w.i.planFingerprint,indexFingerprint:w.indexFingerprint,indexHash:w.indexHash,authorizesInstall:false,sourceWrites:false};
 }
 async function stageHistory(id){
  const w=await retainedStage(id),r=w.resolutionRecord.value;
  if(r===null)return w.o?.state==="prepared-index";
  if(w.o?.state==="prepared-index"||!stageActor(r.actor)||!stageReason(r.reason)||typeof r.at!=="string"||!Number.isFinite(Date.parse(r.at))||!stageDigest(r.liveIndexHash))throw Error("Invalid or contradictory private staging resolution");
  const {actor,reason,at,liveIndexHash,...evidence}=r;
  if(!sameStage(evidence,stageWitness(id,w)))throw Error("Reviewed private staging evidence changed");
  return true; // historical only; never requires current live snapshot
 }
 async function previewRecovery(id){
  const w=await retainedStage(id);
  if(w.resolutionRecord.value!==null||w.o?.state==="prepared-index")throw Error("Private staging already has terminal evidence");
  const p=stageRecord(planPath),plan=p.value;
  if(!plan||plan.schema!==1||plan.path!==w.i.path||plan.actor!==w.i.actor||plan.fingerprint!==w.i.planFingerprint||plan.validationFingerprint!==w.i.before.workspaceFingerprint||!Array.isArray(plan.versions)||plan.versions.length!==3||!sameStage(plan.expectedOids,w.stages.map(e=>e.oid)))throw Error("Archived plan missing or changed");
  const {fingerprint,...unsigned}=plan;
  if(await gitScopeFingerprint(unsigned)!==fingerprint)throw Error("Archived plan fingerprint invalid");
  for(const [n,v] of plan.versions.entries())if(v.mode!=="100644"||v.oid!==plan.expectedOids[n]||typeof v.text!=="string"||git(["hash-object","--no-filters","--stdin"],{input:v.text}).trim()!==v.oid)throw Error("Archived conflict source differs");
  const [a,b,c]=plan.versions,review=engineeringNoteReview(a.text,b.text,c.text),proposed=engineeringNoteReview(a.text,b.text,c.text,plan.choices);
  if(!review.rows.length||review.rows.some(x=>x.protected||x.category!=="Property"||!Object.hasOwn(plan.choices,x.key))||Object.keys(plan.choices).length!==review.rows.length||proposed.issues.length||proposed.candidate===null||proposed.candidate!==plan.candidate||git(["hash-object","--no-filters","--stdin"],{input:plan.candidate}).trim()!==w.i.candidateOid||git(["cat-file","blob",w.i.candidateOid])!==plan.candidate)throw Error("Archived candidate or retained Git object differs");
  const live=readIndex();
  if(!sameStage(await snapshot(w.i.path),w.i.before)||!readIndex().equals(live)||stageRecord(planPath).hash!==p.hash)throw Error("Live workspace or archived plan changed; preserve hold");
  const again=await retainedStage(id);
  if(!sameStage(stageWitness(id,w),stageWitness(id,again))||again.resolutionRecord.value!==null||!readIndex().equals(live))throw Error("Private evidence changed during review");
  return {...stageWitness(id,w),liveIndexHash:stageHash(live)};
 }
 async function recordRecovery(approved,actor,reason,recoveryLease,assertRecoveryAuthority){
  if(!approved||!validId(approved.id)||!stageActor(actor)||!stageReason(reason)||typeof assertRecoveryAuthority!=="function"||recoveryLease?.actor!==actor||recoveryLease?.operation!=="review-private-stage")throw Error("Explicit recovery authority, actor, reason and matching lease required");
  if(!coordination.managed())throw Error("Managed workspace enrollment required for private-stage recovery");
  return withWorkspaceLease(lease,recoveryLease,async assertOwned=>{
   await assertOwned();if(!coordination.managed())throw Error("Managed workspace enrollment required");await assertRecoveryAuthority();
   const first=await previewRecovery(approved.id);
   if(!sameStage(first,approved))throw Error("Private staging recovery preview stale");
   await assertOwned();await assertRecoveryAuthority();
   const last=await previewRecovery(approved.id);
   if(!sameStage(first,last))throw Error("Private staging recovery preview changed");
   await assertOwned();
   syncDir(opDir(approved.id));
   const result={...last,actor,reason:reason.trim(),at:new Date().toISOString()};
   const dest=record(approved.id,"resolution"),body=JSON.stringify(result);
   exclusive(dest,body,syncDir);
   if(!sameStage(stageRecord(dest).value,result)||!await stageHistory(approved.id))throw Error("Private staging resolution readback failed");
   return result;
  });
 }
 return {
  lease,retainCandidateSource:!!vaultPort,assertWorkspaceReady:async()=>{if(!coordination.managed())throw Error("Managed workspace enrollment required for private staging");await assertWorkspaceJournalReady(fs,pathModule,root,()=>({execFileSync}));},snapshot,validate:async plan=>validate(plan),readPlan:async()=>readJson(planPath),
  hashBlob:async text=>git(["hash-object","--no-filters","--stdin"],{input:text}).trim(),
  prepare:async intent=>{for(const id of stageInventory()){try{if(!await stageHistory(id))throw Error("Missing terminal evidence");}catch(e){throw Error("Unresolved private staging operation: "+id+" — "+e.message);}}
   syncDir(base);const dir=opDir(intent.id);mkdirSync(dir,{mode:0o700});syncDir(base);provider?.registerCreatedDirectory(dir);syncDir(dir);exclusive(record(intent.id,"intent"),JSON.stringify(intent),syncDir);},
  readIntent:async id=>readJson(record(id,"intent")),
  buildPrivateIndex:async(id,before,path,oid,text)=>{
   const privateIndex=join(opDir(id),"index");
   syncDir(opDir(id));const bytes=readIndex();exclusive(privateIndex,bytes,syncDir);
   if(git(["ls-files","--stage","-z"],{index:privateIndex})!==before.index)throw Error("Copied index differs from reviewed index");
   // On the explicit host route, register the fanout before Git can
   // create a loose object. An existing packed-only candidate is held unless
   // Git supplies a verifiable loose copy. No repack or live-index change.
   let loose=null;
   if(vaultPort){
    if(!stageOid(oid))throw Error("Invalid candidate object identity");
    syncDir(gitDir);syncDir(objects);
    const fanout=join(objects,oid.slice(0,2));
    safeDir(fanout,syncDir,provider);loose=join(fanout,oid.slice(2));
   }
   if(git(["hash-object","-w","--no-filters","--stdin"],{input:text}).trim()!==oid)throw Error("Candidate object mismatch");
   if(loose){
    // Source bytes were independently synchronized in the schema-2 intent
    // before Git writes. Git synchronizes new loose objects itself; an
    // existing object is immutable and may be read-only on Windows.
    const intent=stageRecord(record(id,"intent")).value;
    if(intent?.schema!==2||intent.candidateOid!==oid||intent.candidateText!==text)throw Error("Durable candidate source missing or changed");
    const prior=stageRead(loose),identity=prior===null?null:lstatSync(loose,{bigint:true});
    if(!identity||!identity.isFile()||identity.isSymbolicLink()||identity.nlink!==1n||identity.ino===0n)throw Error("Candidate loose object unavailable for durability verification");
    const same=s=>s.isFile()&&!s.isSymbolicLink()&&s.nlink===1n&&s.dev===identity.dev&&s.ino===identity.ino&&s.size===identity.size&&s.mtimeNs===identity.mtimeNs&&s.ctimeNs===identity.ctimeNs;
    // Do not reopen immutable Git objects for write access or change their
    // permissions. On Windows rely on Git's configured loose-object fsync for
    // new objects, exact content checks, and independently retained source.
    // No claim that an already-existing object's historical flush is proven.
    const fd=openSync(loose,"r");
    try{
     if(!same(fs.fstatSync(fd,{bigint:true})))throw Error("Candidate object changed on open");
     if(process.platform!=="win32")fsyncSync(fd);
     if(!same(fs.fstatSync(fd,{bigint:true})))throw Error("Candidate object changed during verification");
    }finally{closeSync(fd);}
    syncDir(dirname(loose));syncDir(objects);syncDir(gitDir);
    const after=stageRead(loose);
    if(after===null||!after.equals(prior)||!same(lstatSync(loose,{bigint:true}))||git(["cat-file","blob",oid])!==text||stageRecord(record(id,"intent")).value?.candidateText!==text)throw Error("Candidate object/source verification failed");
   }
   const zero="0".repeat(oid.length);
   syncDir(opDir(id));git(["update-index","-z","--index-info"],{index:privateIndex,input:"0 "+zero+"\t"+path+"\0"+"100644 "+oid+"\t"+path+"\0"});
   syncDir(opDir(id));
   const prior=stageRead(privateIndex),identity=lstatSync(privateIndex,{bigint:true});
   if(prior===null||!identity.isFile()||identity.isSymbolicLink()||identity.nlink!==1n||identity.ino===0n||existsSync(privateIndex+".lock"))throw Error("Private index unavailable or unsafe before flush");
   const sameIdentity=s=>s.isFile()&&!s.isSymbolicLink()&&s.nlink===1n&&s.dev===identity.dev&&s.ino===identity.ino&&s.size===identity.size&&s.mtimeNs===identity.mtimeNs&&s.ctimeNs===identity.ctimeNs;
   const fd=openSync(privateIndex,"r+"); // Existing private file only; no creation, truncation or data write.
   try{if(!sameIdentity(fs.fstatSync(fd,{bigint:true})))throw Error("Private index identity changed before file flush");
    try{fsyncSync(fd);}catch(e){if(directoryProvider)console.error("MDSE-STAGE-INDEX-FLUSH refused: "+String(e.code??"unknown"));throw e;}
    if(!sameIdentity(fs.fstatSync(fd,{bigint:true})))throw Error("Private index identity changed after file flush");
   }finally{closeSync(fd);}
   syncDir(opDir(id));const after=stageRead(privateIndex);
   if(after===null||!after.equals(prior)||!sameIdentity(lstatSync(privateIndex,{bigint:true}))||existsSync(privateIndex+".lock"))throw Error("Private index changed during durable flush");
   if(directoryProvider)console.log("MDSE-STAGE-INDEX-FLUSH passed "+id);
   if(!readIndex().equals(bytes))throw Error("Live index bytes changed");
   return git(["ls-files","--stage","-z"],{index:privateIndex});
  },
  finish:async outcome=>exclusive(record(outcome.id,"outcome"),JSON.stringify(outcome),syncDir),
  readOutcome:async id=>readJson(record(id,"outcome")),
  inspect:()=>stageInventory().map(id=>({id,intent:stageRecord(record(id,"intent")).value,outcome:stageRecord(record(id,"outcome")).value,resolution:stageRecord(record(id,"resolution")).value})),
  previewRecovery,recordRecovery,
  inspectRecovery:async id=>{
   try{
    const intent=stageRecord(record(id,"intent")).value,outcome=stageRecord(record(id,"outcome")).value,plan=stageRecord(planPath).value;
    if(stageRecord(record(id,"resolution")).value!==null){if(!await stageHistory(id))throw Error("Reviewed private stage remains held");return {id,state:"reviewed-private-index",liveSnapshotMatches:null,terminalOutcome:outcome?.state??null,detail:"Historical reviewed evidence only; no installation authority"};}
    if(!intent||!plan||intent.planFingerprint!==plan.fingerprint||intent.id!==id||intent.path!==plan.path)throw Error("Intent or archived plan missing or mismatched");
    const privateIndex=join(opDir(id),"index"),st=lstatSync(privateIndex);
    if(!st.isFile()||st.isSymbolicLink())throw Error("Private index missing or unsafe");
    const entries=git(["ls-files","--stage","-z"],{index:privateIndex});
    verifyPreparedIndex(intent.before.index,entries,plan.path,plan.expectedOids,intent.candidateOid);
    const fp=await gitScopeFingerprint(entries);
    if(outcome?.state==="prepared-index"&&(outcome.indexFingerprint!==fp||!await stageHistory(id)))throw Error("Prepared index fingerprint mismatch");
    const unchanged=JSON.stringify(await snapshot(intent.path))===JSON.stringify(intent.before);
    return {id,state:"verified-private-index",liveSnapshotMatches:unchanged,terminalOutcome:outcome?.state??null,detail:"Inspection only; no record or live index changed"};
   }catch(e){return {id,state:"needs-review",liveSnapshotMatches:null,detail:e.message};}
  }
 };
}
