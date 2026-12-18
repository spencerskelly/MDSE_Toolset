// Synthetic CI loading test only; NOT a trusted production loader.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {createHash} from "node:crypto";
import {createRequire} from "node:module";
import {performance} from "node:perf_hooks";
export function runLoadTests(binary,expectedHash){
assert.equal(process.platform,"win32");assert.equal(process.arch,"x64");
assert.match(expectedHash,/^[a-f0-9]{64}$/);
const expected={platform:"win32",arch:"x64",contractVersion:1,minimumNapi:8,sha256:expectedHash};
function check(file,manifest){
 assert.equal(manifest.platform,process.platform,"unsupported platform");
 assert.equal(manifest.arch,process.arch,"unsupported architecture");
 assert.equal(manifest.contractVersion,1,"wrong contract");
 assert.equal(manifest.minimumNapi,8,"wrong minimum API");
 assert(Number(process.versions.napi)>=manifest.minimumNapi,"unsupported API");
 const s=fs.lstatSync(file);assert(s.isFile()&&!s.isSymbolicLink(),"unsafe artifact");
 const digest=createHash("sha256").update(fs.readFileSync(file)).digest("hex");
 assert.equal(digest,manifest.sha256,"artifact digest mismatch");
}
const cases=[];
for(const [label,manifest,pattern] of [
 ["wrong-platform",{...expected,platform:"linux"},/unsupported platform/],
 ["wrong-architecture",{...expected,arch:"arm64"},/unsupported architecture/],
 ["wrong-contract",{...expected,contractVersion:2},/wrong contract/],
 ["wrong-digest",{...expected,sha256:"0".repeat(64)},/artifact digest mismatch/]
]){
 assert.throws(()=>check(binary,manifest),pattern);cases.push(label+": refused");
}
assert.throws(()=>check(binary+".missing",expected),/ENOENT/);cases.push("missing-binary: refused");
check(binary,expected);
const start=performance.now();
const addon=createRequire(import.meta.url)(path.resolve(binary));
const loadMs=performance.now()-start;
const info=addon.info();
assert.deepEqual(info,{contractVersion:1,minimumNapi:8,runtimeNapi:Number(process.versions.napi),
 platform:"win32",arch:"x64",syntheticOnly:true,authorizesWrite:false});
cases.push("node-api-load: passed");
assert.throws(()=>addon.probe("C:\\arbitrary"),/no arguments accepted/);
cases.push("arbitrary-path: refused");
const probeMs=[];
for(let i=0;i<5;i++){
 const t=performance.now();
 assert.deepEqual(addon.probe(),{flushSucceeded:true,identityMatched:true,cleanupSucceeded:true,
 syntheticOnly:true,productionQualified:false,powerLossQualified:false});
 probeMs.push(performance.now()-t);
}
cases.push("native-flush-and-identity-five-repetitions: passed");
assert.throws(()=>addon.identityMatrix("C:\\arbitrary"),/no arguments accepted/);
const identityCases=addon.identityMatrix();
assert.deepEqual(identityCases,[
 "root flush: passed","bound child flush: passed","wrong root: refused","wrong identity: refused",
 "missing: refused","case alias: refused","traversal: refused","absolute: refused",
 "file instead of directory: refused","missing provider: refused","replaced directory: refused",
 "fresh binding after explicit re-observation: passed","reparse directory: refused","source content retained: passed"
]);
cases.push("fixture-bound-identity-matrix: passed");
return {schema:"mdse-native-addon-spike/1",syntheticOnly:true,authorizesWrite:false,
 productionQualified:false,powerLossQualified:false,binarySha256:expectedHash,versions:process.versions,
 info,loadMs,probeMs,cases,identityCases};
}
