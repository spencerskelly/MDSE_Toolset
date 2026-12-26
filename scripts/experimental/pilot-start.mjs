#!/usr/bin/env node
// Local evaluation launcher: existing private register/queue and review page only.
import fs from "node:fs";
import path from "node:path";
import {createHash,randomUUID} from "node:crypto";
import {pathToFileURL} from "node:url";
import {createInterface} from "node:readline/promises";
import {initRegister,inspectRegister} from "./document-register.mjs";
import {init,inbox} from "./intake-queue.mjs";
import {preparePilotWorkspace,renderPilotPage} from "./pilot-workspace.mjs";
import {workspaceVaultUid} from "../../tools/core/src/workspace_coordination.ts";
const check=(ok,m)=>{if(!ok)throw Error(m);},json=x=>JSON.stringify(x,null,2)+"\n",hash=x=>createHash("sha256").update(x).digest("hex");
const canonical=p=>{const a=path.resolve(p);check(fs.realpathSync.native(a)===a&&fs.lstatSync(a).isDirectory(),"Use a canonical local folder");return a;};
const exists=p=>{try{fs.lstatSync(p);return true;}catch(e){if(e.code==="ENOENT")return false;throw e;}};
const token=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(x);
function localRoot(p){
 const root=canonical(p);check(!/^\\\\/.test(root)&&!/(?:^|[\\/])(?:OneDrive(?: - [^\\/]+)?|SharePoint)(?:[\\/]|$)/i.test(root),"Use isolated nonsynced local workspace");
 return root;
}
function paths(root){
 const intake=canonical(path.join(root,"Intake")),vault=canonical(path.join(root,"Vault")),pilot=path.join(intake,"Pilot");
 const marker=path.join(vault,".vault.yaml");check(fs.lstatSync(marker).isFile()&&!fs.lstatSync(marker).isSymbolicLink()&&workspaceVaultUid(fs.readFileSync(marker,"utf8")),"Create an initialized local Vault first");
 check(!exists(path.join(vault,".git")),"Managed/Git vaults are outside this starter pilot");
 return {vault,pilot,register:path.join(pilot,"Register"),queue:path.join(pilot,"Queue"),reviews:path.join(pilot,"Reviews"),request:path.join(pilot,"request.json")};
}
export function openPilotConfig(workspace,reviewer){
 const root=localRoot(workspace),p=paths(root);
 if(!exists(p.pilot)){
  check(token(reviewer),"A short explicit reviewer label is required");
  fs.mkdirSync(p.pilot,{mode:0o700});
  // If interrupted, retain the partial directory; never silently reset evidence.
  initRegister(p.register);init(p.queue);fs.mkdirSync(p.reviews,{mode:0o700});
  fs.writeFileSync(p.request,json({schema:"mdse-pilot-workspace-request/0.1",reviewer,register:p.register,queue:p.queue,vault:p.vault,office:[]}),{flag:"wx",mode:0o600});
 }
 for(const dir of [p.pilot,p.register,p.queue,p.reviews])canonical(dir);
 check(fs.lstatSync(p.request).isFile()&&!fs.lstatSync(p.request).isSymbolicLink(),"Missing or unsafe pilot request; keep the existing evidence");
 const req=JSON.parse(fs.readFileSync(p.request,"utf8"));
 check(req?.register===p.register&&req.queue===p.queue&&req.vault===p.vault&&token(req.reviewer)&&(!reviewer||req.reviewer===reviewer),"Pilot paths/reviewer changed; review configuration explicitly");
 inspectRegister(p.register);inbox(p.queue,req.reviewer);
 return {p,req};
}
export async function startPilot(workspace,reviewer){
 const {p,req}=openPilotConfig(workspace,reviewer),snapshot=await preparePilotWorkspace(req);
 const file=path.join(p.reviews,"Review-"+new Date().toISOString().replace(/[:.]/g,"-")+"-"+randomUUID()+".html");
 const jsonFile=file.replace(/\.html$/,".json");
 fs.writeFileSync(jsonFile,json(snapshot),{flag:"wx",mode:0o600});
 fs.writeFileSync(file,renderPilotPage(snapshot),{flag:"wx",mode:0o600});
 return {file,jsonFile,request:p.request,reviewer:req.reviewer,snapshotSha256:snapshot.snapshotSha256,authorizesVaultWrite:false};
}
export function verifyPilotCompanion(dir){
 const root=canonical(dir),m=JSON.parse(fs.readFileSync(path.join(root,"pilot-manifest.json"),"utf8"));
 check(m.schema==="mdse-local-pilot-companion/0.1"&&m.productionApproved===false&&Array.isArray(m.files)&&m.files.length>0,"Invalid pilot manifest");
 const names=new Set();
 for(const f of m.files){check(typeof f.path==="string"&&f.path.split("/").every(s=>s&&s!=="."&&s!==".."&&!/[\\:\x00-\x1f]/.test(s))&&!names.has(f.path.toLowerCase()),"Unsafe pilot manifest path");names.add(f.path.toLowerCase());const p=path.join(root,...f.path.split("/"));
  check(fs.realpathSync.native(p)===p&&fs.lstatSync(p).isFile()&&!fs.lstatSync(p).isSymbolicLink(),"Unsafe companion file");const b=fs.readFileSync(p);check(b.length===f.bytes&&hash(b)===f.sha256,"Pilot companion checksum mismatch: "+f.path);
 }
 return m;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href)try{
 const [workspace,reviewer,...extra]=process.argv.slice(2);check(workspace&&!extra.length,"Usage: pilot-start.mjs LOCAL-WORKSPACE [REVIEWER]");
 const major=+process.versions.node.split(".")[0],minor=+process.versions.node.split(".")[1];check(major>22||major===22&&minor>=18,"Use approved Node.js 22.18+ (24 LTS recommended)");
 const self=path.resolve(import.meta.dirname,"../..");verifyPilotCompanion(self);
 let owner=reviewer;const root=localRoot(workspace),p=paths(root);
 if(!exists(p.pilot)&&!owner){const rl=createInterface({input:process.stdin,output:process.stdout});try{owner=(await rl.question("Evaluation reviewer label (letters/numbers/hyphens): ")).trim();}finally{rl.close();}}
 const result=await startPilot(root,owner);console.log(json(result));console.log("Open the new Review HTML in Intake/Pilot/Reviews. Select the matching JSON in Workbench Engineering imports (if supported). Refresh by running this launcher again.");
}catch(e){console.error("Pilot stopped: "+e.message);process.exitCode=1;}
