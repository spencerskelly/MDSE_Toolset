/* Shared desktop/Node lease store. Inject Node fs/path so browser bundles never
 * resolve Node modules. A managed workspace marker is explicit opt-in.
 * This is cooperative, not a guarantee against arbitrary filesystem writers. */
import {Sha256} from "../../importer/src/sha256.ts";
import {withWorkspaceLease} from "./workspace_lease.ts";
import type {WorkspaceLeaseRecord,WorkspaceLeaseStore} from "./workspace_lease.ts";
export const WORKSPACE_COORDINATION_MARKER=".mdse/workspace-coordination.json";
export const WORKSPACE_ENROLLMENT_POLICY=".mdse-workspace.json";
export const WORKSPACE_ENROLLMENT_JOURNAL=".mdse/enrollment-journal";
export const WORKSPACE_LEASE_PATH=".mdse/workspace-lease.json";
type WorkspaceFs=typeof import("node:fs");
type WorkspacePath=typeof import("node:path");
/** Explicit host-owned durability capability, not mutation or recovery authority.
 * Only a trusted desktop host may construct a bound provider. No browser loader.
 * Applications accept an explicitly supplied host; installation trust is separate. */
export interface DirectoryDurabilityPort {
 readonly canonicalRoot:string;
 registerCreatedDirectory(directory:string):void;
 flushDirectory(directory:string):void;
}
/** A host supplies already-bound, independently approved ports. This is
 * dependency injection, not a loader, installer, or authority to write. */
export type DesktopDirectoryScope="vault"|"redline-output";
export interface DesktopDirectoryHost {
 portFor(root:string,scope:DesktopDirectoryScope):DirectoryDurabilityPort;
}
export function createDesktopDirectoryHost(fs:WorkspaceFs,path:WorkspacePath,bindings:readonly {scope:DesktopDirectoryScope;port:DirectoryDurabilityPort}[]):DesktopDirectoryHost{
 const approved=new Map<DesktopDirectoryScope,DirectoryDurabilityPort>();
 for(const b of bindings){
  const p=b.port,root=p?.canonicalRoot;
  if(!["vault","redline-output"].includes(b.scope)||approved.has(b.scope)||typeof root!=="string"||
     !path.isAbsolute(root)||path.normalize(root)!==root||fs.realpathSync.native(root)!==root||
     typeof p.flushDirectory!=="function"||typeof p.registerCreatedDirectory!=="function")throw Error("Invalid or duplicate desktop directory binding");
  const overlap=(a:string,b:string)=>{const rel=path.relative(a,b);return rel===""||(!path.isAbsolute(rel)&&rel!==".."&&!rel.startsWith(".."+path.sep));};
  for(const prior of approved.values())if(overlap(prior.canonicalRoot,root)||overlap(root,prior.canonicalRoot))throw Error("Desktop directory scopes must not overlap");
  const flush=p.flushDirectory.bind(p),register=p.registerCreatedDirectory.bind(p);
  approved.set(b.scope,Object.freeze({canonicalRoot:root,flushDirectory:flush,registerCreatedDirectory:register}));
 }
 return Object.freeze({portFor(root:string,scope:DesktopDirectoryScope){
  const p=approved.get(scope);
  if(!p||root!==p.canonicalRoot||fs.realpathSync.native(root)!==root)throw Error("Desktop directory binding missing or root mismatch");
  return p;
 }});
}
/** Resolve only a host-owned capability. Missing Windows capability is a
 * held port, not a Node fallback. Keeping construction read-only permits
 * inspection while all mutations through the port fail before writing. */
export function resolveDesktopDirectoryPort(fs:WorkspaceFs,path:WorkspacePath,root:string,scope:DesktopDirectoryScope,platform:string|undefined,host?:DesktopDirectoryHost):DirectoryDurabilityPort|undefined{
 if(host){
  const p=host.portFor(root,scope);
  if(!p||p.canonicalRoot!==root||fs.realpathSync.native(root)!==root||typeof p.flushDirectory!=="function"||typeof p.registerCreatedDirectory!=="function")throw Error("Desktop directory binding missing or root mismatch");
  return p;
 }
 if(platform!=="win32")return undefined;
 const canonicalRoot=fs.realpathSync(root);
 const refuse=()=>{throw Object.assign(Error("Trusted Windows directory host unavailable"),{code:"MDSE_WINDOWS_HOST_UNBOUND"});};
 return Object.freeze({canonicalRoot,flushDirectory:refuse,registerCreatedDirectory:refuse});
}
/** Check the actual existing directory before any journal/target creation.
 * Directory flush failure is a capability failure, never a successful sync.
 * A successful probe is not proof against arbitrary hardware/power loss. */
