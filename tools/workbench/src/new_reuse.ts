/* NEW reuse is a draft-only projection of exact, directly owned native usages.
 * No source writes, automatic PN issue, document copies, or release decisions. */
import MDSE from "../../core/src/mdse_core.js";
import {sha256Text} from "../../importer/src/sha256.ts";
import {edFindDef,edInsert,planAddElement} from "./edit.ts";
import type {EditPlan,EdClasses} from "./edit.ts";
import {edMembers} from "./edit_rel.ts";
import {buildIndex,outgoing} from "./index.ts";
import type {ModelIndex,Note} from "./index.ts";
import {plmSetYaml} from "./edit_plm.ts";
import {epIsAbstract} from "./effective_parameters.ts";
import {preliminaryPartReference,NUMBER_POLICY_PATH,NUMBER_REGISTER_PATH,parseNumberRegister,parseNumberPolicy,nextPartNumberFromFiles} from "./numbering.ts";
import {flowDef,planSaveFlow,flowPath,parseFlowNote,listFlows} from "./flows.ts";
import type {FlowRecord,FlowRow} from "./flows.ts";
import {planWorkRequest,readRequestReference} from "./work_requests.ts";

export const NEW_CARRY="newCarry";
export const NEW_SPECS="newSpecs";
const newReuseBad=(problem:string):EditPlan=>({summary:"",writes:[],problems:[problem]});
const nrIdentity=(n:Note)=>n.type==="Object"&&n.def?.keyword==="part def"&&!epIsAbstract(n)&&!!n.uid;
const nrIdentityCache=new WeakMap<ModelIndex,{uids:Map<string,number>;symbols:Map<string,number>}>();
const nrLive=(ix:ModelIndex,files:Map<string,string>,n:Note):boolean=>{
 const raw=files.get(n.path);if(!raw||!n.def||MDSE.extractSysml(raw)!==n.block)return false;
 const meta=MDSE.parse(raw).meta;
 if(String(meta.uid??"")!==n.uid||String(meta.partNumber??"")!==String(n.meta.partNumber??"")||String(meta.revision??"")!==String(n.meta.revision??""))return false;
 let counts=nrIdentityCache.get(ix);
 if(!counts){counts={uids:new Map(),symbols:new Map()};for(const x of ix.notes.values()){counts.uids.set(x.uid,(counts.uids.get(x.uid)??0)+1);if(x.def)counts.symbols.set(x.def.symbol,(counts.symbols.get(x.def.symbol)??0)+1);}nrIdentityCache.set(ix,counts);}
 return counts.uids.get(n.uid)===1&&counts.symbols.get(n.def.symbol)===1;
};
const nrScalar=(v:string):boolean=>{
 if(/^(true|false)$/.test(v))return true;
 if(/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(v))return Number.isFinite(Number(v))&&(!Number.isInteger(Number(v))||Number.isSafeInteger(Number(v)));
 if(/^"(?:[^"\\\r\n]|\\.)*"$/.test(v)){try{return typeof JSON.parse(v)==="string";}catch{return false;}}
 return false;
};
const NR_IDENTITY_ATTR=new Set(["partNumber","revision","source","drawingLocation","uid","id","status","partLifecycle","numberingStatus","approval","approved","released","cl1","cl2"]);
const nrAllowedProp=new Set(["line","childRevision","quantity","unit","refDes","effectiveFrom","effectiveTo","ssc","notes"]);
const nrUsage=/^part ([A-Za-z_]\w*)\s*:\s*([A-Za-z_]\w*(?:::[A-Za-z_]\w*)+)(\s*\[\d+\])?((?:\s+(?:ordered|nonunique))*)$/;
const nrAttr=/^attribute ([A-Za-z_]\w*)(\s*:\s*[A-Za-z_]\w*(?:::[A-Za-z_]\w*)*)?\s*=\s*(.+)$/;
const nrProps=(body:string|null):{name:string;value:string}[]|null=>{
 if(body===null)return [];
 const members=edMembers(body,0,body.length),out:{name:string;value:string}[]=[];
 let cursor=0;
 for(const m of members){if(body.slice(cursor,m.start).trim()||m.body!==null||m.tag)return null;cursor=m.end;const a=nrAttr.exec(body.slice(m.start,m.end).trim().replace(/;$/,""));if(!a||a[2]||!nrAllowedProp.has(a[1]!)||!nrScalar(a[3]!)||out.some(p=>p.name===a[1]))return null;out.push({name:a[1]!,value:a[3]!});}
 return body.slice(cursor).trim()?null:out;
};
const nrUnquote=(v:string)=>{try{return String(JSON.parse(v));}catch{return v;}};
export interface NewReuseCapture {sourceHash:string;lines:FlowRow[];specs:FlowRow[];issues:string[];abstracts:string[]}
export function captureNewReuse(ix:ModelIndex,files:Map<string,string>,path:string):NewReuseCapture{
 const result:NewReuseCapture={sourceHash:"",lines:[],specs:[],issues:[],abstracts:[]};
 const n=ix.notes.get(path),raw=files.get(path);
 if(!n||!raw||!nrIdentity(n)||!nrLive(ix,files,n)||n.warnings.length){result.issues.push("Select an unambiguous concrete native part definition and refresh the index.");return result;}
 result.sourceHash=sha256Text(raw);
 const block=n.block!,spot=edFindDef(block,n.def!.keyword,n.def!.name);
 if(!spot){result.issues.push("Source definition boundary is unavailable.");return result;}
 // Retain abstract specialization only, never specialize the old concrete part.
 const seen=new Set<string>(),active=new Set<string>();
 const abstractParents=(x:Note)=>{
  if(active.has(x.path)){result.issues.push("Specialization cycle at "+x.path);return;}
  if(seen.has(x.path))return;seen.add(x.path);active.add(x.path);
  for(const symbol of x.def?.specializes??[]){
   const p=ix.notes.get(ix.bySymbol.get(symbol)??"");
   if(!p||!nrLive(ix,files,p)){result.issues.push("Unresolved or ambiguous specialization: "+symbol);continue;}
   if(epIsAbstract(p)){if(!result.abstracts.includes(p.path))result.abstracts.push(p.path);}
   else if(p.meta.partNumber&&p.meta.partNumber===n.meta.partNumber&&!p.meta.revision){
    if(!spot.open||!n.def!.usages.some(u=>u.kind==="part"&&!u.ref)){if(p.def?.usages.some(u=>u.kind==="part"&&!u.ref))result.issues.push("Source has inherited concrete structure; select an exact BOM-bearing revision or resolve manually.");}
    abstractParents(p);
   }else result.issues.push("Concrete specialization requires explicit engineering review: "+symbol);
  }
  active.delete(x.path);
 };
 abstractParents(n);
 if(!spot.open)return result;
 const members=edMembers(block,spot.term+1,spot.close);
 const names=new Set<string>();
 let owned=0;
 for(const m of members){
  const a=nrUsage.exec(m.head);
  if(a){
   owned++;const name=a[1]!,symbol=a[2]!,props=nrProps(m.body),target=ix.notes.get(ix.bySymbol.get(symbol)??"");
   if(names.has(name)||!props||!target||!nrIdentity(target)||!nrLive(ix,files,target)||target.path===path){result.issues.push("Unresolved, ambiguous or complex BOM occurrence: "+name);continue;}
   names.add(name);const val=(key:string)=>nrUnquote(props.find(p=>p.name===key)?.value??"");
   result.lines.push({key:name,symbol,target:target.path,uid:target.uid,hash:sha256Text(files.get(target.path)!),pn:String(target.meta.partNumber??""),revision:val("childRevision")||String(target.meta.revision??""),line:val("line"),quantity:val("quantity")||a[3]?.trim().slice(1,-1)||"1",unit:val("unit"),refDes:val("refDes"),action:"Keep",replacement:"",change:"",request:"",requestHash:""});
   continue;
  }
  if(/^part\b/.test(m.head)&&!/^part def\b/.test(m.head)){result.issues.push("Unsupported BOM occurrence: "+m.head);continue;}
  const attr=nrAttr.exec(block.slice(m.start,m.end).trim().replace(/;$/,""));
  if(attr&&!NR_IDENTITY_ATTR.has(attr[1]!)&&m.body===null&&!m.tag&&nrScalar(attr[3]!)){
   if(result.specs.some(s=>s.key===attr[1]))result.issues.push("Duplicate scalar: "+attr[1]);
   else result.specs.push({key:attr[1]!,type:attr[2]??"",old:attr[3]!,value:attr[3]!,action:"Keep"});
  }
 }
 if(owned!==n.def!.usages.filter(u=>u.kind==="part"&&!u.ref).length||owned!==result.lines.length)
  result.issues.push("Direct BOM coverage incomplete; automatic draft creation is held rather than dropping occurrences.");
 return result;
}
export function initializeNewReuse(rec:FlowRecord,ix:ModelIndex,files:Map<string,string>):string{
 if(rec.flow!=="NEW"||!rec.pick||rec.vals["new.sourceHash"]||rec.vals["new.draftPath"])return "Source already captured or unavailable.";
 const c=captureNewReuse(ix,files,rec.pick);
 if(!c.sourceHash)return c.issues.join("; ");
 rec.vals["new.sourceHash"]=c.sourceHash;rec.rows[NEW_CARRY]=c.lines;rec.rows[NEW_SPECS]=c.specs;
 return c.issues.join("; ");
}
function nrTarget(ix:ModelIndex,files:Map<string,string>,text:string):Note|null{
 const s=text.trim();if(!s)return null;
 // Exact note path or exact UID; PN alone is only eligible if there is exactly one visible concrete note.
 const matches=[...ix.notes.values()].filter(n=>nrIdentity(n)&&(n.path===s||n.uid===s||String(n.meta.partNumber??"")===s));
 if(matches.length!==1||!nrLive(ix,files,matches[0]!))return null;
 const n=matches[0]!;return n.status==="Retired"||n.meta.mergedInto||n.meta.partLifecycle==="obsolete"?null:n;
}
function nrCheckSource(rec:FlowRecord,ix:ModelIndex,files:Map<string,string>):NewReuseCapture|string{
 if(!rec.pick){if(rec.rows[NEW_CARRY]?.length||rec.rows[NEW_SPECS]?.length)return "Blank draft cannot carry an unpinned source.";return {sourceHash:"",lines:[],specs:[],issues:[],abstracts:[]};}
 if(rec.vals["start.mode"]!=="Existing part or assembly")return "Start a fresh blank NEW task instead of silently discarding the captured source.";
 const c=captureNewReuse(ix,files,rec.pick);
 if(!rec.vals["new.sourceHash"]||c.sourceHash!==rec.vals["new.sourceHash"])return "Source changed since capture; retain draft and start a fresh review.";
 if(c.issues.length)return c.issues.join("; ");
 const rows=rec.rows[NEW_CARRY]??[],specs=rec.rows[NEW_SPECS]??[];
 const identity=(r:FlowRow)=>JSON.stringify([r.key,r.symbol,r.target,r.uid,r.hash,r.pn,r.revision,r.line,r.quantity,r.unit,r.refDes]);
 if(rows.length!==c.lines.length||rows.some((r,i)=>identity(r)!==identity(c.lines[i]!))||specs.length!==c.specs.length||specs.some((r,i)=>r.key!==c.specs[i]!.key||r.old!==c.specs[i]!.old||r.type!==c.specs[i]!.type))return "Source occurrence or scalar inventory differs; retain work for review.";
 return c;
}
/** Each requested changed child creates a standard immutable NEW request, using exact source context.
 * The parent remains unresolved until an engineer selects the actual replacement element. */
