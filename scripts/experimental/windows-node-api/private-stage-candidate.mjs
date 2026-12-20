// CI only: patch the disposable candidate AFTER its versioned artifact export.
// No changes to the review checkout or any real workspace.
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import {execFileSync,spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {assertCurrentCandidate} from "./current-candidate-context.mjs";
const [binary,hash,...extra]=process.argv.slice(2);
const current=extra.length===1&&extra[0]==="--current-source";
assert(current||extra.length===0,"Unsupported candidate mode");
assert.equal(process.platform,"win32");
assert.equal(process.env.GITHUB_ACTIONS,"true");
assert.match(hash,/^[a-f0-9]{64}$/);
assert.equal(createHash("sha256").update(fs.readFileSync(binary)).digest("hex"),hash);
const root=process.cwd();
assert(path.basename(root).startsWith("mdse-provider-core-candidate-"));
assert(fs.statSync(path.join(root,".git")).isFile());
assert.equal(execFileSync("git",["branch","--show-current"],{encoding:"utf8"}).trim(),"");
if(current)assertCurrentCandidate("stage");
else{
 assert.equal(JSON.parse(fs.readFileSync("package.json","utf8")).version,"0.20.66");
 assert(fs.existsSync(path.join(process.env.RUNNER_TEMP,"mdse-core-candidate-exact","manifest.json")));
}
function edit(file,changes){
 let s=fs.readFileSync(file,"utf8");
 for(const [a,b] of changes){assert.equal(s.split(a).length,2,"Changed anchor: "+a);s=s.replace(a,b);}
 fs.writeFileSync(file,s);
}
if(!current)edit("scripts/isolated-stage-host.mjs",[
 ['const gitDir=realpathSync(git(["rev-parse","--absolute-git-dir"]).trim()),base=join(gitDir,"mdse-private-stage");',
  'const gitDir=fs.realpathSync.native(git(["rev-parse","--absolute-git-dir"]).trim()),base=join(gitDir,"mdse-private-stage");'],
 ['function syncDir(p){const fd=openSync(p,"r");try{fsyncSync(fd);}finally{closeSync(fd);}}\nfunction safeDir(p){',
  'function safeDir(p,syncDir,provider){'],
 ['if(!existsSync(p)){mkdirSync(p,{mode:0o700});syncDir(dirname(p));}',
  'if(!existsSync(p)){syncDir(dirname(p));mkdirSync(p,{mode:0o700});syncDir(dirname(p));provider?.registerCreatedDirectory(p);}'],
 ['if(!st.isDirectory()||st.isSymbolicLink())throw Error("Unsafe local staging directory");',
  'if(!st.isDirectory()||st.isSymbolicLink())throw Error("Unsafe local staging directory");syncDir(p);'],
 ['function exclusive(p,bytes){\n const fd=',
  'function exclusive(p,bytes,syncDir){\n syncDir(dirname(p));const fd='],
 ['export function isolatedStageHost(root,{planPath,validate}){',
  'export function isolatedStageHost(root,{planPath,validate,directoryProvider}){'],
 [' assertDirectoryDurability(fs,gitDir); // private preparation needs durable intent\n safeDir(base);',
  ' if(directoryProvider&&!sameGitDirectory(fs,directoryProvider.canonicalRoot,gitDir))throw Error("Private stage provider root mismatch");\n const syncDir=p=>{if(directoryProvider&&!sameGitDirectory(fs,directoryProvider.canonicalRoot,gitDir))throw Error("Private stage provider root mismatch");assertDirectoryDurability(fs,p,directoryProvider);};\n syncDir(gitDir); // private preparation needs durable intent\n safeDir(base,syncDir,directoryProvider);'],
 ['   assertDirectoryDurability(fs,opDir(approved.id));','   syncDir(opDir(approved.id));'],
 ['   exclusive(dest,body);','   exclusive(dest,body,syncDir);'],
 ['   mkdirSync(opDir(intent.id),{mode:0o700});syncDir(base);exclusive(record(intent.id,"intent"),JSON.stringify(intent));},',
  '   syncDir(base);const dir=opDir(intent.id);mkdirSync(dir,{mode:0o700});syncDir(base);directoryProvider?.registerCreatedDirectory(dir);syncDir(dir);exclusive(record(intent.id,"intent"),JSON.stringify(intent),syncDir);},'],
 ['   const bytes=readIndex();exclusive(privateIndex,bytes);','   syncDir(opDir(id));const bytes=readIndex();exclusive(privateIndex,bytes,syncDir);'],
 ['   git(["update-index","-z","--index-info"],','   syncDir(opDir(id));git(["update-index","-z","--index-info"],'],
 ['   const fd=openSync(privateIndex,"r");try{fsyncSync(fd);}finally{closeSync(fd);}syncDir(opDir(id));',
  '   syncDir(opDir(id));\n   const prior=stageRead(privateIndex),identity=lstatSync(privateIndex,{bigint:true});\n   if(prior===null||!identity.isFile()||identity.isSymbolicLink()||identity.nlink!==1n||identity.ino===0n||existsSync(privateIndex+".lock"))throw Error("Private index unavailable or unsafe before flush");\n   const sameIdentity=s=>s.isFile()&&!s.isSymbolicLink()&&s.nlink===1n&&s.dev===identity.dev&&s.ino===identity.ino&&s.size===identity.size&&s.mtimeNs===identity.mtimeNs&&s.ctimeNs===identity.ctimeNs;\n   const fd=openSync(privateIndex,"r+"); // Existing private file only; no creation, truncation or data write.\n   try{if(!sameIdentity(fs.fstatSync(fd,{bigint:true})))throw Error("Private index identity changed before file flush");\n    try{fsyncSync(fd);}catch(e){console.error("MDSE-STAGE-INDEX-FLUSH "+JSON.stringify({id,code:e.code,reason:e.message}));throw e;}\n    if(!sameIdentity(fs.fstatSync(fd,{bigint:true})))throw Error("Private index identity changed after file flush");\n   }finally{closeSync(fd);}\n   syncDir(opDir(id));const after=stageRead(privateIndex);\n   if(after===null||!after.equals(prior)||!sameIdentity(lstatSync(privateIndex,{bigint:true}))||existsSync(privateIndex+".lock"))throw Error("Private index changed during durable flush");\n   console.log("MDSE-STAGE-INDEX-FLUSH passed "+id);'],
 ['finish:async outcome=>exclusive(record(outcome.id,"outcome"),JSON.stringify(outcome)),',
  'finish:async outcome=>exclusive(record(outcome.id,"outcome"),JSON.stringify(outcome),syncDir),']
]);
const testFile="tools/core/test/isolated_stage.test.mjs";
const original=fs.readFileSync(testFile,"utf8");
const titles=[...original.matchAll(/^test\("([^"]+)",async t=>/gm)].map(m=>m[1]);
assert.equal(titles.length,8,"Expected eight real staging cases");
const prelude=[
 'import {createRequire} from "node:module";',
 'import {createHash} from "node:crypto";',
 'const nativeBinary=process.env.MDSE_SYNTHETIC_STAGE_BINARY,nativeHash=process.env.MDSE_SYNTHETIC_STAGE_SHA256;',
 'assert.equal(createHash("sha256").update(fs.readFileSync(nativeBinary)).digest("hex"),nativeHash);',
 'const addon=createRequire(import.meta.url)(nativeBinary);',
 'assert.equal(addon.info().syntheticOnly,true);'
].join("\n");
edit(testFile,[
 ['const policy={roots:',prelude+'\nconst policy={roots:'],
 ['const root=mkdtempSync(join(tmpdir(),"mdse-private-stage-"));t.after(()=>rmSync(root,{recursive:true,force:true}));',
  'const root=addon.createCoreFixture();assert.equal(fs.realpathSync(root),root);assert.equal(fs.realpathSync(join(root,"..")),fs.realpathSync(tmpdir()));t.after(()=>rmSync(root,{recursive:true,force:true}));'],
 [current?' const host=bound?isolatedStageHost(canonical,{planPath,validate,desktopHost}):isolatedStageHost(root,{planPath,validate});':' const host=isolatedStageHost(root,{planPath,validate});',
  ' const canonicalFixture=fs.realpathSync.native(root),canonicalGit=fs.realpathSync.native(join(root,".git"));\n assert.equal(nodePath.relative(canonicalFixture,canonicalGit),".git");\n const gitReported=git("rev-parse","--absolute-git-dir");\n console.log("MDSE-STAGE-BINDING "+JSON.stringify({root,canonicalFixture,canonicalGit,gitReported,gitNative:fs.realpathSync.native(gitReported)}));\n addon.registerCoreDirectory(".git");\n try{addon.flushCoreDirectory(".git");console.log("MDSE-STAGE-DIRECT-GIT-FLUSH passed");}catch(e){console.error("MDSE-STAGE-DIRECT-GIT-FLUSH refused: "+e.message);throw e;}\n const relative=p=>{const native=fs.realpathSync.native(p),rel=nodePath.relative(canonicalFixture,native).split(nodePath.sep).join("/");assert(/^\\.git(?:\\/mdse-private-stage(?:\\/private-stage-00000[1-6])?)?$/.test(rel),"Native fixture directory outside allowlist: "+rel);return rel;};\n const flushes=[];\n const directoryProvider=Object.freeze({canonicalRoot:canonicalGit,registerCreatedDirectory(p){const rel=relative(p);try{addon.registerCoreDirectory(rel);}catch(e){console.error("MDSE-STAGE-REGISTER "+JSON.stringify({rel,reason:e.message}));throw e;}},flushDirectory(p){let rel=null;try{rel=relative(p);addon.flushCoreDirectory(rel);flushes.push(rel);}catch(e){console.error("MDSE-STAGE-FLUSH "+JSON.stringify({path:p,rel,reason:e.message}));throw Object.assign(e,{code:"MDSE_NATIVE_REFUSED"});}}});\n assert.throws(()=>isolatedStageHost(root,{planPath,validate}),/directory durability unavailable/);\n assert(!existsSync(join(root,".git","mdse-private-stage")));\n assert.throws(()=>isolatedStageHost(root,{planPath,validate,directoryProvider:{...directoryProvider,canonicalRoot:root}}),/provider root mismatch/);\n const host=isolatedStageHost(root,{planPath,validate,directoryProvider});\n assert(flushes.includes(".git")&&flushes.includes(".git/mdse-private-stage"));'],
 [current?'return {root,git,plan,host,lease,base,events};':'return {root,git,plan,host,lease,base};','return {root,git,plan,host,lease,base,flushes};']
]);
fs.appendFileSync(testFile,[
 '',
 'test("native replaced staging root refuses intent",async t=>{',
 ' const f=await fixture(t),idx=readFileSync(join(f.root,".git","index")),working=readFileSync(join(f.root,path));',
 ' const base=join(f.root,".git","mdse-private-stage"),retained=base+"-retained";',
 ' fs.renameSync(base,retained);mkdirSync(base);',
 ' try{',
 '  await assert.rejects(prepareIsolatedStage(f.host,f.plan,policy,f.lease()),/MDSE_NATIVE_REFUSED/);',
 '  assert.deepEqual(fs.readdirSync(base),[]);assert.deepEqual(fs.readdirSync(retained),[]);',
 '  assert.deepEqual(readFileSync(join(f.root,".git","index")),idx);assert.deepEqual(readFileSync(join(f.root,path)),working);',
 '  assert.equal(await f.host.lease.read(),null);',
 ' }finally{fs.rmdirSync(base);fs.renameSync(retained,base);}',
 '});',''
].join("\n"));
titles.push("native replaced staging root refuses intent");
const results=[];
for(const title of titles){
 const result=spawnSync(process.execPath,["--no-warnings","--test","--test-name-pattern=^"+title+"$",testFile],{
  encoding:"utf8",env:{...process.env,MDSE_SYNTHETIC_STAGE_BINARY:path.resolve(binary),MDSE_SYNTHETIC_STAGE_SHA256:hash},timeout:60000,maxBuffer:8*1024*1024});
 console.log(result.stdout);if(result.stderr)console.error(result.stderr);
 const passed=!result.error&&result.status===0&&/# pass 1(?:\r?\n)/.test(result.stdout??"")&&/# fail 0(?:\r?\n)/.test(result.stdout??"");
 results.push({title,passed,status:result.status,signal:result.signal,error:result.error?.message??null});
}
console.log(JSON.stringify({schema:"mdse-native-private-stage-candidate/1",cases:results,binarySha256:hash,syntheticOnly:true,authorizesInstall:false,productionQualified:false,leaseDurabilityQualified:false,gitObjectDurabilityQualified:false}));
assert.equal(results.length,9);
assert(results.every(r=>r.passed),"Native staging failures: "+results.filter(r=>!r.passed).map(r=>r.title).join("; "));
