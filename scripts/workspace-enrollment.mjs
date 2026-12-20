#!/usr/bin/env node
/* Administrative local enrollment. No shared policy writes, Git mutation,
 * authentication, release, automatic rollback, or stale lease removal. */
import * as fs from "node:fs";
import * as path from "node:path";
import {execFileSync} from "node:child_process";
import {randomUUID} from "node:crypto";
import {fileURLToPath} from "node:url";
import {workspaceCoordination,workspaceVaultUid,workspaceEnrollmentHash,inspectWorkspaceEnrollmentJournal,resolveDesktopDirectoryPort,desktopEvidenceWriter,WORKSPACE_ENROLLMENT_POLICY,WORKSPACE_COORDINATION_MARKER,WORKSPACE_ENROLLMENT_JOURNAL} from "../tools/core/src/workspace_coordination.ts";
import {withWorkspaceLease} from "../tools/core/src/workspace_lease.ts";
import {inspectWorkspaceJournalHolds} from "../tools/core/src/workspace_journal_holds.ts";
import {sameGitDirectory} from "../tools/core/src/git_read_adapter.ts";
const validActor=s=>typeof s==="string"&&/^[A-Za-z0-9_-]{3,80}$/.test(s);
const validApproval=s=>typeof s==="string"&&/^[A-Za-z0-9_.:/-]{3,160}$/.test(s);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function stat(p){try{return fs.lstatSync(p);}catch(e){if(e.code==="ENOENT")return null;throw e;}}
function read(p,limit=16384){
 const before=stat(p);if(!before)return null;
 if(!before.isFile()||before.isSymbolicLink()||before.nlink!==1||before.size>limit)throw Error("Unsafe enrollment input: "+path.basename(p));
 const bytes=fs.readFileSync(p),after=fs.lstatSync(p);
 if(before.dev!==after.dev||before.ino!==after.ino||before.size!==after.size||before.mtimeMs!==after.mtimeMs||before.ctimeMs!==after.ctimeMs||after.nlink!==1||bytes.length!==before.size)throw Error("Enrollment input changed during read");
 return new TextDecoder("utf-8",{fatal:true}).decode(bytes);
}
export function workspaceEnrollmentHost(vault,{desktopHost}={}){
 const root=fs.realpathSync.native(vault);
 if(desktopHost&&vault!==root)throw Error("Canonical enrolled vault root required");
 const port=resolveDesktopDirectoryPort(fs,path,root,"vault",process.platform,desktopHost);
 const coord=workspaceCoordination(fs,path,root,port),writer=desktopEvidenceWriter(fs,path,root,port),folder=path.join(root,".mdse"),journal=path.join(root,WORKSPACE_ENROLLMENT_JOURNAL),marker=path.join(root,WORKSPACE_COORDINATION_MARKER),policyPath=path.join(root,WORKSPACE_ENROLLMENT_POLICY);
 const rel=p=>path.relative(root,p).split(path.sep).join("/");
 async function exclusive(p,body){
  writer.verifyTarget(rel(p),null);await writer.createExclusive(p,body);writer.verifyTarget(rel(p),body);
  if(read(p,128*1024)!==body)throw Error("Enrollment record readback failed");
 }
 const env={...process.env,GIT_TERMINAL_PROMPT:"0",GCM_INTERACTIVE:"Never"};
 for(const k of Object.keys(env))if(k.startsWith("GIT_")&&k!=="GIT_TERMINAL_PROMPT")delete env[k];
 const git=(...args)=>execFileSync("git",["--no-optional-locks",...(args[0]==="check-ignore"?[]:["--literal-pathspecs"]),"-c","core.fsmonitor=false","-c","protocol.ext.allow=never","-c","protocol.file.allow=never","-C",root,...args],{encoding:"utf8",env,timeout:15000,maxBuffer:4*1024*1024,stdio:["ignore","pipe","pipe"]});
 function alias(parent,name){if(fs.readdirSync(parent).some(n=>n!==name&&n.normalize("NFKC").toLowerCase()===name.toLowerCase()))throw Error("Enrollment path alias: "+name);}
 function verifyRoot(){
  const r=fs.lstatSync(root,{bigint:true});
  if(!r.isDirectory()||r.isSymbolicLink()||r.ino===0n||fs.realpathSync(root)!==root)throw Error("Unsafe workspace root");
  if(!sameGitDirectory(fs,git("rev-parse","--show-toplevel").trimEnd(),root))throw Error("Vault must be the Git working-tree root");
  return r.dev.toString()+":"+r.ino.toString();
 }
 function snapshot(){
  const rootIdentity=verifyRoot();
  for(const name of [".git",".mdse",".vault.yaml",WORKSPACE_ENROLLMENT_POLICY])alias(root,name);
  const gitMarker=stat(path.join(root,".git")),mdse=stat(folder);
  if(!gitMarker||gitMarker.isSymbolicLink()||(!gitMarker.isFile()&&!gitMarker.isDirectory())||(mdse&&(!mdse.isDirectory()||mdse.isSymbolicLink())))throw Error("Unsafe workspace metadata");
  if(mdse)for(const name of ["workspace-coordination.json","enrollment-journal","workspace-lease.json"])alias(folder,name);
  const yaml=read(path.join(root,".vault.yaml")),policy=read(policyPath),before=read(marker);
  const uid=workspaceVaultUid(yaml),p=policy===null?null:JSON.parse(policy);
  if(!uid||!p||p.schema!==1||p.mode!=="managed"||p.vaultUid!==uid||typeof p.enrollmentId!=="string"||!/^[A-Za-z0-9_-]{12,100}$/.test(p.enrollmentId))throw Error("A reviewed shared policy matching the vault UID is required");
  const head=git("rev-parse","HEAD").trimEnd();
  if(!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(head))throw Error("Invalid committed Git baseline");
  for(const [rel,body] of [[WORKSPACE_ENROLLMENT_POLICY,policy],[".vault.yaml",yaml]]){
   if(git("show",head+":"+rel)!==body||git("show",":"+rel)!==body||git("status","--porcelain=v1","--untracked-files=all","--",rel)!=="")throw Error("Enrollment policy and vault identity must be exactly committed and unstaged: "+rel);
  }
  if(git("ls-files","--",".mdse").length)throw Error("Private enrollment evidence is tracked");
  for(const rel of [WORKSPACE_COORDINATION_MARKER,WORKSPACE_ENROLLMENT_JOURNAL+"/intent.json",WORKSPACE_ENROLLMENT_JOURNAL+"/receipt.json",".mdse/workspace-lease.json"]){
   if(git("check-ignore","--no-index","--",rel).trimEnd()!==rel)throw Error("Private enrollment evidence must be ignored: "+rel);
  }
  if(git("ls-files","--unmerged").length)throw Error("Resolve Git conflicts before enrollment");
  for(const n of ["MERGE_HEAD","CHERRY_PICK_HEAD","REVERT_HEAD","rebase-merge","rebase-apply","sequencer","BISECT_START","index.lock"]){
   if(stat(git("rev-parse","--path-format=absolute","--git-path",n).trimEnd()))throw Error("Concurrent Git operation: "+n);
  }
  const after=JSON.stringify({schema:2,mode:"managed",vaultUid:uid,enrollmentId:p.enrollmentId})+"\n";
  return {root,rootIdentity,head,vaultHash:workspaceEnrollmentHash(yaml),policy,before,after};
 }
 async function otherHolds(allowEnrollment=false){
  const status=await inspectWorkspaceJournalHolds(fs,path,root,()=>({execFileSync}));
  const holds=status.holds.filter(h=>!allowEnrollment||h.kind!=="enrollment");
  if(holds.length)throw Error("Workspace has unresolved evidence: "+holds.map(h=>h.kind+" "+h.id+" "+h.detail).slice(0,5).join("; "));
 }
 function identity(actor,approvalRef){
  if(!validActor(actor)||!validApproval(approvalRef))throw Error("Explicit administrator actor and external approval reference required");
 }
 async function preview(actor,approvalRef){
  identity(actor,approvalRef);
  const history=inspectWorkspaceEnrollmentJournal(fs,path,root);
  if(history.state!=="none")throw Error("Existing enrollment journal: "+history.detail);
  if(await coord.store.read()!==null)throw Error("Workspace lease occupied");
  await otherHolds();
  const s=snapshot();
  if(s.before!==null){const m=JSON.parse(s.before);if(m?.schema!==1||m.mode!=="managed")throw Error("Only absent or existing schema-1 markers can be provisioned; preserve current marker");}
  return {schema:1,actor,approvalRef,...s};
 }
 function assertPlan(plan,actor,approvalRef){
  identity(actor,approvalRef);
  if(!plan||plan.schema!==1||plan.actor!==actor||plan.approvalRef!==approvalRef)throw Error("Approved plan identity differs");
  const {schema:_,actor:__,approvalRef:___,...expected}=plan;
  if(!same(expected,snapshot()))throw Error("Approved enrollment preview is stale");
 }
 function assertAfter(plan){
  const {schema:_,actor:__,approvalRef:___,...expected}=plan;
  if(!same({...expected,before:plan.after},snapshot()))throw Error("Enrollment state differs from approved target");
 }
 function lease(actor,operation){return {schema:1,id:randomUUID(),actor,operation,at:new Date().toISOString()};}
 function prepareDurability(){
  writer.flush(root);
  if(stat(folder))writer.flush(folder);
 }
 function terminal(raw,plan,actor,approvalRef,state){
  return {schema:1,state,actor,approvalRef,at:new Date().toISOString(),intentHash:workspaceEnrollmentHash(raw),markerHash:workspaceEnrollmentHash(plan.after),policyHash:workspaceEnrollmentHash(plan.policy),authorizesRelease:false};
 }
 async function apply(plan,actor,approvalRef){
  assertPlan(plan,actor,approvalRef);prepareDurability();
  return withWorkspaceLease(coord.store,lease(actor,"enroll-workspace"),async owned=>{
   await owned();assertPlan(plan,actor,approvalRef);
   await otherHolds();
   if(inspectWorkspaceEnrollmentJournal(fs,path,root).state!=="none")throw Error("Existing enrollment evidence; inspect before proceeding");
   writer.flush(folder);await owned();assertPlan(plan,actor,approvalRef);
   fs.mkdirSync(journal,{mode:0o700});writer.flush(folder);port?.registerCreatedDirectory(journal);writer.flush(journal);
   const intent={schema:1,at:new Date().toISOString(),plan,planHash:workspaceEnrollmentHash(JSON.stringify(plan))};
   const raw=JSON.stringify(intent)+"\n";await exclusive(path.join(journal,"intent.json"),raw);
   await owned();assertPlan(plan,actor,approvalRef);
   if(plan.before===null)await exclusive(marker,plan.after);
   else{
    // Preserve original marker bytes in the intent; never unlink it first.
    const next=path.join(journal,"marker-next.json");await exclusive(next,plan.after);
    await owned();assertPlan(plan,actor,approvalRef);
    writer.verifyTarget(rel(marker),plan.before);writer.verifyTarget(rel(next),plan.after);
    fs.renameSync(next,marker);writer.flush(journal);writer.flush(folder);
    writer.verifyTarget(rel(next),null);writer.verifyTarget(rel(marker),plan.after);
   }
   await owned();assertAfter(plan);writer.verifyTarget(rel(marker),plan.after);writer.verifyTarget(rel(path.join(journal,"intent.json")),raw);
   const receipt=terminal(raw,plan,actor,approvalRef,"applied");await exclusive(path.join(journal,"receipt.json"),JSON.stringify(receipt)+"\n");
   if(!coord.managed())throw Error("Enrollment final readback failed");
   return receipt;
  });
 }
 async function review(){
  const h=inspectWorkspaceEnrollmentJournal(fs,path,root);
  if(h.state!=="held"||!h.intent)throw Error(h.detail);
  const raw=read(path.join(journal,"intent.json"),128*1024);
  if(raw===null||!same(JSON.parse(raw),h.intent)||stat(path.join(journal,"receipt.json"))||stat(path.join(journal,"marker-next.json")))throw Error("Incomplete or contradictory evidence requires manual administrative investigation");
  const plan=h.intent.plan;
  // Only recognize an already-applied marker; never replay a missing write.
  assertAfter(plan);await otherHolds(true);
  if(read(path.join(journal,"intent.json"),128*1024)!==raw)throw Error("Enrollment intent changed");
  return {schema:1,kind:"review-enrollment-applied",root,intentHash:workspaceEnrollmentHash(raw),markerHash:workspaceEnrollmentHash(plan.after),policyHash:workspaceEnrollmentHash(plan.policy),authorizesRelease:false};
 }
 async function reconcile(approved,actor,approvalRef){
  identity(actor,approvalRef);prepareDurability();
  return withWorkspaceLease(coord.store,lease(actor,"review-enrollment"),async owned=>{
   await owned();const first=await review();if(!same(first,approved))throw Error("Enrollment review is stale");
   await owned();if(!same(await review(),first))throw Error("Enrollment evidence changed");
   const raw=read(path.join(journal,"intent.json"),128*1024);
   if(raw===null||workspaceEnrollmentHash(raw)!==first.intentHash)throw Error("Enrollment intent changed");
   const plan=JSON.parse(raw).plan;
   writer.verifyTarget(rel(marker),plan.after);writer.verifyTarget(rel(path.join(journal,"intent.json")),raw);
   const receipt=terminal(raw,plan,actor,approvalRef,"reviewed-applied");
   await exclusive(path.join(journal,"receipt.json"),JSON.stringify(receipt)+"\n");
   if(!coord.managed())throw Error("Reviewed enrollment readback failed");
   return receipt;
  });
 }
 return {preview,apply,review,reconcile,inspect:()=>inspectWorkspaceEnrollmentJournal(fs,path,root)};
}
async function main(){
 const [cmd,vault,a,b,c]=process.argv.slice(2);
 if(!vault||!["preview","apply","inspect","review","reconcile"].includes(cmd))throw Error("Usage: workspace-enrollment.mjs preview <vault> <actor> <approval-ref> | apply <vault> <approved-plan.json> <actor> <approval-ref> | inspect <vault> | review <vault> | reconcile <vault> <approved-review.json> <actor> <approval-ref>");
 const host=workspaceEnrollmentHost(vault);
 let result;
 if(cmd==="preview")result=await host.preview(a,b);
 else if(cmd==="inspect")result=host.inspect();
 else if(cmd==="review")result=await host.review();
 else{
  if(!a)throw Error("External approved plan file required");
  const raw=read(path.resolve(a),128*1024);if(raw===null)throw Error("Approved plan not found");
  result=await host[cmd](JSON.parse(raw),b,c);
 }
 console.log(JSON.stringify(result,null,2));
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(e=>{console.error("Enrollment stopped: "+e.message);process.exitCode=1;});
