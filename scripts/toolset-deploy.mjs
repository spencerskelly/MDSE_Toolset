#!/usr/bin/env node
/* Offline administrative deployment, reusing the existing vault update planner
 * and deployment journal. Requires a trusted built checkout or verified operational package and closed Obsidian.
 * Never changes engineering notes, local databases, per-user settings or Git refs. */
import * as fs from "node:fs";
import * as path from "node:path";
import {execFileSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {randomBytes} from "node:crypto";
import {MANIFEST,verifyOperationalPackage} from "./package-integrity.mjs";
import {requireCurrentVaultCheckpoint,verifyPreservedVaultData} from "./vault-checkpoint.mjs";
import {classifyBasePath,toolsetStatus,assertCompatibleVaultUpdate,applyVaultDeployment} from "../tools/importer/src/vault_update.ts";
import {deploymentReleaseFingerprint,deploymentTextHash} from "../tools/core/src/deployment_journal.ts";
import {workspaceCoordination,resolveDesktopDirectoryPort,desktopEvidenceWriter,workspaceVaultUid} from "../tools/core/src/workspace_coordination.ts";
import {assertWorkspaceJournalReady} from "../tools/core/src/workspace_journal_holds.ts";
import {sameGitDirectory} from "../tools/core/src/git_read_adapter.ts";
const repo=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const json=x=>JSON.stringify(x);
const hash=x=>deploymentTextHash(x);
const stat=p=>{try{return fs.lstatSync(p);}catch(e){if(e.code==="ENOENT")return null;throw e;}};
async function trustedPayload(){
 let release,all;
 if(stat(path.join(repo,MANIFEST))||stat(path.join(repo,"base-vault"))){
  const manifest=verifyOperationalPackage(repo);
  release=manifest.release;
  all=Object.fromEntries(manifest.files.filter(f=>f.path.startsWith("base-vault/")).map(f=>{
   const bytes=fs.readFileSync(path.join(repo,...f.path.split("/")));
   return [f.path.slice("base-vault/".length),new TextDecoder("utf-8",{fatal:true,ignoreBOM:true}).decode(bytes)];
  }));
 }else{
  // Checkout mode retains exact source-build verification.
  for(const tool of ["workbench","testbench"])execFileSync(process.execPath,[path.join(repo,"tools",tool,"build.mjs"),"--check"],{cwd:repo,stdio:["ignore","pipe","inherit"],timeout:120000,maxBuffer:8*1024*1024});
  const {buildBaseVault,allPayloads}=await import("../tools/base-vault/src/base_vault.ts");
  release=JSON.parse(fs.readFileSync(path.join(repo,"package.json"),"utf8")).version;
  const classes=JSON.parse(fs.readFileSync(path.join(repo,"tools/core/src/classes.json"),"utf8"));
  all=buildBaseVault({root:repo,release,classes,plugins:allPayloads(repo)});
 }
 // No seed notes or plugin data.json writes. Lock + controlled schemas/templates
 // and plugin builds are updated together; activation is a separate opt-in.
 const update=Object.fromEntries(Object.entries(all).filter(([p])=>["controlled","plugin","vault-yaml"].includes(classifyBasePath(p))));
 return {release,update,activate:{...update,".obsidian/community-plugins.json":all[".obsidian/community-plugins.json"]}};
}
function validActor(v){return typeof v==="string"&&/^[A-Za-z0-9_-]{3,80}$/.test(v);}
function validApproval(v){return typeof v==="string"&&/^[A-Za-z0-9][A-Za-z0-9_.:/-]{2,159}$/.test(v);}
function localDate(){
 const d=new Date(),pad=x=>String(x).padStart(2,"0");
 return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate())+"T"+pad(d.getHours())+":"+pad(d.getMinutes())+":"+pad(d.getSeconds());
}
function localDeployment(vault,payload,{desktopHost,assertClosed,checkpoint}={}){
 const root=fs.realpathSync.native(vault);
 if(desktopHost&&vault!==root)throw Error("Canonical enrolled vault root required");
 const port=resolveDesktopDirectoryPort(fs,path,root,"vault",process.platform,desktopHost);
 const coord=workspaceCoordination(fs,path,root,port),writer=desktopEvidenceWriter(fs,path,root,port);
 const requireClosed=()=>{
  if(typeof assertClosed!=="function"||assertClosed()!==undefined)throw Error("Explicit closed-Obsidian and external-writer exclusion required");
 };
 const rootStat=fs.lstatSync(root,{bigint:true});
 if(!rootStat.isDirectory()||rootStat.isSymbolicLink()||rootStat.ino===0n)throw Error("Unsafe vault root");
 const identity=rootStat.dev.toString()+":"+rootStat.ino.toString();
 const env={...process.env,GIT_TERMINAL_PROMPT:"0"};for(const k of Object.keys(env))if(k.startsWith("GIT_")&&k!=="GIT_TERMINAL_PROMPT")delete env[k];
 const git=(...args)=>execFileSync("git",["--no-optional-locks",...(args[0]==="check-ignore"?[]:["--literal-pathspecs"]),"-c","core.fsmonitor=false","-C",root,...args],{env,encoding:"utf8",timeout:15000,maxBuffer:8*1024*1024,stdio:["ignore","pipe","pipe"]});
 const gitBacked=!!stat(path.join(root,".git"));
 const safe=(rel,create=false)=>{
  if(typeof rel!=="string"||!rel||rel.startsWith("/")||rel.includes("\\")||rel.split("/").some(p=>!p||p==="."||p===".."||/[<>:"|?*\x00-\x1f]/.test(p)||/[. ]$/.test(p)))throw Error("Unsafe deployment path");
  const parts=rel.split("/");let at=root;
  const now=fs.lstatSync(root,{bigint:true});if(now.dev!==rootStat.dev||now.ino!==rootStat.ino||fs.realpathSync(root)!==root)throw Error("Vault root changed");
  for(const [i,part] of parts.entries()){
   if(fs.readdirSync(at).some(n=>n!==part&&n.normalize("NFKC").toLowerCase()===part.normalize("NFKC").toLowerCase()))throw Error("Path alias: "+rel);
   const next=path.join(at,part);let s=stat(next);
   if(i<parts.length-1){
    if(!s){if(!create)return null;writer.flush(at);fs.mkdirSync(next,{mode:0o700});writer.flush(at);port?.registerCreatedDirectory(next);writer.flush(next);s=stat(next);}
    if(!s||!s.isDirectory()||s.isSymbolicLink())throw Error("Unsafe parent: "+rel);
   }else if(s&&(!s.isFile()||s.isSymbolicLink()||s.nlink!==1))throw Error("Unsafe file: "+rel);
   at=next;
  }return at;
 };
 const read=async rel=>{
  const p=safe(rel),before=p?stat(p):null;if(!before)return null;
  if(before.size>64*1024*1024)throw Error("File exceeds inspection limit");
  const fd=fs.openSync(p,fs.constants.O_RDONLY|(fs.constants.O_NOFOLLOW??0));
  try{const opened=fs.fstatSync(fd),bytes=fs.readFileSync(fd),after=fs.fstatSync(fd),live=stat(p);
   if(opened.dev!==before.dev||opened.ino!==before.ino||opened.nlink!==1||bytes.length!==before.size||after.size!==before.size||after.mtimeMs!==before.mtimeMs||after.ctimeMs!==before.ctimeMs||!live||live.ino!==after.ino||live.dev!==after.dev||live.ctimeMs!==after.ctimeMs)throw Error("File changed during read");
   return new TextDecoder("utf-8",{fatal:true,ignoreBOM:true}).decode(bytes);
  }finally{fs.closeSync(fd);}
 };
 const assertPrivate=rel=>{
  if(!gitBacked)return;
  if(git("ls-files","--",rel).length)throw Error("Private deployment evidence tracked: "+rel);
  try{if(git("check-ignore","--no-index","--",rel).trimEnd()!==rel)throw Error();}catch{throw Error("Private deployment evidence must be ignored: "+rel);}
 };
 const preflight=async()=>{
  if(gitBacked){
   if(!sameGitDirectory(fs,git("rev-parse","--show-toplevel").trimEnd(),root))throw Error("Vault must be the Git working-tree root");
   if(!coord.managed())throw Error("Managed workspace enrollment required");
   if(git("ls-files","--unmerged").length)throw Error("Unmerged Git entries");
   for(const n of ["MERGE_HEAD","CHERRY_PICK_HEAD","REVERT_HEAD","rebase-merge","rebase-apply","sequencer","BISECT_START","index.lock"])
    if(stat(git("rev-parse","--path-format=absolute","--git-path",n).trimEnd()))throw Error("Git operation active: "+n);
   assertPrivate(".mdse/workspace-lease.json");assertPrivate(".mdse/deployment-journal/probe.intent.json");
  }else coord.managed(); // reject inconsistent enrollment, allow legacy offline vault
  await assertWorkspaceJournalReady(fs,path,root,()=>({execFileSync}));
 };
 const dataFor=async(mode,runDate)=>{
  const yaml=await read(".vault.yaml"),uid=workspaceVaultUid(yaml);
  if(!uid)throw Error("Initialized vault UID required");
  const installed=/^mdse_release:\s*(\d+\.\d+\.\d+(?:[-+][A-Za-z0-9.-]+)?)\s*$/m.exec(yaml)?.[1];
  if(!installed)throw Error("Installed toolset version missing or invalid");
  if(mode==="activate"){
   const check=await assertCompatibleVaultUpdate({base:payload.update,read,runDate});
   if(check.status!=="NO_CHANGES")throw Error("Install and verify the complete toolset before preparing activation");
  }
  const base=mode==="activate"?payload.activate:payload.update;
  // Corrupt existing manifests must be reviewed rather than overwritten.
  for(const p of Object.keys(base).filter(p=>p.endsWith("/manifest.json"))){
   const old=await read(p);if(old===null)continue;
   const m=JSON.parse(old),want=JSON.parse(base[p]);
   if(m.id!==want.id||typeof m.version!=="string"||!/^\d+\.\d+\.\d+(?:[-+][A-Za-z0-9.-]+)?$/.test(m.version))throw Error("Existing manifest requires review: "+p);
  }
  const status=await toolsetStatus({base,read,runDate});
  const plan=await assertCompatibleVaultUpdate({base,read,runDate});
  const files=Object.keys(base).sort().map(p=>({path:p,bundledHash:hash(base[p])}));
  const inventory=[];
  for(const f of files)inventory.push({...f,beforeHash:hash(await read(f.path))});
  // Explicitly require private backup locations before any operation.
  for(const f of plan.files)if(f.path.startsWith("99_System/11_Import/"))assertPrivate(f.path);
  return {uid,base,status,plan,inventory,fingerprint:deploymentReleaseFingerprint(files)};
 };
 async function preview(mode,actor,approvalRef,runDate=localDate()){
  if(!["update","activate"].includes(mode)||!validActor(actor)||!validApproval(approvalRef)||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(runDate))throw Error("Explicit mode, actor, approval reference and date required");
  await preflight();if(await coord.store.read()!==null)throw Error("Workspace lease occupied");
  const d=await dataFor(mode,runDate);
  return {schema:1,kind:"offline-toolset-deployment",mode,root,identity,uid:d.uid,release:payload.release,actor,approvalRef,runDate,fingerprint:d.fingerprint,inventory:d.inventory,rows:d.status.rows,changes:d.plan.files.map(f=>({path:f.path,beforeHash:hash(d.plan.expected[f.path]),afterHash:hash(f.content)})),status:d.plan.status,authorizesRelease:false};
 }
 async function apply(approved,actor,approvalRef){
  if(!approved||approved.actor!==actor||approved.approvalRef!==approvalRef||!validActor(actor)||!validApproval(approvalRef))throw Error("Approved plan actor/reference mismatch");
  if(json(await preview(approved.mode,actor,approvalRef,approved.runDate))!==json(approved))throw Error("Approved preview is stale");
  if(approved.status==="NO_CHANGES")return {state:"already-current",activatesRunningPlugins:false};
  requireClosed();const backup=requireCurrentVaultCheckpoint(root,checkpoint);writer.flush(root);
  return coord.run(actor,"offline-toolset-update",async()=>{
   requireClosed();await preflight();
   const d=await dataFor(approved.mode,approved.runDate);
   const current={...approved,uid:d.uid,inventory:d.inventory,fingerprint:d.fingerprint,rows:d.status.rows,changes:d.plan.files.map(f=>({path:f.path,beforeHash:hash(d.plan.expected[f.path]),afterHash:hash(f.content)})),status:d.plan.status};
   if(json(current)!==json(approved))throw Error("Deployment baseline changed after preview");
   const id="TX-"+Date.now()+"-"+randomBytes(8).toString("hex");
   const write=async(rel,before,after)=>{
    requireClosed();if(await read(rel)!==before)throw Error("Target changed: "+rel);
    writer.verifyTarget(rel,before);
    const p=safe(rel,true);writer.flush(path.dirname(p));
    if(before===null){
     await writer.createExclusive(p,after);
    }else{
     // Compare once more before replacement. Offline operator exclusion is
     // mandatory: this is not an OS-wide compare-and-swap.
     const fd=fs.openSync(p,fs.constants.O_RDWR|(fs.constants.O_NOFOLLOW??0));
     try{const s=fs.fstatSync(fd),live=fs.lstatSync(p);if(s.dev!==live.dev||s.ino!==live.ino||s.nlink!==1||new TextDecoder("utf-8",{fatal:true,ignoreBOM:true}).decode(fs.readFileSync(fd))!==before)throw Error("Target changed before write");
      const bytes=Buffer.from(after,"utf8");let offset=0;while(offset<bytes.length){const n=fs.writeSync(fd,bytes,offset,bytes.length-offset,offset);if(n<=0)throw Error("Short deployment write");offset+=n;}
      fs.ftruncateSync(fd,bytes.length);fs.fsyncSync(fd);
     }finally{fs.closeSync(fd);}
    }
    writer.verifyTarget(rel,after);if(await read(rel)!==after)throw Error("Deployment readback failed");
   };
   const approvedPaths=new Set(d.plan.files.map(f=>f.path));
   const record=async(rel,content)=>{assertPrivate(rel);if(rel.endsWith(".receipt.json")){requireClosed();verifyPreservedVaultData(root,backup,approvedPaths);}await write(rel,null,content);};
   const receipt=await applyVaultDeployment({read,compareWrite:write,record},d.base,approved.runDate,d.plan,{id,actor,context:"Offline "+approved.mode+" "+payload.release+" approval "+approvalRef,capability:"Durable file and directory readback; cooperative lease; external writer exclusion required",at:new Date().toISOString()});
   return {receipt,mode:approved.mode,release:payload.release,activatesRunningPlugins:false,requiresRestart:true,authorizesRelease:false};
  });
 }
 return {preview,apply};
}
// Explicit IT entrypoint. Payload still comes from the verified operational
// package or exact generated checkout; the host cannot substitute a payload.
// assertClosed is an operator/IT exclusion witness, not an OS-wide lock.
export async function toolsetDeploymentHost(vault,options={}){
 return localDeployment(vault,await trustedPayload(),options);
}
async function main(){
 const [cmd,vault,a,b,c,flag,backupFlag,backupPath,...extra]=process.argv.slice(2);
 if(!vault||!["preview","apply"].includes(cmd))throw Error("Usage: toolset-deploy.mjs preview <vault> <update|activate> <actor> <approval-ref> | apply <vault> <approved-plan.json> <actor> <approval-ref> --closed --backup <verified-checkpoint>");
 const host=await toolsetDeploymentHost(vault,{assertClosed:flag==="--closed"?()=>{}:undefined,checkpoint:backupPath});
 let result;
 if(cmd==="preview")result=await host.preview(a,b,c);
 else{
  if(flag!=="--closed"||backupFlag!=="--backup"||!backupPath||extra.length)throw Error("Close all writers; explicit --closed --backup <verified-checkpoint> required");
  const p=path.resolve(a),root=fs.realpathSync(vault),rel=path.relative(root,p);
  if(!rel||(!rel.startsWith(".."+path.sep)&&rel!==".."&&!path.isAbsolute(rel)))throw Error("Approved plan must be outside the vault");
  const st=fs.lstatSync(p);if(!st.isFile()||st.isSymbolicLink()||st.size>16*1024*1024)throw Error("Unsafe approved plan file");
  result=await host.apply(JSON.parse(fs.readFileSync(p,"utf8")),b,c);
 }
 console.log(JSON.stringify(result,null,2));
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(e=>{console.error("Toolset deployment stopped: "+e.message);process.exitCode=1;});
