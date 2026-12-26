#!/usr/bin/env node
/* Assemble a metadata-checked pilot distribution. No live vault operations. */
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {buildBaseVault,allPayloads} from "../tools/base-vault/src/base_vault.ts";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const out=path.resolve(process.argv[2]??"");
if(!process.argv[2]||fs.existsSync(out))throw Error("Supply a new empty output path");
const release=JSON.parse(fs.readFileSync(path.join(root,"package.json"),"utf8")).version;
const classes=JSON.parse(fs.readFileSync(path.join(root,"tools/core/src/classes.json"),"utf8"));
const plugins=allPayloads(root);
const versions=Object.fromEntries(plugins.map(p=>[p.id,p.version]));
for(const id of ["mdse-bootstrap","mdse-workbench","mdse-testbench"])if(!versions[id])throw Error("Missing locked plugin "+id);
if(new Set(plugins.map(p=>p.id)).size!==plugins.length)throw Error("Duplicate plugin ID");
const base=buildBaseVault({root,release,classes,plugins});
const hash=bytes=>createHash("sha256").update(bytes).digest("hex");
const inventory=[];
function write(rel,data){
 const parts=rel.split("/");
 if(parts.some(s=>!s||s==="."||s===".."||s.includes("\\")||/[<>:"|?*\x00-\x1f]/.test(s)))throw Error("Unsafe distribution path: "+rel);
 const dest=path.join(out,...parts);fs.mkdirSync(path.dirname(dest),{recursive:true});
 const bytes=Buffer.isBuffer(data)?data:Buffer.from(data,"utf8");fs.writeFileSync(dest,bytes,{flag:"wx"});
 inventory.push({path:rel,bytes:bytes.length,sha256:hash(bytes)});
}
// A complete Base Vault is a template, not an initialized user's vault.
for(const [rel,content] of Object.entries(base).sort(([a],[b])=>a.localeCompare(b)))write("base-vault/"+rel,content);
for(const tool of ["workbench","importer"]){
 const rel="tools/"+tool+"/dist/mdse_"+tool+".html";
 write("offline/"+path.basename(rel),fs.readFileSync(path.join(root,rel)));
}
for(const rel of ["docs/TOOLSET_DEPLOYMENT.md","docs/STORAGE_AUTHORITY_AND_AI.md","docs/WORKBENCH_NAVIGATION.md","docs/WORKSPACE_MANAGEMENT.md","docs/ENGINEERING_IMPORTS.md","docs/TESTBENCH_LOCAL_RUNS.md","docs/distribution/README.md","docs/distribution/README_USER.md","docs/distribution/README_IT.md","docs/distribution/README_APPROVER.md","docs/distribution/README_AI.md","docs/distribution/Workspace Location Manager.html","docs/distribution/IT_SETUP_TEMPLATE.md","testing/acceptance/PILOT_RECORD_TEMPLATE.md"])
 write(rel,fs.readFileSync(path.join(root,rel)));
const sha=execFileSync("git",["rev-parse","HEAD"],{cwd:root,encoding:"utf8"}).trim();
const manifest={schema:1,kind:"mdse-pilot-candidate",release,sourceCommit:sha,plugins:versions,desktopQualified:false,productionApproved:false,files:inventory.sort((a,b)=>a.path.localeCompare(b.path))};
fs.writeFileSync(path.join(out,"candidate-manifest.json"),JSON.stringify(manifest,null,2)+"\n",{flag:"wx"});
for(const f of manifest.files){const bytes=fs.readFileSync(path.join(out,...f.path.split("/")));if(bytes.length!==f.bytes||hash(bytes)!==f.sha256)throw Error("Distribution readback differs: "+f.path);}
console.log("Assembled "+release+" candidate: "+manifest.files.length+" files from "+sha+"; desktop qualification pending");
