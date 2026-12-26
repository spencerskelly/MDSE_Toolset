#!/usr/bin/env node
// Private draft/retention/registration adapter. No network, delivery or release authority.
import fs from "node:fs";
import path from "node:path";
import {createHash} from "node:crypto";
import {pathToFileURL} from "node:url";
import {readLocalVault} from "./import-preview.mjs";
import {buildIndex} from "../../tools/workbench/src/index.ts";
import {bomReport,bomReportCsv} from "../../tools/workbench/src/bom_report.ts";
import {workspaceVaultUid} from "../../tools/core/src/workspace_coordination.ts";
import {publicationPathProblems} from "../../tools/core/src/publication_scope.ts";
import {importSnapshotFingerprint,importPackageHash} from "../../tools/core/src/import_package.ts";
import {appendEvents,inspectRegister} from "./document-register.mjs";
const classes=JSON.parse(fs.readFileSync(new URL("../../tools/core/src/classes.json",import.meta.url),"utf8"));
const check=(ok,msg)=>{if(!ok)throw Error(msg);};
const json=x=>JSON.stringify(x,null,2)+"\n",hash=x=>createHash("sha256").update(x).digest("hex");
const digest=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const uid=x=>typeof x==="string"&&/^\d{17}[a-z-]{13}$/.test(x);
const token=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(x);
const time=x=>typeof x==="string"&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
const str=x=>typeof x==="string"&&x.trim().length>0&&x===x.trim()&&!/[\x00-\x1f]/.test(x);
const inside=(a,b)=>{const r=path.relative(a,b);return r===""||(!path.isAbsolute(r)&&r!==".."&&!r.startsWith(".."+path.sep));};
const separate=(a,b)=>!inside(a,b)&&!inside(b,a);
const repo=fs.realpathSync.native(path.resolve(import.meta.dirname,"../.."));
const canonicalDir=p=>{const r=path.resolve(p);check(fs.realpathSync.native(r)===r&&fs.lstatSync(r).isDirectory(),"Use canonical private directory");return r;};
const privateDir=(p,other)=>{const r=canonicalDir(p);check(separate(repo,r)&&(!other||separate(other,r)),"Use private directory separate from toolset and vault");return r;};
function safeRead(dir,name,limit=32*1024*1024){
 check(/^[A-Za-z0-9_.-]+$/.test(name)&&!name.startsWith("."),"Unsafe artifact name");
 const p=path.join(dir,name),s=fs.lstatSync(p);
 check(s.isFile()&&!s.isSymbolicLink()&&fs.realpathSync.native(p)===p&&s.size<=limit,"Unsafe or oversized artifact");
 const bytes=fs.readFileSync(p),after=fs.lstatSync(p);
 check(after.isFile()&&s.dev===after.dev&&s.ino===after.ino&&s.size===after.size&&s.size===bytes.length&&s.mtimeMs===after.mtimeMs&&s.ctimeMs===after.ctimeMs&&fs.realpathSync.native(p)===p,"Artifact changed during read");
 return bytes;
}
function writeExact(dir,name,bytes){
 const p=path.join(dir,name),fd=fs.openSync(p,"wx",0o600);
 try{fs.writeFileSync(fd,bytes);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
 check(safeRead(dir,name).equals(Buffer.from(bytes)),"Artifact readback failed");
}
const artifactName="BOM.csv",draftName="draft-manifest.json",retainedName="retained-manifest.json";
function formulaRisk(s){return typeof s==="string"&&(/^[\s\uFEFF]*[=+@-]/.test(s)||/[\x00-\x1f\x7f]/.test(s));}
function validateRequest(r){
 check(r&&Object.keys(r).every(k=>["schema","rootUid","revision","approvedRoots","actor","at"].includes(k))&&r.schema==="mdse-stakeholder-bom-request/0.1"&&uid(r.rootUid)&&str(r.revision)&&token(r.actor)&&time(r.at),"Explicit root UID, revision, author and UTC date required");
 check(Array.isArray(r.approvedRoots)&&r.approvedRoots.length>0&&r.approvedRoots.length<=30&&new Set(r.approvedRoots).size===r.approvedRoots.length&&r.approvedRoots.every(root=>str(root)&&!root.split("/").some(x=>["99_system","_ops"].includes(x.toLowerCase()))&&publicationPathProblems(root+"/probe.md",{roots:[root],extensions:[".md"]}).length===0),"Explicit approved engineering roots required");
}
export async function previewStakeholderBom(vaultRoot,request){
 validateRequest(request);
 const v=readLocalVault(vaultRoot),marker=v.files.get(".vault.yaml"),vaultUid=workspaceVaultUid(marker);
 check(vaultUid,"Initialized vault UID required");
 const ix=buildIndex(v.files,{classes}),notes=[...ix.notes.values()],roots=notes.filter(n=>n.uid===request.rootUid),policy={roots:request.approvedRoots,extensions:[".md"]};
 check(roots.length===1&&roots[0].type==="Object"&&roots[0].meta.partNumber&&roots[0].meta.revision===request.revision,"Select a unique explicit Object revision, not a latest/master fallback");
 check(ix.duplicates.length===0,"Duplicate model IDs; review before publication");
 const r=bomReport(ix,roots[0].path,{maxDepth:20,maxRows:50000});
 check(!r.truncated&&r.rows.every(row=>!row.problem&&row.path),"BOM incomplete, cyclic or unresolved; review in Workbench");
 const uidCounts=new Map(),nameCounts=new Map(),symbolCounts=new Map(),pnMasters=new Map(),pnRevisions=new Map();
 for(const n of notes){
  uidCounts.set(n.uid,(uidCounts.get(n.uid)??0)+1);const name=n.name.toLowerCase();nameCounts.set(name,(nameCounts.get(name)??0)+1);
  for(const sym of new Set([n.def?.symbol,n.meta.primarySymbol].filter(Boolean)))symbolCounts.set(sym,(symbolCounts.get(sym)??0)+1);
  if(n.meta.partNumber&&n.meta.revision){const k=JSON.stringify([n.meta.partNumber.toLowerCase(),n.meta.revision.toLowerCase()]);pnRevisions.set(k,(pnRevisions.get(k)??0)+1);}
  if(n.meta.partNumber&&!n.meta.revision){const k=n.meta.partNumber.toLowerCase(),a=pnMasters.get(k)??[];a.push(n);pnMasters.set(k,a);}
 }
 const sources=new Map();
 function add(n){
  check(n&&uid(n.uid)&&uidCounts.get(n.uid)===1&&n.id&&n.issues.length===0&&publicationPathProblems(n.path,policy).length===0&&[n.def?.symbol,n.meta.primarySymbol].filter(Boolean).every(s=>symbolCounts.get(s)===1),"Source identity, model or publication scope requires review: "+(n?.path??"missing"));
  sources.set(n.path,{path:n.path,uid:n.uid,id:n.id,partNumber:n.meta.partNumber??null,revision:n.meta.revision??null,status:n.status??null,sha256:v.noteHashes.get(n.path)});
 }
 for(const row of r.rows){
  const n=ix.notes.get(row.path);check(n&&n.type==="Object"&&str(n.meta.partNumber),"BOM row lacks governed part identity");
  // Native report follows highest revision for unpinned masters; forbid that
  // fallback for an issued artifact. Specification masters may have no CL1.
  check(str(n.meta.revision)||n.meta.controlMethod==="specification","Unpinned BOM member; select explicit revision or specification master: "+n.path);
  if(n.meta.revision)check(pnRevisions.get(JSON.stringify([n.meta.partNumber.toLowerCase(),n.meta.revision.toLowerCase()]))===1,"Ambiguous part revision identity");
  add(n);
  const masterName=n.meta.partNumber.toLowerCase(),masterPath=ix.byName.get(masterName),masters=pnMasters.get(masterName)??[];
  check(masters.length<=1&&(nameCounts.get(masterName)??0)<=1,"Ambiguous master attribute source");
  check(!masters.length||masterPath===masters[0].path,"Native master attribute source cannot be resolved");
  if(masterPath){const master=ix.notes.get(masterPath);check(master?.meta.partNumber===n.meta.partNumber&&!master.meta.revision,"Ambiguous native master attribute lookup");add(master);}
  check([row.partNumber,row.description,row.unit,row.revision,row.category,row.makeBuy,...row.sources.flatMap(s=>[s.manufacturer,s.mpn])].every(x=>!formulaRisk(x))&&(row.level===0&&row.qty===null||Number.isFinite(row.qty)&&row.qty>0),"Unsafe spreadsheet cell or quantity; review source before export");
 }
 const artifact=Buffer.from(bomReportCsv(r),"utf8");check(artifact.length<=32*1024*1024,"BOM artifact exceeds pilot size limit");const body={schema:"mdse-stakeholder-bom-draft/0.1",request,vaultUid,vaultMarkerSha256:await importPackageHash(marker),vaultSnapshotSha256:await importSnapshotFingerprint(v.files),root:sources.get(roots[0].path),sources:[...sources.values()].sort((a,b)=>a.path.localeCompare(b.path)),rows:r.rows.length,omittedDocumentLines:r.documentLines,artifact:{name:artifactName,format:"excel-compatible-csv",size:artifact.length,sha256:hash(artifact)},authorizesRelease:false,authorizesFileAction:false};
 return {manifest:{...body,draftSha256:hash(json(body))},artifact};
}
export async function createBomDraft(vaultRoot,request,dest){
 const root=canonicalDir(vaultRoot),parent=canonicalDir(path.dirname(path.resolve(dest))),dir=path.join(parent,path.basename(dest));
 check(separate(repo,dir)&&separate(root,dir),"Draft must be separate from toolset and vault");
 const result=await previewStakeholderBom(root,request);fs.mkdirSync(dir,{mode:0o700});
 writeExact(dir,artifactName,result.artifact);writeExact(dir,draftName,Buffer.from(json(result.manifest)));
 return result.manifest;
}
function readDraft(dir){
 const names=fs.readdirSync(dir).sort();check(JSON.stringify(names)===JSON.stringify([artifactName,draftName].sort()),"Unexpected or incomplete draft folder");
 const manifest=JSON.parse(safeRead(dir,draftName).toString("utf8")),{draftSha256,...body}=manifest;
 check(body.schema==="mdse-stakeholder-bom-draft/0.1"&&digest(draftSha256)&&draftSha256===hash(json(body))&&body.authorizesRelease===false&&body.authorizesFileAction===false&&body.artifact.name===artifactName,"Draft manifest invalid");
 const artifact=safeRead(dir,artifactName);check(body.artifact.size===artifact.length&&body.artifact.sha256===hash(artifact),"Draft artifact differs");
 return {manifest,artifact};
}
export async function retainBomDraft(vaultRoot,draftFolder,archiveRoot,approvedDigest,at){
 check(digest(approvedDigest)&&time(at),"Reviewed draft digest and UTC date required");
 const root=canonicalDir(vaultRoot),draft=privateDir(draftFolder,root),archive=privateDir(archiveRoot,root);check(separate(draft,archive),"Separate draft and retained roots required");
 const prior=readDraft(draft);check(prior.manifest.draftSha256===approvedDigest&&at>=prior.manifest.request.at,"Draft review digest or date differs");
 const fresh=await previewStakeholderBom(root,prior.manifest.request);check(fresh.manifest.draftSha256===approvedDigest&&fresh.artifact.equals(prior.artifact),"Current vault or draft changed; prepare/review new draft");
 const issueId="ISS-"+approvedDigest.slice(0,32),dir=path.join(archive,issueId);fs.mkdirSync(dir,{mode:0o700}); // never overwrite an issued version
 const body={schema:"mdse-stakeholder-retained/0.1",issueId,retainedAt:at,draft:prior.manifest,authorizesRelease:false,delivered:false},manifest={...body,retainedSha256:hash(json(body))};
 writeExact(dir,artifactName,prior.artifact);writeExact(dir,retainedName,Buffer.from(json(manifest)));
 return manifest;
}
export function verifyRetainedBom(archiveRoot,issueId){
 check(/^ISS-[a-f0-9]{32}$/.test(issueId),"Invalid retained package identity");
 const archive=privateDir(archiveRoot),dir=canonicalDir(path.join(archive,issueId));
 check(JSON.stringify(fs.readdirSync(dir).sort())===JSON.stringify([artifactName,retainedName].sort()),"Unexpected or incomplete retained package");
 const bytes=safeRead(dir,retainedName),m=JSON.parse(bytes.toString("utf8")),{retainedSha256,...body}=m,{draftSha256,...draft}=body.draft??{};
 check(body.schema==="mdse-stakeholder-retained/0.1"&&body.issueId===issueId&&body.authorizesRelease===false&&body.delivered===false&&time(body.retainedAt)&&retainedSha256===hash(json(body))&&draft.schema==="mdse-stakeholder-bom-draft/0.1"&&digest(draftSha256)&&draftSha256===hash(json(draft))&&issueId==="ISS-"+draftSha256.slice(0,32)&&draft.artifact.name===artifactName&&draft.authorizesRelease===false,"Retained manifest invalid");
 const artifact=safeRead(dir,artifactName);check(artifact.length===draft.artifact.size&&hash(artifact)===draft.artifact.sha256,"Retained artifact differs");
 return {manifest:m,manifestFileSha256:hash(bytes)};
}
export function recordStakeholderIssue(register,archiveRoot,issueId,request){
 const rr=privateDir(register),archive=privateDir(archiveRoot);check(separate(rr,archive),"Separate private register and archive roots required");
 const {manifest:m,manifestFileSha256}=verifyRetainedBom(archive,issueId),s=inspectRegister(rr);
 check(request&&Object.keys(request).every(k=>["eventId","revisionId","rootLabel","actor","at","eventDate","stakeholder","evidence","status","retainedSha256","sharedSha256"].includes(k))&&[request.eventId,request.revisionId,request.rootLabel,request.actor].every(token)&&time(request.at)&&time(request.eventDate)&&request.eventDate>=m.retainedAt&&request.at>=request.eventDate&&str(request.stakeholder)&&str(request.evidence)&&["issued","shared"].includes(request.status)&&request.retainedSha256===m.retainedSha256&&request.sharedSha256===m.draft.artifact.sha256,"Explicit actual sharing evidence and exact retained artifact digest required");
 check(s.revisions.some(r=>r.revisionId===request.revisionId),"Register document/revision identity first");
 const relativePath=issueId+"/"+artifactName,old=s.locations.find(o=>o.data.root===request.rootLabel&&o.data.relativePath===relativePath);
 check(!old||old.data.revisionId===request.revisionId&&old.data.sha256===m.draft.artifact.sha256&&old.data.access==="full"&&old.data.official==="yes","Existing retained location identity/content differs");
 const obsId=old?.id??"issued-"+hash(json([request.rootLabel,relativePath,request.revisionId])).slice(0,40);
 const events=[];
 if(!old)events.push({id:obsId,type:"observe",actor:request.actor,at:request.at,data:{root:request.rootLabel,relativePath,revisionId:request.revisionId,access:"full",sha256:m.draft.artifact.sha256,size:m.draft.artifact.size,official:"yes",restricted:"unknown",lastOpenedAt:null,lastOpenEvidence:null}});
 events.push({id:request.eventId,type:"outgoing",actor:request.actor,at:request.at,data:{revisionId:request.revisionId,observations:[obsId],stakeholder:request.stakeholder,eventDate:request.eventDate,baseline:"Retained "+request.rootLabel+"/"+issueId+"/"+retainedName+" SHA-256 "+manifestFileSha256+"; vault snapshot SHA-256 "+m.draft.vaultSnapshotSha256,evidence:request.evidence,status:request.status}});
 return {...appendEvents(rr,events,s.head),observationId:obsId,issueId,authorizesRelease:false};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href)try{
 const [cmd,...a]=process.argv.slice(2),load=p=>JSON.parse(fs.readFileSync(p,"utf8"));let out;
 if(cmd==="bom-draft"&&a.length===3)out=await createBomDraft(a[0],load(a[1]),a[2]);
 else if(cmd==="retain"&&a.length===5)out=await retainBomDraft(...a);
 else if(cmd==="verify"&&a.length===2)out=verifyRetainedBom(...a);
 else if(cmd==="record"&&a.length===4)out=recordStakeholderIssue(a[0],a[1],a[2],load(a[3]));
 else throw Error("Usage: bom-draft VAULT REQUEST NEW-DRAFT | retain VAULT DRAFT ARCHIVE-ROOT REVIEWED-DIGEST UTC | verify ARCHIVE-ROOT ISSUE-ID | record REGISTER ARCHIVE-ROOT ISSUE-ID REQUEST");
 console.log(json(out));
}catch(e){console.error(e.message);process.exitCode=1;}
