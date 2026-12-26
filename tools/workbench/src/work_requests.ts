/* Request intake is separate from flow section evidence. A request is never an approval or a model write. */
import {specifyBasisIssue} from "./specify.ts";
import {changeFlowIssue,reviewFlowIssue,definitionFlowIssue,flowPath,renderFlowNote} from "./flows.ts";
import type {EditPlan} from "./edit.ts";
import type {ModelIndex} from "./index.ts";
import {edUid} from "./edit.ts";
import {Sha256} from "../../importer/src/sha256.ts";
import {allFields,flowDef,listFlows,parseFlowNote} from "./flows.ts";
import type {FlowDef,FlowField,FlowRecord} from "./flows.ts";

export const REQUEST_DIR="_ops/Requests";
const BOM_REQUEST_DEF:FlowDef={id:"BOM",name:"Import BOM",group:"Define",pick:"",copy:false,wasLabel:"",files:[],blocks:[{t:"group",fields:[{id:"bom.source",label:"Source file or location",kind:"text"},{id:"bom.sheet",label:"Worksheet / scope",kind:"text"}]}]};
export const requestDefinition=(id:string)=>id==="BOM"?BOM_REQUEST_DEF:flowDef(id);
const REQUEST_FIELDS:Record<string,string[]>={
 BOM:["bom.source","bom.sheet"],CHG:["cr.problem","cr.source","eco.scope"],NEW:["c.func","c.concept","n.notes"],
 RDL:["r.reason","m.sheets"],ISS:["i.where","d.title","d.desc","d.steps","d.build","d.link"],
 REV:[],OPT:["o.scope"],SPC:["f.name","f.stmt","f.perf","d.limit","sp.intent"],
 FWC:["f.hw","n.issue"],TPL:["pl.name","pl.level","pl.entry","pl.exit"],
 RQD:["vcs.intent","vcs.name","vcs.applicability","rqd.statement"],FME:["vcs.intent","vcs.name","vcs.applicability","fme.mode"],
 VCS:["vcs.kind","vcs.intent","vcs.name","vcs.applicability"],TRP:["u.sn","u.hw","u.fw"],DOC:["d.why","d.when"]
};
export const requestFields=(def:FlowDef):FlowField[]=>allFields(def).filter(f=>f.kind!=="read"&&!f.from&&["rs.type","rs.src",...(REQUEST_FIELDS[def.id]??[])].includes(f.id));
export const requestUrgencies=(id:string)=>id==="RDL"?["Routine","Before next build","Stop build"]:["Routine","Time-sensitive","Urgent"];
export interface WorkRequestInput{description:string;pn:string;revision:string;partWording:string;urgency:string;urgencyReason:string;neededBy:string;recipient:string;values:Record<string,string>}
export interface WorkRequest extends WorkRequestInput{schema:1;guid:string;flow:string;requester:string;created:string}
export interface RequestReference{path:string;hash:string}
export const requestPath=(r:WorkRequest)=>REQUEST_DIR+"/"+r.guid+".md";
const REQUEST_AUTHOR=/^[a-z-]{13}$/;
const REQUEST_GUID=/^\d{17}[a-z-]{13}$/;
const validRequest=(r:WorkRequest):boolean=>{
 if(!r||r.schema!==1||!REQUEST_GUID.test(r.guid)||!REQUEST_AUTHOR.test(r.requester)||!r.guid.endsWith(r.requester)||!Number.isFinite(Date.parse(r.created)))return false;
 const def=requestDefinition(r.flow);if(!def)return false;
 if(![r.description,r.pn,r.revision,r.partWording,r.urgency,r.urgencyReason,r.neededBy,r.recipient].every(v=>typeof v==="string"&&v.length<=20000)||!r.description.trim()||!requestUrgencies(r.flow).includes(r.urgency)||r.urgency!=="Routine"&&!r.urgencyReason.trim()||r.neededBy&&!/^\d{4}-\d{2}-\d{2}$/.test(r.neededBy)||r.recipient&&!REQUEST_AUTHOR.test(r.recipient))return false;
 if(!r.values||typeof r.values!=="object"||Array.isArray(r.values))return false;
 const fields=requestFields(def);
 return Object.entries(r.values).every(([id,v])=>{const f=fields.find(f=>f.id===id);return !!f&&typeof v==="string"&&v.length<=20000&&(!f.opts||f.opts.includes(v)||v==="");});
};
export function parseWorkRequest(raw:string):WorkRequest|null{
 const m=/^\x60\x60\x60mdse-request\r?\n([\s\S]*?)\r?\n\x60\x60\x60\s*$/m.exec(raw);
 try{const r=JSON.parse(m?.[1]??"") as WorkRequest;return validRequest(r)?r:null;}catch{return null;}
}
export function listWorkRequests(files:Map<string,string>){
 const items:{path:string;rec:WorkRequest}[]=[],issues:string[]=[];
 for(const [p,raw] of files)if(p.startsWith(REQUEST_DIR+"/")&&p.endsWith(".md")){
  const rec=parseWorkRequest(raw);if(!rec||requestPath(rec)!==p)issues.push(p);else items.push({path:p,rec});
 }
 items.sort((a,b)=>b.rec.created.localeCompare(a.rec.created)||a.path.localeCompare(b.path));return {items,issues};
}
export function planWorkRequest(flow:string,input:WorkRequestInput,actor:string,files:Map<string,string>,now=new Date()):EditPlan{
 if(!REQUEST_AUTHOR.test(actor))return {summary:"",writes:[],problems:["Register an author code to submit a request."]};
 const r:WorkRequest={...input,values:{...input.values},schema:1,guid:edUid(actor,now,new Set(listWorkRequests(files).items.map(x=>x.rec.guid))),flow,requester:actor,created:now.toISOString()};
 if(flow==="RDL"&&!input.pn.trim()&&!input.partWording.trim())return {summary:"",writes:[],problems:["Provide a part number or an unresolved description of the item needing redline."]};
 if(!input.description.trim())return {summary:"",writes:[],problems:["Enter what needs to be done and why."]};
 if(input.urgency!=="Routine"&&!input.urgencyReason.trim())return {summary:"",writes:[],problems:["Enter why this is "+input.urgency.toLowerCase()+"."]};
 // The local calendar day: a request for today is valid in every time zone.
 const day=now.getFullYear()+"-"+String(now.getMonth()+1).padStart(2,"0")+"-"+String(now.getDate()).padStart(2,"0");
 if(input.neededBy&&input.neededBy<day)return {summary:"",writes:[],problems:["Needed by is in the past. Choose a later date or leave it empty."]};
 if(!validRequest(r))return {summary:"",writes:[],problems:["Provide a valid request, including the requested work and urgency."]};
 const path=requestPath(r);if(files.has(path))return {summary:"",writes:[],problems:["Request ID collision. Retry without overwriting."]};
 // JSON strings preserve whitespace, line breaks and requester wording exactly. No model YAML metadata.
 const after="# "+requestDefinition(flow)!.name+" request\n\nOriginal submission (read-only in Workbench). Not engineering approval.\n\n\x60\x60\x60mdse-request\n"+JSON.stringify(r,null,1)+"\n\x60\x60\x60\n";
 return {summary:"Save "+requestDefinition(flow)!.name+" request",writes:[{path,before:null,after}],problems:[]};
}
export function requestReference(path:string,raw:string):RequestReference{return {path,hash:new Sha256().update(new TextEncoder().encode(raw)).hex()};}
export function readRequestReference(ref:RequestReference,files:Map<string,string>):WorkRequest|null{
 const raw=files.get(ref.path);if(!raw||requestReference(ref.path,raw).hash!==ref.hash)return null;
 const rec=parseWorkRequest(raw);return rec&&requestPath(rec)===ref.path?rec:null;
}
export function seedRequestWork(rec:FlowRecord,request:WorkRequest,ref:RequestReference):void{
 if(rec.flow!==request.flow)throw Error("Request and flow differ");
 const def=flowDef(rec.flow)!;rec.requestRef={...ref};rec.vals["rs.stmt"]=request.description;
 for(const f of requestFields(def)){const v=request.values[f.id];if(v!==undefined&&v!==""&&f.id in rec.vals)rec.vals[f.id]=v;}
 if(rec.flow==="RDL"){rec.vals["r.urg"]=request.urgency;rec.vals["r.by"]=request.requester;}
 // PN, revision and original part wording are search hints only. Never seed authoritative facts.
}
export function requestCandidates(r:WorkRequest,ix:ModelIndex|null):string[]{
 if(!ix||!r.pn.trim())return [];
 const pn=r.pn.trim(),rev=r.revision.trim();
 return [...ix.notes.values()].filter(n=>n.meta.partNumber===pn&&(!rev||n.meta.revision===rev)).map(n=>n.path);
}
export function linkedRequestFlows(path:string,files:Map<string,string>){
 return listFlows(files).filter(x=>x.rec.requestRef?.path===path);
}
export function requestMatches(r:WorkRequest,query:string):boolean{
 return [r.flow,r.description,r.pn,r.revision,r.partWording,r.urgency,r.urgencyReason,r.neededBy,r.requester,r.recipient,...Object.values(r.values)].join(" ").toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
}

