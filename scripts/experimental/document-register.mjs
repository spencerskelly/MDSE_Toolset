#!/usr/bin/env node
// Private, single-operator register candidate. Never writes to a model vault or source storage.
import fs from "node:fs";
import path from "node:path";
import {createHash,randomUUID} from "node:crypto";
import {pathToFileURL} from "node:url";
const schema="mdse-document-register/0.1";
const hash=x=>createHash("sha256").update(x).digest("hex");
const fail=(ok,msg)=>{if(!ok)throw Error(msg);};
const text=(v,n=2000)=>typeof v==="string"&&v.trim().length>0&&v.length<=n&&!/[\x00-\x1f]/.test(v);
const id=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(v);
const digest=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const date=v=>typeof v==="string"&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
const json=v=>JSON.stringify(v,null,2)+"\n";
const read=p=>JSON.parse(fs.readFileSync(p,"utf8"));
const ref=v=>text(v)&&v.split("/").every(x=>x&&x!=="."&&x!==".."&&!/[\\:]/.test(x));
const fields=(v,keys)=>fail(v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).every(k=>keys.includes(k)),"Unsupported record field");
const tri=v=>["yes","no","unknown"].includes(v);
const inside=(parent,p)=>{let r=path.relative(parent,p);return r===""||(!path.isAbsolute(r)&&r!==".."&&!r.startsWith(".."+path.sep));};
const rootDir=p=>{let r=path.resolve(p);fail(fs.realpathSync.native(r)===r&&fs.lstatSync(r).isDirectory(),"Use canonical private register path");return r;};
const safeRead=p=>{fail(fs.lstatSync(p).isFile()&&!fs.lstatSync(p).isSymbolicLink()&&fs.realpathSync.native(p)===p,"Invalid journal file");return read(p);};
export function initRegister(location){
 const r=path.resolve(location);fail(!inside(path.resolve(import.meta.dirname,"../.."),r),"Register must be outside tool repository");
 fs.mkdirSync(r,{mode:0o700});rootDir(r);
 // Initialization failure stays visible; never guess away incomplete state.
 fs.mkdirSync(path.join(r,"events"),{mode:0o700});
 fs.writeFileSync(path.join(r,"register.json"),json({schema,createdAt:new Date().toISOString()}),{flag:"wx",mode:0o600});
}
function open(location){
 const r=rootDir(location);
 fail(!inside(path.resolve(import.meta.dirname,"../.."),r),"Register must be outside tool repository");
 fail(safeRead(path.join(r,"register.json")).schema===schema,"Unknown register schema");
 rootDir(path.join(r,"events"));return r;
}
function empty(){return {documents:new Map(),revisions:new Map(),locations:new Map(),observations:new Map(),processing:new Map(),communications:new Map(),dispositions:new Map(),inventory:new Map(),receiptLinks:new Map(),sourceAssessments:new Map(),events:new Map()};}
function eventApply(s,e){
 fields(e,["id","type","actor","at","data"]);
 fail(id(e.id)&&id(e.actor)&&date(e.at)&&!s.events.has(e.id),"Invalid or duplicate event identity");
 const d=e.data,kind=e.type;
 if(kind==="document"){
  fields(d,["documentId","number","title","kind"]);
  fail(id(d.documentId)&&text(d.title)&&text(d.kind)&&(d.number===null||text(d.number))&&!s.documents.has(d.documentId),"Invalid or duplicate document");
  s.documents.set(d.documentId,d);
 }else if(kind==="revision"){
  fields(d,["revisionId","documentId","literal","state","releaseEvidence"]);
  fail(id(d.revisionId)&&s.documents.has(d.documentId)&&!s.revisions.has(d.revisionId)&&(d.literal===null||text(d.literal))&&["unknown","draft","development","review","released","superseded","obsolete"].includes(d.state),"Invalid revision");
  fail(d.state!=="released"||text(d.releaseEvidence),"Released state requires evidence");
  fail(![...s.revisions.values()].some(x=>x.documentId===d.documentId&&x.literal===d.literal&&d.literal!==null),"Revision already registered");
  s.revisions.set(d.revisionId,d);
 }else if(kind==="observe"){
  fields(d,["root","relativePath","revisionId","access","sha256","size","official","restricted","lastOpenedAt","lastOpenEvidence","metadataReview"]);
  fail(id(d.root)&&ref(d.relativePath)&&(d.revisionId===null||s.revisions.has(d.revisionId))&&["located","full","partial","inaccessible"].includes(d.access)&&tri(d.official)&&tri(d.restricted),"Invalid observation");
  fail(d.access==="full"?digest(d.sha256)&&Number.isSafeInteger(d.size)&&d.size>=0:d.sha256===null&&(d.size===null||Number.isSafeInteger(d.size)&&d.size>=0),"Only full reads have verified byte fingerprints");
  fail(d.lastOpenedAt===null||date(d.lastOpenedAt)&&d.lastOpenedAt<=e.at&&text(d.lastOpenEvidence),"Last-open date needs evidence");
  // Named location, not a document identity. Windows aliases require review.
  const key=hash(json([d.root.toLowerCase(),d.relativePath.toLowerCase()]));
  const old=s.locations.get(key);
  fail(!old||old.data.root===d.root&&old.data.relativePath===d.relativePath,"Case-ambiguous location");
  fail(!old||e.at>=old.at,"Stale location observation");
  fail(!old||old.data.official!=="yes"||d.official==="yes","Official status cannot be silently cleared");
  fail(!old||old.data.restricted!=="yes"||d.restricted==="yes","Restricted status cannot be silently cleared");
  fail(!old||!old.data.revisionId||d.revisionId===old.data.revisionId||old.data.sha256!==d.sha256,"Identity changed for same bytes; review separately");
  if(d.metadataReview!==undefined){
   const m=d.metadataReview;
   fields(m,["priorObservationId","inventoryAssertionId","identityEvidence","protectionEvidence"]);
   fail(old&&old.id===m.priorObservationId&&old.data.access==="full"&&d.access==="full"&&old.data.sha256===d.sha256&&old.data.size===d.size&&d.revisionId!==null&&text(m.identityEvidence)&&text(m.protectionEvidence),"Metadata review requires exact current observed bytes and explicit evidence");
   const inv=m.inventoryAssertionId===null?null:s.inventory.get(m.inventoryAssertionId);
   fail(m.inventoryAssertionId===null||inv?.key===key&&inv.data.root===d.root&&inv.data.relativePath===d.relativePath&&(!inv.data.reportedSha256||inv.data.reportedSha256===d.sha256),"Inventory assertion does not match observed location or bytes");
   fail(!old.data.lastOpenedAt||d.lastOpenedAt&&d.lastOpenedAt>=old.data.lastOpenedAt,"Metadata review cannot discard or backdate known last-open evidence");
  }

  s.locations.set(key,e);s.observations.set(e.id,{...e,key});
 }else if(kind==="inventory"){
  fields(d,["root","relativePath","reportSha256","sourceId","sheetRow","reportedAccess","reportedSha256","reportedSize","family","sourceIdentity"]);
  fail(id(d.root)&&ref(d.relativePath)&&digest(d.reportSha256)&&text(d.sourceId,200)&&Number.isSafeInteger(d.sheetRow)&&d.sheetRow>=2&&["located","full","partial","inaccessible","unknown"].includes(d.reportedAccess),"Invalid inventory assertion");
  fail((d.reportedSha256===null||digest(d.reportedSha256))&&(d.reportedSize===null||Number.isSafeInteger(d.reportedSize)&&d.reportedSize>=0)&&(d.family===null||text(d.family))&&(d.sourceIdentity===null||text(d.sourceIdentity)),"Invalid reported source fact");
  // An external report is evidence, NOT verified source bytes, authority, release or import.
  const key=hash(json([d.root.toLowerCase(),d.relativePath.toLowerCase()]));
  s.inventory.set(e.id,{...e,key});
 }else if(kind==="processed"){
  fields(d,["observationId","stage","reference"]);
  fail(s.observations.has(d.observationId)&&["extracted","reviewed","imported","deferred"].includes(d.stage)&&text(d.reference),"Processing outcome needs observation and receipt reference");
  const o=s.observations.get(d.observationId);
  fail(d.stage!=="imported"||o.data.access==="full","Incomplete source cannot be marked imported");
  const history=s.processing.get(d.observationId)??[];
  s.processing.set(d.observationId,[...history,e]);
 }else if(kind==="receipt-linked"){
  fields(d,["observationId","sourceIndex","sourceSha256","packageFingerprint","txId","previewSha256","receiptEvidence","coverage","historicalCounts","currentCounts","targets"]);
  const o=s.observations.get(d.observationId);
  fail(o?.data.access==="full"&&o.data.sha256===d.sourceSha256&&digest(d.sourceSha256)&&digest(d.packageFingerprint)&&digest(d.previewSha256)&&Number.isInteger(d.sourceIndex)&&d.sourceIndex>=0&&d.sourceIndex<=1&&typeof d.txId==="string"&&/^TX-\d+-[a-f0-9]{16}$/.test(d.txId),"Receipt link needs verified source observation and managed package");
  fail(["no-structured-row-coverage","partial-row-evidence","limited-witness-coverage","reconstructed-current-evidence"].includes(d.coverage),"Invalid receipt coverage");
  const evidencePaths=new Set(["_ops/ImportReceipts/"+d.packageFingerprint+".intent.json","_ops/ImportReceipts/"+d.packageFingerprint+".json","_ops/ImportReceipts/"+d.packageFingerprint+".reconciliation.json","_ops/Transactions/"+d.txId+"/receipt.json"]);
  fail(Array.isArray(d.receiptEvidence)&&d.receiptEvidence.length===evidencePaths.size&&d.receiptEvidence.every(x=>x&&digest(x.sha256)&&evidencePaths.delete(x.path))&&evidencePaths.size===0,"Incomplete native receipt references");
  const counts=c=>c===null||c&&Object.keys(c).length===5&&["present","missing","differs","held","by-rule"].every(k=>Number.isSafeInteger(c[k])&&c[k]>=0);
  fail(counts(d.historicalCounts)&&counts(d.currentCounts)&&Array.isArray(d.targets)&&d.targets.length<=25000&&d.targets.every(t=>t&&ref(t.path)&&digest(t.afterHash)&&(t.currentSha256===null||digest(t.currentSha256))&&["before","after","other"].includes(t.currentState)&&[t.currentUid,t.historicalWitnessUid].every(u=>u===null||typeof u==="string"&&/^\d{17}[a-z-]{13}$/.test(u))&&Array.isArray(t.currentWitnessLocations)&&t.currentWitnessLocations.every(w=>w&&ref(w.path)&&typeof w.unambiguousField==="boolean")&&typeof t.identityVerifiedAtPath==="boolean"&&t.identityVerifiedAtPath===(t.currentState==="after"&&t.currentUid!==null)),"Invalid receipt target or coverage record");
  s.receiptLinks.set(e.id,e);
 }else if(kind==="local-receipt-linked"){
  fields(d,["observationId","sourceIndex","sourceSha256","importId","previewSha256","receiptEvidence","reportWitnesses","coverage","writtenCount","heldCount","targets"]);
  const o=s.observations.get(d.observationId);
  fail(o?.data.access==="full"&&o.data.sha256===d.sourceSha256&&digest(d.sourceSha256)&&digest(d.previewSha256)&&Number.isInteger(d.sourceIndex)&&d.sourceIndex>=0&&d.sourceIndex<20&&/^IMP-\d{6}-\d{6}-[a-z][a-z-]{2,39}$/.test(d.importId),"Local receipt needs verified source identity");
  fail(d.coverage==="local-run-record-only"&&Array.isArray(d.receiptEvidence)&&d.receiptEvidence.length===1&&d.receiptEvidence[0].path==="_ops/ImportReceipts/"+d.importId+".json"&&digest(d.receiptEvidence[0].sha256)&&Array.isArray(d.reportWitnesses)&&d.reportWitnesses.length>0&&d.reportWitnesses.every(w=>w&&ref(w.path)&&/^99_System\/11_Import\/[^/]+\.md$/i.test(w.path)&&digest(w.sha256)),"Incomplete local receipt evidence");
  fail([d.writtenCount,d.heldCount].every(n=>Number.isSafeInteger(n)&&n>=0)&&Array.isArray(d.targets)&&d.targets.length<=50000&&d.targets.every(t=>t&&ref(t.path)&&["held","written","review-only"].includes(t.recordedState)&&[t.historicalUid,t.currentUid].every(u=>u===null||typeof u==="string"&&/^\d{17}[a-z-]{13}$/.test(u))&&(t.currentSha256===null||digest(t.currentSha256))&&t.currentIdentityMatches===(t.historicalUid!==null&&t.historicalUid===t.currentUid)),"Invalid local receipt targets");
  s.receiptLinks.set(e.id,e);
 }else if(kind==="source-assessment"){
  fields(d,["observationId","sourceSha256","scope","items","basis"]);
  const o=s.observations.get(d.observationId),prior=s.sourceAssessments.get(d.observationId)??[];
  fail(o?.data.access==="full"&&o.data.sha256===d.sourceSha256&&digest(d.sourceSha256)&&["entire-source","partial"].includes(d.scope)&&text(d.basis)&&e.at>=o.at&&(!prior.length||e.at>=prior.at(-1).at),"Source assessment needs exact verified version and review basis");
  fail(Array.isArray(d.items)&&d.items.length>0&&d.items.length<=50000,"Explicit source review items required");
  const locators=new Set();
  for(const item of d.items){
   fields(item,["locator","disposition","reference","reason"]);
   fail(text(item.locator)&&!locators.has(item.locator)&&["imported","already-present","retain-reference","not-applicable","deferred","unresolved"].includes(item.disposition)&&text(item.reason),"Invalid or duplicate source review item");
   locators.add(item.locator);
   if(item.disposition==="imported")fail(s.receiptLinks.get(item.reference)?.data.observationId===o.id,"Imported item needs linked receipt for this exact observation");
   else if(item.disposition==="retain-reference")fail(s.observations.get(item.reference)?.data.access==="full","Reference-only item needs verified retained artifact observation");
   else if(item.disposition==="already-present")fail(text(item.reference),"Already-present item needs reviewed target/value evidence");
   else fail(item.reference===null||text(item.reference),"Invalid review reference");
  }
  s.sourceAssessments.set(o.id,[...prior,e]);
 }else if(kind==="incoming"||kind==="outgoing"){
  fields(d,["revisionId","observations","stakeholder","eventDate","baseline","evidence","status"]);
  fail(s.revisions.has(d.revisionId)&&Array.isArray(d.observations)&&d.observations.length>0&&new Set(d.observations).size===d.observations.length&&d.observations.every(x=>s.observations.get(x)?.data.revisionId===d.revisionId)&&text(d.stakeholder)&&date(d.eventDate)&&d.eventDate<=e.at&&text(d.evidence),"Documentation event requires applicable artifacts and evidence");
  fail(kind==="incoming"?d.status==="received":(["issued","shared","historical-unconfirmed"].includes(d.status)),"Invalid communication status");
  // Legacy may be incomplete, a newly issued snapshot must bind exact bytes and baseline.
  if(kind==="outgoing"&&d.status!=="historical-unconfirmed")fail(text(d.baseline)&&d.observations.every(x=>s.observations.get(x).data.access==="full"),"Issued snapshot needs full artifact fingerprints and baseline");
  s.communications.set(e.id,e);
 }else if(kind==="disposition"){
  fields(d,["observationId","targetObservationId","action","basis","reference","approvedBy"]);
  const o=s.observations.get(d.observationId),t=s.observations.get(d.targetObservationId);
  fail(o&&s.locations.get(o.key)?.id===o.id&&["retain","duplicate-link-candidate","archive-candidate","link-verified"].includes(d.action)&&text(d.reference),"Disposition needs current observation and evidence");
  if(d.action!=="retain"){
   fail(o.data.official==="no"&&o.data.restricted==="no","Official, restricted or unknown location held");
   fail(![...s.communications.values()].some(x=>x.type==="outgoing"&&x.data.observations.some(i=>s.observations.get(i)?.key===o.key)),"Issued location held");
   fail(o.data.access==="full"&&t&&t.key!==o.key&&s.locations.get(t.key)?.id===t.id&&t.data.access==="full"&&t.data.restricted==="no","Unverified canonical target");
   fail(o.data.revisionId!==null&&o.data.revisionId===t.data.revisionId,"Revision identity mismatch");
   if(d.action==="archive-candidate"){const cut=new Date(e.at);cut.setUTCFullYear(cut.getUTCFullYear()-2);fail(o.data.lastOpenedAt&&o.data.lastOpenedAt<cut.toISOString()&&text(o.data.lastOpenEvidence)&&o.data.sha256===t.data.sha256,"Archive needs evidenced inactivity and same bytes at target");}
   else fail(d.basis==="exact-bytes"&&o.data.sha256===t.data.sha256||d.basis==="reviewed-equivalence"&&text(d.approvedBy)&&text(d.reference),"Duplicate equivalence unverified");
   if(d.action==="link-verified")fail(text(d.approvedBy),"Link verification requires responsible reviewer and evidence");
  }
  s.dispositions.set(e.id,e);
 }else throw Error("Unknown event type");
 s.events.set(e.id,e);
}
function replay(r){
 const s=empty(),names=fs.readdirSync(path.join(r,"events")).sort();
 let previous=null,seq=0;
 for(const name of names){
  fail(/^\d{9}\.json$/.test(name)&&name===String(++seq).padStart(9,"0")+".json","Journal gap or incomplete write; hold");
  const record=safeRead(path.join(r,"events",name));
  fields(record,["schema","sequence","previous","events","sha256"]);
  const {sha256,...body}=record;
  fail(body.schema===schema&&body.sequence===seq&&body.previous===previous&&hash(json(body))===sha256&&Array.isArray(body.events)&&body.events.length>0,"Journal integrity failure");
  for(const e of body.events)eventApply(s,e);
  previous=sha256;
 }
 return {s,seq,previous};
}
// Shared validation for read-only previews and the locked append. No second
// schema or bypass of historical register rules.
function validateAppend(s,events){
 fail(Array.isArray(events)&&events.length>0&&events.length<=10000,"Expected 1–10000 events");
 const fresh=[];for(const e of events){
  const prior=s.events.get(e?.id);
  if(prior){fail(json(prior)===json(e),"Event ID reused with different content");continue;}
  eventApply(s,e);fresh.push(e);
 }
 return fresh;
}
export function previewRegisterEvents(location,events,expectedHead=undefined){
 const {s,previous}=replay(open(location));
 fail(expectedHead===undefined||previous===expectedHead,"Register changed; review fresh preview");
 const fresh=validateAppend(s,events);
 return {head:previous,pending:fresh.length,unchanged:events.length-fresh.length,authorizesFileAction:false};
}
export function appendEvents(location,events,expectedHead=undefined){
 const r=open(location),lock=path.join(r,".append-lock");fs.mkdirSync(lock,{mode:0o700});
 try{
  const {s,seq,previous}=replay(r);fail(expectedHead===undefined||previous===expectedHead,"Register changed; review fresh receipt preview");
  const fresh=validateAppend(s,events);
  if(!fresh.length)return {written:0,unchanged:events.length};
  const body={schema,sequence:seq+1,previous,events:fresh},record={...body,sha256:hash(json(body))};
  const p=path.join(r,"events",String(seq+1).padStart(9,"0")+".json");
  // Exclusive append; a crash/short write is a visible hold. No overwrite, no silent repair.
  const fd=fs.openSync(p,"wx",0o600);
  try{fs.writeFileSync(fd,json(record));fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
  fail(safeRead(p).sha256===record.sha256,"Journal readback failed");
  return {written:fresh.length,unchanged:events.length-fresh.length};
 }finally{fs.rmdirSync(lock);}
}
export function inspectRegister(location){
 const r=open(location);fail(!fs.existsSync(path.join(r,".append-lock")),"Register append held");
 const {s,seq,previous}=replay(r);
 const exact=new Map(),observationCounts=new Map(),byContentRevision=new Map(),receiptByObservation=new Map();
 for(const e of s.receiptLinks.values()){const ids=receiptByObservation.get(e.data.observationId)??[];ids.push(e.id);receiptByObservation.set(e.data.observationId,ids);}
 for(const o of s.observations.values()){
  observationCounts.set(o.key,(observationCounts.get(o.key)??0)+1);
  if(o.data.sha256&&o.data.revisionId){
   const k=json([o.data.sha256,o.data.revisionId]),history=s.processing.get(o.id)??[];
   if(history.some(x=>x.data.stage==="imported")){const list=byContentRevision.get(k)??[];list.push(o.id);byContentRevision.set(k,list);}
  }
 }
 const assessmentState=o=>{
  const a=s.sourceAssessments.get(o.id)?.at(-1);
  if(!a)return {state:"not-assessed",assessmentId:null,openItems:null};
  const openItems=a.data.items.filter(i=>["deferred","unresolved"].includes(i.disposition)).length;
  const staleReferences=a.data.items.filter(i=>i.disposition==="retain-reference"&&s.locations.get(s.observations.get(i.reference)?.key)?.id!==i.reference).length;
  return {state:a.data.scope==="entire-source"&&!openItems&&!staleReferences?"reviewed-complete":"review-open",assessmentId:a.id,openItems,staleReferences};
 };
 const locations=[...s.locations.values()].map(o=>{
  const d=o.data;if(d.sha256){const g=exact.get(d.sha256)??[];g.push(o.id);exact.set(d.sha256,g);}
  const processing=s.processing.get(o.id)??[];
  return {...o,sourceReview:assessmentState(o),linkedReceiptIds:receiptByObservation.get(o.id)??[],processing:processing.map(x=>({stage:x.data.stage,reference:x.data.reference})),matchingImportedObservations:(d.sha256&&d.revisionId?byContentRevision.get(json([d.sha256,d.revisionId]))??[]:[]).filter(i=>i!==o.id),hasPriorObservation:observationCounts.get(s.observations.get(o.id).key)>1};
 });
 const inventoryLocations=new Map();
 for(const o of s.inventory.values()){
  const g=inventoryLocations.get(o.key)??[];g.push(o);inventoryLocations.set(o.key,g);
 }
 const inventory=[...inventoryLocations.values()].map(group=>{
  const latest=group.reduce((a,b)=>a.at>=b.at?a:b),verified=s.locations.get(latest.key);
  const aliases=new Set(group.map(x=>json([x.data.root,x.data.relativePath])));
  const reportedHashes=new Set(group.map(x=>x.data.reportedSha256).filter(Boolean));
  const latestHashes=new Set(group.filter(x=>x.at===latest.at).map(x=>x.data.reportedSha256).filter(Boolean));
  return {root:latest.data.root,relativePath:latest.data.relativePath,assertions:group.map(x=>x.id),latestAssertion:latest.id,
   reportedAccess:latest.data.reportedAccess,reportedSha256:latest.data.reportedSha256,
   verifiedObservation:verified?.id??null,reportedMatchesVerified:!!(verified?.data.sha256&&latest.data.reportedSha256&&verified.data.sha256===latest.data.reportedSha256),
   reviewRequired:aliases.size>1||latestHashes.size>1||!!(verified?.data.sha256&&latest.data.reportedSha256&&verified.data.sha256!==latest.data.reportedSha256),
   changedReportedContent:reportedHashes.size>1};
 });
 return {schema,sequence:seq,head:previous,inventory,inventoryAssertions:[...s.inventory.values()],documents:[...s.documents.values()],revisions:[...s.revisions.values()],locations,
  historicalObservations:[...s.observations.values()],exactDuplicateCandidates:[...exact.values()].filter(x=>x.length>1),
  sourceAssessments:[...s.sourceAssessments.values()].flat(),
  receiptLinks:[...s.receiptLinks.values()].map(e=>({...e,currentObservation:s.locations.get(s.observations.get(e.data.observationId).key)?.id===e.data.observationId})),
  incoming:[...s.communications.values()].filter(e=>e.type==="incoming"),outgoing:[...s.communications.values()].filter(e=>e.type==="outgoing"),
  dispositions:[...s.dispositions.values()].map(e=>({...e,stale:[e.data.observationId,e.data.targetObservationId].filter(Boolean).some(i=>{const o=s.observations.get(i);return !o||s.locations.get(o.key)?.id!==i;})})),
  counts:{inventoryLocations:inventory.length,inventoryAssertions:s.inventory.size,inventoryOnlyLocations:inventory.filter(x=>!x.verifiedObservation).length,documents:s.documents.size,revisions:s.revisions.size,locations:s.locations.size,observations:s.observations.size,receiptLinks:s.receiptLinks.size,reviewedCompleteCurrent:locations.filter(x=>x.sourceReview.state==="reviewed-complete").length,importedCurrent:locations.filter(x=>x.processing.some(y=>y.stage==="imported")).length,events:s.events.size}};
}
export function manifestObservations(manifest,root,actor,at){
 fail(manifest?.schema==="mdse-intake-ai/0.1"&&id(manifest.batchId)&&id(root)&&id(actor)&&date(at)&&Array.isArray(manifest.files),"Invalid intake manifest");
 return manifest.files.map(f=>{
  fail(id(f.id)&&ref(f.relativePath)&&digest(f.sha256)&&Number.isSafeInteger(f.size)&&f.size>=0,"Invalid intake source");
  return {id:"obs-"+hash(json([manifest.batchId,f.id])).slice(0,40),type:"observe",actor,at,data:{root,relativePath:f.relativePath,revisionId:null,access:"full",sha256:f.sha256,size:f.size,official:"unknown",restricted:"unknown",lastOpenedAt:null,lastOpenEvidence:null}};
 });
}
export function verifyPreparedManifest(manifestPath){
 const abs=path.resolve(manifestPath),folder=rootDir(path.dirname(abs));
 fail(path.basename(abs)==="manifest.json"&&fs.realpathSync.native(abs)===abs,"Expected prepared intake manifest");
 const manifest=safeRead(abs),ready=safeRead(path.join(folder,"ready.json"));
 fail(ready.manifestSha256===hash(fs.readFileSync(abs))&&Array.isArray(manifest.files)&&manifest.files.length>0&&manifest.files.length<=100,"Prepared manifest binding failed");
 for(const f of manifest.files){
  fail(id(f.id)&&typeof f.packageFile==="string"&&/^sources\/[A-Za-z0-9_-]+\.[a-z0-9]+$/.test(f.packageFile)&&f.packageFile.startsWith("sources/"+f.id+".")&&Number.isSafeInteger(f.size)&&f.size>=0&&f.size<=50*1024*1024,"Unsafe packaged source");
  const p=path.join(folder,f.packageFile);fail(fs.realpathSync.native(p)===p&&fs.lstatSync(p).isFile()&&fs.statSync(p).size===f.size&&hash(fs.readFileSync(p))===f.sha256,"Prepared source fingerprint mismatch");
 }
 return manifest;
}

export function sourceAssessmentTemplate(register,observationId,actor,at){
 const o=inspectRegister(register).historicalObservations.find(o=>o.id===observationId);
 fail(o?.data.access==="full"&&id(actor)&&date(at),"Verified source observation and reviewer required");
 return [{id:"assessment-"+randomUUID(),type:"source-assessment",actor,at,data:{observationId,sourceSha256:o.data.sha256,scope:"partial",basis:"",items:[]}}];
}
export function previewLocalSource(register,rootLabel,sourceFolder,relativePath,actor,at){
 fail(id(rootLabel)&&id(actor)&&date(at)&&ref(relativePath),"Explicit source root, relative path, actor and UTC date required");
 const r=rootDir(register),source=rootDir(sourceFolder),repo=fs.realpathSync.native(path.resolve(import.meta.dirname,"../.."));
 fail(!inside(source,r)&&!inside(r,source)&&!inside(repo,source)&&!inside(source,repo),"Use a separate private source folder");
 const p=path.join(source,...relativePath.split("/"));fail(fs.realpathSync.native(p)===p,"Source alias held");
 const before=fs.lstatSync(p);fail(before.isFile()&&!before.isSymbolicLink()&&before.size<=512*1024*1024,"Unsafe source or exceeds 512 MiB");
 const fd=fs.openSync(p,"r"),h=createHash("sha256"),buf=Buffer.alloc(1024*1024);let n=0;
 try{
  const opened=fs.fstatSync(fd);fail(opened.dev===before.dev&&opened.ino===before.ino&&opened.size===before.size,"Source changed before read");
  for(let got;(got=fs.readSync(fd,buf,0,buf.length,null))>0;){n+=got;fail(n<=before.size,"Source grew during read");h.update(buf.subarray(0,got));}
 }finally{fs.closeSync(fd);}
 const after=fs.lstatSync(p);fail(after.dev===before.dev&&after.ino===before.ino&&after.size===before.size&&n===before.size&&after.mtimeMs===before.mtimeMs&&after.ctimeMs===before.ctimeMs&&fs.realpathSync.native(p)===p,"Source changed during read");
 const sha256=h.digest("hex"),state=inspectRegister(r),old=state.locations.find(o=>o.data.root===rootLabel&&o.data.relativePath===relativePath);
 return {rootLabel,sourceFolder:source,relativePath,actor,at,sha256,size:n,registerHead:state.head,prior:old?{id:old.id,data:old.data}:null,authorizesFileAction:false};
}
export function observeLocalSource(register,rootLabel,sourceFolder,relativePath,actor,at,expectedPreview=null){
 const p=previewLocalSource(register,rootLabel,sourceFolder,relativePath,actor,at);
 fail(!expectedPreview||json(p)===json(expectedPreview),"Source or register changed after observation preview");
 const {sha256,size:n,prior:old}=p,r=rootDir(register);
 if(old?.data.access==="full"&&old.data.sha256===sha256&&old.data.size===n)return {written:0,observationId:old.id,sha256};
 const observation={id:"obs-"+randomUUID(),type:"observe",actor,at,data:{root:rootLabel,relativePath,revisionId:null,access:"full",sha256,size:n,official:old?.data.official??"unknown",restricted:old?.data.restricted??"unknown",lastOpenedAt:null,lastOpenEvidence:null}};
 return {...appendEvents(r,[observation],p.registerHead),observationId:observation.id,sha256};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
 try{const [cmd,register,...a]=process.argv.slice(2);let v;
  if(cmd==="init"&&a.length===0)v=initRegister(register);
  else if(cmd==="append"&&a.length===1)v=appendEvents(register,read(a[0]));
  else if(cmd==="inspect"&&a.length===0)v=inspectRegister(register);
  else if(cmd==="intake-manifest"&&a.length===4)v=appendEvents(register,manifestObservations(verifyPreparedManifest(a[0]),a[1],a[2],a[3]));
  else if(cmd==="assessment-template"&&a.length===3)v=sourceAssessmentTemplate(register,...a);
  else if(cmd==="observe-local"&&a.length===5)v=observeLocalSource(register,...a);
  else if(cmd==="receipt-preview"&&a.length===3){const {previewManagedReceipt}=await import("./managed-receipt.mjs");v=await previewManagedReceipt(register,a[0],a[1],a[2]);}
  else if(cmd==="receipt-link"&&a.length===6){const {recordManagedReceipt}=await import("./managed-receipt.mjs");v=await recordManagedReceipt(register,...a);}
  else if(cmd==="event-id"&&!register)v=randomUUID();
  else throw Error("Usage: init REGISTER | append REGISTER EVENTS.json | inspect REGISTER | intake-manifest REGISTER MANIFEST ROOT ACTOR ISO-DATE | assessment-template REGISTER OBSERVATION ACTOR UTC | observe-local REGISTER ROOT SOURCE-FOLDER RELATIVE-PATH ACTOR UTC | receipt-preview REGISTER VAULT FINGERPRINT UTC | receipt-link REGISTER VAULT FINGERPRINT UTC OBSERVATION ACTOR PREVIEW-DIGEST | event-id");
  if(v!==undefined)console.log(json(v));
 }catch(e){console.error(e.message);process.exitCode=1;}
}