export function planNewChildRequest(rec:FlowRecord,ix:ModelIndex,files:Map<string,string>,key:string,actor:string,now=new Date()):{plan:EditPlan;rec?:FlowRecord}{
 const c=nrCheckSource(rec,ix,files);if(typeof c==="string")return {plan:newReuseBad(c)};
 if(rec.author!==actor||rec.vals["new.draftPath"])return {plan:newReuseBad("Only the active draft owner can request a new child.")};
 const next=JSON.parse(JSON.stringify(rec)) as FlowRecord,r=next.rows[NEW_CARRY]?.find(x=>x.key===key);
 if(!r||r.action!=="Request new PN"||r.request||!r.change?.trim())return {plan:newReuseBad("Choose Request new PN and describe one or more specification differences before submitting.")};
 const request=planWorkRequest("NEW",{description:"New PN definition from "+(r.pn||r.target)+"; requested differences:\n"+r.change,pn:r.pn??"",revision:r.revision??"",partWording:r.target??"",urgency:"Routine",urgencyReason:"",neededBy:"",recipient:"",values:{"n.notes":"Parent NEW task "+rec.flowId+"; source occurrence "+r.key+"; source UID "+r.uid}},actor,files,now);
 if(request.problems.length)return {plan:request};
 r.request=request.writes[0]!.path;r.requestHash=sha256Text(request.writes[0]!.after);
 next.status="open";
 const save=planSaveFlow(flowDef("NEW")!,next,files);
 if(save.problems.length)return {plan:save};
 return {rec:next,plan:{summary:"Submit child NEW request and retain parent occurrence "+key,writes:[...request.writes,...save.writes],problems:[],readChecks:[{path:rec.pick,sha256:c.sourceHash},{path:r.target!,sha256:r.hash!}]}};
}
/** Explicit creation of one unnumbered draft; all kept usages refer to the exact existing child.
 * Source revision/PN, released evidence, manufacturer equivalence and old approval are never cloned. */
