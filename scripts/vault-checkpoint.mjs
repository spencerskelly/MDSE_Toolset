#!/usr/bin/env node
// Private, byte-exact checkpoint, not an exchange package or cloud backup.
// Close every writer first. No Git/sync mutation, exclusions, overwrite or in-place restore.
import fs from "node:fs";
import path from "node:path";
import {createHash} from "node:crypto";
import {fileURLToPath} from "node:url";
import {safePackagePath} from "./package-integrity.mjs";
const manifestName="checkpoint.json",maxManifest=128*1024*1024;
const hash=b=>createHash("sha256").update(b).digest("hex");
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const exists=p=>{try{fs.lstatSync(p);return true;}catch(e){if(e.code==="ENOENT")return false;throw e;}};
const within=(a,b)=>{const r=path.relative(a,b);return r===""||(!path.isAbsolute(r)&&r!==".."&&!r.startsWith(".."+path.sep));};
function rootDir(p){
 const root=fs.realpathSync.native(p),s=fs.lstatSync(root);
 if(root!==path.resolve(p)||!s.isDirectory()||s.isSymbolicLink())throw Error("Canonical checkpoint directory required; use the full actual local path, not an abbreviated DOS path, symbolic link or redirected directory");
 return root;
}
function freshDir(p,other){
 const absolute=path.resolve(p),parent=rootDir(path.dirname(absolute)),out=path.join(parent,path.basename(absolute));
 if(exists(out)||within(other,out)||within(out,other))throw Error("New separate checkpoint/restore directory required");
 fs.mkdirSync(out,{mode:0o700});return out;
}
const stamp=s=>[s.dev,s.ino,s.size,s.mtimeNs,s.ctimeNs,s.nlink].join(":");
function inspectFile(p,dest){
 const st=fs.lstatSync(p,{bigint:true});
 if(!st.isFile()||st.isSymbolicLink()||st.ino===0n||fs.realpathSync.native(p)!==p)throw Error("Unsafe checkpoint file");
 const fd=fs.openSync(p,"r");let output;
 try{
  if(stamp(fs.fstatSync(fd,{bigint:true}))!==stamp(st))throw Error("Checkpoint file changed on open");
  if(dest)output=fs.openSync(dest,"wx",0o600);
  const h=createHash("sha256"),buf=Buffer.allocUnsafe(256*1024);let size=0;
  for(;;){const n=fs.readSync(fd,buf,0,buf.length,null);if(!n)break;h.update(buf.subarray(0,n));size+=n;if(output!==undefined){let i=0;while(i<n){const wrote=fs.writeSync(output,buf,i,n-i);if(wrote<=0)throw Error("Checkpoint short write");i+=wrote;}}}
  if(output!==undefined)fs.fsyncSync(output);
  if(BigInt(size)!==st.size||stamp(fs.fstatSync(fd,{bigint:true}))!==stamp(st)||stamp(fs.lstatSync(p,{bigint:true}))!==stamp(st))throw Error("Checkpoint source changed during read");
  return {bytes:size,sha256:h.digest("hex")};
 }finally{if(output!==undefined)fs.closeSync(output);fs.closeSync(fd);}
}
export function vaultCheckpointInventory(root,copyTo){
 root=rootDir(root);const rows=[],seen=new Set();
 function walk(dir,rel){
  const first=fs.lstatSync(dir,{bigint:true});
  if(!first.isDirectory()||first.isSymbolicLink()||first.ino===0n||fs.realpathSync.native(dir)!==dir)throw Error("Unsafe checkpoint directory");
  const names=fs.readdirSync(dir).sort();
  for(const name of names){
   const key=safePackagePath(rel?rel+"/"+name:name),fold=key.normalize("NFKC").toLowerCase();
   if(seen.has(fold))throw Error("Checkpoint path alias");seen.add(fold);
   const p=path.join(dir,name),s=fs.lstatSync(p),dest=copyTo?path.join(copyTo,...key.split("/")):undefined;
   if(s.isSymbolicLink()||fs.realpathSync.native(p)!==p)throw Error("Checkpoint does not follow symbolic links or redirected paths");
   if(s.isDirectory()){rows.push({path:key,kind:"directory"});if(dest)fs.mkdirSync(dest,{mode:0o700});walk(p,key);}
   else if(s.isFile())rows.push({path:key,kind:"file",...inspectFile(p,dest)});
   else throw Error("Unsupported checkpoint filesystem entry");
  }
  const after=fs.lstatSync(dir,{bigint:true});
  if(first.dev!==after.dev||first.ino!==after.ino||first.mtimeNs!==after.mtimeNs||first.ctimeNs!==after.ctimeNs||!eq(names,fs.readdirSync(dir).sort()))throw Error("Checkpoint directory changed during inventory");
 }
 walk(root,"");return rows.sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
}
function assertClosed(root){
 if(exists(path.join(root,".mdse","workspace-lease.json"))||exists(path.join(root,".mdse","workspace-lease-release.json"))||exists(path.join(root,".git","index.lock")))throw Error("Active or held writer; checkpoint requires closed vault");
 const dot=path.join(root,".git");
 if(exists(dot)&&!fs.lstatSync(dot).isDirectory())throw Error("Linked worktree requires separate Git history backup");
 if(exists(path.join(dot,"objects","info","alternates")))throw Error("Alternate object store requires separate backup");
}
export function createVaultCheckpoint(vault,destination){
 const root=rootDir(vault);assertClosed(root);
 if(!exists(path.join(root,".vault.yaml")))throw Error("Vault identity required");
 const out=freshDir(destination,root),files=path.join(out,"files");
 fs.mkdirSync(files,{mode:0o700});
 const rows=vaultCheckpointInventory(root,files);
 assertClosed(root);
 if(!eq(rows,vaultCheckpointInventory(root))||!eq(rows,vaultCheckpointInventory(files)))throw Error("Checkpoint source or copied inventory changed; incomplete checkpoint retained");
 const manifest={schema:1,kind:"mdse-private-vault-checkpoint",sourceRoot:root,createdAt:new Date().toISOString(),files:rows};
 const raw=Buffer.from(JSON.stringify(manifest));
 if(raw.length>maxManifest)throw Error("Checkpoint inventory too large");
 const fd=fs.openSync(path.join(out,manifestName),"wx",0o600);try{fs.writeFileSync(fd,raw);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
 return verifyVaultCheckpoint(out);
}
export function verifyVaultCheckpoint(checkpoint){
 const root=rootDir(checkpoint);
 if(!eq(fs.readdirSync(root).sort(),[manifestName,"files"].sort()))throw Error("Incomplete or unexpected checkpoint inventory");
 const p=path.join(root,manifestName),s=fs.lstatSync(p);
 if(!s.isFile()||s.isSymbolicLink()||s.size>maxManifest)throw Error("Unsafe checkpoint manifest");
 const bytes=fs.readFileSync(p),m=JSON.parse(bytes.toString("utf8"));
 if(m.schema!==1||m.kind!=="mdse-private-vault-checkpoint"||typeof m.sourceRoot!=="string"||!path.isAbsolute(m.sourceRoot)||!Array.isArray(m.files)||!eq(m.files,vaultCheckpointInventory(path.join(root,"files"))))throw Error("Checkpoint manifest or contents mismatch");
 if(!m.files.some(r=>r.path===".vault.yaml"&&r.kind==="file"))throw Error("Checkpoint vault identity missing");
 if(!fs.readFileSync(p).equals(bytes))throw Error("Checkpoint manifest changed");
 return {manifest:m,manifestSha256:hash(bytes),root};
}
export function requireCurrentVaultCheckpoint(vault,checkpoint){
 if(typeof checkpoint!=="string"||!checkpoint)throw Error("Verified current vault checkpoint required before update");
 const root=rootDir(vault),v=verifyVaultCheckpoint(checkpoint);
 if(v.manifest.sourceRoot!==root||within(root,v.root)||within(v.root,root)||!eq(v.manifest.files,vaultCheckpointInventory(root)))throw Error("Checkpoint does not match the current complete vault; create a fresh checkpoint");
 return v;
}
export function verifyPreservedVaultData(vault,checkpoint,approvedPaths){
 // Call under the update lease before terminal receipt. Verify ALL previous
 // non-target entries, including hidden local-only databases and Git data.
 const actual=new Map(vaultCheckpointInventory(vault).map(r=>[r.path,r]));
 for(const row of checkpoint.manifest.files){
  if(approvedPaths.has(row.path))continue;
  if(!eq(row,actual.get(row.path)))throw Error("Existing non-deployment data changed; retain checkpoint and update intent");
 }
 // Verify the backup itself is still independently readable.
 if(verifyVaultCheckpoint(checkpoint.root).manifestSha256!==checkpoint.manifestSha256)throw Error("Checkpoint changed during update");
}
export function restoreVaultCheckpoint(checkpoint,destination){
 const v=verifyVaultCheckpoint(checkpoint),requested=path.resolve(destination);
 if(within(v.manifest.sourceRoot,requested)||within(requested,v.manifest.sourceRoot))throw Error("Restore to a new directory separate from the source vault");
 const out=freshDir(requested,v.root);
 const rows=vaultCheckpointInventory(path.join(v.root,"files"),out);
 if(!eq(rows,v.manifest.files)||!eq(rows,vaultCheckpointInventory(out))||verifyVaultCheckpoint(v.root).manifestSha256!==v.manifestSha256)throw Error("Restore verification failed; preserve original and copied data");
 return {files:rows.filter(r=>r.kind==="file").length,manifestSha256:v.manifestSha256};
}
function main(){
 const [cmd,a,b,flag,...extra]=process.argv.slice(2);
 if(extra.length||!a||!(cmd==="verify"&&!b&&!flag||cmd==="restore"&&b&&!flag||cmd==="create"&&b&&flag==="--closed"))throw Error("Usage: vault-checkpoint.mjs create <vault> <new-backup-directory> --closed | verify <backup> | restore <backup> <new-vault-directory>");
 if(cmd==="restore"){const r=restoreVaultCheckpoint(a,b);console.log(JSON.stringify({...r,restored:true,requiresEnrollmentReview:true}));return;}
 const r=cmd==="create"?createVaultCheckpoint(a,b):verifyVaultCheckpoint(a);
 console.log(JSON.stringify({verified:true,files:r.manifest.files.filter(x=>x.kind==="file").length,manifestSha256:r.manifestSha256,externalFilesIncluded:false,powerLossQualified:false}));
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){try{main();}catch(e){console.error("Vault checkpoint held: "+e.message);process.exitCode=1;}}
