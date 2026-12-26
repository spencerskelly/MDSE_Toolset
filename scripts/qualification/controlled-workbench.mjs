// Qualification fixture only. Executes the exact compiled Workbench in a
// minimal Obsidian adapter against disposable real files and local Git.
// Never accepts an existing vault, loads a provider from settings, tests
// against private data, or confers installation/release authority.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import vm from "node:vm";
import assert from "node:assert/strict";
import * as crypto from "node:crypto";
import * as cp from "node:child_process";
import {createRequire} from "node:module";
import {withExtRef,extRefsOf} from "../../tools/workbench/src/ext_files.ts";
import {redlineCompletedRef,redlineWorkingCopies} from "../../tools/workbench/src/redlines.ts";
import {workspaceEnrollmentHost} from "../workspace-enrollment.mjs";
import {transactionEvidenceStore} from "../../tools/core/src/transaction_evidence.ts";
import {WORKSPACE_LEASE_PATH,workspaceCoordination,resolveDesktopDirectoryPort} from "../../tools/core/src/workspace_coordination.ts";

const sha = b=>crypto.createHash("sha256").update(b).digest("hex");
const runtimeURL=new URL("../../tools/workbench/dist/plugin/main.js",import.meta.url);
const versionURL=new URL("../../tools/workbench/manifest.json",import.meta.url);
const missing=e=>e?.code==="ENOENT";
const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aK8sAAAAASUVORK5CYII=","base64");

// This adapter substitutes Obsidian's filesystem/index boundary only. The
// real bundled plugin owns all authorization-independent coordination,
// redline planning, provenance, journal, compare and verification calls.
// There is no patching or replacement of production mutation methods.
function fileAdapter(root){
 const absolute=rel=>{
  if(typeof rel!=="string"||!rel||rel.split("/").some(x=>!x||x==="."||x===".."||/[\\:\x00-\x1f]/.test(x)))throw Error("Invalid fixture path");
  return path.join(root,...rel.split("/"));
 };
 const file=rel=>{try{const s=fs.lstatSync(absolute(rel));if(s.isSymbolicLink())throw Error("Unexpected alias in fixture");return {path:rel,extension:s.isFile()?path.extname(rel).slice(1):undefined};}catch(e){if(missing(e))return null;throw e;}};
 const read=async f=>fs.readFileSync(absolute(f.path),"utf8");
 return {
  adapter:{getBasePath:()=>root,basePath:root,exists:async rel=>!!file(rel),read:async rel=>fs.readFileSync(absolute(rel),"utf8")},
  getAbstractFileByPath:file,
  getMarkdownFiles:()=>listFiles(root).filter(p=>p.endsWith(".md")&&!p.startsWith(".git/")).map(file),
  read,
  createFolder:async rel=>fs.mkdirSync(absolute(rel)),
  create:async(rel,text)=>{fs.writeFileSync(absolute(rel),text,{flag:"wx"});return file(rel);},
  delete:async f=>fs.unlinkSync(absolute(f.path)),
  process:async(f,fn)=>{const current=await read(f),next=fn(current);fs.writeFileSync(absolute(f.path),next);return next;},
 };
}
function loadCompiledPlugin(cacheRoot,fixtureEnv){
 const bytes=fs.readFileSync(runtimeURL),version=JSON.parse(fs.readFileSync(versionURL,"utf8")).version;
 assert.match(bytes.toString("utf8").split("\n")[0],new RegExp("Workbench "+version.replaceAll(".","\\.")));
 const obsidian={Plugin:class{},ItemView:class{},PluginSettingTab:class{},FuzzySuggestModal:class{},Modal:class{}};
 const modules={obsidian,fs,path,os,crypto,child_process:cp};
 const context={module:{exports:{}},console,require(name){
   if(Object.hasOwn(modules,name))return modules[name];
   // Vendored SQL.js may use node:url only for its loader; no network.
   if(name==="url")return createRequire(import.meta.url)(name);
   throw Error("Unexpected fixture runtime import: "+name);
  },crypto:crypto.webcrypto,process:{platform:process.platform,arch:process.arch,pid:process.pid,versions:process.versions,env:{...fixtureEnv,LOCALAPPDATA:cacheRoot,XDG_CACHE_HOME:cacheRoot}},
  TextEncoder,TextDecoder,Uint8Array,ArrayBuffer,DataView,Buffer,URL,URLSearchParams,structuredClone,setTimeout,clearTimeout,setInterval,clearInterval,atob,btoa,
 };
 vm.runInNewContext(bytes.toString("utf8"),context,{filename:"compiled-workbench-main.js",timeout:30000});
 const plugin=new context.module.exports();
 return {plugin,artifact:{version,sha256:sha(bytes)}};
}
const listFiles=(dir,rel="")=>fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?listFiles(path.join(dir,e.name),rel+e.name+"/"):[rel+e.name]).sort();
const inventory=dir=>Object.fromEntries(listFiles(dir).map(p=>[p,sha(fs.readFileSync(path.join(dir,p)))]));
const allCompleted=root=>{
 const rows=transactionEvidenceStore(fs,path,root).inspect();
 assert(rows.length>=2);assert(rows.every(r=>r.state==="completed"),JSON.stringify(rows));
 assert(!fs.existsSync(path.join(root,WORKSPACE_LEASE_PATH)),"lease left behind");
 return rows.length;
};

