#!/usr/bin/env node
// Build an operational-only package from a clean, source-pinned, built checkout.
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {execFileSync} from "node:child_process";
import ts from "typescript";
import {buildBaseVault,allPayloads} from "../tools/base-vault/src/base_vault.ts";
import {MANIFEST,safePackagePath,inventoryPackage,verifyOperationalPackage} from "./package-integrity.mjs";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const out=path.resolve(process.argv[2]??"");
const git=(...args)=>execFileSync("git",args,{cwd:root,encoding:"utf8"}).trim();
if(process.argv.length!==3||fs.existsSync(out)||out===root||out.startsWith(root+path.sep))
 throw Error("Supply a new output folder outside the repository");
if(git("status","--porcelain","--untracked-files=all"))throw Error("Use a clean committed source checkout");
for(const tool of ["workbench","testbench","importer"])
 execFileSync(process.execPath,[path.join(root,"tools",tool,"build.mjs"),"--check"],{cwd:root,stdio:"inherit",timeout:120000});
const read=p=>fs.readFileSync(path.join(root,p));
const release=JSON.parse(read("package.json")).version;
const plugins=allPayloads(root);
const base=buildBaseVault({root,release,classes:JSON.parse(read("tools/core/src/classes.json")),plugins});
const written=new Set();
function write(rel,bytes){
 safePackagePath(rel);
 if(written.has(rel))throw Error("Duplicate package file: "+rel);
 const dest=path.join(out,...rel.split("/"));
 fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,bytes,{flag:"wx"});
 written.add(rel);
}
for(const [rel,content] of Object.entries(base))write("base-vault/"+rel,content);
for(const tool of ["workbench","importer"])write("offline/mdse_"+tool+".html",read("tools/"+tool+"/dist/mdse_"+tool+".html"));
for(const name of ["README.md","README_USER.md","README_IT.md","README_APPROVER.md","README_AI.md","IT_SETUP_TEMPLATE.md","Workspace Location Manager.html","BOM_Workflow_Quick_Start.md"])
 write(name,read("docs/distribution/"+name));
for(const name of fs.readdirSync(path.join(root,"docs/distribution/Workflow_Guides")).sort()){
 if(!/^[A-Za-z0-9_]+\.md$/.test(name))throw Error("Unexpected workflow guide: "+name);
 const rel="Workflow_Guides/"+name;write(rel,read("docs/distribution/"+rel));
}
// The original third-party license files available in this checkout; plugin notices
// and pinned sources are also in the base vault. No repo history or test fixtures.
for(const rel of git("ls-files","tools/core/vendor","tools/workbench/vendor").split("\n").filter(p=>/\/LICENSE(?:[-.]|$)/i.test(p)))
 write("notices/"+rel,read(rel));
// Copy only the transitive static import closure of the three operational CLI entry points.
// The checkout-only Base Vault builder is intentionally not needed by packaged deployment.
function module(rel){
 if(written.has(rel))return;
 if(!/^(scripts\/[a-z0-9-]+\.mjs|tools\/(?:core|importer)\/src\/[A-Za-z0-9_.\/-]+\.(?:ts|js|mjs|json))$/.test(rel))throw Error("Unexpected runtime dependency: "+rel);
 const bytes=read(rel);write(rel,bytes);
 if(rel.endsWith(".json"))return;
 for(const entry of ts.preProcessFile(bytes.toString("utf8"),true,true).importedFiles){
  const spec=entry.fileName;
  if(spec.startsWith("node:"))continue;
  if(rel==="scripts/toolset-deploy.mjs"&&spec==="../tools/base-vault/src/base_vault.ts")continue;
  if(!spec.startsWith("."))throw Error("External runtime dependency not packaged: "+spec);
  const dep=path.posix.normalize(path.posix.join(path.posix.dirname(rel),spec));
  module(dep);
 }
}
for(const rel of ["scripts/gitlab-workspace.mjs","scripts/github-workspace.mjs","scripts/git-workspace-provider.mjs","scripts/git-workspace-binding.mjs","scripts/git-workspace-binding-trust.mjs","scripts/workspace-enrollment.mjs","scripts/toolset-deploy.mjs","scripts/package-integrity.mjs"])module(rel);
write("package.json",JSON.stringify({name:"mdse-operational-candidate",private:true,version:release,engines:{node:">=22"}},null,2)+"\n");
const manifest={schema:1,kind:"mdse-operational-candidate",release,sourceCommit:git("rev-parse","HEAD"),
 importerVersion:JSON.parse(read("tools/importer/version.json")).version,
 plugins:Object.fromEntries(plugins.map(p=>[p.id,p.version])),desktopQualified:false,productionApproved:false,
 files:inventoryPackage(out)};
write(MANIFEST,JSON.stringify(manifest,null,2)+"\n");
verifyOperationalPackage(out);
console.log("Assembled "+manifest.files.length+" operational files from "+manifest.sourceCommit+"; evaluation only.");