export function assertDirectoryDurability(fs:WorkspaceFs,dir:string,provider?:DirectoryDurabilityPort):void {
 try{
  if(provider){provider.flushDirectory(dir);return;}
  const fd=fs.openSync(dir,"r");try{fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
 }catch(e){
  const code=(e as NodeJS.ErrnoException)?.code??"unknown";
  throw Error("Managed write blocked: directory durability unavailable ("+code+"). Read-only review remains available; no fallback write.");
 }
}
/** Root-bound directory and exclusive file creation for desktop evidence hosts.
 * Callers still own authorization, operation scope, lease, and recovery records.
 * Never install a provider from this helper. Trusted/cooperative filesystem only;
 * path and readback checks are not a cross-process atomicity guarantee. */
export function desktopEvidenceWriter(fs:WorkspaceFs,path:WorkspacePath,workspaceRoot:string,provider?:DirectoryDurabilityPort){
 const root=fs.realpathSync(workspaceRoot);
 if(provider&&fs.realpathSync.native(provider.canonicalRoot)!==fs.realpathSync.native(root))throw Error("Desktop evidence provider root mismatch");
 type DirIdentity={dev:bigint;ino:bigint};
 const sameDir=(a:DirIdentity,b:DirIdentity)=>a.dev===b.dev&&a.ino===b.ino;
 const seen=new Map<string,DirIdentity>();
 function safeName(name:string){
  if(!name||name==="."||name===".."||/[\\/<>:"|?*\x00-\x1f]/.test(name)||/[. ]$/.test(name))throw Error("Unsafe desktop evidence path component");
 }
 function exactName(parent:string,name:string){
  safeName(name);
  if(fs.readdirSync(parent).some(n=>n!==name&&n.normalize("NFKC").toLowerCase()===name.normalize("NFKC").toLowerCase()))throw Error("Desktop evidence path alias");
 }
 function checkOne(at:string){
  const st=fs.lstatSync(at,{bigint:true});
  if(!st.isDirectory()||st.isSymbolicLink()||st.ino===0n)throw Error("Unsafe desktop evidence directory");
  const prior=seen.get(at);
  if(prior&&!sameDir(prior,st))throw Error("Desktop evidence directory identity changed");
  seen.set(at,{dev:st.dev,ino:st.ino});
 }
 function checkDir(dir:string){
  if(!path.isAbsolute(dir)||path.normalize(dir)!==dir)throw Error("Desktop evidence requires canonical absolute paths");
  const rel=path.relative(root,dir);
  if(path.isAbsolute(rel)||rel===".."||rel.startsWith(".."+path.sep))throw Error("Desktop evidence path outside root");
  if(provider&&fs.realpathSync.native(provider.canonicalRoot)!==fs.realpathSync.native(root))throw Error("Desktop evidence provider root mismatch");
  checkOne(root);
  let at=root;
  if(rel)for(const name of rel.split(path.sep)){
   exactName(at,name);at=path.join(at,name);checkOne(at);
  }
  // On case-insensitive hosts, path.relative can ignore a case change; require
  // the actual canonical spelling used by this writer, not an alternative alias.
  if(at!==dir)throw Error("Desktop evidence directory alias");
 }
 function flush(dir:string){
  checkDir(dir);assertDirectoryDurability(fs,dir,provider);checkDir(dir);
 }
 function ensureChild(parent:string,name:string){
  checkDir(parent);exactName(parent,name);
  const child=path.join(parent,name);
  let exists=true;
  try{fs.lstatSync(child);}catch(e){if((e as NodeJS.ErrnoException).code!=="ENOENT")throw e;exists=false;}
  if(!exists){
   flush(parent);
   fs.mkdirSync(child,{mode:0o700}); // competing creation is held, never adopted
   checkOne(child);
   flush(parent);
   provider?.registerCreatedDirectory(child);
  }
  flush(child);
  return child;
 }
 async function createExclusive(file:string,content:Uint8Array|string){
  const bytes=typeof content==="string"?new TextEncoder().encode(content):new Uint8Array(content);
  const parent=path.dirname(file),name=path.basename(file);
  checkDir(parent);exactName(parent,name);
  if(path.join(parent,name)!==file)throw Error("Noncanonical desktop evidence destination");
  flush(parent);
  const fd=await fs.promises.open(file,"wx+",0o600);
  const safeFile=(s:import("node:fs").BigIntStats)=>s.isFile()&&!s.isSymbolicLink()&&s.ino!==0n&&s.nlink===1n&&s.size===BigInt(bytes.length);
  const sameFile=(a:import("node:fs").BigIntStats,b:import("node:fs").BigIntStats)=>safeFile(a)&&safeFile(b)&&sameDir(a,b)&&a.size===b.size&&a.mtimeNs===b.mtimeNs&&a.ctimeNs===b.ctimeNs;
  let identity:import("node:fs").BigIntStats;
  try{
   await fd.writeFile(bytes);await fd.sync();
   identity=await fd.stat({bigint:true});
   if(!safeFile(identity)||!sameFile(identity,await fs.promises.lstat(file,{bigint:true})))throw Error("Desktop evidence file identity changed");
   const chunk=new Uint8Array(Math.min(bytes.length,64*1024));
   for(let offset=0;offset<bytes.length;){
    const {bytesRead}=await fd.read(chunk,0,Math.min(chunk.length,bytes.length-offset),offset);
    if(!bytesRead||!chunk.subarray(0,bytesRead).every((v,i)=>v===bytes[offset+i]))throw Error("Desktop evidence byte readback failed");
    offset+=bytesRead;
   }
   if(!sameFile(identity,await fd.stat({bigint:true})))throw Error("Desktop evidence changed during readback");
  }finally{await fd.close();}
  // Refusal here preserves the created bytes. The parent operation must record
  // an uncertain outcome; never delete or synthesize success after a failed flush.
  flush(parent);exactName(parent,name);
  if(!sameFile(identity!,await fs.promises.lstat(file,{bigint:true})))throw Error("Desktop evidence changed after directory flush");
 }
 // Existing target persistence is separate from evidence persistence. The
 // caller owns mutation, retained intent and workspace lease. This does not
 // load or authorize a provider, and does not assert power-loss qualification.
 function verifyTarget(relative:string,expected:string|Uint8Array|null){
  if(typeof relative!=="string"||!relative||relative.includes("\\")||relative.startsWith("/"))throw Error("Unsafe desktop target path");
  const parts=relative.split("/");
  for(const name of parts){
   safeName(name);
   if(/^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)/i.test(name))throw Error("Unsafe desktop target device name");
  }
  const stat=(at:string)=>{try{return fs.lstatSync(at,{bigint:true});}catch(e){if((e as NodeJS.ErrnoException).code==="ENOENT")return null;throw e;}};
  let parent=root;
  const dirs=[root];
  for(const name of parts.slice(0,-1)){
   checkDir(parent);exactName(parent,name);
   const child=path.join(parent,name),st=stat(child);
   if(!st){
    if(expected!==null||seen.has(child))throw Error("Desktop target parent missing or changed");
    flush(parent);exactName(parent,name);
    if(stat(child))throw Error("Desktop target parent appeared during verification");
    return;
   }
   checkDir(child);dirs.push(child);parent=child;
  }
  const name=parts[parts.length-1]!,file=path.join(parent,name);
  checkDir(parent);exactName(parent,name);
  if(expected===null){
   if(stat(file))throw Error("Desktop target expected absent");
   for(const dir of [...dirs].reverse())flush(dir);
   exactName(parent,name);
   if(stat(file))throw Error("Desktop target appeared during verification");
   return;
  }
  const bytes=typeof expected==="string"?new TextEncoder().encode(expected):new Uint8Array(expected);
  const safe=(s:import("node:fs").BigIntStats|null):s is import("node:fs").BigIntStats=>!!s&&s.isFile()&&!s.isSymbolicLink()&&s.ino!==0n&&s.nlink===1n&&s.size===BigInt(bytes.length);
  const same=(a:import("node:fs").BigIntStats,b:import("node:fs").BigIntStats|null)=>safe(a)&&safe(b)&&sameDir(a,b)&&a.size===b.size&&a.mtimeNs===b.mtimeNs&&a.ctimeNs===b.ctimeNs;
  const before=stat(file);
  if(!safe(before))throw Error("Desktop target missing, unsafe or incorrect size");
  const fd=fs.openSync(file,"r+");
  try{
   const opened=fs.fstatSync(fd,{bigint:true});
   if(!same(opened,before))throw Error("Desktop target identity changed before flush");
   const actual=fs.readFileSync(fd);
   if(actual.length!==bytes.length||!actual.every((v,i)=>v===bytes[i]))throw Error("Desktop target byte mismatch");
   fs.fsyncSync(fd);
   const synced=fs.fstatSync(fd,{bigint:true});
   if(!same(opened,synced)||!same(synced,stat(file)))throw Error("Desktop target changed during flush");
   for(const dir of [...dirs].reverse())flush(dir);
   exactName(parent,name);
   if(!same(synced,fs.fstatSync(fd,{bigint:true}))||!same(synced,stat(file)))throw Error("Desktop target changed after directory flush");
  }finally{fs.closeSync(fd);}
 }
 checkOne(root);
 // A local continuity witness only: not a storage-server identity or trust
 // attestation. Hold when a retry cannot establish the same local root.
 function rootBinding(){
  checkDir(root);
  const st=seen.get(root)!;
  return new Sha256().update(new TextEncoder().encode(JSON.stringify([root,String(st.dev),String(st.ino)]))).hex();
 }
 return {root,flush,ensureChild,createExclusive,verifyTarget,checkDir,rootBinding};
}

function coordinationStat(fs:WorkspaceFs,p:string){
 try{return fs.lstatSync(p);}catch(e){if((e as NodeJS.ErrnoException).code==="ENOENT")return null;throw e;}
}
function coordinationRead(fs:WorkspaceFs,p:string):string|null{
 const st=coordinationStat(fs,p);if(!st)return null;
 if(st.isSymbolicLink()||!st.isFile()||st.size>16384)throw Error("Unsafe workspace coordination record");
 return fs.readFileSync(p,"utf8");
}
export function workspaceVaultUid(yaml:string|null):string|null{
 const candidates=yaml===null?[]:yaml.split(/\r?\n/).filter(line=>/^\s*(?:vault_uid|["']vault_uid["'])\s*:/.test(line));
 return candidates.length===1?/^vault_uid:\s*(\d{17}[a-z-]{13})\s*$/.exec(candidates[0]!)?.[1]??null:null;
}
export function workspaceEnrollmentHash(raw:string):string{return new Sha256().update(new TextEncoder().encode(raw)).hex();}
export function inspectWorkspaceEnrollmentJournal(fs:WorkspaceFs,path:WorkspacePath,root:string){
 const held=(detail:string)=>({state:"held" as const,detail,intent:null});
 try{
  const canonical=fs.realpathSync(root);
  let dir=canonical;
  for(const name of WORKSPACE_ENROLLMENT_JOURNAL.split("/")){
   if(fs.readdirSync(dir).some(n=>n!==name&&n.normalize("NFKC").toLowerCase()===name.toLowerCase()))return held("Enrollment journal path alias");
   dir=path.join(dir,name);const s=coordinationStat(fs,dir);
   if(!s)return {state:"none" as const,detail:"No enrollment journal",intent:null};
   if(!s.isDirectory()||s.isSymbolicLink())return held("Unsafe enrollment journal folder");
  }
  const names=fs.readdirSync(dir).sort();
  if(names.some(n=>!["intent.json","receipt.json","marker-next.json"].includes(n)))return held("Unexpected enrollment journal entry");
  function read(name:string){
   const p=path.join(dir,name),s=coordinationStat(fs,p);if(!s)return null;
   if(!s.isFile()||s.isSymbolicLink()||s.nlink!==1||s.size>128*1024)throw Error("Unsafe enrollment journal record");
   return new TextDecoder("utf-8",{fatal:true}).decode(fs.readFileSync(p));
  }
  const raw=read("intent.json");if(raw===null)return held("Enrollment intent missing");
  const i=JSON.parse(raw),p=i?.plan;
  const hex=(v:unknown)=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
  const actor=(v:unknown)=>typeof v==="string"&&/^[A-Za-z0-9_-]{3,80}$/.test(v);
  const approval=(v:unknown)=>typeof v==="string"&&/^[A-Za-z0-9_.:/-]{3,160}$/.test(v);
  const date=(v:unknown)=>typeof v==="string"&&Number.isFinite(Date.parse(v));
  if(i?.schema!==1||!date(i.at)||p?.schema!==1||!actor(p.actor)||!approval(p.approvalRef)||typeof p.root!=="string"||!p.root||typeof p.rootIdentity!=="string"||!p.rootIdentity||typeof p.head!=="string"||!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(p.head)||!hex(p.vaultHash)||typeof p.policy!=="string"||typeof p.after!=="string"||!(p.before===null||typeof p.before==="string")||!hex(i.planHash)||workspaceEnrollmentHash(JSON.stringify(p))!==i.planHash)throw Error("Invalid enrollment intent");
  const policy=JSON.parse(p.policy),after=JSON.parse(p.after),before=p.before===null?null:JSON.parse(p.before);
  if(policy?.schema!==1||policy.mode!=="managed"||!(/^\d{17}[a-z-]{13}$/.test(policy.vaultUid??""))||!(/^[A-Za-z0-9_-]{12,100}$/.test(policy.enrollmentId??""))||after?.schema!==2||after.mode!=="managed"||after.vaultUid!==policy.vaultUid||after.enrollmentId!==policy.enrollmentId||(before!==null&&(before?.schema!==1||before.mode!=="managed")))throw Error("Invalid retained enrollment marker plan");
  const receipt=read("receipt.json");
  if(receipt===null)return {state:"held" as const,detail:"Enrollment intent has no terminal receipt; use administrative inspection",intent:i};
  const r=JSON.parse(receipt);
  if(names.includes("marker-next.json")||r?.schema!==1||!["applied","reviewed-applied"].includes(r.state)||!date(r.at)||!actor(r.actor)||!approval(r.approvalRef)||r.intentHash!==workspaceEnrollmentHash(raw)||r.markerHash!==workspaceEnrollmentHash(p.after)||r.policyHash!==workspaceEnrollmentHash(p.policy)||r.authorizesRelease!==false||(r.state==="applied"&&(r.actor!==p.actor||r.approvalRef!==p.approvalRef)))return held("Invalid or contradictory enrollment receipt");
  if(read("intent.json")!==raw||read("receipt.json")!==receipt||JSON.stringify(fs.readdirSync(dir).sort())!==JSON.stringify(names))return held("Enrollment evidence changed during inspection");
  return {state:"complete" as const,detail:"Enrollment terminal evidence verified; not release approval",intent:i};
 }catch(e){return held(e instanceof Error?e.message:String(e));}
}
export function workspaceCoordination(fs:WorkspaceFs,path:WorkspacePath,root:string,leaseProvider?:DirectoryDurabilityPort){
 const canonical=fs.realpathSync(root),folder=path.join(canonical,".mdse"),marker=path.join(canonical,WORKSPACE_COORDINATION_MARKER),lock=path.join(canonical,WORKSPACE_LEASE_PATH),policy=path.join(canonical,WORKSPACE_ENROLLMENT_POLICY);
 const releaseGuard=path.join(folder,"workspace-lease-release.json");
 const flushLeaseDir=(p:string)=>{if(leaseProvider){if(fs.realpathSync.native(leaseProvider.canonicalRoot)!==fs.realpathSync.native(canonical))throw Error("Lease provider root mismatch");assertDirectoryDurability(fs,p,leaseProvider);}};
 function assertNoReleaseGuard(){if(coordinationStat(fs,folder)){exactName(folder,"workspace-lease-release.json");if(coordinationStat(fs,releaseGuard))throw Error("Workspace lease release held; explicit reconciliation required");}}
 function exactName(parent:string,name:string){
  if(fs.readdirSync(parent).some(n=>n!==name&&n.normalize("NFKC").toLowerCase()===name.normalize("NFKC").toLowerCase()))throw Error("Workspace enrollment path alias: "+name);
 }
 function rootIdentity(){
  const s=coordinationStat(fs,canonical);
  if(!s||!s.isDirectory()||s.isSymbolicLink())throw Error("Workspace root changed");
  return fs.realpathSync(canonical);
 }
 function checkFolder(create=false){
  exactName(canonical,".mdse");
  let st=coordinationStat(fs,folder);
  if(!st&&create){flushLeaseDir(canonical);try{fs.mkdirSync(folder,{mode:0o700});}catch(e){if(leaseProvider||(e as NodeJS.ErrnoException).code!=="EEXIST")throw e;}flushLeaseDir(canonical);leaseProvider?.registerCreatedDirectory(folder);st=coordinationStat(fs,folder);}
  if(st&&(!st.isDirectory()||st.isSymbolicLink()))throw Error("Unsafe workspace coordination folder");
 }
 function enrollmentSnapshot(){
  checkFolder();exactName(canonical,WORKSPACE_ENROLLMENT_POLICY);exactName(canonical,".git");
  const history=inspectWorkspaceEnrollmentJournal(fs,path,canonical);
  if(history.state==="held")throw Error("Workspace enrollment held: "+history.detail);
  if(coordinationStat(fs,folder))exactName(folder,"workspace-coordination.json");
  const raw=coordinationRead(fs,marker),shared=coordinationRead(fs,policy),git=coordinationStat(fs,path.join(canonical,".git"));
  if(git&&(git.isSymbolicLink()||(!git.isDirectory()&&!git.isFile())))throw Error("Unsafe Git workspace marker");
  const rootPath=rootIdentity();
  if(history.state==="complete"&&(raw!==history.intent.plan.after||shared!==history.intent.plan.policy))throw Error("Workspace enrollment differs from retained terminal evidence");
  if(raw===null){
   if(shared!==null||git)throw Error("Workspace enrollment required: local managed marker missing. No legacy fallback.");
   return {managed:false,rootPath,marker:null,policy:null,uid:null};
  }
  const m=JSON.parse(raw);
  if(m?.mode!=="managed"||![1,2].includes(m.schema))throw Error("Unknown workspace coordination marker");
  if(shared===null){
   if(m.schema!==1)throw Error("Shared workspace enrollment policy missing. No legacy fallback.");
   return {managed:true,rootPath,marker:raw,policy:null,uid:null}; // legacy schema 1; explicit migration required
  }
  const p=JSON.parse(shared);
  const validUid=(v:unknown)=>typeof v==="string"&&/^\d{17}[a-z-]{13}$/.test(v);
  const validEnrollment=(v:unknown)=>typeof v==="string"&&/^[A-Za-z0-9_-]{12,100}$/.test(v);
  if(p?.schema!==1||p.mode!=="managed"||!validUid(p.vaultUid)||!validEnrollment(p.enrollmentId)||m.schema!==2||m.vaultUid!==p.vaultUid||m.enrollmentId!==p.enrollmentId)throw Error("Workspace enrollment policy and local marker disagree");
  exactName(canonical,".vault.yaml");
  const yaml=coordinationRead(fs,path.join(canonical,".vault.yaml"));
  const uid=workspaceVaultUid(yaml);
  if(uid!==p.vaultUid)throw Error("Workspace vault UID differs from enrollment policy");
  return {managed:true,rootPath,marker:raw,policy:shared,uid};
 }
 function managed(){return enrollmentSnapshot().managed;}
 // Local draft writes are deliberately separate from governed mutations.
 // They still honor the shared lease in Git/policy/marker-backed workspaces.
 function requiresCoordination(){
  checkFolder();exactName(canonical,WORKSPACE_ENROLLMENT_POLICY);exactName(canonical,".git");
  if(coordinationStat(fs,folder))exactName(folder,"workspace-coordination.json");
  return !!(coordinationStat(fs,marker)||coordinationStat(fs,policy)||coordinationStat(fs,path.join(canonical,".git"))||coordinationStat(fs,path.join(canonical,WORKSPACE_ENROLLMENT_JOURNAL)));
 }
 const readLease=():WorkspaceLeaseRecord|null=>{
  checkFolder();if(coordinationStat(fs,folder))exactName(folder,"workspace-lease.json");const raw=coordinationRead(fs,lock);if(raw===null)return null;
  const r=JSON.parse(raw) as WorkspaceLeaseRecord;
  if(!r||r.schema!==1||!/^[A-Za-z0-9_-]{12,100}$/.test(r.id)||!/^[A-Za-z0-9_-]{3,80}$/.test(r.actor)||typeof r.operation!=="string"||!/^[A-Za-z0-9_-]{1,100}$/.test(r.operation)||typeof r.at!=="string"||!Number.isFinite(Date.parse(r.at)))throw Error("Invalid workspace lease; inspect before proceeding");
  return r;
 };
 const read=async():Promise<WorkspaceLeaseRecord|null>=>{checkFolder();assertNoReleaseGuard();return readLease();};
 const store:WorkspaceLeaseStore={
  acquire:async(record)=>{
   checkFolder();assertNoReleaseGuard();flushLeaseDir(canonical);checkFolder(true);flushLeaseDir(folder);assertNoReleaseGuard();exactName(folder,"workspace-lease.json");
   let fd:number;
   try{fd=fs.openSync(lock,"wx",0o600);}catch(e){if((e as NodeJS.ErrnoException).code==="EEXIST")return false;throw e;}
   try{fs.writeFileSync(fd,JSON.stringify(record));fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
   flushLeaseDir(folder);assertNoReleaseGuard();
   if(leaseProvider&&JSON.stringify(readLease())!==JSON.stringify(record))throw Error("Lease readback changed; preserve evidence");
   return true;
  },
  read,
  release:async record=>{
   if(JSON.stringify(await read())!==JSON.stringify(record))throw Error("Lease changed; preserve current owner");
   if(!leaseProvider){fs.unlinkSync(lock);return;}
   flushLeaseDir(canonical);flushLeaseDir(folder);assertNoReleaseGuard();
   if(JSON.stringify(readLease())!==JSON.stringify(record))throw Error("Lease changed; preserve current owner");
   const body=JSON.stringify({schema:1,kind:"lease-release-intent-v1",record,authorizesWrite:false});
   const fd=fs.openSync(releaseGuard,"wx",0o600);try{fs.writeFileSync(fd,body);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
   flushLeaseDir(folder);
   const verifyGuard=()=>{const st=coordinationStat(fs,releaseGuard);if(!st||!st.isFile()||st.isSymbolicLink()||st.nlink!==1||coordinationRead(fs,releaseGuard)!==body)throw Error("Release evidence changed; preserve hold");};
   verifyGuard();if(JSON.stringify(readLease())!==JSON.stringify(record))throw Error("Lease changed; preserve current owner");
   fs.unlinkSync(lock);flushLeaseDir(folder);
   verifyGuard();if(coordinationStat(fs,lock))throw Error("Lease appeared during release; preserve hold");
   // The lease removal is already durably flushed. A resurrected guard is conservative.
   fs.unlinkSync(releaseGuard);flushLeaseDir(folder);
  }
 };
 async function run<T>(actor:string,operation:string,work:()=>Promise<T>):Promise<T>{
  const expected=enrollmentSnapshot();
  const assertEnrollment=()=>{if(JSON.stringify(enrollmentSnapshot())!==JSON.stringify(expected))throw Error("Workspace enrollment changed during operation; preserve evidence");};
  if(!expected.managed&&await read()===null){assertEnrollment();const result=await work();assertEnrollment();return result;}
  const record:WorkspaceLeaseRecord={schema:1,id:crypto.randomUUID(),actor,operation,at:new Date().toISOString()};
  return withWorkspaceLease(store,record,async assertOwned=>{await assertOwned();assertEnrollment();const result=await work();await assertOwned();assertEnrollment();return result;});
 }
 async function runLocalDraft<T>(actor:string,operation:"flow-db-save"|"test-db-save",work:()=>Promise<T>):Promise<T>{
  if(operation!=="flow-db-save"&&operation!=="test-db-save")throw Error("Unsupported local draft operation");
  if(!requiresCoordination()&&await read()===null)return work();
  const record:WorkspaceLeaseRecord={schema:1,id:crypto.randomUUID(),actor,operation,at:new Date().toISOString()};
  return withWorkspaceLease(store,record,async assertOwned=>{await assertOwned();const result=await work();await assertOwned();return result;});
 }
 async function diagnose(){
  try{
   const enrolled=managed(),record=await read();
   return {state:record?"occupied":enrolled?"available":"legacy",managed:enrolled,record,detail:record?"Lease present; age does not prove abandonment. No automatic removal.":enrolled?"No lease observed; not a reservation or proof of exclusive access.":"Workspace not enrolled in cooperative coordination."};
  }catch(e){return {state:"review",managed:null,record:null,detail:e instanceof Error?e.message:String(e)};}
 }
 return {managed,requiresCoordination,store,run,runLocalDraft,diagnose};
}
