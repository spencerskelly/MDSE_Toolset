/* Derived collaboration queue, not an approval or publication authority. */
import type {ModelIndex} from "./index.ts";
import type {FlowRecord,FlowDef} from "./flows.ts";
import {listFlows,flowDef,flowSections,sectionState,submittable,flowReviewFields,flowShown,missingRequired,flowPath,redlinePreparedIssue,changeFlowIssue,reviewFlowIssue,reviewRoles} from "./flows.ts";
export interface QueueAssignment{role:string;who:string;decision:string;recorded:boolean;mine:boolean;section:string}
export interface QueueClaim{path:string;reason:string}
export interface QueueItem{
 guid:string;flowId:string;path:string;name:string;author:string;authorLabel:string;pick:string;pickTitle:string;eco:string;updated:string;
 mine:boolean;status:string;submitted:number;total:number;deferred:string[];next:string;missing:string[];
 assignments:QueueAssignment[];claims:QueueClaim[];issues:string[];overlap:{path:string;flowId:string;reason:string}[];handoff:boolean;
}
export interface EngineeringQueue{actor:string;actorLabel:string;items:QueueItem[];issues:string[];checkedAt:string;modelAvailable:boolean;relatedPath:string;relatedPaths:string[]}
const queueNorm=(s:string)=>s.trim().normalize("NFKC").toLowerCase();
const queueText=(v:unknown):string=>typeof v==="string"?v.trim():"";
const queuePending=(v:string)=>!v||queueNorm(v)==="pending";
const queuePositive=(v:string)=>["approve","approved","approve with comments"].includes(queueNorm(v));
function queuePeople(files:Map<string,string>){
 const names=new Map<string,Set<string>>(),codes=new Map<string,Set<string>>();
 for(const t of files.values()){
  const fm=/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(t)?.[1];if(!fm)continue;
  const c=/^authorCode:\s*([a-z-]{13})\s*$/m.exec(fm)?.[1],n=/^name:[ \t]*(.+)$/m.exec(fm)?.[1];if(!c||!n)continue;
  let name=n.trim();try{if(name.startsWith('"'))name=String(JSON.parse(name));}catch{continue;}
  if(name.startsWith("'")&&name.endsWith("'"))name=name.slice(1,-1).replace(/''/g,"'");
  const key=queueNorm(name);if(!key)continue;
  const ns=names.get(key)??new Set<string>();ns.add(c);names.set(key,ns);
  const cs=codes.get(c)??new Set<string>();cs.add(name);codes.set(c,cs);
 }
 return {label:(code:string)=>{const s=codes.get(code);return s?.size===1?[...s][0]!:code;},resolve:(who:string)=>{const k=queueNorm(who),s=names.get(k);return s?.size===1?[...s][0]!:null;}};
}
function queueAssignments(rec:FlowRecord,def:FlowDef,actor:string,resolve:(who:string)=>string|null){
 const out:QueueAssignment[]=[];
 const add=(role:string,who:unknown,decision:unknown,recorded:boolean,section:string)=>{
  const person=queueText(who);out.push({role,who:person,decision:queueText(decision)||"Pending",recorded,mine:!!actor&&!!person&&(queueNorm(person)===actor||resolve(person)===actor),section});
 };
 for(const sec of flowSections(def)){
  const recorded=sectionState(def,rec,sec)==="submitted";
  for(const b of sec.blocks){
   if(!flowShown(def,rec,b))continue;
   if(b.t==="table"&&b.id==="appr")for(const r of rec.rows.appr??[]){
    if(queueNorm(queueText(r.n))==="no")continue;
    // Do not infer discipline approval from overall release decision.
    add(queueText(r.d??r.fn)||"Approver",r.a??r.who,r.dec,recorded,sec.title);
   }
   const fields=new Set((b.fields??[]).map(f=>f.id));
   if(fields.has("rel.who"))add("Release approver",rec.vals["rel.who"],rec.vals["rel.dec"],recorded,sec.title);
   if(fields.has("s.appr"))add("Sending approver",rec.vals["s.appr"],rec.vals["s.dec"],recorded,sec.title);
  }
 }
 return out;
}
export function engineeringWorkQueue(files:Map<string,string>,ix:ModelIndex|null,actor:string,selected:string):EngineeringQueue{
 const people=queuePeople(files),items:QueueItem[]=[],issues:string[]=[],source=listFlows(files);
 const guids=new Map<string,number>(),ids=new Map<string,number>(),parsed=new Set(source.map(x=>x.path));
 for(const {rec} of source){guids.set(rec.guid,(guids.get(rec.guid)??0)+1);ids.set(rec.flowId,(ids.get(rec.flowId)??0)+1);}
 for(const p of files.keys())if(p.startsWith("_ops/Flows/")&&/\.md$/i.test(p)&&!parsed.has(p))issues.push("Unreadable flow record: "+p);
 const parts=new Map<string,string[]>();
 if(ix)for(const n of ix.notes.values()){
  const pn=queueText(n.meta.partNumber);if(!pn)continue;
  const k=queueNorm(pn)+"|"+queueNorm(queueText(n.meta.revision)),ps=parts.get(k)??[];ps.push(n.path);parts.set(k,ps);
 }
 for(const {path,rec} of source)try{
  const def=flowDef(rec.flow);if(!def)continue;
  const rowIssues:string[]=[],claims:QueueClaim[]=[];
  if(!/^\d{17}[a-z-]{13}$/.test(rec.guid)||path!==flowPath(rec.flowId)||guids.get(rec.guid)!==1||ids.get(rec.flowId)!==1)rowIssues.push("Flow identity or location is ambiguous");
  if(!["open","complete"].includes(rec.status)||!rec.author||!Array.isArray(rec.events)||!rec.events.length)rowIssues.push("Flow status or history requires review");
  const secs=flowSections(def).filter(submittable),pending=secs.filter(s=>sectionState(def,rec,s)!=="submitted"),deferred=flowReviewFields(def,rec).map(f=>f.label);
  if(rec.status==="complete"&&(pending.length||deferred.length))rowIssues.push("Completion disagrees with section evidence");
  const prepared=rec.flow==="RDL"&&!!rec.rdlDraft&&!redlinePreparedIssue(rec,files);
  if(rec.flow==="RDL"&&rec.status==="complete")rowIssues.push("Historical redline completion does not establish authorized disposition");
  if(rec.flow==="RDL"&&rec.rdlDraft&&!prepared)rowIssues.push(redlinePreparedIssue(rec,files));
  const chgSubmitted=rec.flow==="CHG"&&!!rec.changeProposal;
  if(rec.flow==="CHG"&&rec.status==="complete")rowIssues.push("Historical Change completion is not authenticated approval or release");
  if(chgSubmitted){const problem=changeFlowIssue(rec,files);if(problem)rowIssues.push(problem);}
  if(rec.flow==="REV"){const problem=reviewFlowIssue(rec,files);if(problem)rowIssues.push(problem);}
  const assignments=rec.flow==="REV"||chgSubmitted?[]:queueAssignments(rec,def,actor,people.resolve);
  const advice=chgSubmitted?source.filter(x=>x.rec.flow==="REV"&&x.rec.reviewBasis?.guid===rec.guid&&x.rec.reviewBasis.proposalHash===rec.changeProposal?.hash&&x.rec.reviewRecommendation):[];
  if(chgSubmitted){
   const roles=[{role:"Engineering owner",who:rec.vals["chg.owner"]??""},...(rec.rows.appr??[]).filter(r=>r.n==="Yes").map(r=>({role:"Discipline: "+r.d,who:r.a??""}))];
   for(const a of roles){const matched=reviewRoles(rec,a.who).includes(a.role),c=advice.filter(x=>x.rec.author===a.who&&x.rec.vals["rev.role"]===a.role),valid=c.length===1&&!reviewFlowIssue(c[0]!.rec,files);
    assignments.push({role:a.role,who:a.who,decision:valid?"Local: "+c[0]!.rec.vals["rev.decision"]:c.length?"Review hold":matched?"Pending":a.who===rec.author?"Independent reviewer required":"Assignment unconfirmed",recorded:valid,mine:matched&&actor===a.who,section:"Proposal review (local assignment only)"});
   }
  }

  if(rec.pick){if(ix&&!ix.notes.has(rec.pick))rowIssues.push("Selected element unavailable");else claims.push({path:rec.pick,reason:"Selected element"});}
  if(ix)for(const sec of secs){
   if(sectionState(def,rec,sec)!=="submitted"||!sec.blocks.some(b=>b.t==="table"&&b.id==="imp"&&flowShown(def,rec,b)))continue;
   for(const r of rec.rows.imp??[]){
    if(queueNorm(queueText(r.inc))!=="yes")continue;
    const pn=queueText(r.pn),ps=parts.get(queueNorm(pn)+"|"+queueNorm(queueText(r.rev)))??[];
    if(pn&&ps.length===1){if(!claims.some(c=>c.path===ps[0]))claims.push({path:ps[0]!,reason:"Included parent in submitted impact section"});}
    else rowIssues.push("Included parent not uniquely resolved: "+pn+" "+queueText(r.rev));
   }
  }
  if(chgSubmitted)for(const r of rec.rows["chg.impact"]??[])if(r.decision==="In scope"&&r.owner&&!claims.some(c=>c.path===r.owner))claims.push({path:r.owner,reason:"Included in pinned Change proposal (not approved)"});
  const handoff=rec.flow!=="RDL"&&rec.flow!=="CHG"&&rec.flow!=="REV"&&rec.status==="complete"&&!pending.length&&!deferred.length&&!rowIssues.length&&assignments.every(a=>a.recorded&&queuePositive(a.decision)&&!!a.who)&&!["reject","rejected","pending"].includes(queueNorm(queueText(rec.vals["a.final"])));
  items.push({guid:rec.guid,flowId:rec.flowId,path,name:def.name,author:rec.author,authorLabel:people.label(rec.author),pick:rec.pick,pickTitle:rec.pickTitle,eco:queueText(rec.vals["rs.econo"]),updated:rec.reviewRecommendation?.at||rec.changeProposal?.at||queueText(rec.events[rec.events.length-1]?.at)||queueText(rec.created),mine:!!actor&&rec.author===actor,status:rec.status,submitted:secs.length-pending.length,total:secs.length,deferred,next:chgSubmitted?(rowIssues.length?"Submitted proposal · review hold":advice.length?"Recommendations recorded · Review & approve (authorization held)":"Proposal submitted · Review & approve"):rec.flow==="CHG"?"Prepare pinned Change proposal":rec.flow==="REV"?(rec.reviewRecommendation?"Recommendation recorded · Authorization held":"Historical review · no authority"):prepared?"Draft prepared · follow-up / controlled review":pending[0]?.title??"",missing:pending[0]?missingRequired(def,rec,pending[0]):[],assignments,claims,issues:rowIssues,overlap:[],handoff});
 }catch(e){issues.push(path+": "+(e instanceof Error?e.message:String(e)));}
 const active=(i:QueueItem)=>i.status!=="complete"||i.issues.length>0;
 const byClaim=new Map<string,QueueItem[]>();
 for(const i of items)if(active(i))for(const c of i.claims){const g=byClaim.get(c.path)??[];g.push(i);byClaim.set(c.path,g);}
 for(const i of items)if(active(i)){
  const others=new Map<string,{path:string;flowId:string;reason:string}>();
  for(const c of i.claims)for(const o of byClaim.get(c.path)??[])if(o!==i&&!others.has(o.path))others.set(o.path,{path:o.path,flowId:o.flowId,reason:"Shared claim on "+c.path});
  i.overlap=[...others.values()];
 }
 const related=new Set<string>();if(selected)related.add(selected);
 const kinds=new Set(["hasPart","hasRequirement","hasVerification","verifies","satisfies","references","dependsOn","allocatedTo","derivedFrom","refines","implements","specializes","trace","uses"]);
 if(ix&&selected)for(const e of [...(ix.out.get(selected)??[]),...(ix.inn.get(selected)??[])])if(e.to&&!e.reverse&&kinds.has(e.kind)){const other=e.from===selected?e.to:e.from;if(ix.notes.has(other))related.add(other);}
 items.sort((a,b)=>b.updated.localeCompare(a.updated)||a.path.localeCompare(b.path));
 return {actor,actorLabel:people.label(actor),items,issues,checkedAt:new Date().toISOString(),modelAvailable:!!ix,relatedPath:selected,relatedPaths:[...related]};
}
export type EngineeringQueueView="mine"|"approval"|"related"|"overlap"|"handoff"|"all";
export function engineeringQueueRows(q:EngineeringQueue,v:EngineeringQueueView){
 const active=(i:QueueItem)=>i.status!=="complete"||i.issues.length>0;
 if(v==="mine")return q.items.filter(i=>i.mine&&active(i));
 if(v==="approval")return q.items.filter(i=>i.assignments.some(a=>a.mine&&queuePending(a.decision)));
 if(v==="related"){const related=new Set(q.relatedPaths);return q.items.filter(i=>active(i)&&i.claims.some(c=>related.has(c.path)));}
 if(v==="overlap")return q.items.filter(i=>i.overlap.length||i.issues.length);
 if(v==="handoff")return q.items.filter(i=>i.handoff);
 return q.items;
}
export interface EngineeringQueueHost{openIntake?():void;inspect():Promise<EngineeringQueue>;openFlow(path:string):void;openNote(path:string):void;openCollaboration():void;openDrafts():void;openHandoff(path:string):void}
export function mountEngineeringWorkQueue(root:HTMLElement,host:EngineeringQueueHost,initialView:EngineeringQueueView="mine"){
 const doc=root.ownerDocument,make=(tag:string,text="",parent=root)=>{const e=doc.createElement(tag);e.textContent=text;parent.appendChild(e);return e;};
 const btn=(parent:HTMLElement,label:string,fn:()=>void)=>{const b=make("button",label,parent) as HTMLButtonElement;b.onclick=fn;return b;};
 root.replaceChildren();make("h3","Engineering work");make("p","Working-tree flow records only; other engineers' unshared drafts are not visible. Claims and assignments are advisory.");
 const controls=make("div");controls.style.display="flex";controls.style.flexWrap="wrap";controls.style.gap="5px";
 const refresh=btn(controls,"Refresh work",()=>void load());btn(controls,"Local drafts",()=>host.openDrafts());btn(controls,"Git review",()=>host.openCollaboration());if(host.openIntake)btn(controls,"Intake review",()=>host.openIntake!());
 const status=make("p");status.setAttribute("role","status");const tabs=make("div");tabs.style.display="flex";tabs.style.flexWrap="wrap";tabs.style.gap="5px";
 const filter=make("input") as HTMLInputElement;filter.type="search";filter.placeholder="Filter ID, ECO, element, author";filter.setAttribute("aria-label","Filter engineering work");
 const body=make("div");let data:EngineeringQueue|null=null,view:EngineeringQueueView=initialView,limit=50,busy=false,closed=false;
 const views:[EngineeringQueueView,string][]=[["mine","My active"],["approval","My approvals"],["related","Related"],["overlap","Overlap / review"],["handoff","Handoff candidates"],["all","All flows"]];
 function draw(){
  body.replaceChildren();tabs.replaceChildren();if(!data)return;const q=data;
  for(const [id,label] of views){const b=btn(tabs,label+" ("+engineeringQueueRows(q,id).length+")",()=>{view=id;limit=50;draw();});b.setAttribute("aria-pressed",String(view===id));}
  if(!q.actor)make("p","Register an author code for personal work and assignments.",body);
  if(!q.modelAvailable)make("p","Model index unavailable; related work and impact claims may be incomplete.",body);
  if(view==="related")make("p",q.relatedPath?"Selected: "+q.relatedPath+" · exact claims and direct modeled relationships.":"Select a model element in Engineering, then refresh.",body);
  if(view==="approval")make("p","Proposed and recorded assignments are distinguished; no approval authority is inferred.",body);
  if(view==="handoff")make("p","Workflow completion candidates only. Check stakeholder approval and Git publication scope separately.",body);
  if(q.issues.length){const d=make("details","",body);make("summary",q.issues.length+" inventory issues",d);for(const s of q.issues.slice(0,100))make("p",s,d);}
  const search=filter.value.trim().toLowerCase();
  const rows=engineeringQueueRows(q,view).filter(i=>[i.flowId,i.name,i.author,i.authorLabel,i.eco,i.pick,i.pickTitle,i.status,...i.assignments.map(a=>a.who+" "+a.role)].join(" ").toLowerCase().includes(search));
  make("p",rows.length+" matching flows · "+q.checkedAt,body);
  for(const i of rows.slice(0,limit)){
   const d=make("details","",body);d.style.padding="7px 0";d.style.borderBottom="1px solid var(--background-modifier-border)";d.style.overflowWrap="anywhere";
   make("summary",i.flowId+" · "+i.name+" · "+i.pickTitle,d);
   make("p",i.status+" · "+i.authorLabel+" · "+i.submitted+"/"+i.total+" sections submitted"+(i.eco?" · ECO "+i.eco:""),d);
   if(i.next)make("p","Next section: "+i.next+(i.missing.length?" · Required: "+i.missing.join(", "):""),d);
   if(i.deferred.length)make("p","Deferred review: "+i.deferred.join(", "),d);
   if(i.assignments.length){const a=make("details","",d);make("summary","Assignments ("+i.assignments.length+")",a);for(const x of i.assignments)make("p",x.role+" · "+(x.who||"Unassigned")+" · "+x.decision+" · "+(x.recorded?"recorded":"proposed")+" · "+x.section+(x.mine?" · assigned to you":""),a);}
   for(const problem of i.issues)make("p","Review: "+problem,d);
   if(i.overlap.length){const o=make("details","",d);make("summary",i.overlap.length+" overlapping active flows",o);for(const x of i.overlap.slice(0,30)){make("p",x.flowId+" · "+x.reason,o);btn(o,"Open "+x.flowId,()=>host.openNote(x.path));}}
   if(i.claims.length){const c=make("details","",d);make("summary","Claimed elements ("+i.claims.length+")",c);for(const x of i.claims.slice(0,50))make("p",x.reason+": "+x.path,c);}
   btn(d,"Open flow record",()=>host.openNote(i.path));if(!i.issues.length)btn(d,"Open in engineering workflow",()=>host.openFlow(i.path));
   if(i.pick)btn(d,"Open selected element",()=>host.openNote(i.pick));if(!i.issues.length)btn(d,"Prepare handoff",()=>host.openHandoff(i.path));if(i.handoff)btn(d,"Review Git handoff",()=>host.openCollaboration());
  }
  if(rows.length>limit)btn(body,"Show more",()=>{limit+=50;draw();});
 }
 async function load(){if(busy||closed)return;busy=true;refresh.disabled=true;data=null;body.replaceChildren();tabs.replaceChildren();status.textContent="Reading engineering records…";
  try{const q=await host.inspect();if(closed)return;data=q;status.textContent=(q.actorLabel||"No registered author")+" · "+q.items.length+" flow records";draw();}
  catch(e){if(!closed)status.textContent="Work queue unavailable: "+(e instanceof Error?e.message:String(e));}finally{busy=false;if(!closed)refresh.disabled=false;}}
 filter.oninput=()=>{limit=50;draw();};void load();return {destroy(){closed=true;root.replaceChildren();}};
}
