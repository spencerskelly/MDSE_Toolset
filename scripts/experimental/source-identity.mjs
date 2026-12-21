// Batch review of verified source identities. Inventory assertions are leads;
// only an explicit engineer-reviewed mapping and a fresh local read may add
// metadata observations. Existing native register journal remains authoritative.
import fs from "node:fs";
import path from "node:path";
import {randomUUID} from "node:crypto";
import {inspectRegister,previewLocalSource,previewRegisterEvents,appendEvents} from "./document-register.mjs";
const check=(v,m)=>{if(!v)throw Error(m);},json=x=>JSON.stringify(x);
const schema="mdse-source-identity-review/0.1";
const allowedFolders=["Documents","Drawings","Datasheets","Design Files","Validation","Source Archive","Intake/Incoming"];
const keys=(v,k)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
export function identityTemplate(register,rootLabel){
 const r=inspectRegister(register),locations=r.locations.filter(o=>o.data.root===rootLabel&&o.data.access==="full"&&(!o.data.revisionId||o.data.official==="unknown"||o.data.restricted==="unknown"));
 check(locations.length>0,"No fully observed sources requiring identity/protection review for this root");
 const selected=locations.slice(0,100);
 const rows=selected.map(o=>({observationId:o.id,sourceFolder:"",root:o.data.root,relativePath:o.data.relativePath,sourceSha256:o.data.sha256,revisionId:o.data.revisionId,official:o.data.official,restricted:o.data.restricted,identityEvidence:"",protectionEvidence:"",inventoryAssertionId:null,lastOpenedAt:o.data.lastOpenedAt,lastOpenEvidence:o.data.lastOpenEvidence}));
 return {request:{schema,registerHead:r.head,documents:[],revisions:[],rows},context:{rootLabel,remaining:locations.length-selected.length,documents:r.documents,revisions:r.revisions,observations:selected,inventoryAssertions:r.inventoryAssertions.filter(a=>selected.some(o=>a.data.root===o.data.root&&a.data.relativePath===o.data.relativePath)),authorizesFileAction:false}};
}
export function prepareIdentityReview(register,workspace,request,actor,at){
 const r=inspectRegister(register);
 check(keys(request,["schema","registerHead","documents","revisions","rows"])&&request.schema===schema&&request.registerHead===r.head,"Identity request stale or invalid; regenerate from current register");
 check(Array.isArray(request.rows)&&request.rows.length>0&&request.rows.length<=100&&Array.isArray(request.documents)&&request.documents.length<=100&&Array.isArray(request.revisions)&&request.revisions.length<=100,"Select up to 100 explicit observed sources and identities");
 const events=[],seen=new Set(),observations=[],docs=new Map(r.documents.map(d=>[d.documentId,d])),revs=new Map(r.revisions.map(d=>[d.revisionId,d]));
 for(const d of request.documents){
  check(keys(d,["documentId","number","title","kind"])&&d.number!==null&&typeof d.number==="string"&&!!d.number.trim()&&!docs.has(d.documentId),"New document requires explicit unique numbered identity");
  check(![...docs.values()].some(x=>typeof x.number==="string"&&x.number.trim().toLowerCase()===d.number.trim().toLowerCase()),"Document number already exists; select the registered identity");
  docs.set(d.documentId,d);events.push({id:"identity-"+randomUUID(),type:"document",actor,at,data:d});
 }
 for(const d of request.revisions){
  check(keys(d,["revisionId","documentId","literal"])&&docs.has(d.documentId)&&!revs.has(d.revisionId)&&typeof d.literal==="string"&&!!d.literal.trim()&&!([...revs.values()].some(x=>x.documentId===d.documentId&&typeof x.literal==="string"&&x.literal.trim().toLowerCase()===d.literal.trim().toLowerCase())),"Revision already exists or identity is invalid; select exact registered revision");
  const data={...d,state:"unknown",releaseEvidence:null};revs.set(d.revisionId,data);events.push({id:"identity-"+randomUUID(),type:"revision",actor,at,data});
 }
 for(const row of request.rows){
  check(keys(row,["observationId","sourceFolder","root","relativePath","sourceSha256","revisionId","official","restricted","identityEvidence","protectionEvidence","inventoryAssertionId","lastOpenedAt","lastOpenEvidence"])&&!seen.has(row.observationId),"Invalid or duplicate selected observation");seen.add(row.observationId);
  const o=r.locations.find(o=>o.id===row.observationId);
  check(o?.data.access==="full"&&o.data.root===row.root&&o.data.relativePath===row.relativePath&&o.data.sha256===row.sourceSha256&&revs.has(row.revisionId),"Select exact current observation and known revision");
  check(allowedFolders.includes(row.sourceFolder),"Choose an explicit approved local source folder");
  const source=path.join(workspace,row.sourceFolder),p=previewLocalSource(register,row.root,source,row.relativePath,actor,at);
  check(p.registerHead===r.head&&p.prior?.id===o.id&&p.sha256===o.data.sha256&&p.size===o.data.size,"Source bytes or register changed; observe current version before tracing identity");
  const data={...o.data,revisionId:row.revisionId,official:row.official,restricted:row.restricted,lastOpenedAt:row.lastOpenedAt,lastOpenEvidence:row.lastOpenEvidence,metadataReview:{priorObservationId:o.id,inventoryAssertionId:row.inventoryAssertionId,identityEvidence:row.identityEvidence,protectionEvidence:row.protectionEvidence}};
  // Do not create an observation or invalidate old receipts for identical metadata.
  const relevant=["revisionId","official","restricted","lastOpenedAt","lastOpenEvidence"];
  check(relevant.some(k=>data[k]!==o.data[k]),"No metadata change; remove unchanged row");
  const next={id:"obs-"+randomUUID(),type:"observe",actor,at,data};events.push(next);
  observations.push({priorObservation:o.id,newObservation:next.id,source:p,affectedReceiptIds:o.linkedReceiptIds,priorReviewState:o.sourceReview.state});
 }
 check(request.revisions.every(x=>request.rows.some(y=>y.revisionId===x.revisionId))&&request.documents.every(x=>request.revisions.some(y=>y.documentId===x.documentId)),"Unreferenced new document or revision");
 return {events,observations,...previewRegisterEvents(register,events,r.head),authorizesFileAction:false};
}
export function recordIdentityReview(register,prepared){
 check(prepared.authorizesFileAction===false,"Invalid identity review");
 for(const o of prepared.observations){
  const p=o.source,current=previewLocalSource(register,p.rootLabel,p.sourceFolder,p.relativePath,p.actor,p.at);
  check(json(current)===json(p),"Source or register changed after identity preview");
 }
 return appendEvents(register,prepared.events,prepared.head);
}
