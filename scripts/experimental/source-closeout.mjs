// Guided review-only closeout on the existing register. Observations and
// recommendations describe recorded evidence, not live server state or approval.
import {randomUUID} from "node:crypto";
import {inspectRegister,sourceAssessmentTemplate,previewRegisterEvents,appendEvents} from "./document-register.mjs";
const check=(x,m)=>{if(!x)throw Error(m);};
export function closeoutChoices(register,observationId,actor,at){
 const reg=inspectRegister(register),o=reg.locations.find(o=>o.id===observationId);
 check(o,"Select a current observed source");
 const latest=new Map();for(const d of reg.dispositions.filter(d=>!d.stale))latest.set(d.data.observationId,d);
 const outgoing=new Set([...latest.values()].filter(d=>d.data.action!=="retain").map(d=>d.data.observationId));
 const canonical=new Set([...latest.values()].filter(d=>d.data.action!=="retain").map(d=>d.data.targetObservationId));
 const targets=reg.locations.filter(t=>!outgoing.has(t.id)&&t.id!==o.id&&t.data.access==="full"&&t.data.restricted==="no"&&o.data.revisionId!==null&&t.data.revisionId===o.data.revisionId&&t.data.sha256===o.data.sha256);
 const choices=[{action:"retain",targetObservationId:null}],holds=[];
 if(o.sourceReview.state!=="reviewed-complete")holds.push("Whole-source review is not complete");
 if(o.data.access!=="full")holds.push("Full source observation required");
 if(o.data.official!=="no"||o.data.restricted!=="no")holds.push("Official, restricted or unknown status; retain in place");
 if(!o.data.revisionId)holds.push("Exact document revision identity not established");
 if(!targets.length)holds.push("No current unrestricted exact-byte revision-matched target");
 if(canonical.has(o.id))holds.push("Source is already a proposed canonical target; retain it to avoid link chains");
 if(targets.length>100)holds.push("Too many identical candidates for guided review; narrow the source group manually");
 if(!holds.length){
  for(const t of targets)for(const action of ["duplicate-link-candidate","archive-candidate"]){
   const event=dispositionEvent(o.id,t.id,action,"Candidate preview only",actor,at);
   try{previewRegisterEvents(register,[event],reg.head);choices.push({action,targetObservationId:t.id});}
   catch(e){holds.push(action+": "+e.message);}
  }
 }
 check(inspectRegister(register).head===reg.head,"Register changed; regenerate closeout");
 return {head:reg.head,source:o,linkedReceipts:reg.receiptLinks.filter(r=>r.data.observationId===o.id),priorAssessments:reg.sourceAssessments.filter(a=>a.data.observationId===o.id),targets,choices,holds:[...new Set(holds)],authorizesFileAction:false};
}
function dispositionEvent(observationId,targetObservationId,action,reference,actor,at){
 return {id:"disposition-"+randomUUID(),type:"disposition",actor,at,data:{observationId,targetObservationId,action,basis:action==="retain"?"reviewed-retention":"exact-bytes",reference,approvedBy:null}};
}
export function prepareSourceAssessment(register,observationId,actor,at,scope,basis,items,head){
 const current=inspectRegister(register);
 check(current.head===head&&current.locations.some(o=>o.id===observationId),"Register changed or observed version superseded");
 const events=sourceAssessmentTemplate(register,observationId,actor,at);
 Object.assign(events[0].data,{scope,basis,items});
 const openItems=items.filter(i=>["deferred","unresolved"].includes(i.disposition)).length,staleReferences=items.filter(i=>i.disposition==="retain-reference"&&!current.locations.some(o=>o.id===i.reference)).length;
 return {events,...previewRegisterEvents(register,events,head),scope,openItems,staleReferences,expectedReviewState:scope==="entire-source"&&!openItems&&!staleReferences?"reviewed-complete":"review-open",authorizesFileAction:false};
}
export function prepareSourceDisposition(register,observationId,actor,at,action,target,reference,head){
 const current=closeoutChoices(register,observationId,actor,at);
 check(current.head===head,"Register changed; regenerate closeout");
 check(current.choices.some(c=>c.action===action&&c.targetObservationId===target),"Disposition held; choose an eligible recorded candidate or retain");
 const event=dispositionEvent(observationId,target,action,reference,actor,at);
 return {events:[event],...previewRegisterEvents(register,[event],head),authorizesFileAction:false};
}
export function recordSourceCloseout(register,prepared){
 check(prepared.authorizesFileAction===false&&prepared.events.length===1&&["source-assessment","disposition"].includes(prepared.events[0].type),"Invalid closeout preview");
 const event=prepared.events[0],current=inspectRegister(register);
 check(current.head===prepared.head&&current.locations.some(o=>o.id===event.data.observationId),"Register changed or observed source superseded");
 if(event.type==="disposition"){
  const options=closeoutChoices(register,event.data.observationId,event.actor,event.at);
  check(options.head===prepared.head&&options.choices.some(c=>c.action===event.data.action&&c.targetObservationId===event.data.targetObservationId)&&event.data.approvedBy===null,"Disposition not eligible for recommendation");
 }
 return appendEvents(register,prepared.events,prepared.head);
}
