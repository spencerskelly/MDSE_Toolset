// Read-only handoff of explicit accepted contextual proposals to the existing
// governed part-property workbook. No native package or vault write authority.
import fs from "node:fs";
import path from "node:path";
import {createHash,randomUUID} from "node:crypto";
import {readReviewedBatch} from "./intake-queue.mjs";
import {prepareVaultWorkbook,encodeEditWorkbook,previewVaultWorkbook,decodeEditWorkbook,privateFolder} from "./edit-workbook.mjs";
import {editCsv,parseEditCsv,EDIT_HEADER} from "./edit-roundtrip.mjs";
import {PLM_FIELDS} from "../../tools/workbench/src/edit_plm.ts";
import {propertyValidate} from "../../tools/core/src/property_fields.ts";
const json=x=>JSON.stringify(x,null,2)+"\n",sha=x=>createHash("sha256").update(x).digest("hex");
const check=(x,m)=>{if(!x)throw Error(m);};
export async function prepareReviewedProposals(queue,batch,owner,vault){
 const b=readReviewedBatch(queue,batch,owner,vault),decisions=new Map(b.decision.decisions.map(d=>[d.id,d]));
 const rows=[],mapped=[],notes=b.context.notes;
 for(const p of b.result.proposals){
  const d=decisions.get(p.id),ref=p.comparison?.noteRefs?.[0],n=notes.find(n=>n.uid===ref?.uid);
  const row={id:p.id,target:p.target,field:p.field,value:p.value,decision:d.action,evidence:p.evidence,rationale:p.rationale,comment:d.comment,state:"held",reason:"",uid:n?.uid??null,revision:n?.revision??null};
  rows.push(row);
  if(d.action!=="accept-proposal"){row.state="not-selected";row.reason="Engineer did not accept proposal";continue;}
  if(p.comparison?.state!=="differs"||p.comparison.noteRefs.length!==1||!n||n.type!=="Object"||!n.partNumber||
    (p.target!==n.uid&&(p.target!==n.partNumber||notes.filter(x=>x.partNumber===p.target).length!==1))){
   row.reason="Exact existing revision UID or unambiguous scoped PN required";continue;
  }
  if(!PLM_FIELDS.includes(p.field)||typeof p.value!=="string"||!p.value||propertyValidate(p.field,p.value)||n.revision&&["objectType","partCategory"].includes(p.field)){
   row.reason="Unsupported or invalid native part field; use appropriate native review";continue;
  }
  if(b.result.conflicts.some(c=>c.field===p.field&&[p.target,n.uid,n.partNumber].includes(c.target))){
   row.reason="Source conflict requires separate resolution";continue;
  }
  mapped.push({row,n,p});
 }
 // No arbitrary winner when the same exact note and field has competing proposals.
 for(const x of mapped)if(mapped.filter(y=>y.n.uid===x.n.uid&&y.p.field===x.p.field).length>1)x.row.reason="Multiple accepted proposals for one field";
 const ready=mapped.filter(x=>!x.row.reason),byUid=new Map();
 for(const {n,p} of ready){const fields=byUid.get(n.uid)??[];fields.push(p.field);byUid.set(n.uid,fields);}
 let session=null,bytes=null,native=null;
 if(ready.length){
  const request={schema:"mdse-edit-workbook-request/0.1",actor:owner,approvedRoots:b.approvedRoots,selection:[...byUid].map(([uid,fields])=>({uid,fields}))};
  try{
  const prepared=prepareVaultWorkbook(vault,request);
  const csv=await decodeEditWorkbook(prepared.bytes,prepared.session.baseline);
  const changed=parseEditCsv(csv).map(r=>{
   const x=ready.find(x=>"uid:"+x.n.uid===r[1]&&"field:"+x.p.field===r[2]);
   check(x,"Unexpected edit baseline mapping");return [...r.slice(0,4),"set","text:"+x.p.value];
  });
  session=prepared.session;
  bytes=encodeEditWorkbook({baseline:session.baseline,workingCsv:editCsv([EDIT_HEADER,...changed])});
  native=await previewVaultWorkbook(vault,session,bytes,owner,session.sessionSha256);
  for(const {row,n,p} of ready){
   const c=native.changes.find(c=>c.uid===n.uid&&c.field===p.field);
   row.state=c?.state==="proposal"&&native.nativePreviews.some(v=>v.uid===n.uid&&Object.hasOwn(v.fields,p.field))?"native-preview":c?.state==="unchanged"?"already-current":"held";
   row.reason=row.state==="native-preview"?"Independent native impact review required":row.state==="already-current"?"Current value already matches":"Native planner held or conflicted";
  }
  // No partially planned workbook can be mistaken for an approved change set.
  if(ready.some(x=>x.row.state==="held")){bytes=null;session=null;for(const x of ready)if(x.row.state==="native-preview"){x.row.state="held";x.row.reason="Workbook withheld due to another native planner hold";}}
  }catch(e){session=null;bytes=null;native=null;for(const x of ready){x.row.state="held";x.row.reason="Native workbook preparation held: "+String(e.message).slice(0,500);}}
 }
 const review={schema:"mdse-reviewed-queue-proposals/0.1",batchId:batch,owner,binding:b.binding,sourceRoot:b.sourceRoot,sourceFiles:b.sourceFiles,rows,otherDecisions:[...b.result.fileReviews,...b.result.conflicts,...b.result.alreadyPresent].map(item=>({item,decision:decisions.get(item.id)})),nativePreview:native,workbookSha256:bytes?sha(bytes):null,sessionSha256:session?.sessionSha256??null,authorizesVaultWrite:false,authorizesRelease:false,authorizesFileAction:false};
 return {review,session,bytes};
}
export async function saveReviewedProposals(queue,batch,owner,vault,returns,prepared){
 const current=readReviewedBatch(queue,batch,owner,vault);
 check(prepared.review.batchId===batch&&prepared.review.owner===owner,"Handoff batch or reviewer mismatch");
 check(json(current.binding)===json(prepared.review.binding),"Reviewed result changed after preview");
 if(prepared.bytes){
  check(sha(prepared.bytes)===prepared.review.workbookSha256&&prepared.session?.sessionSha256===prepared.review.sessionSha256,"Prepared workbook changed");
  const preview=await previewVaultWorkbook(vault,prepared.session,prepared.bytes,owner,prepared.session.sessionSha256);
  check(json(preview)===json(prepared.review.nativePreview),"Native edit preview changed; review again");
 }
 check(json(readReviewedBatch(queue,batch,owner,vault).binding)===json(prepared.review.binding),"Reviewed source or context changed before saving");
 const parent=fs.realpathSync.native(returns);check(parent===path.resolve(returns),"Use canonical private Returns folder");
 const folder=privateFolder(vault,path.join(parent,"Proposal-"+randomUUID()));
 fs.mkdirSync(folder,{mode:0o700});
 if(prepared.bytes){
  fs.writeFileSync(path.join(folder,"office-entry.json"),json({label:path.basename(folder),kind:"xlsx",sessionDir:folder,returnedFile:path.join(folder,"working.xlsx"),sessionSha256:prepared.session.sessionSha256}),{flag:"wx",mode:0o600});
  fs.writeFileSync(path.join(folder,"session.json"),json(prepared.session),{flag:"wx",mode:0o600});
  fs.writeFileSync(path.join(folder,"working.xlsx"),prepared.bytes,{flag:"wx",mode:0o600});
 }
 fs.writeFileSync(path.join(folder,"review.json"),json(prepared.review),{flag:"wx",mode:0o600});
 return {folder,workbookPrepared:!!prepared.bytes,rows:prepared.review.rows.length,authorizesVaultWrite:false};
}