export function planNewReuseDraft(rec:FlowRecord,ix:ModelIndex,files:Map<string,string>,classes:EdClasses,actor:string,now=new Date()):{plan:EditPlan;rec?:FlowRecord}{
 const fail=(s:string)=>({plan:newReuseBad(s)});
 if(rec.flow!=="NEW"||rec.author!==actor||rec.vals["new.draftPath"])return fail("Open your own NEW task without an already created draft.");
 const c=nrCheckSource(rec,ix,files);if(typeof c==="string")return fail(c);
 const role=rec.vals["n.type"]??"",title=rec.vals["n.desc"]?.trim()??"",reason=rec.vals["rs.stmt"]?.trim()??"";
 const need=[title?"":"New description",["Product","Assembly","Part"].includes(role)?"":"Object role",reason?"":"Why this is a new definition",rec.vals["new.review"]==="Yes"?"":"Duplicate / reuse review completed"].filter(Boolean);
 if(need.length)return fail("Fill in first: "+need.join(", ")+".");
 const rows=rec.rows[NEW_CARRY]??[],specs=rec.rows[NEW_SPECS]??[];
 if(role==="Part"&&rows.some(r=>r.action!=="Remove"))return fail("A Part cannot carry a BOM in this workflow. Choose Assembly or Product, or remove all occurrences explicitly.");
 const base=planAddElement(ix,classes,{type:"Object",subtype:"part",title,folder:"1_Structures/18_Structure_Review",author:actor,now});
 if(base.problems.length)return {plan:base};
 const w=base.writes[0]!,checks=new Map<string,string>(),carry:string[]=[],expected:string[]=[],source=rec.pick?ix.notes.get(rec.pick):undefined;
 if(source)checks.set(source.path,c.sourceHash);
 const sourceRaw=source?.block??"",spot=source?.def?edFindDef(sourceRaw,source.def.keyword,source.def.name):null;
 const srcMembers=spot?.open?edMembers(sourceRaw,spot.term+1,spot.close):[];
 for(const r of rows){
  if(!["Keep","Remove","Replace existing","Request new PN"].includes(r.action??""))return fail("Invalid occurrence action: "+r.key);
  if(r.request&&(!r.requestHash||!readRequestReference({path:r.request,hash:r.requestHash},files)))return fail("Child request missing or changed: "+r.key);
  if(r.request)checks.set(r.request,r.requestHash!);
  if(r.action==="Request new PN")return fail("Resolve the requested child to an actual replacement element before creating the full BOM: "+r.key);
  if(r.action==="Remove")continue;
  const old=ix.notes.get(r.target??"");
  if(!old||!nrLive(ix,files,old)||sha256Text(files.get(old.path)!)!==r.hash)return fail("Source child changed: "+r.key);
  checks.set(old.path,r.hash!);
  const member=srcMembers.find(m=>nrUsage.exec(m.head)?.[1]===r.key);
  if(!member)return fail("Source occurrence missing: "+r.key);
  if(r.action==="Keep"){
   if(old.status==="Retired"||old.meta.mergedInto||old.meta.partLifecycle==="obsolete")return fail("Obsolete/retired child requires explicit replacement or removal: "+r.key);
   carry.push(sourceRaw.slice(member.start,member.end));expected.push(old.path);continue;
  }
  const replacement=nrTarget(ix,files,r.replacement??"");
  if(!replacement||replacement.path===old.path)return fail("Select a different, uniquely identified concrete replacement (exact path or UID) for "+r.key);
  if(!r.change?.trim())return fail("Record the changed specifications or reason for replacement: "+r.key);
  checks.set(replacement.path,sha256Text(files.get(replacement.path)!));expected.push(replacement.path);
  const props=nrProps(member.body)!;
  const head=member.head.replace(r.symbol!,replacement.def!.symbol);
  // Rev-specific source line needs explicit replacement revision; never retain the old pin.
  if(r.revision&& !String(replacement.meta.revision??"").trim())return fail("Replacement needs an exact revision note for pinned occurrence "+r.key);
  const values=props.filter(p=>p.name!=="childRevision"&&p.name!=="effectiveFrom"&&p.name!=="effectiveTo"&&p.name!=="ssc"&&p.name!=="notes");
  values.push({name:"childRevision",value:JSON.stringify(String(replacement.meta.revision??""))});
  carry.push(head+" {\n"+values.map(p=>"            attribute "+p.name+" = "+p.value+";").join("\n")+"\n        }");
 }
 for(const r of specs){
  if(r.action==="Remove")continue;
  if(r.action!=="Keep"&&! (r.action==="Change"))return fail("Invalid specification choice: "+r.key);
  const value=r.action==="Keep"?r.old:r.value;
  if(!nrScalar(value??"")||r.action==="Change"&&(!r.change?.trim()||value===r.old))return fail("Enter a different scalar literal and rationale for "+r.key);
  // Preserve the literal kind and declared type. Units/complex/inherited redefinitions are separate Specify work.
  const kind=(v:string)=>v.startsWith('"')?"string":/^(true|false)$/.test(v)?"boolean":"number";
  if(kind(value!)!==kind(r.old!)||/::Integer$|:\s*Integer$/.test(r.type??"")&&!Number.isSafeInteger(Number(value)))return fail("Scalar kind or integer type changed; review through Specify: "+r.key);
  carry.push("attribute "+r.key+(r.type??"")+" = "+value+";");
 }
 let after=w.after;
 // A draft is not a released model; explicitly avoid importing manufacturer equivalence,
 // revision, source documents, historical approval and evidence fields from the predecessor.
 for(const [k,v] of Object.entries({numberingStatus:"Review",partLifecycle:"proposed",objectType:role,partCategory:"Review",controlMethod:"review",description:title}))after=plmSetYaml(after,k,JSON.stringify(v));
 const mb=String(rec.vals["n.mb"]??"").toLowerCase();if(["make","buy","other"].includes(mb))after=plmSetYaml(after,"makeBuy",mb);
 let block=MDSE.extractSysml(after) as string;
 const fresh=buildIndex(new Map([[w.path,after]]),{classes}).notes.get(w.path);
 if(!fresh?.def)return fail("Cannot locate fresh draft symbol.");
 // Abstract parents are linked only when uniquely resolved. Do not copy concrete source inheritance.
 if(c.abstracts.length){
  const parents=c.abstracts.map(p=>ix.notes.get(p)!);for(const p of parents)checks.set(p.path,sha256Text(files.get(p.path)!));
  const at=edFindDef(block,fresh.def.keyword,fresh.def.name);if(!at)return fail("Draft definition boundary unavailable.");
  block=block.slice(0,at.nameEnd)+" :> "+parents.map(p=>p.def!.symbol).join(", ")+block.slice(at.nameEnd);
 }
 if(source)carry.push("dependency from "+fresh.def.symbol+" to "+source.def!.symbol+"; // derivedFrom");
 for(const statement of carry){const next=edInsert(block,fresh.def,statement);if(!next)return fail("Cannot insert native draft member.");block=next;}
 after=MDSE.replaceSysmlBlock(after,block);
 const staged=new Map(files);staged.set(w.path,after);const verified=buildIndex(staged,{classes}),created=verified.notes.get(w.path);
 if(!created||created.warnings.length||created.def?.usages.filter(u=>u.kind==="part"&&!u.ref).length!==rows.filter(r=>r.action!=="Remove").length||JSON.stringify(outgoing(verified,w.path).filter(e=>e.kind==="hasPart").map(e=>e.to))!==JSON.stringify(expected))return fail("Draft native BOM verification failed; no writes.");
 const next=JSON.parse(JSON.stringify(rec)) as FlowRecord;next.vals["new.draftPath"]=w.path;next.vals["new.draftUid"]=created.uid;next.status="open";
 const save=planSaveFlow(flowDef("NEW")!,next,files);
 if(save.problems.length)return {plan:save};
 return {rec:next,plan:{summary:"Create unnumbered "+role+" draft with "+rows.filter(r=>r.action!=="Remove").length+" reviewed BOM occurrences; retain source and workflow",writes:[{...w,after},...save.writes],problems:[],readChecks:[...checks].map(([path,sha256])=>({path,sha256}))}};
}


