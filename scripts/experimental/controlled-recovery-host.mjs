/* IG-01 synthetic recovery execution. Not a production CLI or plugin adapter.
 * The only constructor provisions a NEW disposable repository. No root
 * argument, enrollment of existing vault, live data, or network operation.
 * Fixture credentials are opaque in-process capabilities, not user auth. */
import * as fs from "node:fs";
import * as path from "node:path";
import {tmpdir} from "node:os";
import {randomUUID} from "node:crypto";
import {spawnSync} from "node:child_process";
import {workspaceCoordination,assertDirectoryDurability,WORKSPACE_COORDINATION_MARKER,WORKSPACE_LEASE_PATH} from "../../tools/core/src/workspace_coordination.ts";
import {withWorkspaceLease} from "../../tools/core/src/workspace_lease.ts";
import {sameGitDirectory} from "../../tools/core/src/git_read_adapter.ts";
import {transactionEvidenceStore} from "../../tools/core/src/transaction_evidence.ts";
import {inspectWorkspaceJournalHolds} from "../../tools/core/src/workspace_journal_holds.ts";

const id="TX-123-0123456789abcdef",actor="fixture-reviewer",target="Parts/A.md",journal="_ops/Transactions/"+id;
const markerPath=WORKSPACE_COORDINATION_MARKER,leasePath=WORKSPACE_LEASE_PATH;
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const validReason=s=>typeof s==="string"&&s.trim()&&s.length<=1000&&!/[\x00-\x1f\x7f]/.test(s);