export async function runControlledWorkbenchQualification({bindHost,retainOnFailure=false}={}){
 if(process.platform==="win32"&&typeof bindHost!=="function")throw Error("Explicit native synthetic host required for Windows controlled-operation qualification");
 const fixture=fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(),"mdse-controlled-qualification-")));
 const vault=path.join(fixture,"Vault"),output=path.join(fixture,"Redlines"),drawings=path.join(fixture,"Drawings"),cache=path.join(fixture,"Cache");
 for(const p of [vault,output,drawings,cache])fs.mkdirSync(p);
 let passed=false,plugin;
 try{
  const uid="20261223000000000aaaaaaaaaaaaa",partUid="20261223000100000bbbbbbbbbbbbb",guid="20261223000200000ccccccccccccc",author="synthetic----",created="2026-12-23T00:02:00Z",flowId="RDL-2612-0001";
  const notePath="Engineering/SYN-001 A.md",sourceName="SYN-001 A.png",drawing=path.join(drawings,sourceName);
  const env={...process.env};
  for(const key of Object.keys(env))if(/^GIT_/i.test(key))delete env[key];
  Object.assign(env,{GIT_CONFIG_NOSYSTEM:"1",GIT_CONFIG_GLOBAL:process.platform==="win32"?"NUL":"/dev/null",GIT_TERMINAL_PROMPT:"0",GCM_INTERACTIVE:"Never",LOCALAPPDATA:cache,XDG_CACHE_HOME:cache});
  const git=(...a)=>cp.execFileSync("git",a,{cwd:vault,stdio:"pipe",env,timeout:15000,windowsHide:true});
  git("init","--initial-branch=fixture","--template=");git("config","user.name","Synthetic");git("config","user.email","synthetic@example.invalid");git("config","core.autocrlf","false");git("config","commit.gpgsign","false");git("config","core.fsmonitor","false");git("config","core.hooksPath",path.join(fixture,"NoHooks"));assert.equal(git("remote").length,0);
  fs.writeFileSync(path.join(vault,".vault.yaml"),"vault_uid: "+uid+"\nauthor: "+author+"\ncollaboration: git\n");
  fs.writeFileSync(path.join(vault,".mdse-workspace.json"),JSON.stringify({schema:1,mode:"managed",vaultUid:uid,enrollmentId:"synthetic-enrollment-1"})+"\n");
  fs.writeFileSync(path.join(vault,".gitignore"),".mdse/\n_ops/\nRedlines/\n");
  fs.mkdirSync(path.join(vault,"Engineering"));fs.writeFileSync(drawing,png);
  const source={kind:"drawing",root:"drawings",file:sourceName,rev:"A",sha256:sha(png),size:png.length,mtime:0,added:created,by:author};
  const note=withExtRef("---\ntype: Object\nsubtype: part\nid: OBJ-00001\nuid: "+partUid+"\npartNumber: SYN-001\nrevision: A\nstatus: Production\n---\n# Synthetic baseline\n\n## SysML v2\n\n```sysml\npart def SYN;\n```\n",source);
  const noteFile=path.join(vault,notePath);fs.writeFileSync(noteFile,note);
  git("add",".");git("commit","-m","Synthetic test baseline");
  const desktopHost=bindHost?await bindHost({vault,output}):undefined;
  const enroll=workspaceEnrollmentHost(vault,{desktopHost}),preview=await enroll.preview("fixture","SYNTHETIC-APPROVAL");
  assert.equal((await enroll.apply(preview,"fixture","SYNTHETIC-APPROVAL")).state,"applied");
  const loaded=loadCompiledPlugin(cache,env);plugin=loaded.plugin;
  plugin.app={vault:fileAdapter(vault),workspace:{getLeaf:()=>({openFile:async f=>{opened=f.path;}})}};
  plugin.settings.extRoots=[{name:"drawings",kind:"drawing",path:drawings},{name:"redlines",kind:"drawing",path:output}];
  await plugin.initPersonalContext();assert.equal(plugin.author,author);
  const record={flow:"RDL",flowId,guid,author,created,pick:notePath,status:"open",vals:{"rs.stmt":"Synthetic correction","d.summary":"Synthetic editor revision witness"}};
  let opened=null;
  const beforeUnbound=inventory(vault);
  if(process.platform==="win32"){
   // The unbound ordinary compiled plugin must refuse BEFORE filesystem changes.
   await assert.rejects(plugin.confirmRedlineCopy(record,source,note),/MDSE_WINDOWS_HOST_UNBOUND|Trusted Windows directory host unavailable/);
   assert.deepEqual(inventory(vault),beforeUnbound);
  }
  plugin.desktopDirectoryHost=desktopHost;
  const working=await plugin.confirmRedlineCopy(record,source,note);
  assert.equal(working.reused,false);
  const copyFile=path.join(vault,working.path);
  assert.equal(sha(fs.readFileSync(copyFile)),source.sha256);
  assert.equal(redlineWorkingCopies(fs.readFileSync(noteFile,"utf8")).length,1);
  allCompleted(vault);
  record.vals["m.link"]=working.path;
  await plugin.openRedlineCopy(record);assert.equal(opened,working.path);
  // Editor fixture modifies only the working copy; does not claim Inkling UI.
  const edited=Buffer.concat([png,Buffer.from("synthetic editor revision witness")]);fs.writeFileSync(copyFile,edited);
  const saved=fs.readFileSync(noteFile,"utf8");
  // Fail on the actual Obsidian write boundary after external creation but
  // before processing the note. Leave the real prepared journal intact.
  const realProcess=plugin.app.vault.process;
  plugin.app.vault.process=async()=>{throw Error("Synthetic interrupted editor write");};
  await assert.rejects(plugin.exportRedline(record),/held; preserve prepared evidence.*Synthetic interrupted editor write/);
  plugin.app.vault.process=realProcess;
  assert.equal(fs.readFileSync(noteFile,"utf8"),saved);
  assert.equal(sha(fs.readFileSync(drawing)),source.sha256);
  assert.deepEqual(listFiles(output),["SYN-001/SYN-001 DWG A RL1.png"]);
  assert.equal(sha(fs.readFileSync(path.join(output,"SYN-001","SYN-001 DWG A RL1.png"))),sha(edited));
  const store=transactionEvidenceStore(fs,path,vault),held=store.inspect().find(r=>r.state==="review");
  assert(held,"interruption must leave nonterminal transaction");
  const snapshot=inventory(vault),externalSnapshot=inventory(output);
  await assert.rejects(plugin.exportRedline(record),/Unresolved|held|review/i);
  assert.deepEqual(inventory(vault),snapshot,"retry must not alter held evidence");
  assert.deepEqual(inventory(output),externalSnapshot,"retry must not allocate second export");
  // Controlled terminal recovery: exercise the actual candidate store under
  // a fresh native-bound lease and distinct, synthetic reviewer approval.
  // THIS IS TEST AUTHORITY ONLY. No production recovery entrypoint is added.
  const observed=await plugin.inspectTransactionEvidence(held.id);
  assert.equal(observed.eligibility.state,"eligible");
  assert.equal(observed.eligibility.disposition,"accept-before");
  const port=resolveDesktopDirectoryPort(fs,path,vault,"vault",process.platform,desktopHost);
  const reviewStore=transactionEvidenceStore(fs,path,vault,port);
  const approved=await reviewStore.previewTerminal(held.id);
  await assert.rejects(reviewStore.recordTerminal(held.id,approved,"fixture-reviewer","Synthetic unauthorized attempt",async()=>{throw Error("Recovery reviewer refused");}),/reviewer refused/);
  assert.deepEqual(inventory(vault),snapshot);
  const coordination=workspaceCoordination(fs,path,vault,port);
  await coordination.run("fixture-reviewer","qualified-fixture-recovery",async()=>{
   const lease=await coordination.store.read();assert.equal(lease.actor,"fixture-reviewer");
   const authority=async()=>{
    assert.equal(JSON.stringify(await coordination.store.read()),JSON.stringify(lease));
    assert.equal(fs.readFileSync(noteFile,"utf8"),saved);
    git("check-ignore","--no-index","--","_ops/Transactions/"+held.id+"/resolution.json");
    assert.equal(git("ls-files","--","_ops/Transactions").length,0);
   };
   const terminal=await reviewStore.recordTerminal(held.id,approved,"fixture-reviewer","Synthetic test approval of exact before-state; no production authority",authority);
   assert.equal(terminal.disposition,"accept-before");assert.equal(terminal.sourceWrites,false);
   await authority();
  });
  assert.equal(reviewStore.inspect().find(r=>r.id===held.id).state,"recovered");
  assert.equal(fs.readFileSync(noteFile,"utf8"),saved);
  assert.equal(fs.existsSync(path.join(vault,WORKSPACE_LEASE_PATH)),false);
  const completed=await plugin.exportRedline(record);
  assert.equal(completed.file,"SYN-001/SYN-001 DWG A RL1.png");
  assert.equal(completed.removed,false);
  const final=fs.readFileSync(noteFile,"utf8"),ref=redlineCompletedRef(final,guid);
  assert.equal(ref.sha256,sha(edited));assert.equal(ref.baseline,"A");
  assert(extRefsOf(final).some(e=>e.ref.root==="drawings"&&e.ref.sha256===source.sha256));
  assert.equal(sha(fs.readFileSync(drawing)),source.sha256);assert.equal(sha(fs.readFileSync(copyFile)),sha(edited));
  assert.deepEqual(inventory(output),externalSnapshot);
  const beforeReconcile=inventory(vault);
  const reconciled=await plugin.exportRedline(record,true);
  assert.equal(reconciled.file,completed.file);
  assert.deepEqual(inventory(vault),beforeReconcile);
  assert.deepEqual(inventory(output),externalSnapshot);
  assert.equal(reviewStore.inspect().filter(r=>r.state==="review").length,0);
  assert.equal(reviewStore.inspect().filter(r=>r.state==="recovered").length,1);
  assert.equal(fs.existsSync(path.join(vault,WORKSPACE_LEASE_PATH)),false);
  assert.equal(git("ls-files","--","_ops","Redlines").length,0);
  const result={schema:"mdse-controlled-workbench-evidence/1",platform:process.platform,artifact:loaded.artifact,fixtureOnly:true,actualObsidian:false,actualInkling:false,productionQualified:false,authorizesWrite:false,cases:[
   {id:"unbound-windows",status:process.platform==="win32"?"pass":"not-run"},
   ...["compiled-redline-copy","open-exact-copy","simulated-editor-save","interrupt-export","refuse-blind-retry","refuse-unauthorized-recovery","reviewed-exact-before-recovery","resume-same-export","reconcile-no-new-writes","preserve-source-and-history"].map(id=>({id,status:"pass"}))
  ],terminalRecoverySyntheticOnly:true,remainingTransactionHolds:0,retainedReviewedRecovery:true};
  passed=true;return result;
 }finally{
  if(plugin){clearTimeout(plugin.fileCacheTimer);clearTimeout(plugin.rebuildTimer);plugin.indexRebuilder.close();}
  if(passed||!retainOnFailure)fs.rmSync(fixture,{recursive:true,force:true});else console.error("Failed synthetic qualification fixture retained");
 }
}
