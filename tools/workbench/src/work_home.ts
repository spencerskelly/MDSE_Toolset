/* Thin task-first landing and request capture. Reads the current vault only; never syncs or approves. */
import type {ModelIndex} from "./index.ts";
import type {EditPlan} from "./edit.ts";
import type {FlowDef} from "./flows.ts";
import {flowDef,authorName,redlinePreparedIssue} from "./flows.ts";
import {engineeringWorkQueue} from "./engineering_work_queue.ts";
import {requestDefinition,listWorkRequests,requestFields,requestUrgencies,planWorkRequest,requestCandidates,requestMatches,linkedRequestFlows} from "./work_requests.ts";

interface HomeDraft{guid:string;label:string;savedAt:string;author:string;state:string;requestPath?:string}
interface HomeSnapshot{files:Map<string,string>;ix:ModelIndex|null;actor:string;drafts:HomeDraft[];selected:string}
export interface PersonalWorkHost{
 inspect():Promise<HomeSnapshot>;openFlow(path:string):void;resume(guid:string):void;
 openRequest(path:string,flow:string,target:string):void;openNote(path:string):void;
 openQueue():void;openDrafts():void;
}
function homeDom(root:HTMLElement){
 const doc=root.ownerDocument;
 const make=(tag:string,text="",parent=root)=>{const e=doc.createElement(tag);e.textContent=text;parent.appendChild(e);return e;};
 const btn=(parent:HTMLElement,label:string,fn:()=>void)=>{const b=make("button",label,parent) as HTMLButtonElement;b.onclick=fn;return b;};
 const row=(parent:HTMLElement)=>{const d=make("div","",parent);d.style.cssText="padding:8px 0;border-bottom:1px solid var(--background-modifier-border);overflow-wrap:anywhere";return d;};
 return {make,btn,row};
}
export function mountPersonalWork(root:HTMLElement,host:PersonalWorkHost){
 const {make,btn,row}=homeDom(root);let closed=false,busy=false,snapshot:HomeSnapshot|null=null,all=false;
 const head=make("div");head.style.cssText="display:flex;align-items:center;justify-content:space-between";
 make("h3","My work",head);const refresh=btn(head,"Refresh",()=>void load());
 const status=make("p");status.setAttribute("role","status");const body=make("div");
 function draw(){
  body.replaceChildren();if(!snapshot)return;
  const {files,ix,actor,drafts,selected}=snapshot,q=engineeringWorkQueue(files,ix,actor,selected);
  if(!actor){make("p","Select your author code in Bootstrap to see personal work.",body);return;}
  const mine=q.items.filter(i=>i.mine),myDrafts=drafts.filter(d=>d.author===actor);
  make("h4","Recent work",body);
  const entries=[...mine.map(i=>({at:i.updated,key:i.guid,label:i.name+" · "+(i.pickTitle||i.flowId),detail:i.status==="complete"?(["Redline","Change","Review and approve"].includes(i.name)?"Historical completion · review":"Complete"):i.next||"In progress",open:()=>host.openFlow(i.path)})),...myDrafts.map(d=>({at:d.savedAt,key:d.guid,label:d.label,detail:d.state==="review"?"Draft needs review":"Local draft",open:()=>d.state==="review"?host.openDrafts():host.resume(d.guid)}))]
    .sort((a,b)=>b.at.localeCompare(a.at));
  const seen=new Set<string>();for(const e of entries.filter(e=>{if(seen.has(e.key))return false;seen.add(e.key);return true;}).slice(0,8)){
   const d=row(body);btn(d,e.label,e.open);make("div",e.detail,d);
  }
  if(!entries.length)make("p","No work yet. Choose a flow to start.",body);
  const reviewItems=q.items.filter(i=>i.name==="Change"&&i.next.includes("Review & approve")&&i.assignments.some(a=>a.mine&&a.decision==="Pending"));
  if(reviewItems.length){make("h4","Proposals for my review (local assignments)",body);for(const i of reviewItems.slice(0,8)){const d=row(body);btn(d,i.flowId+" · "+i.pickTitle,()=>host.openFlow(i.path));make("p","Open Flow → Review and approve, then select this exact proposal.",d);}}
  btn(body,"All work & approvals",host.openQueue);if(myDrafts.length)btn(body,"All local drafts",host.openDrafts);
  const requests=listWorkRequests(files),requestPanel=make("div","",body);
  make("h4","Requests",requestPanel);
  const filters=make("div","",requestPanel);const toggle=btn(filters,all?"My requests":"All requests",()=>{all=!all;draw();});
  toggle.title="Show requests visible in this vault";
  const search=make("input","",requestPanel) as HTMLInputElement;search.type="search";search.placeholder="Find request wording or part number";search.style.width="100%";search.setAttribute("aria-label","Find requests");
  const results=make("div","",requestPanel);
  function showRequests(){
   results.replaceChildren();
   const matches=requests.items.filter(x=>(all||x.rec.requester===actor||x.rec.recipient===actor)&&requestMatches(x.rec,search.value));
   if(!matches.length)make("p","No matching requests.",results);
   for(const {path,rec} of matches.slice(0,all||search.value?50:8)){
    const d=row(results),linked=linkedRequestFlows(path,files),title=requestDefinition(rec.flow)?.name??rec.flow;
    const details=make("details","",d);make("summary",title+" · "+rec.urgency+" · "+(rec.pn||rec.partWording||rec.description.slice(0,55)),details);
    const local=myDrafts.find(x=>x.requestPath===path);
    make("div",linked.length===1?(linked[0]!.rec.flow==="RDL"&&linked[0]!.rec.rdlDraft&&!redlinePreparedIssue(linked[0]!.rec,files)?"Draft prepared · not released":"Work started"):linked.length>1?"Multiple linked flows · review":local?"Local work draft":"Requested · visible in this vault",d);
    const words=make("p",rec.description,details);words.style.whiteSpace="pre-wrap";
    make("p",["Requested by "+authorName(files,rec.requester),rec.recipient?"For "+authorName(files,rec.recipient):"Unassigned",rec.neededBy?"Needed by "+rec.neededBy:"",rec.urgencyReason,rec.pn,rec.revision,rec.partWording].filter(Boolean).join(" · "),details);
    for(const f of requestFields(requestDefinition(rec.flow)!))if(rec.values[f.id])make("p",f.label+": "+rec.values[f.id],details);
    if(rec.flow==="BOM"){btn(details,"Open BOM intake",()=>host.openRequest(path,"BOM",""));continue;}
    if(linked.length){for(const l of linked)btn(details,"Open "+l.rec.flowId,()=>host.openFlow(l.path));continue;}
    if(local){btn(details,"Resume local work draft",()=>local.state==="review"?host.openDrafts():host.resume(local.guid));continue;}
    if(rec.flow==="REV"){if(rec.recipient&&rec.recipient!==actor){make("p","Assigned to another local reviewer.",details);continue;}btn(details,"Start proposal review",()=>host.openRequest(path,"REV",""));continue;}
    const candidates=requestCandidates(rec,ix),target=candidates.length===1?candidates[0]!:selected;
    const n=target?ix?.notes.get(target):undefined;
    if(n){make("p","Proposed work target: "+n.title+" · "+(n.meta.partNumber||"")+" "+(n.meta.revision||"")+(n.meta.description?" · "+n.meta.description:""),details);btn(details,"Open target note in tab",()=>host.openNote(n.path));}
    else make("p",rec.flow==="NEW"?"No existing target selected.":"Select the exact engineering item in Obsidian, then refresh.",details);
    if(candidates.length!==1&&rec.pn)make("p","Requested part/revision not uniquely matched. Verify the proposed target before starting.",details);
    const start=(target:string)=>{const picked=ix?.notes.get(target);if(root.ownerDocument.defaultView?.confirm("Start "+title+" using "+(picked?.title??"a blank target")+"? Confirm the target; requested wording is retained separately."))host.openRequest(path,rec.flow,target);};
    if(n)btn(details,"Start work",()=>start(n.path));
    if(rec.flow==="NEW")btn(details,"Start blank",()=>start(""));
    if(candidates.length===1&&selected!==target&&ix?.notes.has(selected))btn(details,"Use selected item instead",()=>start(selected));
   }
   if(matches.length>(all||search.value?50:8))make("p","More requests available; refine the search or choose All requests.",results);
   if(requests.issues.length)make("p",requests.issues.length+" unreadable request records retained for review.",results);
  }
  search.oninput=showRequests;showRequests();
 }
 async function load(){if(busy||closed)return;busy=true;refresh.disabled=true;status.textContent="Reading local work…";try{snapshot=await host.inspect();if(!closed){status.textContent="";draw();}}catch(e){if(!closed)status.textContent="Unable to load work: "+String((e as Error)?.message??e);}finally{busy=false;refresh.disabled=false;}}
 void load();return {destroy(){closed=true;root.replaceChildren();}};
}
export interface RequestEntryHost{files():Map<string,string>;actor():string;apply(plan:EditPlan):Promise<unknown>;saved():void;index?():ModelIndex|null;selected?:string;openNote?(path:string):void}
export function mountRequestEntry(root:HTMLElement,def:FlowDef,host:RequestEntryHost){
 const {make,btn}=homeDom(root);let closed=false,busy=false,submitted=false;
 make("h3","Request "+def.name.toLowerCase()+" work");
 const hint=make("p","Capture what is needed. No engineering changes or approvals are made.");
 const field=(label:string,area=false,opts?:string[])=>{
  const l=make("label");l.style.cssText="display:block;margin:8px 0";make("div",label,l);
  const el=make(opts?"select":area?"textarea":"input","",l) as HTMLInputElement|HTMLTextAreaElement|HTMLSelectElement;el.style.width="100%";
  if(opts)for(const val of opts){const o=make("option",val||"Choose…",el) as HTMLOptionElement;o.value=val;}
  if(area)(el as HTMLTextAreaElement).rows=3;
  return el;
 };
 const description=field("What needs to be done and why? (required)",true),urgency=field("Urgency",false,requestUrgencies(def.id));
 const urgencyReason=field("Why is this urgent? (required for elevated urgency)",true);
 urgencyReason.parentElement!.hidden=true;urgency.onchange=()=>{urgencyReason.parentElement!.hidden=urgency.value==="Routine";};
 const neededBy=field("Needed by (optional)") as HTMLInputElement;neededBy.type="date";
 const pn=field("Requested part number (if known)"),revision=field("Requested revision (if known)"),partWording=field("Part name or description in your words");
 const context=make("div");
 const contextLabel=make("p","",context);
 const find=field("Find an element by PN, revision or description");find.parentElement!.hidden=!host.index;
 const found=make("div","",context);context.appendChild(find.parentElement!);context.appendChild(found);
 // Selected context is asserted request input only. Never write to the model.
 const selected=host.selected?host.index?.()?.notes.get(host.selected):undefined;
 if(selected){pn.value=selected.meta.partNumber||"";revision.value=selected.meta.revision||"";if(!pn.value)partWording.value=selected.title;}
 const showContext=()=>{
  contextLabel.textContent="";found.replaceChildren();
  const ix=host.index?.();if(!ix)return;
  const q=find.value.trim().toLowerCase(),matches=[...ix.notes.values()].filter(n=>q?[n.title,n.meta.partNumber,n.meta.revision,n.meta.description,n.id].filter(Boolean).join(" ").toLowerCase().includes(q):!!pn.value&&n.meta.partNumber===pn.value&&(!revision.value||n.meta.revision===revision.value));
  for(const n of matches.slice(0,20)){
   const r=make("div","",found);make("div",[n.meta.partNumber,n.meta.revision,n.meta.description||n.title].filter(Boolean).join(" · "),r);
   if(host.openNote)btn(r,"Open note in tab",()=>host.openNote!(n.path));
   if(q)btn(r,"Use as requested target",()=>{pn.value=n.meta.partNumber||"";revision.value=n.meta.revision||"";if(!pn.value&&!partWording.value)partWording.value=n.title;find.value="";showContext();});
  }
  if(!q&&selected&&!pn.value&&partWording.value===selected.title&&!matches.length){make("div",selected.title,found);if(host.openNote)btn(found,"Open note in tab",()=>host.openNote!(selected.path));}
  if(!q&&matches.length===1)contextLabel.textContent="Current model match (read-only; engineer confirms target)";
  if(!q&&pn.value.trim()&&!matches.length)contextLabel.textContent="This part number and revision are not in this vault. You can still send the request; the engineer will confirm the part.";
 };
 find.oninput=showContext;pn.oninput=showContext;revision.oninput=showContext;showContext();
 const recipient=field("Requested engineer (optional)",false,[""]) as HTMLSelectElement;
 const people=new Map<string,string>();for(const [path,raw] of host.files())if(path.startsWith("99_System/04_People/")){
  const code=/^authorCode:\s*([a-z-]{13})\s*$/m.exec(raw)?.[1];if(code)people.set(code,authorName(host.files(),code));
 }
 recipient.options[0]!.text="Unassigned";
 for(const [code,name] of [...people].sort((a,b)=>a[1].localeCompare(b[1]))){const o=make("option",name,recipient) as HTMLOptionElement;o.value=code;}
 const more=make("details");make("summary","Additional details",more);
 // Move the optional field label nodes into the details disclosure.
 const inputs=requestFields(def).map(f=>{const el=field(f.label,f.kind==="area",f.opts);more.appendChild(el.parentElement!);return [f.id,el] as const;});
 const status=make("p");status.setAttribute("role","status");
 const submit=btn(root,"Submit request",async()=>{
  if(busy||closed||submitted)return;
  if(def.id==="RDL"&&!pn.value.trim()&&!partWording.value.trim()){status.textContent="Provide a part number or a description of the item needing redline.";return;}
  const values=Object.fromEntries(inputs.map(([k,e])=>[k,e.value]));
  const plan=planWorkRequest(def.id,{description:description.value,pn:pn.value,revision:revision.value,partWording:partWording.value,urgency:urgency.value,urgencyReason:urgencyReason.value,neededBy:neededBy.value,recipient:recipient.value,values},host.actor(),host.files());
  if(plan.problems.length){status.textContent=plan.problems.join("; ");return;}
  busy=true;submit.disabled=true;status.textContent="Saving original request…";
  try{await host.apply(plan);submitted=true;if(!closed)host.saved();}catch(e){if(!closed)status.textContent="Request save held: "+String((e as Error)?.message??e);}finally{busy=false;submit.disabled=false;}
 });hint.title="Requests are saved via guarded vault transactions, visible after sharing through the configured Git process.";
 return {canLeave(){if(submitted)return true;if(busy)return false;return ![description,pn,revision,partWording,recipient,urgencyReason,neededBy,...inputs.map(x=>x[1])].some(e=>e.value.trim())||!!root.ownerDocument.defaultView?.confirm("Discard this unsubmitted request?");},destroy(){closed=true;root.replaceChildren();}};
}