export function provisionControlledRecoveryFixture({state="after",onCheckpoint=async()=>{}}={}){
 if(!["before","after","other","absent"].includes(state))throw Error("Unknown synthetic state");
 const root=fs.realpathSync(fs.mkdtempSync(path.join(tmpdir(),"mdse-recovery-fixture-"))),nonce=randomUUID();
 const env={...process.env,GIT_TERMINAL_PROMPT:"0",GCM_INTERACTIVE:"Never"};
 for(const k of Object.keys(env))if(k.startsWith("GIT_")&&k!=="GIT_TERMINAL_PROMPT")delete env[k];
 const git=(args,allowed=[0])=>{
  const r=spawnSync("git",["--no-optional-locks",...(args[0]==="check-ignore"?[]:["--literal-pathspecs"]),"-c","core.fsmonitor=false","-c","protocol.ext.allow=never","-c","protocol.file.allow=never","-C",root,...args],{encoding:"utf8",env,timeout:15000,maxBuffer:8*1024*1024,windowsHide:true});
  if(r.error||!allowed.includes(r.status))throw Error("Synthetic Git check failed: "+args[0]);
  return r;
 };
 const file=rel=>path.join(root,rel),put=(rel,s)=>{fs.mkdirSync(path.dirname(file(rel)),{recursive:true});fs.writeFileSync(file(rel),s);};
 const marker=JSON.stringify({schema:1,mode:"managed",syntheticRecoveryFixture:nonce});
 const identity=()=>{const s=fs.lstatSync(root,{bigint:true});if(!s.isDirectory()||s.isSymbolicLink()||s.ino===0n)throw Error("Unsafe fixture root identity");return {dev:s.dev,ino:s.ino};};
 const original=identity();
 try{
  git(["init","--quiet"]);
  put(".gitignore",".mdse/\n_ops/Transactions/\n");
  put(markerPath,marker);
  put(journal+"/prepared.json",JSON.stringify({meta:{id,actor:"fixture-author",context:"Synthetic exact-state recovery",capability:"Fixture only",at:"2026-12-07T00:00:00Z"},operations:[{path:target,before:"before",after:"after"}]}));
  if(state!=="absent")put(target,state);
 }catch(e){fs.rmSync(root,{recursive:true,force:true});throw e;}
 const coordination=workspaceCoordination(fs,path,root),store=transactionEvidenceStore(fs,path,root);
 const reviewerCredential=Object.freeze({}),operatorCredential=Object.freeze({});
 const grants=new WeakMap();
 let closed=false,reviewerEnabled=true;
 function assertFixture(){
  if(closed)throw Error("Synthetic recovery fixture closed");
  const now=identity();
  if(now.dev!==original.dev||now.ino!==original.ino||fs.realpathSync(root)!==root)throw Error("Fixture root changed");
  if(!coordination.managed()||fs.readFileSync(file(markerPath),"utf8")!==marker)throw Error("Synthetic managed marker missing or changed");
  if(!sameGitDirectory(fs,git(["rev-parse","--show-toplevel"]).stdout.trim(),root))throw Error("Fixture must remain Git root");
 }
 function assertPrivate(){
  const tracked=git(["ls-files","-z","--",".mdse","_ops/Transactions"]).stdout;
  if(tracked.length)throw Error("Private evidence or coordination path tracked by Git");
  // Inspect every actual retained record and the proposed terminal path,
  // including any nested ignore negations. No generic ignore probe.
  const paths=[markerPath,leasePath,journal+"/resolution.json"];
  const base=file("_ops/Transactions"),names=fs.readdirSync(base);
  if(names.length>5000)throw Error("Recovery evidence inventory exceeds limit");
  for(const n of names){
   if(!/^TX-\d+-[a-f0-9]{16}(?:[a-f0-9]{16})?$/.test(n))throw Error("Unexpected private evidence directory");
   const dir=path.join(base,n),d=fs.lstatSync(dir);
   if(!d.isDirectory()||d.isSymbolicLink())throw Error("Unsafe private evidence directory");
   const records=fs.readdirSync(dir);
   if(records.length>16)throw Error("Unexpected private evidence inventory");
   for(const name of records){
    if(!/^(prepared|receipt|review|resolution)\.json$|^(before\.db|after\.bin)$/.test(name))throw Error("Unexpected private evidence record");
    const s=fs.lstatSync(path.join(dir,name));
    if(!s.isFile()||s.isSymbolicLink()||s.nlink!==1)throw Error("Unsafe private evidence record");
    paths.push("_ops/Transactions/"+n+"/"+name);
   }
  }
  for(const rel of new Set(paths)){
   if(git(["check-ignore","--no-index","--quiet","--",rel],[0,1]).status!==0)throw Error("Private path is not ignored: "+rel);
  }
 }
 async function preview(){
  assertFixture();
  const proposal=await store.previewTerminal(id);
  if(proposal.targets.length!==1||proposal.targets[0].path!==target)throw Error("Outside synthetic recovery scope");
  return proposal;
 }
 async function approve(credential,proposal,reason){
  if(credential!==reviewerCredential||!reviewerEnabled)throw Error("Synthetic recovery reviewer authority required");
  if(!validReason(reason))throw Error("Explicit review reason required");
  const fresh=await preview();
  if(!equal(fresh,proposal))throw Error("Recovery approval is stale");
  const token=Object.freeze({});
  grants.set(token,{proposal:structuredClone(fresh),reason:reason.trim(),used:false});
  return token;
 }
 async function execute(token){
  const grant=token&&typeof token==="object"?grants.get(token):null;
  if(!grant||grant.used||!reviewerEnabled)throw Error("Valid unused synthetic recovery approval required");
  grant.used=true; // one attempt only; failed attempts require independent review
  assertFixture();assertPrivate();
  assertDirectoryDurability(fs,root);
  assertDirectoryDurability(fs,file(".mdse"));
  assertDirectoryDurability(fs,file(journal));
  const lease={schema:1,id:randomUUID(),actor,operation:"synthetic-terminal-recovery",at:new Date().toISOString()};
  return withWorkspaceLease(coordination.store,lease,async assertOwned=>{
   let checks=0;
   const authority=async()=>{
    await onCheckpoint(++checks,root);
    if(!reviewerEnabled)throw Error("Synthetic recovery authority revoked");
    await assertOwned();assertFixture();assertPrivate();
    assertDirectoryDurability(fs,file(journal));
    await assertOwned();
   };
   const record=await store.recordTerminal(id,grant.proposal,actor,grant.reason,authority);
   await assertOwned();
   const reviewed=await store.reviewWithEligibility(id);
   const expected=record.disposition==="accept-before"?"before":"after";
   if(reviewed.eligibility.state!=="terminal"||!reviewed.targets.every(t=>t.state===expected))throw Error("Post-record source or journal changed; preserve evidence and inspect");
   const status=await inspectWorkspaceJournalHolds(fs,path,root);
   await assertOwned();
   if(status.holds.some(h=>h.kind==="transaction"&&h.id===id))throw Error("Terminal evidence still held");
   return {record,remainingHolds:status.holds,workspaceState:status.state,authorizesWrite:false,releasesProduct:false};
  });
 }
 return {root,id,target,reviewerCredential,operatorCredential,preview,approve,execute,
  revokeReviewer:()=>{reviewerEnabled=false;},
  inspect:()=>inspectWorkspaceJournalHolds(fs,path,root),
  dispose:()=>{closed=true;const now=identity();if(now.dev!==original.dev||now.ino!==original.ino)throw Error("Fixture root replaced; preserve for review");fs.rmSync(root,{recursive:true,force:true});}};
}
