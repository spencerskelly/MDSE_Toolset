// Disposable Windows CI candidate only, after 0.20.66 export and staging tests.
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import {execFileSync,spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {assertCurrentCandidate} from "./current-candidate-context.mjs";
const [binary,hash,...extra]=process.argv.slice(2);
const current=extra.length===1&&extra[0]==="--current-source";
assert(current||extra.length===0,"Unsupported candidate mode");assert.equal(process.platform,"win32");assert.equal(process.env.GITHUB_ACTIONS,"true");
assert.match(hash,/^[a-f0-9]{64}$/);assert.equal(createHash("sha256").update(fs.readFileSync(binary)).digest("hex"),hash);
assert(path.basename(process.cwd()).startsWith("mdse-provider-core-candidate-"));
assert(fs.statSync(".git").isFile());assert.equal(execFileSync("git",["branch","--show-current"],{encoding:"utf8"}).trim(),"");
if(current)assertCurrentCandidate("lease");
else{
 assert.equal(JSON.parse(fs.readFileSync("package.json","utf8")).version,"0.20.66");
 assert(fs.existsSync(path.join(process.env.RUNNER_TEMP,"mdse-core-candidate-exact","manifest.json")));
}
const file="tools/core/src/workspace_coordination.ts";
let s=fs.readFileSync(file,"utf8");
if(!current){
function edit(a,b){assert.equal(s.split(a).length,2,"Changed anchor: "+a);s=s.replace(a,b);}
edit('export function workspaceCoordination(fs:WorkspaceFs,path:WorkspacePath,root:string){',
 'export function workspaceCoordination(fs:WorkspaceFs,path:WorkspacePath,root:string,leaseProvider?:DirectoryDurabilityPort){');
edit(' function exactName(parent:string,name:string){',
' const releaseGuard=path.join(folder,"workspace-lease-release.json");\n'+
' const flushLeaseDir=(p:string)=>{if(leaseProvider){if(fs.realpathSync.native(leaseProvider.canonicalRoot)!==fs.realpathSync.native(canonical))throw Error("Lease provider root mismatch");assertDirectoryDurability(fs,p,leaseProvider);}};\n'+
' function assertNoReleaseGuard(){if(coordinationStat(fs,folder)){exactName(folder,"workspace-lease-release.json");if(coordinationStat(fs,releaseGuard))throw Error("Workspace lease release held; explicit reconciliation required");}}\n'+
' function exactName(parent:string,name:string){');
edit('if(!st&&create){try{fs.mkdirSync(folder,{mode:0o700});}catch(e){if((e as NodeJS.ErrnoException).code!=="EEXIST")throw e;}st=coordinationStat(fs,folder);}',
 'if(!st&&create){flushLeaseDir(canonical);try{fs.mkdirSync(folder,{mode:0o700});}catch(e){if(leaseProvider||(e as NodeJS.ErrnoException).code!=="EEXIST")throw e;}flushLeaseDir(canonical);leaseProvider?.registerCreatedDirectory(folder);st=coordinationStat(fs,folder);}');
edit(' const read=async():Promise<WorkspaceLeaseRecord|null>=>{',
 ' const readLease=():WorkspaceLeaseRecord|null=>{');
edit(' const store:WorkspaceLeaseStore={\n  acquire:async(record)=>{\n   checkFolder(true);exactName(folder,"workspace-lease.json");',
 ' const read=async():Promise<WorkspaceLeaseRecord|null>=>{checkFolder();assertNoReleaseGuard();return readLease();};\n'+
 ' const store:WorkspaceLeaseStore={\n  acquire:async(record)=>{\n   checkFolder();assertNoReleaseGuard();flushLeaseDir(canonical);checkFolder(true);flushLeaseDir(folder);assertNoReleaseGuard();exactName(folder,"workspace-lease.json");');
edit('   // Do not claim power-loss durability of the directory entry on every OS.\n   return true;',
 '   flushLeaseDir(folder);assertNoReleaseGuard();\n   if(leaseProvider&&JSON.stringify(readLease())!==JSON.stringify(record))throw Error("Lease readback changed; preserve evidence");\n   return true;');
edit('   if(JSON.stringify(await read())!==JSON.stringify(record))throw Error("Lease changed; preserve current owner");\n   fs.unlinkSync(lock);',
'   if(JSON.stringify(await read())!==JSON.stringify(record))throw Error("Lease changed; preserve current owner");\n'+
'   if(!leaseProvider){fs.unlinkSync(lock);return;}\n'+
'   flushLeaseDir(canonical);flushLeaseDir(folder);assertNoReleaseGuard();\n'+
'   if(JSON.stringify(readLease())!==JSON.stringify(record))throw Error("Lease changed; preserve current owner");\n'+
'   const body=JSON.stringify({schema:1,kind:"lease-release-intent-v1",record,authorizesWrite:false});\n'+
'   const fd=fs.openSync(releaseGuard,"wx",0o600);try{fs.writeFileSync(fd,body);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}\n'+
'   flushLeaseDir(folder);\n'+
'   const verifyGuard=()=>{const st=coordinationStat(fs,releaseGuard);if(!st||!st.isFile()||st.isSymbolicLink()||st.nlink!==1||coordinationRead(fs,releaseGuard)!==body)throw Error("Release evidence changed; preserve hold");};\n'+
'   verifyGuard();if(JSON.stringify(readLease())!==JSON.stringify(record))throw Error("Lease changed; preserve current owner");\n'+
'   fs.unlinkSync(lock);flushLeaseDir(folder);\n'+
'   verifyGuard();if(coordinationStat(fs,lock))throw Error("Lease appeared during release; preserve hold");\n'+
'   // The lease removal is already durably flushed. A resurrected guard is conservative.\n'+
'   fs.unlinkSync(releaseGuard);flushLeaseDir(folder);');
fs.writeFileSync(file,s);
}
const names=["normal","competing","unavailable","wrong-root","acquire-flush","release-intent-flush","release-unlink-flush","guard-cleanup-flush","replacement","ownership"];
const results=[];
for(const name of names){
 const result=spawnSync(process.execPath,["--no-warnings","scripts/experimental/windows-node-api/lease-fixture.test.mjs",path.resolve(binary),hash,name],{encoding:"utf8",timeout:60000,maxBuffer:4*1024*1024});
 console.log(result.stdout);if(result.stderr)console.error(result.stderr);
 results.push({name,passed:!result.error&&result.status===0&&result.stdout.includes("MDSE-LEASE-CASE passed "+name),status:result.status,error:result.error?.message??null});
}
console.log(JSON.stringify({schema:"mdse-native-lease-candidate/1",cases:results,binarySha256:hash,syntheticOnly:true,productionQualified:false,powerLossQualified:false,authorizesWrite:false}));
assert(results.length===10&&results.every(r=>r.passed),"Native lease fixture failures");
