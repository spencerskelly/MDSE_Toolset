// Verify the full-byte CI candidate against a clean ordinary checkout.
// This is a review helper: it never modifies the index, worktree or refs.
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";

const allowed=new Set([
 "tools/core/src/transaction_evidence.ts","tools/core/src/workspace_coordination.ts",
 "tools/workbench/manifest.json","tools/testbench/manifest.json",
 "tools/workbench/dist/plugin/manifest.json","tools/testbench/dist/plugin/manifest.json",
 "tools/workbench/dist/plugin/main.js","tools/testbench/dist/plugin/main.js",
 "tools/workbench/dist/mdse_workbench.html","tools/importer/dist/mdse_importer.html",
 "tools/importer/version.json","package.json","package-lock.json","CHANGELOG.md",
 "docs/TOOLSET_UPDATE.md","testing/acceptance/windows-durability-routes.json"
]);
const git=(args,opts={})=>execFileSync("git",args,{maxBuffer:32*1024*1024,...opts});
const hash=bytes=>git(["hash-object","--no-filters","--stdin"],{input:bytes,encoding:"utf8"}).trim();
assert.equal(process.argv.length,3,"Usage: node verify-core-candidate.mjs <extracted-artifact-directory>");
const artifact=path.resolve(process.argv[2]);
const manifest=JSON.parse(fs.readFileSync(path.join(artifact,"manifest.json"),"utf8"));
assert.equal(manifest.schema,"mdse-candidate-delta/1");
assert.equal(manifest.transport,"full-utf8-bytes");
assert.equal(manifest.version,"0.20.66");
assert.equal(manifest.productionQualified,false);
assert.equal(manifest.authorizesWrite,false);
assert.match(manifest.base,/^[0-9a-f]{40}$/);
assert.equal(manifest.files,allowed.size);
assert(Array.isArray(manifest.records));
assert.equal(manifest.records.length,allowed.size);
assert.equal(git(["status","--porcelain"],{encoding:"utf8"}).trim(),"","Require clean checkout; extract artifact outside repository");
const head=git(["rev-parse","HEAD"],{encoding:"utf8"}).trim();
const branch=git(["branch","--show-current"],{encoding:"utf8"}).trim();
assert.equal(branch,"implementation/approved-alignment-20261206","Review branch only");
const seen=new Set();
for(const r of manifest.records){
 assert(allowed.has(r.path)&&!seen.has(r.path),"Unexpected or duplicate path: "+r.path);
 seen.add(r.path);
 assert.match(r.oldSha,/^[0-9a-f]{40}$/);
 assert.match(r.newSha,/^[0-9a-f]{40}$/);
 assert.notEqual(r.oldSha,r.newSha);
 const old=git(["show","HEAD:"+r.path]);
 const fresh=fs.readFileSync(path.join(artifact,"files",r.path));
 const a=old.toString("utf8"),b=fresh.toString("utf8");
 assert(Buffer.from(a).equals(old)&&Buffer.from(b).equals(fresh),"Non-UTF8: "+r.path);
 assert.equal(a.length,r.oldLength,r.path);
 assert.equal(b.length,r.newLength,r.path);
 assert.equal(hash(old),r.oldSha,"Old blob mismatch: "+r.path);
 assert.equal(hash(fresh),r.newSha,"New blob mismatch: "+r.path);
 console.log("Verified "+r.path+" "+r.newSha);
}
assert.equal(seen.size,allowed.size);
console.log(JSON.stringify({verified:seen.size,head,ciBase:manifest.base,version:manifest.version,productionQualified:false,authorizesWrite:false}));
