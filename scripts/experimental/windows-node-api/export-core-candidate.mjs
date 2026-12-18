// CI-only, exact byte transport for a verified versioned disposable candidate.
// Git blob hashes bind the old and new bytes. The connector must create each
// blob and compare its returned SHA to the recorded output SHA before commit.
// No push, credentials, binary release or vault content.
import fs from "node:fs";
import path from "node:path";
import {execFileSync} from "node:child_process";
import assert from "node:assert/strict";
const git=(args,opts={})=>execFileSync("git",args,{maxBuffer:32*1024*1024,...opts});
const root=process.cwd();
assert(path.basename(root).startsWith("mdse-provider-core-candidate-"));
assert(fs.statSync(path.join(root,".git")).isFile());
assert.equal(git(["branch","--show-current"],{encoding:"utf8"}).trim(),"");
const base=git(["rev-parse","HEAD"],{encoding:"utf8"}).trim();
const allowed=new Set([
 "tools/core/src/transaction_evidence.ts","tools/core/src/workspace_coordination.ts",
 "tools/workbench/manifest.json","tools/testbench/manifest.json",
 "tools/workbench/dist/plugin/manifest.json","tools/testbench/dist/plugin/manifest.json",
 "tools/workbench/dist/plugin/main.js","tools/testbench/dist/plugin/main.js",
 "tools/workbench/dist/mdse_workbench.html","tools/importer/dist/mdse_importer.html",
 "tools/importer/version.json","package.json","package-lock.json","CHANGELOG.md",
 "docs/TOOLSET_UPDATE.md","testing/acceptance/windows-durability-routes.json"
]);
const lock=JSON.parse(fs.readFileSync("package-lock.json","utf8"));
assert.equal(lock.version,"0.20.66");assert.equal(lock.packages[""].version,"0.20.66");
for(const [p,v] of [["package.json","0.20.66"],["tools/importer/version.json","0.20.66"],
 ["tools/workbench/manifest.json","0.17.54"],["tools/testbench/manifest.json","0.2.27"]])
 assert.equal(JSON.parse(fs.readFileSync(p,"utf8")).version,v,p);
const changed=git(["diff","--name-only","--no-renames","HEAD"],{encoding:"utf8"}).trim().split(/\r?\n/).filter(Boolean);
assert(changed.length===allowed.size,"unexpected candidate changed-file count: "+changed.join(","));
for(const p of changed)assert(allowed.has(p),"unexpected changed file: "+p);
// UTF-16 offsets deliberately match JS connector strings. Search for nearby
// exact common anchors; the reconstructed full byte sequence is checked.
function edits(a,b){
 let i=0,j=0;const result=[];
 while(i<a.length||j<b.length){
  while(i<a.length&&j<b.length&&a.charCodeAt(i)===b.charCodeAt(j)){i++;j++;}
  if(i===a.length&&j===b.length)break;
  let ai=a.length,bj=b.length,best=Infinity;
  const limit=131072,k=64;
  const oldWindow=a.slice(i,i+limit+k),newWindow=b.slice(j,j+limit+k);
  function consider(x,y){if(x<0||y<0||x+y>=best)return;ai=i+x;bj=j+y;best=x+y;}
  // Try nearby offsets, then larger jumps. Matching anchor must be exact.
  for(let offset=0;offset<=limit&&offset<best;offset+=offset<64?1:64){
   const x=oldWindow.slice(offset,offset+k);
   if(x.length===k)consider(offset,newWindow.indexOf(x));
   const y=newWindow.slice(offset,offset+k);
   if(y.length===k)consider(oldWindow.indexOf(y),offset);
  }
  if(best===Infinity){
   // Preserve a shared suffix when a nearby anchor is unavailable.
   while(ai>i&&bj>j&&a.charCodeAt(ai-1)===b.charCodeAt(bj-1)){ai--;bj--;}
  }
  assert(ai>i||bj>j,"nonprogressing delta");
  result.push({start:i,end:ai,text:b.slice(j,bj)});i=ai;j=bj;
  if(result.length>4096)throw Error("candidate delta too fragmented");
 }
 let pos=0,reconstructed="";
 for(const e of result){assert(e.start>=pos);reconstructed+=a.slice(pos,e.start)+e.text;pos=e.end;}
 reconstructed+=a.slice(pos);
 assert.equal(reconstructed,b,"candidate delta reconstruction mismatch");
 return result;
}
const records=[];
for(const p of changed.sort()){
 const old=git(["show","HEAD:"+p]),fresh=fs.readFileSync(p);
 const a=old.toString("utf8"),b=fresh.toString("utf8");
 assert(Buffer.from(a).equals(old)&&Buffer.from(b).equals(fresh),"non-UTF8 candidate "+p);
 const oldSha=git(["rev-parse","HEAD:"+p],{encoding:"utf8"}).trim();
 const newSha=git(["hash-object","--no-filters","--stdin"],{input:fresh,encoding:"utf8"}).trim();
 const record={path:p,oldSha,newSha,oldLength:a.length,newLength:b.length,edits:edits(a,b)};
 assert.notEqual(newSha,oldSha);
 assert(JSON.stringify(record).length<=160000,"candidate record too large: "+p);
 records.push(record);
}
const header={schema:"mdse-candidate-delta/1",base,version:"0.20.66",files:records.length,
 productionQualified:false,authorizesWrite:false};
assert(JSON.stringify(records).length<=300000,"candidate delta transport too large");
console.log("MDSE-CANDIDATE-HEADER:"+JSON.stringify(header));
for(const r of records)console.log("MDSE-CANDIDATE-DELTA:"+JSON.stringify(r));
console.log("MDSE-CANDIDATE-END:"+base);


// Transport full verified bytes as a read-only CI artifact. No Git writes,
// credentials, commit, deployment, or production-vault data.
assert.equal(process.env.GITHUB_ACTIONS,"true");
assert(process.env.RUNNER_TEMP,"Missing runner temp");
const artifact=path.join(process.env.RUNNER_TEMP,"mdse-core-candidate-exact");
assert(!fs.existsSync(artifact),"Candidate artifact directory already exists");
fs.mkdirSync(artifact);
const payload=path.join(artifact,"files");
fs.mkdirSync(payload);
const manifest={...header,transport:"full-utf8-bytes",records:records.map(({edits,...r})=>r)};
for(const r of manifest.records){
 const bytes=fs.readFileSync(r.path);
 const target=path.join(payload,r.path);
 fs.mkdirSync(path.dirname(target),{recursive:true});
 fs.writeFileSync(target,bytes,{flag:"wx"});
 assert.equal(git(["hash-object","--no-filters","--stdin"],{input:fs.readFileSync(target),encoding:"utf8"}).trim(),r.newSha,r.path);
}
fs.writeFileSync(path.join(artifact,"manifest.json"),JSON.stringify(manifest,null,2)+"\n",{flag:"wx"});
console.log("MDSE-EXACT-BYTE-ARTIFACT: "+manifest.records.length+" verified files; no production qualification");
