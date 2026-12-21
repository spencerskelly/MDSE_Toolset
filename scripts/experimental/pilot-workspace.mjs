#!/usr/bin/env node
// One local review page, projected from existing private records. No new journal,
// AI integration, vault write, file disposition, distribution or approval.
import fs from "node:fs";
import path from "node:path";
import {pathToFileURL} from "node:url";
import {createHash} from "node:crypto";
import {inbox} from "./intake-queue.mjs";
import {inspectRegister} from "./document-register.mjs";
import {readPrivate,privateFolder,previewVaultWorkbook} from "./edit-workbook.mjs";
import {workspaceVaultUid} from "../../tools/core/src/workspace_coordination.ts";
import {previewVaultWord} from "./edit-word.mjs";
const json=x=>JSON.stringify(x,null,2)+"\n",sha=x=>createHash("sha256").update(x).digest("hex");
const check=(x,m)=>{if(!x)throw Error(m);},token=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(x);
const repo=fs.realpathSync.native(path.resolve(import.meta.dirname,"../..")),schema="mdse-pilot-workspace/0.1";
const inside=(a,b)=>{const r=path.relative(a,b);return r===""||(!path.isAbsolute(r)&&r!==".."&&!r.startsWith(".."+path.sep));};
function privatePath(p){const a=path.resolve(p);check(fs.realpathSync.native(a)===a&&!inside(repo,a)&&!inside(a,repo),"Use canonical private path separate from toolset");return a;}
function countBy(a,f){const r={};for(const x of a){const k=f(x);r[k]=(r[k]??0)+1;}return r;}
function sourceRow(o,revisions,documents){
 const d=o.data,rev=revisions.get(d.revisionId),doc=documents.get(rev?.documentId);
 return {observationId:o.id,root:d.root,relativePath:d.relativePath,access:d.access,sha256:d.sha256,official:d.official,restricted:d.restricted,
  document:doc?{documentId:doc.documentId,number:doc.number,title:doc.title,kind:doc.kind}:null,revision:rev?{revisionId:rev.revisionId,literal:rev.literal,state:rev.state}:null,
  sourceReview:o.sourceReview??null,linkedReceiptIds:o.linkedReceiptIds??[],processing:o.processing??[],matchingImportedObservations:o.matchingImportedObservations??[],hasPriorObservation:o.hasPriorObservation??false};
}
export function projectRegister(register){
 const docs=new Map(register.documents.map(d=>[d.documentId,d])),revs=new Map(register.revisions.map(r=>[r.revisionId,r]));
 const observed=new Map(register.historicalObservations.map(o=>[o.id,o])),current=new Map(register.locations.map(o=>[o.id,o]));
 const locations=register.locations.map(o=>sourceRow(o,revs,docs)),inventory=register.inventory.map(o=>({...o}));
 const event=e=>({id:e.id,actor:e.actor,at:e.at,revisionId:e.data.revisionId,stakeholder:e.data.stakeholder,eventDate:e.data.eventDate,baseline:e.data.baseline,evidence:e.data.evidence,status:e.data.status,
  artifacts:e.data.observations.map(id=>({...sourceRow(current.get(id)??observed.get(id),revs,docs),currentObservation:current.has(id)}))});
 return {sequence:register.sequence,head:register.head,counts:register.counts,
  sources:locations,inventory,sourceReviewCounts:countBy(locations,x=>x.sourceReview.state),
  duplicates:register.exactDuplicateCandidates.map(ids=>({observationIds:ids,members:ids.map(id=>sourceRow(current.get(id),revs,docs)),authorizesFileAction:false})),
  receiptLinks:register.receiptLinks.map(e=>({id:e.id,observationId:e.data.observationId,currentObservation:e.currentObservation,evidence:e.data})),
  dispositions:register.dispositions.map(e=>({id:e.id,actor:e.actor,at:e.at,stale:e.stale,...e.data,source:sourceRow(current.get(e.data.observationId)??observed.get(e.data.observationId),revs,docs),target:e.data.targetObservationId?sourceRow(current.get(e.data.targetObservationId)??observed.get(e.data.targetObservationId),revs,docs):null})),
  incoming:register.incoming.map(event),outgoing:register.outgoing.map(event)};
}
export async function preparePilotWorkspace(req,at=new Date().toISOString()){
 check(req?.schema==="mdse-pilot-workspace-request/0.1"&&Object.keys(req).every(k=>["schema","reviewer","register","queue","vault","office"].includes(k))&&token(req.reviewer)&&Number.isFinite(Date.parse(at)),"Explicit private workspace request and reviewer required");
 const register=privatePath(req.register),queue=privatePath(req.queue),vault=privatePath(req.vault);
 check([register,queue,vault].every((a,i,all)=>all.every((b,j)=>i===j||!inside(a,b)&&!inside(b,a))),"Keep register, queue and vault separate");
 const marker=path.join(vault,".vault.yaml"),identity=readPrivate(marker).toString("utf8"),vaultUid=workspaceVaultUid(identity);
 check(vaultUid,"Initialized vault identity required");
 const before=inspectRegister(register),queueBefore=inbox(queue,req.reviewer).map(({batchId,files,state})=>({batchId,files,state}));
 const office=[];check(Array.isArray(req.office)&&req.office.length<=20,"Select up to 20 returned Office sessions");
 const seen=new Set();
 for(const o of req.office){
  check(o&&Object.keys(o).every(k=>["label","kind","sessionDir","returnedFile","sessionSha256"].includes(k))&&token(o.label)&&!seen.has(o.label)&&["xlsx","docx"].includes(o.kind)&&/^[a-f0-9]{64}$/.test(o.sessionSha256),"Explicit unique Office label, kind and original session digest required");
  seen.add(o.label);
  try{
   const dir=privateFolder(vault,privatePath(o.sessionDir)),returned=privatePath(o.returnedFile);
   check(!inside(vault,returned)&&path.extname(returned).toLowerCase()==="."+o.kind,"Select a private returned working copy outside the vault");
   const session=JSON.parse(readPrivate(path.join(dir,"session.json"))),bytes=readPrivate(returned);
   const p=o.kind==="xlsx"?await previewVaultWorkbook(vault,session,bytes,req.reviewer,o.sessionSha256):previewVaultWord(vault,session,bytes,req.reviewer,o.sessionSha256);
   office.push({label:o.label,kind:o.kind,state:"prepared-preview",sessionSha256:o.sessionSha256,artifactSha256:sha(bytes),counts:countBy(p.changes,x=>x.state),changes:p.changes,nativePreviews:p.nativePreviews,authorizesVaultWrite:false});
  }catch(e){office.push({label:o.label,kind:o.kind,state:"held",sessionSha256:o.sessionSha256,reason:String(e.message).slice(0,1000),authorizesVaultWrite:false});}
 }
 const after=inspectRegister(register),queueAfter=inbox(queue,req.reviewer).map(({batchId,files,state})=>({batchId,files,state}));
 check(readPrivate(marker).toString("utf8")===identity,"Vault identity changed; prepare again");
 check(before.head===after.head&&json(queueBefore)===json(queueAfter),"Register or recorded queue changed; prepare again");
 const body={schema,at,reviewer:req.reviewer,vaultUid,queue:{batches:queueBefore,counts:countBy(queueBefore,x=>x.state)},register:projectRegister(after),office,authorizesVaultWrite:false,authorizesFileAction:false,authorizesRelease:false,authorizesAIExecution:false};
 const snapshot={...body,snapshotSha256:sha(json(body))};
 check(Buffer.byteLength(json(snapshot))<=24*1024*1024,"Pilot snapshot exceeds display limit; use existing register review");
 return snapshot;
}
export function renderPilotPage(snapshot){
 const template=fs.readFileSync(new URL("./row-review.html",import.meta.url),"utf8");
 const placeholder='<script type="application/json" id="pilot-snapshot"></script>';
 check(template.split(placeholder).length===2,"Missing unique existing review page snapshot slot");
 // Never interpolate private values into executable script or markup.
 const data=JSON.stringify(snapshot).replaceAll("<","\\u003c").replaceAll(">","\\u003e").replaceAll("&","\\u0026").replaceAll("\u2028","\\u2028").replaceAll("\u2029","\\u2029");
 return template.replace(placeholder,()=>'<script type="application/json" id="pilot-snapshot">'+data+'</script>');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href)try{
 const [cmd,request,out,...rest]=process.argv.slice(2);check(cmd==="build"&&request&&out&&!rest.length,"Usage: build PRIVATE-REQUEST.json NEW-REVIEW.html");
 const req=JSON.parse(readPrivate(privatePath(request))),dest=privateFolder(req.vault,path.resolve(out)),parent=privatePath(path.dirname(dest));
 check(path.dirname(dest)===parent&&path.extname(dest).toLowerCase()===".html"&&[req.register,req.queue].every(r=>!inside(path.resolve(r),dest)),"Write a new private HTML file outside register, queue and vault");
 const snapshot=await preparePilotWorkspace(req);fs.writeFileSync(dest,renderPilotPage(snapshot),{flag:"wx",mode:0o600});console.log(json({snapshotSha256:snapshot.snapshotSha256,authorizesVaultWrite:false}));
}catch(e){console.error(e.message);process.exitCode=1;}
