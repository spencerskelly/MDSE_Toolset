#!/usr/bin/env node
// Verify an immutable extracted operational package. Manifest is not a signature.
import fs from "node:fs";
import path from "node:path";
import {createHash} from "node:crypto";
import {fileURLToPath,pathToFileURL} from "node:url";

export const MANIFEST="package-manifest.json";
export const sha256=bytes=>createHash("sha256").update(bytes).digest("hex");
export function safePackagePath(rel){
 if(typeof rel!=="string"||!rel||rel.includes("\\")||rel.startsWith("/")||
    rel.split("/").some(p=>!p||p==="."||p===".."||/[<>:"|?*\x00-\x1f]/.test(p)||/[. ]$/.test(p)||
       /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)/i.test(p)))
  throw Error("Unsafe package path: "+rel);
 return rel;
}
export function inventoryPackage(root){
 const stat=fs.lstatSync(root);
 if(!stat.isDirectory()||stat.isSymbolicLink())throw Error("Package root must be a regular directory");
 const entries=[],seen=new Set();
 function walk(dir,prefix=""){
  for(const name of fs.readdirSync(dir).sort()){
   const rel=safePackagePath(prefix+name),key=rel.normalize("NFKC").toLowerCase();
   if(seen.has(key))throw Error("Package path alias: "+rel);
   seen.add(key);
   const p=path.join(dir,name),s=fs.lstatSync(p);
   if(s.isSymbolicLink())throw Error("Package symlink: "+rel);
   if(s.isDirectory())walk(p,rel+"/");
   else{
    if(!s.isFile()||s.nlink!==1)throw Error("Non-regular package file: "+rel);
    if(rel!==MANIFEST){const bytes=fs.readFileSync(p);if(bytes.length!==s.size)throw Error("Package file changed: "+rel);entries.push({path:rel,bytes:bytes.length,sha256:sha256(bytes)});}
   }
  }
 }
 walk(root);return entries.sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
}
export function verifyOperationalPackage(root){
 const manifestPath=path.join(root,MANIFEST),s=fs.lstatSync(manifestPath);
 if(!s.isFile()||s.isSymbolicLink()||s.nlink!==1||s.size>16*1024*1024)throw Error("Unsafe package manifest");
 const m=JSON.parse(fs.readFileSync(manifestPath,"utf8"));
 if(m.schema!==1||m.kind!=="mdse-operational-candidate"||m.productionApproved!==false||m.desktopQualified!==false||
    !/^\d+\.\d+\.\d+$/.test(m.release??"")||!/^[0-9a-f]{40}$/.test(m.sourceCommit??"")||
    !Array.isArray(m.files)||!m.files.length)throw Error("Unsupported operational manifest");
 const actual=inventoryPackage(root);
 if(actual.length!==m.files.length)throw Error("Package inventory count mismatch");
 for(let i=0;i<actual.length;i++){
  const a=actual[i],b=m.files[i];
  if(!b||safePackagePath(b.path)!==a.path||b.bytes!==a.bytes||b.sha256!==a.sha256)
   throw Error("Package inventory/hash mismatch: "+a.path);
 }
 for(const required of ["README.md","README_USER.md","README_IT.md","README_APPROVER.md","README_AI.md","IT_SETUP_TEMPLATE.md",
   "base-vault/.vault.yaml","base-vault/.obsidian/plugin-lock.yaml","offline/mdse_importer.html",
   "offline/mdse_workbench.html","scripts/toolset-deploy.mjs","scripts/vault-checkpoint.mjs","scripts/workspace-enrollment.mjs","scripts/gitlab-workspace.mjs","scripts/github-workspace.mjs","scripts/git-workspace-provider.mjs","scripts/git-workspace-binding.mjs","scripts/git-workspace-binding-trust.mjs","scripts/package-integrity.mjs"])
  if(!actual.some(e=>e.path===required))throw Error("Required package file missing: "+required);
 return m;
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){
 try{
  if(process.argv.length!==2)throw Error("Run without arguments from the extracted package");
  const m=verifyOperationalPackage(path.resolve(path.dirname(fileURLToPath(import.meta.url)),".."));
  console.log("Verified "+m.files.length+" files, toolset "+m.release+", source "+m.sourceCommit+"; development candidate only.");
 }catch(e){console.error("Package verification stopped: "+e.message);process.exitCode=1;}
}