/** Recheck content and competing links against fresh working-tree evidence inside the write guard. */
export function validateRequestFlowRecord(rec:FlowRecord,files:Map<string,string>):string{
 const existing=listFlows(files).filter(x=>x.rec.guid===rec.guid);
 if(existing.length>1||existing.some(x=>x.rec.flowId!==rec.flowId||JSON.stringify(x.rec.requestRef??null)!==JSON.stringify(rec.requestRef??null)))return "Existing task or original request reference conflicts; preserve for review.";
 if(rec.flow==="REV"&&(existing.length||files.has(flowPath(rec.flowId))))return "Submitted or historical Review record is immutable.";
 if(rec.flow==="CHG"&&existing.some(x=>x.rec.author!==rec.author||x.rec.created!==rec.created||x.rec.pick!==rec.pick||x.rec.status==="complete"||x.rec.changeBasis&&JSON.stringify(x.rec.changeBasis)!==JSON.stringify(rec.changeBasis)||x.rec.changeProposal))return "Saved Change target or proposal is immutable.";
 if(rec.flow==="SPC"&&existing.some(x=>x.rec.pick!==rec.pick||x.rec.specBasis&&JSON.stringify(x.rec.specBasis)!==JSON.stringify(rec.specBasis)||x.rec.status==="complete"&&!x.rec.specBasis))return "Saved specification target or history cannot be rewritten.";
 if(!rec.requestRef)return "";
 const r=readRequestReference(rec.requestRef,files);
 if(rec.flow==="REV"&&r?.recipient&&r.recipient!==rec.author)return "Review request is assigned to a different local reviewer.";
 if(!r||r.flow!==rec.flow)return "Original request missing, changed or incompatible; review required.";
 if(linkedRequestFlows(rec.requestRef.path,files).some(x=>x.rec.guid!==rec.guid))return "Request already has linked work; review before saving.";
 return "";
}

export function validateRequestFlowWrite(text:string,files:Map<string,string>):string{
 const rec=parseFlowNote(text);if(rec?.flow==="REV"&&renderFlowNote(flowDef("REV")!,rec)!==text)return "Review record differs from canonical evidence.";return rec?(validateRequestFlowRecord(rec,files)||specifyBasisIssue(rec,files)||changeFlowIssue(rec,files)||reviewFlowIssue(rec,files)||definitionFlowIssue(rec,files)):"Unreadable flow record";
}
