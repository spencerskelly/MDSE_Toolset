#!/usr/bin/env node
// Read-only external-AI review workbook adapter. Private paths and extracted records never belong in the public repository.
import fs from "node:fs";
import path from "node:path";
import {createHash} from "node:crypto";
import {inflateRawSync} from "node:zlib";
import {createRequire} from "node:module";
import {pathToFileURL} from "node:url";
import {bomSplitRev,BOM_DASH0_CL1} from "../../tools/importer/src/bom.ts";
import {checkWorkbookContext} from "./vault-context.mjs";
import {appendEvents,inspectRegister} from "./document-register.mjs";
const require=createRequire(import.meta.url),{readXlsx,zipDirectory}=require("../../tools/importer/src/xlsx_reader.js");
const hash=x=>createHash("sha256").update(x).digest("hex");
const json=x=>JSON.stringify(x,null,2)+"\n";
const fail=(ok,msg)=>{if(!ok)throw Error(msg);};
const token=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(x);
const sha=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const ts=x=>typeof x==="string"&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
const clean=x=>typeof x==="string"&&x.trim().length>0;
const maxFile=32*1024*1024,maxEntry=32*1024*1024,maxExpanded=128*1024*1024;
const schema="mdse-review-workbook/0.1";
const tableSpecs={
 "Source Documents":{id:"Doc ID",required:["Family","File name","Location (folder path)","Size (bytes)","SHA-256","Accessed?"]},
 "Parts":{id:"Part ID",required:["Family","Part number (as printed)","Revision (as printed)","Source Doc IDs (BOM documents containing it)"],refs:["Source Doc IDs (BOM documents containing it)"]},
 "Properties":{id:"Property ID",required:["Family","Subject","Property","Value","Source Doc ID","Location (page / sheet!cell / section)"],refs:["Source Doc ID"],locator:"Location (page / sheet!cell / section)"},
 "BOM Relationships":{id:"Rel ID",required:["Family","Source Doc ID","Location (sheet!cell)","Parent PN","Child PN (as printed)","Qty","Child rev (as printed)"],refs:["Source Doc ID"],locator:"Location (sheet!cell)"},
 "Validation":{id:"Validation ID",required:["Family","Source Doc ID","Location","Test / section","Result"],refs:["Source Doc ID"],locator:"Location"},
 "Document Associations":{id:"Association ID",required:["Family","Source Doc ID","Relationship","Associated item","Location"],refs:["Source Doc ID"],locator:"Location"},
 "Conflicts":{id:"Conflict ID",required:["Family","Item","Attribute","Value A","Source A","Value B","Source B","Status"],refs:["Source A","Source B"],inline:true},
 "Duplicate Candidates":{id:"Group ID",required:["Family","Type","Member Doc IDs","Recommendation"],refs:["Member Doc IDs"]},
 "Missing Information":{id:"Item ID",required:["Family","Missing / unclear information","Suggested next step"]}
};
const normalizeHeader=v=>String(v??"").trim();
const relPath=v=>clean(v)&&v.length<=2000&&v.split("/").every(x=>x&&x!=="."&&x!==".."&&!/[\\:\x00-\x1f]/.test(x));
// Reuse importer reader only after checking actual decompressed sizes and worksheet coordinate bounds.
// No archive entry is extracted to disk, no formulas/macros/links executed or fetched.
export function* boundedOfficeParts(bytes){
 fail(Buffer.isBuffer(bytes)&&bytes.length>0&&bytes.length<=maxFile,"Unsupported workbook size");
 const entries=zipDirectory(bytes);fail(entries.size>0&&entries.size<=2000,"Office ZIP entry count");
 let end=-1;for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--)if(bytes.readUInt32LE(i)===0x06054b50){end=i;break;}
 fail(end>=0&&bytes.readUInt16LE(end+10)===entries.size&&bytes.readUInt16LE(end+8)===entries.size&&bytes.readUInt16LE(end+4)===0&&bytes.readUInt16LE(end+6)===0,"Duplicate or unsupported Office ZIP inventory");
 let total=0;
 for(const [name,e] of entries){
  const directory=name.endsWith("/");
  fail(relPath(directory?name.slice(0,-1):name)&&(!directory||e.usize===0)&&e.usize<=maxEntry&&Number.isSafeInteger(e.local)&&e.local>=0&&e.local+30<=bytes.length&&[0,8].includes(e.method),"Unsafe ZIP member");
  fail(bytes.readUInt32LE(e.local)===0x04034b50&&bytes.readUInt16LE(e.local+8)===e.method&&!(bytes.readUInt16LE(e.local+6)&1),"Unsupported ZIP local entry");
  const nameEnd=e.local+30+bytes.readUInt16LE(e.local+26),start=nameEnd+bytes.readUInt16LE(e.local+28);
  fail(nameEnd<=bytes.length&&bytes.subarray(e.local+30,nameEnd).toString("utf8")===name,"Office ZIP local name differs");
  fail(start<=bytes.length&&start+e.csize<=bytes.length,"Truncated ZIP member");
  const zipped=bytes.subarray(start,start+e.csize),raw=e.method===0?zipped:inflateRawSync(zipped,{maxOutputLength:maxEntry});
  fail(raw.length===e.usize,"ZIP member size mismatch");total+=raw.length;fail(total<=maxExpanded,"Workbook expanded size exceeds limit");
  yield [name,raw];
 }
}
export function boundedWorkbook(bytes,allSheets=false,strictEdit=false){
 const xml=new Map();
 for(const [name,raw] of boundedOfficeParts(bytes)){
  if(strictEdit)fail(!/externalLinks|vbaProject|embeddings|activeX|connections\.xml/i.test(name),"Linked or active workbook content unsupported");
  if(strictEdit&&/\.(xml|rels)$/.test(name))fail(!/<!DOCTYPE|<!ENTITY|TargetMode\s*=\s*["']External/i.test(raw.toString("utf8")),"Unsupported XML or external relationship");
  if(name==="xl/workbook.xml"||name==="xl/_rels/workbook.xml.rels"||/^xl\/worksheets\/[^/]+\.xml$/.test(name)){
   const v=raw.toString("utf8");fail(!/<!DOCTYPE|<!ENTITY/i.test(v),"Unsupported XML declarations");
   if(name.startsWith("xl/worksheets/")){
    if(strictEdit){
     fail(!/<(?:mergeCell|f|drawing|oleObject|hyperlink)\b/.test(v)&&!/<(?:row|col)\b[^>]*\bhidden="(?:1|true)"/.test(v),"Formula, merged, hidden or linked cells unsupported");
     const seenRows=new Set(),seenCells=new Set();
     for(const r of v.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)){
      const rn=/\br="(\d+)"/.exec(r[1])?.[1];fail(rn&&!seenRows.has(rn),"Duplicate or unnumbered edit row");seenRows.add(rn);
      for(const c of (r[2]??"").matchAll(/<c\b([^>]*?)(?:\/>|>[\s\S]*?<\/c>)/g)){const ref=/\br="([A-Z]+)(\d+)"/.exec(c[1]);fail(ref&&ref[2]===rn&&!seenCells.has(ref[0]),"Duplicate or misplaced edit cell");seenCells.add(ref[0]);}
     }
    }
    for(const m of v.matchAll(/<row\b[^>]*\br="(\d+)"/g))fail(+m[1]>=1&&+m[1]<=100001,"Worksheet row limit");
    for(const m of v.matchAll(/<c\b[^>]*\br="([A-Z]+)(\d+)"/g)){
     let col=0;for(const c of m[1])col=col*26+c.charCodeAt(0)-64;
     fail(col>=1&&col<=256&&+m[2]>=1&&+m[2]<=100001,"Worksheet cell limit");
    }
   }
   xml.set(name,v);
  }
 }
 const rels=new Map(),formulaRows=new Map();
 for(const m of (xml.get("xl/_rels/workbook.xml.rels")??"").matchAll(/<Relationship\b([^>]*)\/?>/g)){
  const id=/\bId="([^"]*)"/.exec(m[1]),t=/\bTarget="([^"]*)"/.exec(m[1]);if(id&&t)rels.set(id[1],t[1]);
 }
 for(const m of (xml.get("xl/workbook.xml")??"").matchAll(/<sheet\b([^>]*)\/?>/g)){
  const name=/\bname="([^"]*)"/.exec(m[1])?.[1],rid=/\br:id="([^"]*)"/.exec(m[1])?.[1],target=rels.get(rid);
  if(!allSheets&&!Object.hasOwn(tableSpecs,name))continue;
  fail(!formulaRows.has(name),"Duplicate worksheet name");
  fail(target,"Required worksheet relationship missing");
  const raw=xml.get(target.startsWith("/")?target.slice(1):"xl/"+target.replace(/^\.\//,""));
  fail(raw!==undefined,"Required worksheet path unsupported");
  const rows=new Set();for(const r of raw.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)){
   const nr=/\br="(\d+)"/.exec(r[1]);fail(nr,"Worksheet row without number");if(/<f\b/.test(r[2]??""))rows.add(+nr[1]);
  }formulaRows.set(name,rows);
 }
 return formulaRows;
}
function sourceAccess(v){
 const t=String(v??"").trim().toLowerCase();
 return /^yes\b.*full file/.test(t)?"full":/^partial\b/.test(t)?"partial":/^no\b.*located/.test(t)?"located":/inaccessible|access denied/.test(t)?"inaccessible":"unknown";
}
const eventId=(digest,root,sourceId)=>"inv-"+hash(json([digest,root,sourceId])).slice(0,48);
const rowId=(digest,table,id,row)=>"row-"+hash(json([digest,table,id,row])).slice(0,48);
function references(v,ids,inline){
 const t=String(v??"").trim();if(!t)return {ids:[],unknown:[]};
 const tokens=t.match(/[A-Za-z0-9_-]+/g)??[],found=[...new Set(tokens.filter(x=>ids.has(x)))];
 // Inline evidence includes arbitrary prose; only explicit exact ID tokens are understood.
 const unknown=inline?[]:[...new Set(tokens.filter(x=>!ids.has(x)))];
 return {ids:found,unknown};
}
function sourceSize(v){return typeof v==="string"&&/^\d+$/.test(v)&&Number.isSafeInteger(Number(v))?Number(v):null;}
export function planReviewWorkbook(workbook,options){
 const {reportSha256,root,actor,at,formulaRows=new Map()}=options;
 const checked=options.contextSession?checkWorkbookContext(options.contextSession):null;
 const contextNotes=new Map((checked?.notes??[]).map(n=>[n.uid,n]));
 fail(sha(reportSha256)&&token(root)&&token(actor)&&ts(at),"Invalid report identity, logical root or actor");
 fail(Array.isArray(workbook?.sheets),"Workbook required");
 const sheets=new Map(),rows=[],findings=[],inventoryEvents=[],sourceIds=new Map();
 for(const sheet of workbook.sheets){fail(!sheets.has(sheet.name),"Duplicate worksheet name");sheets.set(sheet.name,sheet);}
 for(const [table,spec] of Object.entries(tableSpecs)){
  const sheet=sheets.get(table);fail(sheet&&Array.isArray(sheet.rows)&&sheet.rows.length>=1,"Required worksheet missing: "+table);
  const headers=sheet.rows[0].map(c=>normalizeHeader(c?.v));
  fail(headers.every(Boolean)&&headers.length===new Set(headers).size&&[spec.id,...spec.required].every(h=>headers.includes(h)),"Missing/duplicate headers: "+table);
  fail(!formulaRows.get(table)?.has(1),"Formula header unsupported");
  const observedIds=new Map();
  for(let i=1;i<sheet.rows.length;i++){
   const row=sheet.rows[i],cells=row.map(c=>c?.v??null);
   if(cells.every(x=>x===null||x===""))continue;
   const values=Object.fromEntries(headers.map((h,j)=>[h,cells[j]??null]));
   const id=values[spec.id],record={id:rowId(reportSha256,table,id,i+1),table,row:i+1,sourceId:id,values,sourceReferences:[],issues:[],status:"candidate"};
   if(!clean(id)||!/^[A-Za-z0-9_-]{1,100}$/.test(id))record.issues.push("invalid-record-id");
   else {const a=observedIds.get(id)??[];a.push(record);observedIds.set(id,a);}
   if(cells.slice(headers.length).some(x=>x!==null&&x!==""))record.issues.push("unmapped-columns");
   if(row.hidden)record.issues.push("hidden-row");
   if(formulaRows.get(table)?.has(i+1))record.issues.push("formula-cached-value");
   if(row.some(c=>c?.kind==="error"||c?.struck||c?.runs?.some(x=>x.strike)))record.issues.push("error-or-redline-cell");
   rows.push(record);
  }
  for(const a of observedIds.values())if(a.length>1)for(const r of a)r.issues.push("duplicate-record-id");
 }
 for(const r of rows.filter(x=>x.table==="Source Documents")){
  const v=r.values,id=r.sourceId,loc=v["Location (folder path)"],access=sourceAccess(v["Accessed?"]),size=sourceSize(v["Size (bytes)"]),supplied=String(v["SHA-256"]??"").trim().toLowerCase();
  if(!relPath(loc))r.issues.push("unsafe-location");
  if(supplied&&!sha(supplied))r.issues.push("invalid-reported-hash");
  if(clean(v["Size (bytes)"])&&size===null)r.issues.push("invalid-reported-size");
  if(access==="full"&&(!sha(supplied)||size===null))r.issues.push("missing-full-read-fingerprint");
  if(access==="unknown")r.issues.push("unknown-access");
  if(!r.issues.length){
   const sourceIdentity=clean(v["Document identity as stated in content"])?v["Document identity as stated in content"]:null,family=clean(v.Family)?v.Family:null;
   if([sourceIdentity,family].some(x=>x!==null&&(!clean(x)||x.length>2000||/[\x00-\x1f]/.test(x))))r.issues.push("unsupported-source-metadata");
   else{
    const e={id:eventId(reportSha256,root,id),type:"inventory",actor,at,data:{root,relativePath:loc,reportSha256,sourceId:id,sheetRow:r.row,reportedAccess:access,reportedSha256:sha(supplied)?supplied:null,reportedSize:size,family,sourceIdentity}};
    inventoryEvents.push(e);sourceIds.set(id,e);r.sourceReferences=[e.id];
   }
  }
 }
 for(const r of rows.filter(x=>x.table!=="Source Documents")){
  const spec=tableSpecs[r.table],v=r.values;let ids=[];
  for(const field of spec.refs??[]){
   const q=references(v[field],sourceIds,spec.inline);
   if(q.unknown.length||!q.ids.length)r.issues.push("unresolved-source-reference:"+field);
   ids.push(...q.ids);
  }
  r.sourceReferences=[...new Set(ids)].map(i=>sourceIds.get(i).id);
  if(ids.some(i=>sourceIds.get(i).data.reportedAccess!=="full"))r.issues.push("partial-or-unread-source");
  if(spec.locator&&!clean(v[spec.locator]))r.issues.push("missing-source-locator");
  if(r.table==="BOM Relationships"){
   if(!clean(v["Parent PN"])||!clean(v["Child PN (as printed)"]))r.issues.push("unresolved-parent-or-child");
   if(!clean(v.Qty)||!/^\d+(?:\.\d+)?$/.test(v.Qty.trim()))r.issues.push("quantity-needs-review");
   if(!clean(v["Child rev (as printed)"]))r.issues.push("unknown-child-revision");
  }
  if(r.table==="Properties"&&(!clean(v.Property)||!clean(v.Subject)||!clean(v.Value)))r.issues.push("missing-property-data");
  if(r.table==="Conflicts")r.issues.push("conflict-resolution-required");
  if(r.table==="Duplicate Candidates")r.issues.push("file-disposition-review-only");
  if(r.table==="Missing Information")r.issues.push("missing-information");
  if(checked&&["Parts","Properties","BOM Relationships","Validation","Document Associations"].includes(r.table)){
   const state=v["Context Comparison"],noteUid=v["Context Note UID"],noteSha256=v["Context Note SHA-256"],n=contextNotes.get(noteUid);
   const subject=r.table==="Parts"?v["Part number (as printed)"]:r.table==="Properties"?v.Subject:r.table==="BOM Relationships"?v["Parent PN"]:null;
   if(!["already-present","differs","not-found-in-scope","unresolved"].includes(state))r.issues.push("context-comparison-required");
   else if(state==="unresolved")r.issues.push("context-unresolved");
   else if(state==="not-found-in-scope"){
    if(clean(noteUid)||clean(noteSha256)||subject&&[...contextNotes.values()].some(x=>x.partNumber===subject||x.uid===subject))r.issues.push("context-absence-conflicts-with-snapshot");
   }else{
    if(!n||n.noteSha256!==noteSha256)r.issues.push("context-note-reference-invalid");
    else if(subject&&n.partNumber!==subject&&n.uid!==subject)r.issues.push("context-target-mismatch");
    else if(r.table==="Parts"&&clean(v["Revision (as printed)"])){
     const cl1=bomSplitRev(v["Revision (as printed)"]).cl1;
     if((n.revision??"")!==(cl1===BOM_DASH0_CL1?"":cl1))r.issues.push("context-revision-mismatch");
    }
   }
   r.contextComparison={state:state??null,noteUid:noteUid??null,noteSha256:noteSha256??null};
   if(state==="already-present"&&!r.issues.length)r.status="match";
  }
 }
 for(const r of rows){if(r.issues.length){r.status="held";for(const code of r.issues)findings.push({rowId:r.id,table:r.table,row:r.row,code});}}
 const counts={};for(const r of rows){const c=counts[r.table]??={total:0,candidate:0,held:0,...(checked?{match:0}:{})};c.total++;c[r.status]++;}
 const groups=new Map();for(const r of rows){
  if(r.table==="Source Documents")continue;
  const family=r.values.Family??"unassigned";
  // Conflicts and disposition groups are separately reviewable; group extraction by family/table.
  const subject=r.table==="Conflicts"?r.values.Item??r.sourceId:r.table==="Duplicate Candidates"?r.sourceId:"";
  const key=json([family,r.table,subject,r.status]);let g=groups.get(key);
  if(!g){g={id:"task-"+hash(json([reportSha256,key])).slice(0,48),family,table:r.table,subject,status:r.status,rowIds:[]};groups.set(key,g);}
  g.rowIds.push(r.id);
 }
 const body={schema,reportSha256,root,actor,at,counts,inventoryEvents,rows,findings,reviewTasks:[...groups.values()],warnings:workbook.warnings??[],...(checked?{contextBinding:checked.binding}:{}),authorizesVaultWrite:false,authorizesFileAction:false};
 return {...body,planSha256:hash(json(body))};
}
export async function readReviewWorkbook(file,options){
 fail(path.extname(file).toLowerCase()===".xlsx","Only .xlsx review workbook supported");
 const stat=fs.statSync(file);fail(stat.isFile()&&stat.size>0&&stat.size<=maxFile,"Invalid workbook size");
 const bytes=fs.readFileSync(file),formulaRows=boundedWorkbook(bytes);
 return planReviewWorkbook(await readXlsx(bytes),{...options,reportSha256:hash(bytes),formulaRows});
}
export function validatePlan(plan){
 const {planSha256,...body}=plan??{};
 fail(body.schema===schema&&sha(planSha256)&&hash(json(body))===planSha256&&body.authorizesVaultWrite===false&&body.authorizesFileAction===false&&Array.isArray(body.inventoryEvents),"Plan binding failed");
 // Guard the registry against smuggled event types and identities. This is not a signature.
 for(const e of body.inventoryEvents)fail(e.type==="inventory"&&e.id===eventId(body.reportSha256,body.root,e.data.sourceId)&&e.actor===body.actor&&e.at===body.at&&e.data.root===body.root&&e.data.reportSha256===body.reportSha256,"Unbound inventory assertion");
 if(body.contextBinding)fail(body.contextBinding.schema==="mdse-workbook-context-binding/0.1"&&[body.contextBinding.contextSha256,body.contextBinding.requestSha256,body.contextBinding.scopeSha256].every(sha),"Invalid context binding");
 return body;
}
export function requireFreshReviewContext(plan,session,expectedVault=null){
 const body=validatePlan(plan);if(body.contextBinding)checkWorkbookContext(session,body.contextBinding,expectedVault);
 else fail(!session,"Legacy workbook has no context binding; prepare a context-bound plan");
}
export function registerReviewPlan(registry,plan){
 const body=validatePlan(plan),known=new Map(inspectRegister(registry).inventoryAssertions.map(e=>[e.id,e]));
 const events=[];let unchanged=0;
 for(const e of body.inventoryEvents){
  const old=known.get(e.id);if(old){fail(json(old.data)===json(e.data),"Inventory identity conflict");unchanged++;}else events.push(e);
 }
 // Appends only reported inventory, never verified observations or imported statuses.
 const result=events.length?appendEvents(registry,events):{written:0,unchanged:0};
 return {reportSha256:body.reportSha256,planSha256:plan.planSha256,registered:result.written,unchanged:unchanged+result.unchanged,sourceRows:body.counts["Source Documents"]?.total??0,heldSourceRows:body.counts["Source Documents"]?.held??0,authorizesVaultWrite:false};
}
export function reviewTemplate(plan,reviewer){
 const body=validatePlan(plan);fail(token(reviewer),"Reviewer label required");
 return {schema:"mdse-review-decisions/0.1",planSha256:plan.planSha256,reviewer,decisions:body.reviewTasks.map(task=>({taskId:task.id,action:"pending",comment:""}))};
}
export function reviewTask(plan,taskId){
 const body=validatePlan(plan),task=body.reviewTasks.find(t=>t.id===taskId);
 fail(task,"Unknown task");const ids=new Set(task.rowIds),rows=body.rows.filter(r=>ids.has(r.id));
 const refs=new Set(rows.flatMap(r=>r.sourceReferences));
 return {task,rows,sources:body.inventoryEvents.filter(e=>refs.has(e.id))};
}
export function recordReview(plan,decisions,at,contextSession=null){
 requireFreshReviewContext(plan,contextSession);const body=validatePlan(plan);
 fail(decisions?.schema==="mdse-review-decisions/0.1"&&decisions.planSha256===plan.planSha256&&token(decisions.reviewer)&&ts(at)&&Array.isArray(decisions.decisions),"Decision binding or reviewer invalid");
 fail(Object.keys(decisions).every(k=>["schema","planSha256","reviewer","decisions"].includes(k)),"Unexpected decision field");
 const tasks=new Map(body.reviewTasks.map(t=>[t.id,t])),seen=new Set(),counts={pending:0,acceptedProposals:0,confirmedMatches:0,rejected:0,held:0,revise:0};
 const saved=[];
 for(const d of decisions.decisions){
  fail(d&&Object.keys(d).every(k=>["taskId","action","comment"].includes(k))&&tasks.has(d.taskId)&&!seen.has(d.taskId)&&["pending","accept-proposal","confirm-match","reject","hold","revise"].includes(d.action)&&typeof d.comment==="string"&&d.comment.length<=10000,"Invalid or duplicate review decision");
  const task=tasks.get(d.taskId);seen.add(d.taskId);
  fail(d.action!=="accept-proposal"||task.status==="candidate","Held tasks or matched tasks cannot be accepted; resolve evidence/impact first");
  fail(d.action!=="confirm-match"||task.status==="match","Only reported matches may be confirmed");
  fail(["pending","accept-proposal"].includes(d.action)||clean(d.comment),"Review disposition requires comment");
  const key={"pending":"pending","accept-proposal":"acceptedProposals","confirm-match":"confirmedMatches","reject":"rejected","hold":"held","revise":"revise"}[d.action];
  counts[key]+=task.rowIds.length;saved.push({...d,rowIds:task.rowIds});
 }
 for(const task of tasks.values())if(!seen.has(task.id))counts.pending+=task.rowIds.length;
 const receipt={schema:"mdse-review-receipt/0.1",planSha256:plan.planSha256,reviewer:decisions.reviewer,at,counts,decisions:saved,authorizesVaultWrite:false,authorizesFileAction:false,authorizesRelease:false};
 return {...receipt,receiptSha256:hash(json(receipt))};
}
function writePrivate(dest,value){
 const abs=path.resolve(dest),repo=fs.realpathSync(path.resolve(import.meta.dirname,"../..")),actual=path.join(fs.realpathSync(path.dirname(abs)),path.basename(abs)),rel=path.relative(repo,actual);
 fail(path.isAbsolute(rel)||rel===".."||rel.startsWith(".."+path.sep),"Output must be stored outside repository");
 fs.writeFileSync(actual,json(value),{flag:"wx",mode:0o600});
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
 try{
  const [cmd,...a]=process.argv.slice(2);
  if((cmd==="plan"&&a.length===5)||(cmd==="plan-context"&&a.length===8)){
   const contextSession=cmd==="plan-context"?{request:JSON.parse(fs.readFileSync(a[5],"utf8")),exported:a[6],returnedSha256:a[7]}:null;
   const plan=await readReviewWorkbook(a[0],{root:a[1],actor:a[2],at:a[3],contextSession});
   writePrivate(a[4],plan);
   console.log(json({reportSha256:plan.reportSha256,counts:plan.counts,reviewTasks:plan.reviewTasks.length}));
  }else if(cmd==="register"&&a.length===2)console.log(json(registerReviewPlan(a[0],JSON.parse(fs.readFileSync(a[1],"utf8")))));
  else if(cmd==="task"&&a.length===2)console.log(json(reviewTask(JSON.parse(fs.readFileSync(a[0],"utf8")),a[1])));
  else if(cmd==="review-template"&&a.length===3)writePrivate(a[2],reviewTemplate(JSON.parse(fs.readFileSync(a[0],"utf8")),a[1]));
  else if((cmd==="review"&&a.length===4)||(cmd==="review-context"&&a.length===7)){
   const contextSession=cmd==="review-context"?{request:JSON.parse(fs.readFileSync(a[4],"utf8")),exported:a[5],returnedSha256:a[6]}:null;
   const receipt=recordReview(JSON.parse(fs.readFileSync(a[0],"utf8")),JSON.parse(fs.readFileSync(a[1],"utf8")),a[2],contextSession);writePrivate(a[3],receipt);console.log(json(receipt.counts));
  }else throw Error("Usage: plan WORKBOOK.xlsx NAMED_ROOT ACTOR ISO-UTC NEW-PRIVATE-PLAN.json | plan-context WORKBOOK NAMED_ROOT ACTOR ISO-UTC NEW-PLAN REQUEST EXPORT RETURNED-DIGEST | register PRIVATE-REGISTER PRIVATE-PLAN.json | task PLAN TASK-ID | review-template PLAN REVIEWER NEW-DECISIONS.json | review PLAN DECISIONS ISO-UTC NEW-RECEIPT.json | review-context PLAN DECISIONS ISO-UTC NEW-RECEIPT REQUEST EXPORT RETURNED-DIGEST");
 }catch(e){console.error(e.message);process.exitCode=1;}
}
