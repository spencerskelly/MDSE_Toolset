#!/usr/bin/env node
// Manual local review: no AI API, network, vault writes, file disposition or release.
import fs from "node:fs";
import path from "node:path";
import {createHash} from "node:crypto";
import {pathToFileURL} from "node:url";
import {validatePlan,requireFreshReviewContext} from "./review-workbook.mjs";
const json=x=>JSON.stringify(x,null,2)+"\n";
const hash=x=>createHash("sha256").update(json(x)).digest("hex");
const requireThat=(ok,message)=>{if(!ok)throw Error(message);};
const token=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(x);
const time=x=>typeof x==="string"&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
const keys=(o,allowed)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).every(k=>allowed.includes(k));
const seal=(body,key)=>({...body,[key]:hash(body)});
function verify(value,key,schema){
 const {[key]:digest,...body}=value??{};
 requireThat(body.schema===schema&&digest===hash(body),"Invalid "+schema+" checksum");
 return body;
}
function index(plan){
 const body=validatePlan(plan),rows=new Map(),tasks=new Map();
 for(const r of body.rows){requireThat(!rows.has(r.id),"Duplicate row");rows.set(r.id,r);}
 for(const t of body.reviewTasks)for(const id of t.rowIds){
  requireThat(rows.has(id)&&rows.get(id).table!=="Source Documents"&&!tasks.has(id),"Unmapped or duplicate row task");
  tasks.set(id,t);
 }
 requireThat(tasks.size===body.rows.filter(r=>r.table!=="Source Documents").length,"Incomplete task index");
 return {body,rows,tasks};
}
export function assignmentTemplate(plan){
 const {tasks}=index(plan);
 return {schema:"mdse-family-assignment-request/0.1",planSha256:plan.planSha256,families:[...new Set([...tasks.values()].map(t=>t.family))].map(family=>({family,reviewer:""}))};
}
export function assignFamilies(plan,request,coordinator,at){
 const {tasks}=index(plan),families=new Set([...tasks.values()].map(t=>t.family));
 requireThat(keys(request,["schema","planSha256","families"])&&request.schema==="mdse-family-assignment-request/0.1"&&request.planSha256===plan.planSha256&&Array.isArray(request.families)&&token(coordinator)&&time(at),"Invalid assignment request");
 const owners=new Map();
 for(const f of request.families){
  requireThat(keys(f,["family","reviewer"])&&families.has(f.family)&&!owners.has(f.family)&&(f.reviewer===""||token(f.reviewer)),"Invalid family assignment");
  owners.set(f.family,f.reviewer);
 }
 const assignments=[...tasks].map(([rowId,t])=>({rowId,reviewer:owners.get(t.family)||null}));
 return seal({schema:"mdse-row-assignment/0.1",planSha256:plan.planSha256,coordinator,at,assignments,authorizesVaultWrite:false},"assignmentSha256");
}
function assignmentIndex(plan,assignment){
 const ix=index(plan),body=verify(assignment,"assignmentSha256","mdse-row-assignment/0.1");
 requireThat(body.planSha256===plan.planSha256&&body.authorizesVaultWrite===false&&token(body.coordinator)&&time(body.at)&&Array.isArray(body.assignments),"Assignment does not bind plan");
 const owners=new Map();
 for(const a of body.assignments){
  requireThat(ix.tasks.has(a.rowId)&&!owners.has(a.rowId)&&(a.reviewer===null||token(a.reviewer)),"Invalid assigned row");
  owners.set(a.rowId,a.reviewer);
 }
 requireThat(owners.size===ix.tasks.size,"Incomplete assignment");
 return {...ix,owners};
}
export function rowDraft(plan,assignment,reviewer){
 const {owners}=assignmentIndex(plan,assignment);requireThat(token(reviewer),"Reviewer label required");
 const ids=[...owners].filter(([,o])=>o===reviewer).map(([id])=>id);
 requireThat(ids.length>0,"No rows assigned to reviewer");
 return {schema:"mdse-row-review-draft/0.1",planSha256:plan.planSha256,assignmentSha256:assignment.assignmentSha256,reviewer,decisions:[]};
}
const actions=["accept-proposal","confirm-match","reject","revise","hold"];
function decisionsFor(ix,reviewer,decisions){
 requireThat(token(reviewer)&&Array.isArray(decisions),"Invalid row decisions");
 requireThat([...ix.owners.values()].includes(reviewer),"Reviewer has no assigned rows");
 const seen=new Set();
 for(const d of decisions){
  requireThat(keys(d,["rowId","action","comment"])&&ix.owners.get(d.rowId)===reviewer&&!seen.has(d.rowId)&&actions.includes(d.action)&&typeof d.comment==="string"&&d.comment.length<=10000,"Invalid, duplicate or unassigned row decision");
  seen.add(d.rowId);
  requireThat(d.action!=="accept-proposal"||ix.rows.get(d.rowId).status==="candidate","Held row or match cannot be accepted as proposal");
  requireThat(d.action!=="confirm-match"||ix.rows.get(d.rowId).status==="match","Only reported matches may be confirmed");
  requireThat(d.action==="accept-proposal"||d.comment.trim(),"Non-accept decision requires comment");
 }
 return decisions.map(d=>({rowId:d.rowId,action:d.action,comment:d.comment}));
}
export function recordRows(plan,assignment,draft,at,contextSession=null){
 requireFreshReviewContext(plan,contextSession);
 const ix=assignmentIndex(plan,assignment);
 requireThat(keys(draft,["schema","planSha256","assignmentSha256","reviewer","decisions"])&&draft.schema==="mdse-row-review-draft/0.1"&&draft.planSha256===plan.planSha256&&draft.assignmentSha256===assignment.assignmentSha256&&time(at),"Draft is stale or invalid");
 const decisions=decisionsFor(ix,draft.reviewer,draft.decisions);
 return seal({schema:"mdse-row-review-receipt/0.1",planSha256:plan.planSha256,assignmentSha256:assignment.assignmentSha256,reviewer:draft.reviewer,at,decisions,authorizesVaultWrite:false,authorizesRelease:false,authorizesFileAction:false},"receiptSha256");
}
function route(row){
 if(["Parts","BOM Relationships"].includes(row.table))return "controlled-change-assessment";
 if(row.table==="Properties")return "property-impact-and-dictionary-review";
 if(row.table==="Validation")return "verification-evidence-mapping";
 if(row.table==="Document Associations")return "document-identity-association-review";
 return "unmapped-hold";
}
export function collectRows(plan,assignment,receipts,contextSession=null){
 requireFreshReviewContext(plan,contextSession);
 const ix=assignmentIndex(plan,assignment),reviewers=new Set(),decisions=new Map();
 requireThat(Array.isArray(receipts),"Receipts required");
 for(const r of receipts){
  const b=verify(r,"receiptSha256","mdse-row-review-receipt/0.1");
  requireThat(b.planSha256===plan.planSha256&&b.assignmentSha256===assignment.assignmentSha256&&time(b.at)&&b.authorizesVaultWrite===false&&b.authorizesFileAction===false&&b.authorizesRelease===false&&!reviewers.has(b.reviewer),"Stale, duplicate or unauthorized receipt");
  reviewers.add(b.reviewer);
  for(const d of decisionsFor(ix,b.reviewer,b.decisions))decisions.set(d.rowId,{...d,reviewer:b.reviewer,receiptSha256:r.receiptSha256});
 }
 const counts={unassigned:0,pending:0,acceptedProposals:0,confirmedMatches:0,rejected:0,held:0,revise:0},proposals=[],outcomes=[];
 for(const [rowId,reviewer] of ix.owners){
  const d=decisions.get(rowId),row=ix.rows.get(rowId);
  const status=d?({"accept-proposal":"acceptedProposals","confirm-match":"confirmedMatches",reject:"rejected",hold:"held",revise:"revise"})[d.action]:reviewer?"pending":"unassigned";
  counts[status]++;outcomes.push({rowId,reviewer,status,decision:d??null});
  if(d?.action==="accept-proposal")proposals.push({row,reviewer,receiptSha256:d.receiptSha256,route:route(row),sourceAssertions:ix.body.inventoryEvents.filter(e=>row.sourceReferences.includes(e.id)),requiresCurrentVaultComparison:true,requiresManagedApproval:true});
 }
 return seal({schema:"mdse-row-proposal-handoff/0.1",planSha256:plan.planSha256,assignmentSha256:assignment.assignmentSha256,counts,outcomes,proposals,...(ix.body.contextBinding?{contextBinding:ix.body.contextBinding}:{}),authorizesVaultWrite:false,authorizesRelease:false,authorizesFileAction:false},"handoffSha256");
}
const load=f=>JSON.parse(fs.readFileSync(f,"utf8"));
const contextArgs=(a,i)=>({request:load(a[i]),exported:a[i+1],returnedSha256:a[i+2]});
function save(dest,value){
 const abs=path.resolve(dest),real=path.join(fs.realpathSync(path.dirname(abs)),path.basename(abs)),repo=fs.realpathSync(path.resolve(import.meta.dirname,"../..")),rel=path.relative(repo,real);
 requireThat(path.isAbsolute(rel)||rel===".."||rel.startsWith(".."+path.sep),"Output must be outside repository");
 fs.writeFileSync(real,json(value),{flag:"wx",mode:0o600});
}
function outsideVault(dest,vault){const root=fs.realpathSync(vault),parent=fs.realpathSync(path.dirname(path.resolve(dest))),rel=path.relative(root,parent);requireThat(path.isAbsolute(rel)||rel===".."||rel.startsWith(".."+path.sep),"Preview output must remain outside vault");}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href)try{
 const [cmd,...a]=process.argv.slice(2);
 if(cmd==="assignment-template"&&a.length===2)save(a[1],assignmentTemplate(load(a[0])));
 else if(cmd==="assign"&&a.length===5)save(a[4],assignFamilies(load(a[0]),load(a[1]),a[2],a[3]));
 else if(cmd==="draft"&&a.length===4)save(a[3],rowDraft(load(a[0]),load(a[1]),a[2]));
 else if((cmd==="review"&&a.length===5)||(cmd==="review-context"&&a.length===8))save(a[4],recordRows(load(a[0]),load(a[1]),load(a[2]),a[3],cmd==="review-context"?contextArgs(a,5):null));
 else if((cmd==="collect"&&a.length>=3)||(cmd==="collect-context"&&a.length>=6)){const out=collectRows(load(a[0]),load(a[1]),a.slice(cmd==="collect-context"?6:3).map(load),cmd==="collect-context"?contextArgs(a,3):null);save(a[2],out);console.log(json(out.counts));}
 else if(cmd==="mapping-template"&&a.length===2){const {mappingTemplate}=await import("./import-preview.mjs");save(a[1],mappingTemplate(load(a[0])));}
 else if((cmd==="preview-enhancement"&&a.length===5)||(cmd==="preview-enhancement-context"&&a.length===8)){const {previewEnhancement,readLocalVault}=await import("./import-preview.mjs");outsideVault(a[4],a[2]);const out=previewEnhancement(load(a[0]),load(a[1]),readLocalVault(a[2]),a[3],cmd==="preview-enhancement-context"?contextArgs(a,5):null);save(a[4],out);console.log(json({rows:out.outcomes.length,draftParts:out.enhancementDraft.parts.length,draftProperties:out.enhancementDraft.properties.length,existingPropertyUpdates:out.existingPropertyUpdates.length,findings:out.preflight.findings.length}));}
 else if((cmd==="preview-original-bom"&&(a.length===7||a.length===8))||(cmd==="preview-original-bom-context"&&(a.length===10||a.length===11))){const {previewOriginalBom,readLocalVault}=await import("./import-preview.mjs");outsideVault(a[6],a[3]);const stat=fs.statSync(a[2]);requireThat(stat.isFile()&&stat.size<=32*1024*1024,"Invalid BOM file");const out=await previewOriginalBom(load(a[0]),a[1],fs.readFileSync(a[2]),readLocalVault(a[3]),a[4],a[5],cmd==="preview-original-bom-context"?a[10]??null:a[7]??null,cmd==="preview-original-bom-context"?contextArgs(a,7):null);save(a[6],out);console.log(json({items:out.items.length,holds:out.holds.length,rows:out.rowAudit.length}));}
 else if(cmd==="native-bom-selection"&&a.length===2){const {nativeBomSelectionTemplate}=await import("./import-preview.mjs");save(a[1],nativeBomSelectionTemplate(load(a[0])));}
 else if(cmd==="native-bom-package"&&(a.length===11||a.length===12)){const {prepareNativeBomPackage,readLocalVault}=await import("./import-preview.mjs");outsideVault(a[7],a[3]);const stat=fs.statSync(a[2]);requireThat(stat.isFile()&&stat.size<=32*1024*1024,"Invalid BOM file");const pack=await prepareNativeBomPackage(load(a[0]),a[1],fs.readFileSync(a[2]),readLocalVault(a[3]),a[4],a[5],a[11]??null,contextArgs(a,8),load(a[6]));save(a[7],pack);console.log(json({fingerprint:pack.fingerprint,proposedNotes:pack.writes.length}));}
 else throw Error("Usage: assignment-template PLAN NEW-REQUEST | assign PLAN REQUEST COORDINATOR ISO-UTC NEW-ASSIGNMENT | draft PLAN ASSIGNMENT REVIEWER NEW-DRAFT | review PLAN ASSIGNMENT DRAFT ISO-UTC NEW-RECEIPT | collect PLAN ASSIGNMENT NEW-HANDOFF [RECEIPT ...] | mapping-template HANDOFF NEW-MAPPING | preview-enhancement HANDOFF MAPPING VAULT ISO-UTC NEW-PREVIEW | preview-original-bom HANDOFF SOURCE-ID BOM.xlsx-or-csv VAULT AUTHOR-CODE ISO-UTC NEW-PREVIEW [SHEET] | review-context PLAN ASSIGNMENT DRAFT UTC RECEIPT REQUEST EXPORT DIGEST | collect-context PLAN ASSIGNMENT HANDOFF REQUEST EXPORT DIGEST [RECEIPTS...] | preview-enhancement-context HANDOFF MAPPING VAULT UTC PREVIEW REQUEST EXPORT DIGEST | preview-original-bom-context HANDOFF SOURCE-ID BOM VAULT AUTHOR UTC PREVIEW REQUEST EXPORT DIGEST [SHEET] | native-bom-selection PREVIEW NEW-SELECTION | native-bom-package HANDOFF SOURCE-ID BOM VAULT AUTHOR UTC SELECTION NEW-PACKAGE REQUEST EXPORT DIGEST [SHEET]");
}catch(e){console.error(e.message);process.exitCode=1;}
