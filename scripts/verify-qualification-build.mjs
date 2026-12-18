/* Verify qualification artifacts, then optionally create a NEW disposable fixture.
 * No live vault, Git mutation, or production authorization. */
import {readFileSync,lstatSync,realpathSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {join,relative,isAbsolute} from "node:path";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import assert from "node:assert/strict";
const root=realpathSync(fileURLToPath(new URL("../",import.meta.url)));
const pin=JSON.parse(readFileSync(join(root,"testing/acceptance/qualification-build.json"),"utf8"));
const git=(...args)=>execFileSync("git",["-C",root,...args],{encoding:"utf8",stdio:["ignore","pipe","pipe"]}).trim();
const paths=["tools/importer/dist/mdse_importer.html","tools/workbench/dist/mdse_workbench.html",...["workbench","testbench"].flatMap(t=>["main.js","manifest.json","styles.css"].map(f=>"tools/"+t+"/dist/plugin/"+f))];
assert.equal(pin.schema,1);assert.equal(pin.artifacts.length,paths.length);
assert.deepEqual(pin.artifacts.map(a=>a.path).sort(),paths.sort());
for(const id of [pin.sourceCommit,pin.artifactCommit]){assert.match(id,/^[a-f0-9]{40}$/);assert.equal(git("cat-file","-t",id),"commit");}
git("merge-base","--is-ancestor",pin.sourceCommit,pin.artifactCommit);
git("merge-base","--is-ancestor",pin.artifactCommit,"HEAD");
const manifest=[];
for(const a of pin.artifacts){
 assert.match(a.blob,/^[a-f0-9]{40}$/);
 assert.equal(git("rev-parse",pin.artifactCommit+":"+a.path),a.blob,"Pinned Git blob differs");
 const path=join(root,a.path),st=lstatSync(path),r=relative(root,realpathSync(path));
 assert.ok(st.isFile()&&!st.isSymbolicLink()&&!r.startsWith("..")&&!isAbsolute(r),"Unsafe local artifact");
 assert.equal(git("hash-object","--no-filters","--",path),a.blob,"Local artifact bytes differ: "+a.path);
 manifest.push({path:a.path,blob:a.blob,sha256:createHash("sha256").update(readFileSync(path)).digest("hex")});
}
assert.equal(JSON.parse(readFileSync(join(root,"package.json"),"utf8")).version,pin.toolset);
assert.equal(JSON.parse(readFileSync(join(root,"tools/workbench/dist/plugin/manifest.json"),"utf8")).version,pin.workbench);
assert.equal(JSON.parse(readFileSync(join(root,"tools/testbench/dist/plugin/manifest.json"),"utf8")).version,pin.testbench);
console.log(JSON.stringify({qualification:pin.qualification,sourceCommit:pin.sourceCommit,artifactCommit:pin.artifactCommit,checkout:git("rev-parse","HEAD"),artifacts:manifest},null,2));
if(process.argv.includes("--create-fixture")){
 // Fixture includes synthetic source data only; use the already verified artifacts.
 execFileSync(process.execPath,[join(root,"scripts/create-desktop-acceptance-fixture.mjs")],{cwd:root,stdio:"inherit"});
}
