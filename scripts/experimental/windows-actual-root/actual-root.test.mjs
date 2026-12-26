// Exercise actual committed Core against ordinary existing fixture roots.
// This runner creates only disposable synthetic files. No distribution or IT trust.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {tmpdir} from "node:os";
import {createRequire} from "node:module";
import {createHash,generateKeyPairSync,sign} from "node:crypto";
import {desktopEvidenceWriter,createDesktopDirectoryHost,resolveDesktopDirectoryPort,workspaceCoordination,WORKSPACE_COORDINATION_MARKER,WORKSPACE_LEASE_PATH} from "../../../tools/core/src/workspace_coordination.ts";
import {transactionEvidenceStore} from "../../../tools/core/src/transaction_evidence.ts";
import {bindCandidateDirectoryPort} from "./directory-port.mjs";
import {activateWindowsDesktopPilot} from "./desktop-activation.mjs";
import {workspaceEnrollmentHost} from "../../workspace-enrollment.mjs";
import {isolatedStageHost} from "../../isolated-stage-host.mjs";
import {prepareIsolatedStage} from "../../../tools/core/src/isolated_stage.ts";
import {gitScopeFingerprint} from "../../../tools/core/src/git_operation_journal.ts";
import {engineeringNoteReview} from "../../../tools/core/src/engineering_conflict.ts";
import {execFileSync} from "node:child_process";
import {runControlledWorkbenchQualification} from "../../qualification/controlled-workbench.mjs";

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
 const installationRoot=path.join(path.dirname(path.resolve(binary)),"pilot-installation");fs.mkdirSync(installationRoot);
 const installed=path.join(installationRoot,"mdse_directory_provider.node");fs.copyFileSync(binary,installed,fs.constants.COPYFILE_EXCL);
 const key=generateKeyPairSync("ed25519"),now=new Date(),release=JSON.parse(fs.readFileSync(new URL("../../../package.json",import.meta.url),"utf8")).version,sourceCommit=process.env.GITHUB_SHA;
 const manifestBytes=Buffer.from(JSON.stringify({schema:"mdse-provider-candidate/1",purpose:"candidate-review-only",release,sourceCommit,sha256:sha,contractVersion:1,platform:"win32",arch:"x64",minimumNapi:8,filename:"mdse_directory_provider.node",size:fs.statSync(installed).size}));
 const bindingBytes=Buffer.from(JSON.stringify({schema:"mdse-desktop-pilot-binding/1",purpose:"desktop-pilot-only",release,sourceCommit,artifactSha256:sha,issuedAt:new Date(now.getTime()-1000).toISOString(),expiresAt:new Date(now.getTime()+3600000).toISOString(),bindings:[{scope:"vault",root,rootIdentity:id},{scope:"redline-output",root:output,rootIdentity:outputId}]}));
 let trustChecks=0;
 const activation={installationRoot,manifestBytes,signature:sign(null,manifestBytes,key.privateKey),policy:{purpose:"candidate-review-only",publicKey:key.publicKey,release,sourceCommit,artifactSha256:sha,contractVersion:1},bindingBytes,bindingSignature:sign(null,bindingBytes,key.privateKey),bindingPolicy:{purpose:"desktop-pilot-only",publicKey:key.publicKey,manifestSha256:createHash("sha256").update(bindingBytes).digest("hex")},expectedVaultRoot:root,now,assertTrustedInstallation(ctx){assert.equal(ctx.installationRoot,installationRoot);trustChecks++;}};
 assert.throws(()=>activateWindowsDesktopPilot({...activation,assertTrustedInstallation(){throw Error("IT trust refused");}}),/IT trust refused/);
 assert.throws(()=>activateWindowsDesktopPilot({...activation,expectedVaultRoot:output}),/actual desktop root/);
 const activated=activateWindowsDesktopPilot(activation);assert.equal(trustChecks,2);activated.portFor(root,"vault").flushDirectory(root);activated.portFor(output,"redline-output").flushDirectory(output);
 assert.throws(()=>activated.portFor(output,"vault"),/root mismatch/);
 const port=resolveDesktopDirectoryPort(fs,path,root,"vault","win32",host),outPort=resolveDesktopDirectoryPort(fs,path,output,"redline-output","win32",host);
 const writer=desktopEvidenceWriter(fs,path,root,port),external=desktopEvidenceWriter(fs,path,output,outPort);
 // Real administrative enrollment through the activated native host. Only
 // a disposable local Git fixture; no remote, private accounts or release.
 const git=(...args)=>execFileSync("git",["-C",root,...args],{stdio:"pipe"});
 git("init","--initial-branch=fixture");git("config","user.name","Synthetic");git("config","user.email","synthetic@example.invalid");git("config","core.autocrlf","false");
 const uid="20261219000000000aaaaaaaaaaaaa";
 fs.writeFileSync(path.join(root,".vault.yaml"),"vault_uid: "+uid+"\n");
 fs.writeFileSync(path.join(root,".mdse-workspace.json"),JSON.stringify({schema:1,mode:"managed",vaultUid:uid,enrollmentId:"synthetic-enrollment-1"})+"\n");
 fs.writeFileSync(path.join(root,".gitignore"),".mdse/\n_ops/\n");
 git("add",".");git("commit","-m","Synthetic fixture");
 const unbound=workspaceEnrollmentHost(root),pending=await unbound.preview("fixture","SYNTHETIC-APPROVAL");
 await assert.rejects(unbound.apply(pending,"fixture","SYNTHETIC-APPROVAL"),/MDSE_WINDOWS_HOST_UNBOUND/);
 assert(!fs.existsSync(path.join(root,".mdse")));
 const enrollment=workspaceEnrollmentHost(root,{desktopHost:activated});
 const preview=await enrollment.preview("fixture","SYNTHETIC-APPROVAL");
 assert.equal((await enrollment.apply(preview,"fixture","SYNTHETIC-APPROVAL")).state,"applied");
 assert.equal(enrollment.inspect().state,"complete");
 // Exercise actual Git with the activated vault host, not a patched staging
 // implementation. Preserve the live conflict index and working file.
 const stagePath="Engineering/Synthetic.md",stageFile=path.join(root,...stagePath.split("/"));
 fs.mkdirSync(path.dirname(stageFile));
 const ancestor="---\ntype: Object\nid: OBJ-00001\nuid: 20261206120000000abcdefghijklm\nstatus: Draft\ntags: []\ndescription: Original controller\nbusinessLine: MHE\n---\n# Controller\n";
 fs.writeFileSync(stageFile,ancestor);git("add","--",stagePath);git("commit","-m","Synthetic stage baseline");
 git("switch","-c","other");fs.writeFileSync(stageFile,ancestor.replace("Original controller","Second controller"));git("commit","-am","Synthetic other");
 git("switch","fixture");fs.writeFileSync(stageFile,ancestor.replace("Original controller","First controller"));git("commit","-am","Synthetic first");
 assert.throws(()=>git("merge","other"));
 const gitText=(...args)=>git(...args).toString("utf8"),versions=[1,2,3].map(i=>{const oid=gitText("rev-parse",":"+i+":"+stagePath).trim();return {oid,mode:"100644",text:gitText("cat-file","blob",oid)};});
 const choices={description:"first"},candidate=engineeringNoteReview(...versions.map(v=>v.text),choices).candidate;assert.ok(candidate);
 const validate=async()=>gitScopeFingerprint({file:fs.readFileSync(stageFile,"utf8")});
 const stageData={schema:1,path:stagePath,actor:"fixture",reason:"Synthetic conflict",choices,expectedOids:versions.map(v=>v.oid),versions,candidate,validationFingerprint:await validate()};
 const stagePlan={...stageData,fingerprint:await gitScopeFingerprint(stageData)},planPath=path.join(root,".git","plan.json");
 fs.writeFileSync(planPath,JSON.stringify(stagePlan));
 const idx=fs.readFileSync(path.join(root,".git","index")),working=fs.readFileSync(stageFile);
 const stage=isolatedStageHost(root,{planPath,validate,desktopHost:activated});
 const stageResult=await prepareIsolatedStage(stage,stagePlan,{roots:["Engineering"],extensions:[".md"]},{schema:1,id:"private-stage-000001",actor:"fixture",operation:"prepare-stage",at:new Date().toISOString()});
 assert.equal(stageResult.state,"prepared-index");assert.deepEqual(fs.readFileSync(path.join(root,".git","index")),idx);assert.deepEqual(fs.readFileSync(stageFile),working);
 const retainedStage=JSON.parse(fs.readFileSync(path.join(root,".git","mdse-private-stage","private-stage-000001","intent.json"),"utf8"));
 assert.equal(retainedStage.schema,2);assert.equal(retainedStage.candidateText,candidate);
 assert(!fs.existsSync(path.join(root,WORKSPACE_LEASE_PATH)));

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
 // Exact compiled Workbench redline roundtrip against new disposable
 // NTFS roots using this same native candidate. Root observation here is
 // synthetic fixture setup, not independently trusted production evidence.
 const controlledWorkbench=await runControlledWorkbenchQualification({
  bindHost:({vault,output})=>createDesktopDirectoryHost(fs,path,[
   {scope:"vault",port:bind(vault,addon.observeRootIdentity(vault))},
   {scope:"redline-output",port:bind(output,addon.observeRootIdentity(output))}
  ]),retainOnFailure:true
 });
 assert.equal(controlledWorkbench.platform,"win32");
 assert(controlledWorkbench.cases.every(c=>c.status==="pass"));
 const result={schema:"mdse-existing-root-native-evidence/1",sourceCommit:process.env.GITHUB_SHA,binarySha256:sha,controlledWorkbench,
  fixtureOnly:true,authorizesWrite:false,productionQualified:false,powerLossQualified:false,
  cases:["existing arbitrary-depth directories","ordinary managed target and journal","independent external root","wrong root and alias refusal","replacement refusal","retained source and export"]};
 console.log(JSON.stringify(result));
 passed=true;
}finally{if(passed)fs.rmSync(fixture,{recursive:true,force:true});else console.error("Failed disposable fixture retained");}