// The preliminary identity survives model-ID and path reconciliation. The hash
// deliberately becomes stale after a definition edit or reconciliation rewrite.
export interface NewNumberState {reference:string;draft?:Note;status:"held"|"concept"|"requested"|"stale"|"assigned";detail:string;hash?:string}
export function newNumberState(rec:FlowRecord,ix:ModelIndex,files:Map<string,string>):NewNumberState {
 const uid=rec.vals["new.draftUid"]??"",reference=preliminaryPartReference(uid);
 const held=(detail:string):NewNumberState=>({reference,status:"held",detail});
 if(rec.flow!=="NEW"||!reference)return held("No valid concept identity.");
 const matches=[...ix.notes.values()].filter(n=>n.uid===uid);
 const n=matches[0],raw=n?files.get(n.path):undefined;
 if(matches.length!==1||!n||!raw||!nrIdentity(n)||!nrLive(ix,files,n)||n.warnings.length||n.status==="Retired"||n.meta.mergedInto||n.meta.partLifecycle==="obsolete"||n.meta.revision||n.meta.cl1)return held("Concept identity is missing, ambiguous, retired or not a master. Refresh and review.");
 const hash=sha256Text(raw),pn=String(n.meta.partNumber??"").trim(),base={reference,draft:n,hash};
 if(pn){
  try{const records=parseNumberRegister(files.get(NUMBER_REGISTER_PATH));
   if(records.some(r=>r.kind==="part"&&r.number===pn&&r.status==="issued"&&r.path===n.path))return {...base,status:"assigned",detail:"PN "+pn+" is recorded in this working vault. Verify protected publication before treating it as authoritative."};
  }catch{/* hold malformed register */}
  return {...base,status:"held",detail:"PN "+pn+" present without matching issued register evidence; review."};
 }
 const requests=rec.rows["newNumberRequests"]??[],last=requests.at(-1);
 if(!last)return {...base,status:"concept",detail:"Concept only — no company PN reserved."};
 if(last.uid!==uid||last.by!==rec.author||!/^\d{4}-\d{2}-\d{2}T.*Z$/.test(last.at??"")||!/^([a-f0-9]{64})$/.test(last.hash??""))return held("Invalid numbering request history; review.");
 if(last.hash!==hash)return {...base,status:"stale",detail:"Definition changed after the PN request. Review and request again; prior request retained."};
 return {...base,status:"requested",detail:"PN requested for this exact concept. Await serialized online allocation; not a reservation."};
}
export function planNewNumberRequest(rec:FlowRecord,ix:ModelIndex,files:Map<string,string>,actor:string,now=new Date()):{plan:EditPlan;rec?:FlowRecord}{
 const state=newNumberState(rec,ix,files);
 if(rec.author!==actor||!state.draft||!state.hash||!["concept","stale"].includes(state.status))return {plan:newReuseBad("Only the task owner can submit a new or refreshed concept PN request. "+state.detail)};
 const next=JSON.parse(JSON.stringify(rec)) as FlowRecord;
 next.status="open";
 next.rows["newNumberRequests"]=[...(next.rows["newNumberRequests"]??[]),{uid:state.draft.uid,hash:state.hash,at:now.toISOString(),by:actor}];
 const save=planSaveFlow(flowDef("NEW")!,next,files);
 if(save.problems.length)return {plan:save};
 return {rec:next,plan:{...save,summary:"Request permanent PN for "+state.reference+" (no number issued)",readChecks:[{path:state.draft.path,sha256:state.hash}]}};
}
/** Preview only for a numbering coordinator on the current serialized authority
 * checkout. The caller must establish that context; this pure function cannot
 * attest remote freshness, authorization, or successful publication. */
