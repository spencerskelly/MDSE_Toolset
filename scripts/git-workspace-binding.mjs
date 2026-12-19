#!/usr/bin/env node
// Read-only workstation binding diagnostic. No vault mutation or authority.
import fs from "node:fs";
import path from "node:path";
import {execFileSync} from "node:child_process";
import {pathToFileURL} from "node:url";
import {inspectLocalGit} from "./git-workspace-local.mjs";
import {cliWorkspaceProvider} from "./git-workspace-provider.mjs";
import {workspaceCoordination,workspaceVaultUid,workspaceEnrollmentHash} from "../tools/core/src/workspace_coordination.ts";
import {sameGitDirectory} from "../tools/core/src/git_read_adapter.ts";
const ensure=(ok,msg)=>{if(!ok)throw Error(msg);};
const uid=x=>typeof x==="string"&&/^\d{17}[a-z-]{13}$/.test(x);
const oid=x=>typeof x==="string"&&/^[a-f0-9]{40}$/.test(x);
function exactRead(root,rel){
 let at=root;
 for(const name of rel.split("/")){
  ensure(!fs.readdirSync(at).some(x=>x!==name&&x.normalize("NFKC").toLowerCase()===name.toLowerCase()),"Workspace metadata alias");
  at=path.join(at,name);ensure(!fs.lstatSync(at).isSymbolicLink(),"Workspace metadata symlink");
 }
 const a=fs.lstatSync(at,{bigint:true});
 ensure(a.isFile()&&a.nlink===1n&&a.size<=16384n,"Unsafe workspace metadata");
 const fd=fs.openSync(at,"r");
 const stamp=s=>[s.dev,s.ino,s.size,s.mtimeNs,s.ctimeNs,s.nlink].join(":");
 try{
  ensure(stamp(fs.fstatSync(fd,{bigint:true}))===stamp(a),"Metadata changed on open");
  const b=fs.readFileSync(fd);
  ensure(stamp(fs.fstatSync(fd,{bigint:true}))===stamp(a)&&stamp(fs.lstatSync(at,{bigint:true}))===stamp(a)&&BigInt(b.length)===a.size,"Metadata changed during read");
  return new TextDecoder("utf-8",{fatal:true}).decode(b);
 }finally{fs.closeSync(fd);}
}
export function inspectBindingWorkspace(vault,baseline){
 ensure(oid(baseline),"Explicit protected baseline required");
 const root=fs.realpathSync.native(vault),r=fs.lstatSync(root,{bigint:true});
 ensure(r.isDirectory()&&!r.isSymbolicLink()&&r.ino!==0n,"Unsafe vault root");
 const local=inspectLocalGit(root),env={...process.env};
 for(const k of Object.keys(env))if(/^GIT_/i.test(k))delete env[k];
 Object.assign(env,{GIT_TERMINAL_PROMPT:"0",GIT_OPTIONAL_LOCKS:"0",GIT_NO_REPLACE_OBJECTS:"1",GIT_NO_LAZY_FETCH:"1"});
 const git=(...args)=>execFileSync("git",["--no-replace-objects","--no-optional-locks","-c","core.fsmonitor=false","-c","protocol.ext.allow=never","-c","protocol.file.allow=never","-C",root,...args],{env,encoding:"utf8",timeout:10000,maxBuffer:1024*1024,stdio:["ignore","pipe","pipe"],windowsHide:true});
 ensure(sameGitDirectory(fs,git("rev-parse","--show-toplevel").trimEnd(),root),"Vault must be actual Git root");
 ensure(git("rev-parse","--is-shallow-repository").trim()==="false"&&!git("for-each-ref","--format=%(refname)","refs/replace").trim(),"Complete unsubstituted history required");
 const graft=git("rev-parse","--path-format=absolute","--git-path","info/grafts").trimEnd();
 try{fs.lstatSync(graft);throw Error("History grafts refused");}catch(e){if(e.code!=="ENOENT")throw e;}
 ensure(git("rev-parse","--verify","refs/remotes/origin/main").trim()===baseline,"Local main tracking baseline differs from live protected main");
 git("merge-base","--is-ancestor",baseline,local.head);
 ensure(workspaceCoordination(fs,path,root).managed(),"Enrolled managed workspace required");
 const yaml=exactRead(root,".vault.yaml"),policy=exactRead(root,".mdse-workspace.json"),marker=exactRead(root,".mdse/workspace-coordination.json");
 const vaultUid=workspaceVaultUid(yaml),p=JSON.parse(policy),m=JSON.parse(marker);
 ensure(uid(vaultUid)&&p.schema===1&&p.mode==="managed"&&p.vaultUid===vaultUid&&m.schema===2&&m.vaultUid===vaultUid&&m.enrollmentId===p.enrollmentId,"Current schema-2 enrollment required");
 for(const [rel,raw] of [[".vault.yaml",yaml],[".mdse-workspace.json",policy]]){
  ensure(git("show",baseline+":"+rel)===raw&&git("show",local.head+":"+rel)===raw&&git("show",":"+rel)===raw&&git("status","--porcelain=v1","--untracked-files=all","--",rel)==="","Workspace identity/policy differs from protected baseline");
 }
 ensure(!git("ls-files","--",".mdse").trim(),"Private enrollment metadata is tracked");
 ensure(git("check-ignore","--no-index","--",".mdse/workspace-coordination.json").trim()===".mdse/workspace-coordination.json","Private enrollment marker is not ignored");
 const end=fs.lstatSync(root,{bigint:true});
 ensure(end.dev===r.dev&&end.ino===r.ino&&fs.realpathSync.native(root)===root,"Workspace root changed");
 ensure(JSON.stringify(inspectLocalGit(root))===JSON.stringify(local),"Local workspace changed during observation");
 return {...local,rootIdentity:String(r.dev)+":"+String(r.ino),vaultUid,enrollmentId:p.enrollmentId,policyHash:workspaceEnrollmentHash(policy),markerHash:workspaceEnrollmentHash(marker),baseline};
}
function checkedExpectation(e){
 ensure(e&&Object.keys(e).sort().join(",")==="authorCode,enrollmentId,schema,userId,vaultUid"&&e.schema===1&&uid(e.vaultUid)&&typeof e.enrollmentId==="string"&&/^[A-Za-z0-9_-]{12,100}$/.test(e.enrollmentId)&&Number.isSafeInteger(e.userId)&&e.userId>0&&typeof e.authorCode==="string"&&/^[a-z][a-z-]{12}$/.test(e.authorCode),"Explicit account and enrollment pins required");
 return {...e};
}
function identityKey(a){return JSON.stringify([a.provider,a.host,a.projectId,a.userId,a.authorCode,a.baseline,a.projectUrl,a.previousCodes,a.remoteUrls]);}
export async function observeDesktopBinding(provider,vault,expectation){
 const expected=checkedExpectation(expectation),first=await provider.identity();
 ensure(first.provider===provider.provider&&first.host===provider.host&&first.projectId===provider.projectId&&first.userId===expected.userId&&first.authorCode===expected.authorCode,"Live provider account differs from approved local binding");
 const a=inspectBindingWorkspace(vault,first.baseline);
 ensure(a.vaultUid===expected.vaultUid&&a.enrollmentId===expected.enrollmentId,"Workspace differs from approved enrollment pins");
 ensure(first.remoteUrls?.length&&a.fetchUrls.length===1&&a.pushUrls.length===1&&first.remoteUrls.includes(a.fetchUrls[0])&&first.remoteUrls.includes(a.pushUrls[0]),"Origin does not match approved provider repository");
 const second=await provider.identity();
 ensure(identityKey(first)===identityKey(second),"Live provider identity or protected baseline changed");
 const b=inspectBindingWorkspace(vault,second.baseline);
 ensure(JSON.stringify(a)===JSON.stringify(b),"Workspace binding changed during observation");
 return {schema:1,status:"binding-observed",provider:first.provider,host:first.host,projectId:first.projectId,userId:first.userId,authorCode:first.authorCode,vaultUid:a.vaultUid,enrollmentId:a.enrollmentId,rootIdentity:a.rootIdentity,baseline:a.baseline,head:a.head,branch:a.branch,clean:a.clean,policyHash:a.policyHash,markerHash:a.markerHash,authorizesWrite:false,authorizesMerge:false,productionQualified:false,limitations:["Point-in-time account and enrollment observations only.","No desktop identity activation, policy enforcement, trust attestation or write authority."]};
}
async function main(){
 const [vault,configFile,...extra]=process.argv.slice(2);
 ensure(vault&&configFile&&!extra.length,"Usage: node scripts/git-workspace-binding.mjs <vault-root> <independent-local-config-json>");
 const root=fs.realpathSync.native(vault),file=fs.realpathSync.native(configFile),rel=path.relative(root,file),s=fs.lstatSync(configFile);
 ensure(rel&&(path.isAbsolute(rel)||rel===".."||rel.startsWith(".."+path.sep))&&s.isFile()&&!s.isSymbolicLink()&&s.nlink===1&&s.size<=16384,"Binding configuration must be outside the vault");
 const config=JSON.parse(fs.readFileSync(file,"utf8"));
 ensure(config&&Object.keys(config).sort().join(",")==="expected,provider,schema"&&config.schema===1,"Invalid independent binding configuration");
 console.log(JSON.stringify(await observeDesktopBinding(cliWorkspaceProvider(config.provider),root,config.expected),null,2));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href)main().catch(e=>{console.error(e.message?.startsWith("Usage:")?e.message:"MDSE workstation binding held; check approved account, enrollment, remote and protected baseline privately.");process.exitCode=1;});
