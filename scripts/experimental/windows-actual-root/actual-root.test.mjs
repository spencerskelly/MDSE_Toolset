// Exercise actual committed Core against ordinary existing fixture roots.
// This runner creates only disposable synthetic files. No distribution or IT trust.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {tmpdir} from "node:os";
import {createRequire} from "node:module";
import {createHash} from "node:crypto";
import {desktopEvidenceWriter,createDesktopDirectoryHost,resolveDesktopDirectoryPort,workspaceCoordination,WORKSPACE_COORDINATION_MARKER,WORKSPACE_LEASE_PATH} from "../../../tools/core/src/workspace_coordination.ts";
import {transactionEvidenceStore} from "../../../tools/core/src/transaction_evidence.ts";
import {bindCandidateDirectoryPort} from "./directory-port.mjs";

const [binary,sha,...extra]=process.argv.slice(2);
assert.equal(extra.length,0);assert.match(sha??"",/^[a-f0-9]{64}$/);
assert.equal(createHash("sha256").update(fs.readFileSync(binary)).digest("hex"),sha);
const addon=createRequire(import.meta.url)(path.resolve(binary));
assert.equal(addon.info(),"mdse-existing-root-directory-candidate/1");
const fixture=fs.realpathSync.native(fs.mkdtempSync(path.join(tmpdir(),"mdse-existing-root-candidate-")));
const root=path.join(fixture,"Vault"),output=path.join(fixture,"External");
fs.mkdirSync(path.join(root,"Parts","Assembly A"),{recursive:true});fs.mkdirSync(output);
const id=addon.observeRootIdentity(root),outputId=addon.observeRootIdentity(output);
assert.match(id,/^[a-f0-9]{16}:[a-f0-9]{32}$/);assert.notEqual(id,outputId);
const bind=(root,expectedRootIdentity)=>bindCandidateDirectoryPort({addon,root,expectedRootIdentity});
let passed=false;
try{
 assert.throws(()=>bind(root,outputId),/identity mismatch/);
 assert.throws(()=>addon.flushDirectory({},"."),/invalid native binding token/);
 assert.throws(()=>addon.bindRoot(root,id,"extra"),/argument count/);
 const host=createDesktopDirectoryHost(fs,path,[{scope:"vault",port:bind(root,id)},{scope:"redline-output",port:bind(output,outputId)}]);
 const port=resolveDesktopDirectoryPort(fs,path,root,"vault","win32",host),outPort=resolveDesktopDirectoryPort(fs,path,output,"redline-output","win32",host);
 const writer=desktopEvidenceWriter(fs,path,root,port),external=desktopEvidenceWriter(fs,path,output,outPort);
 const control=writer.ensureChild(root,".mdse");await writer.createExclusive(path.join(control,"workspace-coordination.json"),JSON.stringify({schema:1,mode:"managed"}));
 const coord=workspaceCoordination(fs,path,root,port);
 await coord.run("fixture","host-bound-lease",async()=>{assert(fs.existsSync(path.join(root,WORKSPACE_LEASE_PATH)));});
 assert(!fs.existsSync(path.join(root,WORKSPACE_LEASE_PATH)));
 assert.throws(()=>port.flushDirectory(output),/refused/);
 assert.throws(()=>desktopEvidenceWriter(fs,path,root,outPort),/root mismatch/);
 const existing=path.join(root,"Parts","Assembly A");
 writer.flush(existing);writer.flush(root);
 const target=path.join(existing,"Synthetic.md");
 await writer.createExclusive(target,"before");
 writer.verifyTarget("Parts/Assembly A/Synthetic.md","before");
 assert.throws(()=>writer.verifyTarget("Parts/Assembly A/Synthetic.md","different"),/size|mismatch/);
 await assert.rejects(writer.createExclusive(target,"replacement"),/EEXIST/);
 const journal=transactionEvidenceStore(fs,path,root,port),tx="TX-123-0123456789abcdef",base="_ops/Transactions/"+tx;
 const bytes=x=>new TextEncoder().encode(JSON.stringify(x));
 journal.create(base+"/prepared.json",bytes({meta:{id:tx,actor:"fixture",context:"Existing root candidate",capability:"fixture only",at:"2026-12-19T00:00:00Z"},operations:[{path:"Parts/Assembly A/Synthetic.md",before:"before",after:"after"}]}));
 assert.throws(()=>journal.assertClear(),/Unresolved/);
 fs.writeFileSync(target,"after");writer.verifyTarget("Parts/Assembly A/Synthetic.md","after");
 journal.create(base+"/receipt.json",bytes({id:tx,state:"completed",attempted:["Parts/Assembly A/Synthetic.md"],verified:["Parts/Assembly A/Synthetic.md"],conflicts:[]}));
 journal.assertClear();
 const exportDir=external.ensureChild(output,"SYN-001");
 const exported=path.join(exportDir,"SYN-001 DWG A RL1.pdf");
 await external.createExclusive(exported,"%PDF-synthetic");external.verifyTarget("SYN-001/SYN-001 DWG A RL1.pdf","%PDF-synthetic");
 assert.throws(()=>port.flushDirectory(exportDir),/refused/);
 const token=addon.bindRoot(root,id);
 addon.flushDirectory(token,"Parts/Assembly A");
 for(const invalid of ["..","Parts/../Assembly A","Parts//Assembly A","Parts/Assembly A.","Parts/assembly a","Parts/CON","Parts\\Assembly A","C:/arbitrary"])
  assert.throws(()=>addon.flushDirectory(token,invalid));
 assert.throws(()=>addon.registerCreatedDirectory(token,"Parts/Assembly A"),/already registered/);
 const retained=existing+"-retained";fs.renameSync(existing,retained);fs.mkdirSync(existing);
 assert.throws(()=>port.flushDirectory(existing),/refused/);assert.throws(()=>addon.flushDirectory(token,"Parts/Assembly A"),/identity changed/);
 assert.equal(fs.readFileSync(path.join(retained,"Synthetic.md"),"utf8"),"after");
 fs.rmdirSync(existing);fs.renameSync(retained,existing);writer.flush(existing);
 const alias=path.join(root,"Alias");fs.symlinkSync(output,alias,"junction");
 assert.throws(()=>addon.flushDirectory(token,"Alias"));assert.throws(()=>addon.observeRootIdentity(alias));fs.unlinkSync(alias);
 // Root replacement must not silently establish a new binding.
 const retainedRoot=root+"-retained";fs.renameSync(root,retainedRoot);fs.mkdirSync(root);
 assert.throws(()=>port.flushDirectory(root),/refused/);assert.throws(()=>bind(root,id),/identity mismatch/);
 fs.rmdirSync(root);fs.renameSync(retainedRoot,root);writer.flush(root);
 assert.equal(fs.readFileSync(exported,"utf8"),"%PDF-synthetic");
 console.log(JSON.stringify({schema:"mdse-existing-root-native-evidence/1",sourceCommit:process.env.GITHUB_SHA,binarySha256:sha,
  fixtureOnly:true,authorizesWrite:false,productionQualified:false,powerLossQualified:false,
  cases:["existing arbitrary-depth directories","ordinary managed target and journal","independent external root","wrong root and alias refusal","replacement refusal","retained source and export"]}));
 passed=true;
}finally{if(passed)fs.rmSync(fixture,{recursive:true,force:true});else console.error("Failed disposable fixture retained");}