export function planRequestedPartNumber(rec:FlowRecord,ix:ModelIndex,files:Map<string,string>):EditPlan {
 const state=newNumberState(rec,ix,files),path=flowPath(rec.flowId),raw=files.get(path),saved=raw?parseFlowNote(raw):null;
 if(state.status!=="requested"||!state.draft||!state.hash||!raw||!saved||saved.guid!==rec.guid||saved.vals["new.draftUid"]!==rec.vals["new.draftUid"]||JSON.stringify(saved.rows["newNumberRequests"])!==JSON.stringify(rec.rows["newNumberRequests"]))return newReuseBad("Current saved PN request required. "+state.detail);
 if(parseNumberPolicy(files.get(NUMBER_POLICY_PATH)).status!=="approved")return newReuseBad("Part-number policy remains Draft; no permanent allocation.");
 const pn=nextPartNumberFromFiles(files),before=files.get(state.draft.path)!;
 const after=plmSetYaml(plmSetYaml(before,"partNumber",JSON.stringify(pn)),"numberingStatus","Assigned");
 const plan:EditPlan={summary:"Assign first controlled part number "+pn+" (UID, definition and path retained)",writes:[{path:state.draft.path,before,after}],problems:[]};
 const readChecks=[{path,sha256:sha256Text(raw)},{path:state.draft.path,sha256:state.hash}];
 for(const p of [NUMBER_POLICY_PATH,NUMBER_REGISTER_PATH]){const text=files.get(p);if(text!==undefined)readChecks.push({path:p,sha256:sha256Text(text)});}
 return {...plan,summary:plan.summary+" · preliminary reference "+state.reference+" · authority checkout only; publish through protected queue.",readChecks};
}


/** Working-vault request inventory only; no allocation or authoritative queue claim. */
export function listNewNumberRequests(ix:ModelIndex,files:Map<string,string>){
 return listFlows(files).filter(x=>x.rec.flow==="NEW"&&(x.rec.rows["newNumberRequests"]??[]).length>0)
  .map(x=>({...x,state:newNumberState(x.rec,ix,files),requestedAt:x.rec.rows["newNumberRequests"]!.at(-1)?.at??""}))
  .filter(x=>x.state.status!=="assigned").sort((a,b)=>a.requestedAt.localeCompare(b.requestedAt)||a.rec.guid.localeCompare(b.rec.guid));
}
