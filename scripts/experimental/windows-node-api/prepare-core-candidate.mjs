// Prepare a reviewable candidate in an isolated disposable Git worktree only.
// Do NOT run this against the active checkout or an engineering vault.
import fs from "node:fs";
import path from "node:path";
import {execFileSync} from "node:child_process";
const [candidate,...rest]=process.argv.slice(2);
if(rest.length||!candidate||!path.isAbsolute(candidate)||!path.basename(candidate).startsWith("mdse-provider-core-candidate-"))
 throw Error("Disposable candidate worktree required");
const git=(...args)=>execFileSync("git",args,{cwd:candidate,encoding:"utf8"}).trim();
if(fs.realpathSync(git("rev-parse","--show-toplevel"))!==fs.realpathSync(candidate)||
 !fs.statSync(path.join(candidate,".git")).isFile()||git("status","--porcelain"))
 throw Error("Clean linked candidate worktree required");
if(git("branch","--show-current"))throw Error("Detached candidate required");
function edit(rel,changes){
 const target=path.join(candidate,rel);
 let source=fs.readFileSync(target,"utf8");
 for(const [from,to] of changes){
  if(source.split(from).length!==2)throw Error("Candidate anchor changed: "+rel+" "+from);
  source=source.replace(from,to);
 }
 fs.writeFileSync(target,source);
}
edit("tools/core/src/workspace_coordination.ts",[
 ['type WorkspacePath=typeof import("node:path");',
  'type WorkspacePath=typeof import("node:path");\n'+
  '/** Explicit host-owned durability capability, not mutation or recovery authority.\n'+
  ' * Only a trusted desktop host may construct a bound provider. No browser loader. */\n'+
  'export interface DirectoryDurabilityPort {\n'+
  ' readonly canonicalRoot:string;\n'+
  ' registerCreatedDirectory(directory:string):void;\n'+
  ' flushDirectory(directory:string):void;\n'+
  '}'],
 ['export function assertDirectoryDurability(fs:WorkspaceFs,dir:string):void {\n try{',
  'export function assertDirectoryDurability(fs:WorkspaceFs,dir:string,provider?:DirectoryDurabilityPort):void {\n try{\n  if(provider){provider.flushDirectory(dir);return;}']
]);
edit("tools/core/src/transaction_evidence.ts",[
 ['import {assertDirectoryDurability} from "./workspace_coordination.ts";',
  'import {assertDirectoryDurability,type DirectoryDurabilityPort} from "./workspace_coordination.ts";'],
 ['export function transactionEvidenceStore(fs:EvidenceFs,path:EvidencePath,vaultRoot:string){',
  'export function transactionEvidenceStore(fs:EvidenceFs,path:EvidencePath,vaultRoot:string,provider?:DirectoryDurabilityPort){'],
 [' const syncDir=(p:string)=>assertDirectoryDurability(fs,p);',
  ' if(provider&&provider.canonicalRoot!==root)throw Error("Managed write blocked: provider root mismatch");\n'+
  ' const syncDir=(p:string)=>assertDirectoryDurability(fs,p,provider);'],
 ['fs.mkdirSync(at,{mode:0o700});syncDir(parent);s=stat(at);',
  'fs.mkdirSync(at,{mode:0o700});syncDir(parent);provider?.registerCreatedDirectory(at);s=stat(at);'],
 ['export function assertApplicationWriteReady(fs:EvidenceFs,path:EvidencePath,root:string,managed:boolean){\n const store=transactionEvidenceStore(fs,path,root);',
  'export function assertApplicationWriteReady(fs:EvidenceFs,path:EvidencePath,root:string,managed:boolean,provider?:DirectoryDurabilityPort){\n const store=transactionEvidenceStore(fs,path,root,provider);']
]);
console.log(git("diff","--stat"));
