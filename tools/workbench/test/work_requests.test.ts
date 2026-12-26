import test from "node:test";
import assert from "node:assert/strict";
import {flowDefs,flowDef,startFlow,planSaveFlow,renderFlowNote,parseFlowNote,listFlows,submitSection} from "../src/flows.ts";
import {planWorkRequest,requestFields,parseWorkRequest,listWorkRequests,requestReference,readRequestReference,seedRequestWork,requestCandidates,requestMatches,validateRequestFlowWrite} from "../src/work_requests.ts";
import {beginFlow,closeFlow,currentFlow} from "../src/flows_ui.ts";
import type {WorkRequestInput} from "../src/work_requests.ts";
import {buildIndex} from "../src/index.ts";
import {classes} from "./harness.ts";
const actor="exampleperson",engineer="anotherperson",now=new Date(2026,11,24,12);
const input:WorkRequestInput={description:"  Fix mounting slot\nCheck clearance.  ",pn:"SYN-1",revision:"A",partWording:"Old bracket name",urgency:"Routine",urgencyReason:"",neededBy:"",recipient:engineer,values:{"rs.type":"Issue or defect"}};
const filesFor=()=>new Map([["Part.md","---\ntype: Object\nsubtype: part\nuid: 20260101000000000exampleperson\nid: OBJ-00001\npartNumber: SYN-1\nrevision: A\ndescription: Official bracket\n---\n# Current bracket\n"]]);
test("all existing flow definitions support separate request note, no submitted sections or new flow ID",()=>{
 for(const d of flowDefs()){
  const files=filesFor(),p=planWorkRequest(d.id,input,actor,files,now);
  assert.deepEqual(p.problems,[],d.id);assert.equal(p.writes.length,1);const w=p.writes[0]!;
  assert.equal(w.before,null);assert.match(w.path,/^_ops\/Requests\//);files.set(w.path,w.after);
  const r=parseWorkRequest(w.after)!;assert.equal(r.description,input.description);assert.equal(r.partWording,input.partWording);assert.equal(r.requester,actor);
  assert.equal(listFlows(files).length,0);assert.equal(listWorkRequests(files).items.length,1);
  assert.ok(requestFields(d).every(f=>f.kind!=="read"&&!f.from));
  const rec=startFlow(d,buildIndex(files,{classes}),"Part.md",engineer,now,[]);
  seedRequestWork(rec,r,requestReference(w.path,w.after));
  assert.equal(rec.vals["rs.stmt"],input.description);assert.equal(rec.status,"open");assert.deepEqual(rec.sub,{});
  assert.equal(rec.author,engineer);assert.equal(parseFlowNote(renderFlowNote(d,rec))?.requestRef?.path,w.path);
  rec.vals["rs.stmt"]="Engineer clarified";assert.equal(parseWorkRequest(files.get(w.path)!)?.description,input.description);
  assert.ok(requestMatches(r,"old bracket"));assert.ok(!requestMatches(r,"unknown alias"));
 }
});
test("redline urgency and whitelisted inputs seed work but PN/revision and approval fields cannot be overridden",()=>{
 const files=filesFor(),d=flowDef("RDL")!,good={...input,urgency:"Stop build",urgencyReason:"Assembly cannot proceed",values:{"r.reason":"Assembly issue"}};
 const p=planWorkRequest(d.id,good,actor,files,now);assert.deepEqual(p.problems,[]);const w=p.writes[0]!;files.set(w.path,w.after);
 const r=parseWorkRequest(w.after)!;const ix=buildIndex(files,{classes});
 assert.deepEqual(requestCandidates(r,ix),["Part.md"]);assert.deepEqual(requestCandidates({...r,revision:"B"},ix),[]);
 const rec=startFlow(d,ix,"Part.md",engineer,now,[]);seedRequestWork(rec,r,requestReference(w.path,w.after));
 assert.equal(rec.vals["r.urg"],"Stop build");assert.equal(rec.vals["r.reason"],"Assembly issue");
 assert.equal(rec.vals["s.dec"],"Pending");assert.equal(rec.vals["r.rev"],undefined);
 assert.ok(planWorkRequest(d.id,{...good,values:{"s.dec":"Approve"}},actor,files,now).problems.length);
 assert.ok(planWorkRequest(d.id,{...good,urgencyReason:""},actor,files,now).problems.length);
 assert.ok(planWorkRequest(d.id,{...good,description:" "},actor,files,now).problems.length);
 assert.ok(planWorkRequest(d.id,good,"",files,now).problems.length);
});
test("request provenance is hash pinned; altered or missing originals and duplicate work are held",()=>{
 const files=filesFor(),d=flowDef("CHG")!,p=planWorkRequest(d.id,input,actor,files,now),w=p.writes[0]!;
 files.set(w.path,w.after);const request=parseWorkRequest(w.after)!,ref=requestReference(w.path,w.after);
 const rec=startFlow(d,null,"",engineer,now,[]);seedRequestWork(rec,request,ref);
 assert.equal(validateRequestFlowWrite(renderFlowNote(d,rec),files),"");const first=planSaveFlow(d,rec,files);assert.deepEqual(first.problems,[]);
 files.set(first.writes[0]!.path,first.writes[0]!.after);
 assert.ok(planSaveFlow(d,{...rec,requestRef:undefined} as any,files).problems.length);
 const other={...rec,flowId:"CHG-2612-0002",guid:rec.guid.replace(/^./,"9")};assert.ok(planSaveFlow(d,other,files).problems.length);
 files.set(w.path,w.after+" ");assert.equal(readRequestReference(ref,files),null);assert.ok(planSaveFlow(d,rec,files).problems.length);
 files.delete(w.path);assert.ok(validateRequestFlowWrite(renderFlowNote(d,rec),files));
});
test("request starts through existing draft mechanism and existing required-field checks still apply",()=>{
 const files=filesFor(),ix=buildIndex(files,{classes}),p=planWorkRequest("RDL",{...input,values:{}},actor,files,now),w=p.writes[0]!;
 files.set(w.path,w.after);const drafts=new Map<string,any>();
 const host={author:()=>engineer,files:()=>files,applyPlan:async()=>{throw Error("No implicit writes");},store:{saveDraft:(r:any)=>drafts.set(r.guid,{rec:r,savedAt:now.toISOString()}),loadDraft:(guid:string)=>drafts.get(guid)??null,unsaved:()=>[...drafts].map(([guid])=>({guid,label:"draft",savedAt:now.toISOString()})),removeDraft:()=>{},openOn:()=>[]}};
 assert.ok(beginFlow("RDL",ix,"",host,now,w.path));assert.equal(beginFlow("RDL",ix,"Part.md",host,now,w.path),"");
 const rec=currentFlow()!.rec;assert.ok(drafts.has(rec.guid));assert.ok("rec" in submitSection(flowDef("RDL")!,rec,"driving-reason",engineer,now),"request reason suffices without duplicate taxonomy selection");assert.ok("error" in submitSection(flowDef("RDL")!,rec,"make-the-markup-copy",engineer,now),"markup evidence cannot be manually asserted");
 assert.match(beginFlow("RDL",ix,"Part.md",host,now,w.path),/draft already exists/);closeFlow();
});

import {mountPersonalWork,mountRequestEntry} from "../src/work_home.ts";
class HomeElement {
 textContent="";style:Record<string,string>={};children:HomeElement[]=[];value="";type="";hidden=false;disabled=false;parentElement:HomeElement|null=null;
 onclick:(()=>any)|null=null;oninput:(()=>any)|null=null;onchange:(()=>any)|null=null;tag:string;
 ownerDocument={createElement:(tag:string)=>new HomeElement(tag),defaultView:{confirm:()=>true}};
 constructor(tag:string){this.tag=tag;}
 appendChild(el:HomeElement){if(el.parentElement)el.parentElement.children=el.parentElement.children.filter(c=>c!==el);el.parentElement=this;this.children.push(el);return el;}
 replaceChildren(...els:HomeElement[]){this.children=[];for(const e of els)this.appendChild(e);}
 setAttribute(_k:string,_v:string){}
 get options(){return this.children;}
 all():HomeElement[]{return [this,...this.children.flatMap(e=>e.all())];}
}
const tick=()=>new Promise<void>(r=>setImmediate(r));
test("landing shows only personal drafts/requests by default and original request wording is searchable",async()=>{
 const files=filesFor(),p=planWorkRequest("RDL",input,actor,files,now),w=p.writes[0]!;files.set(w.path,w.after);
 const other=planWorkRequest("DOC",{...input,description:"Other request",recipient:"",partWording:"Unrelated item"},engineer,files,now).writes[0]!;files.set(other.path,other.after);
 const root=new HomeElement("root");const opened:string[]=[];
 const view=mountPersonalWork(root as unknown as HTMLElement,{inspect:async()=>({files,ix:buildIndex(files,{classes}),actor,drafts:[{guid:"my",label:"My draft",savedAt:now.toISOString(),author:actor,state:"new"},{guid:"other",label:"Another draft",savedAt:now.toISOString(),author:engineer,state:"new"}],selected:"Part.md"}),openFlow:p=>opened.push(p),resume:p=>opened.push(p),openRequest:(p)=>opened.push(p),openNote:p=>opened.push(p),openQueue:()=>{},openDrafts:()=>{}});
 await tick();assert.ok(root.all().some(e=>e.textContent==="My draft"));assert.ok(!root.all().some(e=>e.textContent==="Another draft"));assert.ok(!root.all().some(e=>e.textContent.includes("Other request")));
 root.all().find(e=>e.textContent==="My draft")!.onclick?.();assert.deepEqual(opened,["my"]);
 const search=root.all().find(e=>e.type==="search")!;search.value="old bracket";search.oninput?.();assert.ok(root.all().some(e=>e.textContent.includes(input.description)));
 search.value="not present";search.oninput?.();assert.ok(root.all().some(e=>e.textContent==="No matching requests."));
 root.all().find(e=>e.textContent==="All requests")!.onclick?.();assert.ok(root.all().some(e=>e.textContent.includes("Other request")));
 view.destroy();assert.equal(root.children.length,0);
});
test("request form submits a single create plan and reports success only after host apply",async()=>{
 const files=filesFor(),root=new HomeElement("root");let saved=false,applied=0;
 const view=mountRequestEntry(root as unknown as HTMLElement,flowDef("RDL")!,{files:()=>files,actor:()=>actor,apply:async(plan)=>{applied++;assert.equal(plan.writes.length,1);const w=plan.writes[0]!;assert.equal(w.before,null);files.set(w.path,w.after);},saved:()=>{saved=true;}});
 const description=root.all().find(e=>e.tag==="textarea")!;description.value="  Request wording  ";
 const pn=root.all().find(e=>e.tag==="label"&&e.children[0]?.textContent==="Requested part number (if known)")!.children[1]!;pn.value="SYN-1";
 const urgency=root.all().find(e=>e.tag==="select")!;urgency.value="Routine";
 await root.all().find(e=>e.textContent==="Submit request")!.onclick?.();
 assert.equal(applied,1);assert.equal(saved,true);assert.equal(listWorkRequests(files).items[0]!.rec.description,"  Request wording  ");view.destroy();
});

import {flowElementTools} from "../src/flows_ui.ts";
test("contextual note, BOM and where-used actions inspect exact elements without changing active work",()=>{
 const files=filesFor();const raw=files.get("Part.md")!;
 files.set("Part.md",raw.replace("description: Official bracket","hasPart: ['[[Child]]', '[[Missing]]']\ndescription: Official bracket"));
 files.set("Parent.md",raw.replace("OBJ-00001","OBJ-00002").replace("SYN-1","SYN-2").replace("20260101000000000exampleperson","20260101000000001exampleperson").replace("description: Official bracket","hasPart: ['[[Part]]']\ndescription: Parent assembly").replace("Current bracket","Parent assembly"));
 files.set("Child.md",raw.replace("OBJ-00001","OBJ-00003").replace("SYN-1","SYN-3").replace("20260101000000000exampleperson","20260101000000002exampleperson").replace("Current bracket","Child component"));
 const ix=buildIndex(files,{classes}),host={author:()=>engineer,files:()=>files,applyPlan:async()=>{throw Error("No writes allowed");}};
 assert.equal(beginFlow("RDL",ix,"Part.md",host,now),"");
 class El {children:(El|string)[]=[];events:Record<string,()=>void>={};tag:string;constructor(tag:string){this.tag=tag;}append(v:El|string){this.children.push(v);}setAttribute(){}addEventListener(k:string,fn:()=>void){this.events[k]=fn;}get text():string{return this.children.map(c=>typeof c==="string"?c:c.text).join(" ");}all():El[]{return [this,...this.children.flatMap(x=>typeof x==="string"?[]:x.all())];}}
 const prior=globalThis.document;
 try{Object.defineProperty(globalThis,"document",{value:{createElement:(tag:string)=>new El(tag)},configurable:true,writable:true});
  const opened:string[]=[];const root=flowElementTools(ix,"Part.md",p=>opened.push(p)) as unknown as El;const buttons=root.all().filter(e=>e.tag==="button");
  assert.match(root.text,/Where used \(1\)/);assert.match(root.text,/BOM \(2\)/);assert.match(root.text,/Unresolved member/);assert.match(root.text,/1 EA/);
  assert.equal(buttons.length,3);assert.equal(buttons[0]!.text,"Open note in tab");for(const button of buttons)button.events.click!();
  assert.deepEqual(opened,["Part.md","Parent.md","Child.md"]);assert.equal(currentFlow()!.rec.pick,"Part.md");
 }finally{Object.defineProperty(globalThis,"document",{value:prior,configurable:true,writable:true});closeFlow();}
});
