/* One typed section in an existing governed plain note. No migration, relationship
 * assertion, quantity conversion, lifecycle authority or write on read. */
import {buildIndex} from "./index.ts";
import type {Note} from "./index.ts";
import {sha256Text} from "../../importer/src/sha256.ts";

type NativeRef={ownerUid:string;kind:string;path:string;sha256:string;purpose:string}; // schema type
type NativeStep={id:string;state:"Active"|"Withdrawn";action:string;expected:string;prerequisite:string;evidence:string}; // schema type
export type NativeProcedure={schema:1;ownerUid:string;kind:"Procedure";purpose:string;applicability:string;entry:string;exit:string;safety:string;refs:NativeRef[];order:string[];steps:NativeStep[]}; // schema type
export type NativeFailureMode={schema:1;ownerUid:string;kind:"Failure Mode";applicability:string;subjectUid:string;function:string;mode:string;cause:string;effects:string;prevention:string;detection:string;evidence:string;mitigation:string;rating:"Unrated";refs:NativeRef[]}; // schema type
export type NativeSetup={schema:1;ownerUid:string;kind:"Setup";applicability:string;equipment:string;connections:string;calibration:string;preconditions:string;safety:string;refs:NativeRef[];capabilities:{id:string;quantity:string;state:"Unknown";source:string;rationale:string}[]}; // schema type
export type NativeDefinition=NativeProcedure|NativeFailureMode|NativeSetup; // schema type
type NativeDefinitionRead={state:"absent"}|{state:"held";reason:string}|{state:"valid";value:NativeDefinition;start:number;end:number}; // schema type
const ndHeading="## MDSE native definition";
const ndHold=(reason:string):NativeDefinitionRead=>({state:"held",reason});
const ndText=(x:unknown):x is string=>typeof x==="string"&&x.trim().length>0;
const ndKeys=(x:unknown,keys:string[]):x is Record<string,unknown>=>!!x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));

/** Parse JSON strictly, including escaped duplicate keys at every object level. */
function ndJSON(raw:string):unknown{
 const value:unknown=JSON.parse(raw);
 const tokens=raw.match(/"(?:\\[\s\S]|[^"\\])*"|[{}\[\]:,]|[^\s{}\[\]:,"]+/g)??[];
 let i=0;
 function walk(depth:number):void{
  if(depth>64)throw Error("Definition nesting exceeds supported depth.");
  const t=tokens[i++];
  if(t==="{"){const keys=new Set<string>();if(tokens[i]!=="}")do{
   const key=JSON.parse(tokens[i++]!);if(keys.has(key))throw Error("Duplicate JSON object key.");keys.add(key);i++;walk(depth+1);
  }while(tokens[i++]===",");else i++;}
  else if(t==="["){if(tokens[i]!=="]")do{walk(depth+1);}while(tokens[i++]===",");else i++;}
 }
 walk(0);if(i!==tokens.length)throw Error("Invalid JSON token structure.");return value;
}
function ndRefs(rows:unknown,n:Note):rows is NativeRef[]{
 if(!Array.isArray(rows))return false;
 const refs=new Set<string>();
 for(const r of rows){
  if(!ndKeys(r,["ownerUid","kind","path","sha256","purpose"])||![r.ownerUid,r.kind,r.path,r.purpose].every(ndText)||typeof r.sha256!=="string"||!/^[a-f0-9]{64}$/.test(r.sha256)||r.ownerUid===n.uid||refs.has(r.ownerUid as string))return false;
  refs.add(r.ownerUid as string);
 }
 return true;
}
function ndOther(x:unknown,n:Note):x is NativeFailureMode|NativeSetup{
 if(n.type==="Failure Mode")return ndKeys(x,["schema","ownerUid","kind","applicability","subjectUid","function","mode","cause","effects","prevention","detection","evidence","mitigation","rating","refs"])&&x.schema===1&&x.ownerUid===n.uid&&x.kind===n.type&&x.rating==="Unrated"&&[x.applicability,x.subjectUid,x.function,x.mode,x.cause,x.effects,x.prevention,x.detection,x.evidence,x.mitigation].every(ndText)&&ndRefs(x.refs,n)&&x.refs.some(r=>r.ownerUid===x.subjectUid);
 if(n.type!=="Setup"||!ndKeys(x,["schema","ownerUid","kind","applicability","equipment","connections","calibration","preconditions","safety","refs","capabilities"])||x.schema!==1||x.ownerUid!==n.uid||x.kind!==n.type||![x.applicability,x.equipment,x.connections,x.calibration,x.preconditions,x.safety].every(ndText)||!ndRefs(x.refs,n)||!Array.isArray(x.capabilities)||!x.capabilities.length)return false;
 // Until exact member/quantity typing is qualified, only explicit unknown capability can be recognized.
 const keys=new Set<string>();
 for(const c of x.capabilities){
  if(!ndKeys(c,["id","quantity","state","source","rationale"])||typeof c.id!=="string"||!/^cap-\d{4,}$/.test(c.id)||keys.has(c.id)||c.state!=="Unknown"||![c.quantity,c.source,c.rationale].every(ndText))return false;
  keys.add(c.id);
 }
 return true;
}
function ndProcedure(x:unknown,n:Note):x is NativeProcedure{
 if(!ndKeys(x,["schema","ownerUid","kind","purpose","applicability","entry","exit","safety","refs","order","steps"])||x.schema!==1||x.ownerUid!==n.uid||x.kind!==n.type||x.kind!=="Procedure"||![x.purpose,x.applicability,x.entry,x.exit,x.safety].every(ndText)||!Array.isArray(x.refs)||!Array.isArray(x.order)||!Array.isArray(x.steps))return false;
 if(!ndRefs(x.refs,n))return false;
 const ids=new Set<string>(),active:string[]=[];
 for(const r of x.steps){
  if(!ndKeys(r,["id","state","action","expected","prerequisite","evidence"])||typeof r.id!=="string"||!/^step-\d{4,}$/.test(r.id)||ids.has(r.id)||!["Active","Withdrawn"].includes(String(r.state))||![r.action,r.expected,r.prerequisite,r.evidence].every(v=>typeof v==="string"))return false;
  ids.add(r.id);if(r.state==="Active"){if(![r.action,r.expected,r.evidence].every(ndText))return false;active.push(r.id);}
 }
 return active.length>0&&x.order.length===active.length&&new Set(x.order).size===active.length&&x.order.every(id=>active.includes(id));
}
/** Only a standalone exact section is recognized; ambiguous encodings are held.
 * Unsupported kinds/versions remain unstructured, never coerced into Procedure. */
export function readNativeDefinition(raw:string,n:Note):NativeDefinitionRead{
 const heads=[...raw.matchAll(/^##[ \t]+MDSE native definition[ \t]*\r?$/gmi)], fences=[...raw.matchAll(/^[ \t]*(?:```+|~~~+)[ \t]*mdse-definition[^\r\n]*\r?$/gmi)];
 if(!heads.length&&!fences.length)return {state:"absent"};
 if(heads.length!==1||fences.length!==1)return ndHold("Duplicate or incompatible native section or fence.");
 const fm=/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(raw);
 if(!fm||["uid","id","type","status"].some(k=>(fm[1]!.match(new RegExp("^"+k+"[ \\t]*:","gm"))??[]).length!==1)||!n.uid||!n.id||n.status==="Retired")return ndHold("Ambiguous primary metadata or retired owner.");
 const start=heads[0]!.index!, footer=ndFooter(raw);
 if(footer<0||start<fm[0].length||start>=footer||heads[0]![0].replace(/\r$/,"")!==ndHeading)return ndHold("Native section is outside the supported user zone.");
 const tail=raw.slice(start,footer),match=/^## MDSE native definition\r?\n(?:\r?\n)?```mdse-definition\r?\n([\s\S]*?)\r?\n```(?=\r?\n|$)/.exec(tail);
 if(!match||match[1]!.length>512000||!/^\s*(?:##[ \t]|$)/.test(tail.slice(match[0].length)))return ndHold("Malformed or unclosed native section.");
 // Prevent a heading inside another Markdown fence from becoming authority.
 if(!ndOutsideFence(raw,start))return ndHold("Native definition occurs inside another fence.");
 try{const value=ndJSON(match[1]!);return ndProcedure(value,n)||ndOther(value,n)?{state:"valid",value,start,end:start+match[0].length}:ndHold("Unsupported schema, class or invalid native content.");}catch(e){return ndHold(String(e));}
}
function ndOutsideFence(raw:string,end:number):boolean{
 let open:{char:string;length:number}|null=null;
 for(const line of raw.slice(0,end).split(/\r?\n/)){
  const m=/^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);if(!m)continue;
  if(!open)open={char:m[1]![0]!,length:m[1]!.length};
  else if(m[1]![0]===open.char&&m[1]!.length>=open.length&&!m[2]!.trim())open=null;
 }
 return !open;
}
function ndFooter(raw:string):number{
 const matches=[...raw.matchAll(/^## (?:Source: EA|SysML v2)[ \t]*\r?$/gm)];
 const result=matches[0]?.index??raw.length;
 return ndOutsideFence(raw,result)?result:-1;
}
export function nativeProcedureReferences(value:NativeDefinition,files:Map<string,string>):string{
 const ix=buildIndex(files),notes=[...ix.notes.values()],counts=new Map<string,number>();
 for(const n of notes)counts.set(n.id,(counts.get(n.id)??0)+1);
 for(const ref of value.refs){
  const found=notes.filter(n=>n.uid===ref.ownerUid),raw=files.get(ref.path)??"",fm=/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(raw);
  if(found.length!==1||found[0]!.type!==ref.kind||found[0]!.path!==ref.path||found[0]!.status==="Retired"||found[0]!.warnings.length||!found[0]!.id||counts.get(found[0]!.id)!==1||!fm||["uid","id","type","status"].some(k=>(fm[1]!.match(new RegExp("^"+k+"[ \\t]*:","gm"))??[]).length!==1)||sha256Text(raw)!==ref.sha256)return "Missing, ambiguous, wrong-class or changed source: "+ref.path;
 }
 return "";
}
/** First additive encoding only. Existing sections, controlled notes, and legacy
 * rating assertions are not recast. Exact other bytes are untouched. */
export function nativeDraftTarget(files:Map<string,string>,path:string,kind:NativeDefinition["kind"]):{error:string}|{n:Note;before:string;at:number}{
 const ix=buildIndex(files),n=ix.notes.get(path),before=files.get(path);
 if(!n||before===undefined||n.type!==kind||n.status!=="Draft"||n.meta.partNumber||n.meta.revision||n.block||n.def||n.meta.primarySymbol||n.warnings.length||!n.id||!n.uid)return {error:"Existing unrevisioned plain Draft "+kind+" only."};
 if([...ix.notes.values()].some(other=>other.path!==path&&(other.uid===n.uid||other.id===n.id)))return {error:"Ambiguous native identity."};
 const fm=/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(before);
 if(!fm||["uid","id","type","status"].some(k=>(fm[1]!.match(new RegExp("^"+k+"[ \\t]*:","gm"))??[]).length!==1))return {error:"Ambiguous primary metadata."};
 const at=ndFooter(before);if(at<fm[0].length)return {error:"Unsupported Markdown or managed footer boundary."};
 return {n,before,at};
}
function ndSection(value:NativeDefinition,eol:string):string{
 return [ndHeading,"","```mdse-definition",JSON.stringify(value,null,2).replace(/\n/g,eol),"```"].join(eol);
}
export function previewNativeAdditive(files:Map<string,string>,path:string,value:NativeDefinition):{error:string}|{before:string;after:string}{
 const target=nativeDraftTarget(files,path,value.kind);if("error" in target)return target;
 const {n,before,at}=target;
 if(readNativeDefinition(before,n).state!=="absent")return {error:"Existing or incompatible native section retained; review member lineage separately."};
 if(value.kind==="Failure Mode"&&/(?:^|\n)[ \t]*(?:[-*|][ \t]+)?(?:#{1,6}[ \t]+)?(?:\*\*)?(?:severity|occurrence|detection rating|rating|risk rating|risk priority number|rpn|action priority|sod|s\/o\/d|fme\.(?:s|o|d|ap|ratingMode))(?:\*\*)?(?=[ \t]*[:|=]|[ \t]*\r?$)/im.test(before))return {error:"Possible historical rating evidence: retain the original Failure Mode for separate review."};
 if(!(ndProcedure(value,n)||ndOther(value,n)))return {error:"Invalid native content: active Procedure steps require evidence; Setup capabilities must be explicitly Unknown; Failure Mode must be Unrated with an exact subject."};
 const issue=nativeProcedureReferences(value,files);if(issue)return {error:issue};
 const eol=before.includes("\r\n")?"\r\n":"\n";
 const prefix=before.slice(0,at),suffix=before.slice(at);
 const after=prefix+(prefix.endsWith(eol+eol)?"":prefix.endsWith(eol)?eol:eol+eol)+ndSection(value,eol)+eol+eol+suffix;
 if(readNativeDefinition(after,n).state!=="valid")return {error:"Proposed section cannot be recognized exactly."};
 return {before,after};
}
export function previewNativeProcedure(files:Map<string,string>,path:string,value:NativeProcedure):ReturnType<typeof previewNativeAdditive>{
 return previewNativeAdditive(files,path,value);
}
/** Stable step identifiers are safe integers with one canonical spelling. Legacy
 * noncanonical identifiers are inspectable but held for reconciliation. */
export function nativeStepNumber(id:string):number{
 const n=Number(id.slice(5));return /^step-\d{4,}$/.test(id)&&Number.isSafeInteger(n)&&n>0&&id==="step-"+String(n).padStart(4,"0")?n:0;
}
export function nextNativeStepId(ids:string[]):string{
 const numbers=ids.map(nativeStepNumber),max=Math.max(0,...numbers);return numbers.some(n=>!n)||max>=Number.MAX_SAFE_INTEGER?"":"step-"+String(max+1).padStart(4,"0");
}
/** New member IDs append after every ID ever recorded for this owner, including withdrawn and undone members. */
export function procedureNewMemberIssue(added:NativeStep[],recorded:string[]):string{
 let prior=recorded;
 for(const r of added){const expected=nextNativeStepId(prior);if(!expected||r.id!==expected)return "New member IDs must be consecutive after the highest prior ID.";prior=[r.id];}
 return "";
}
/** One rule for previewing a revision and re-verifying retained history. No deletion, recycling,
 * resurrection, reorder or reference change. Active content may change under the same identity. */
export function procedureTransitionIssue(old:NativeProcedure,value:NativeProcedure,recorded:string[]=[]):string{
 const oldSteps=old.steps,oldIds=new Set(oldSteps.map(r=>r.id)),newById=new Map(value.steps.map(r=>[r.id,r]));
 if(oldSteps.some(r=>!nativeStepNumber(r.id))||value.steps.some(r=>!nativeStepNumber(r.id)))return "Unsupported prior step identity; retain for separate review.";
 const same=(a:NativeStep,b:NativeStep)=>a.id===b.id&&a.state===b.state&&a.action===b.action&&a.expected===b.expected&&a.prerequisite===b.prerequisite&&a.evidence===b.evidence;
 for(const r of oldSteps){
  const next=newById.get(r.id);if(!next)return "Retain prior member "+r.id+"; withdraw rather than delete.";
  if(r.state==="Withdrawn"&&!same(r,next)||next.state==="Withdrawn"&&!same({...r,state:"Withdrawn"},next))return "Withdrawn member content must remain unchanged: "+r.id;
 }
 const issue=procedureNewMemberIssue(value.steps.filter(r=>!oldIds.has(r.id)),[...oldIds,...recorded]);if(issue)return issue;
 const oldOrder=old.order.filter(id=>newById.get(id)?.state==="Active");
 if(JSON.stringify(value.order.slice(0,oldOrder.length))!==JSON.stringify(oldOrder)||value.order.slice(oldOrder.length).some(id=>oldIds.has(id)))return "Retain existing active order; new members append. Reorder requires separate review.";
 // Do not silently remove existing reference context. New pins can be added; a
 // reference change/removal needs a separate explicit lineage contract.
 for(const r of old.refs)if(!value.refs.some(q=>q.ownerUid===r.ownerUid&&q.kind===r.kind&&q.path===r.path&&q.sha256===r.sha256&&q.purpose===r.purpose))return "Retain exact prior reference context; reference changes need separate review.";
 return "";
}
/** One reviewed reference replacement: the same note identity, class and purpose at its current path and
 * hash. Steps, order, every other reference and all text stay exactly as they were. */
export function procedureReferenceUpdateIssue(old:NativeProcedure,value:NativeProcedure,ownerUid:string,from:{path:string;sha256:string},to:{path:string;sha256:string}):string{
 const ref=old.refs.find(r=>r.ownerUid===ownerUid);
 if(!ref||ref.path!==from.path||ref.sha256!==from.sha256)return "The replaced reference is not in the previous version.";
 if(from.path===to.path&&from.sha256===to.sha256)return "The reference did not change.";
 return JSON.stringify(value)===JSON.stringify(replaceProcedureReference(old,ownerUid,to))?"":"A reference update may change only the reviewed reference.";
}
export function replaceProcedureReference(old:NativeProcedure,ownerUid:string,to:{path:string;sha256:string}):NativeProcedure{
 return {...old,refs:old.refs.map(r=>r.ownerUid===ownerUid?{...r,path:to.path,sha256:to.sha256}:r)};
}
/** Exact section text for a reviewed value, using the note's own line endings. */
export function nativeSectionText(value:NativeDefinition,raw:string):string{return ndSection(value,raw.includes("\r\n")?"\r\n":"\n");}
/** Content independent of storage order; the explicit active order is content. */
function ndMeaning(p:NativeProcedure):string{
 const byKey=(a:string,b:string)=>a<b?-1:a>b?1:0;
 return JSON.stringify([p.purpose,p.applicability,p.entry,p.exit,p.safety,p.order,p.steps.map(s=>JSON.stringify([s.id,s.state,s.action,s.expected,s.prerequisite,s.evidence])).sort(byKey),p.refs.map(r=>JSON.stringify([r.ownerUid,r.kind,r.path,r.sha256,r.purpose])).sort(byKey)]);
}
/** Subsequent Procedure revision content. Prior full bytes remain the before witness. The caller
 * supplies every previously recorded member ID; retained version evidence is planned separately. */
export function previewNativeProcedureRevision(files:Map<string,string>,path:string,value:NativeProcedure,seedHash:string,recorded:string[]=[]):ReturnType<typeof previewNativeAdditive>{
 const target=nativeDraftTarget(files,path,"Procedure");if("error" in target)return target;
 const {n,before}=target,old=readNativeDefinition(before,n);
 if(old.state!=="valid"||old.value.kind!=="Procedure"||sha256Text(before)!==seedHash)return {error:"Load the current exact typed Procedure into a fresh draft first; source changed or incompatible."};
 if(!ndProcedure(value,n))return {error:"Invalid proposed procedure content."};
 const oldRefIssue=nativeProcedureReferences(old.value,files),newRefIssue=nativeProcedureReferences(value,files);if(oldRefIssue||newRefIssue)return {error:oldRefIssue||newRefIssue};
 const issue=procedureTransitionIssue(old.value,value,recorded);if(issue)return {error:issue};
 if(ndMeaning(old.value)===ndMeaning(value))return {error:"No Procedure change to review."};
 const eol=before.includes("\r\n")?"\r\n":"\n",after=before.slice(0,old.start)+ndSection(value,eol)+before.slice(old.end);
 if(readNativeDefinition(after,n).state!=="valid")return {error:"Revised section cannot be recognized exactly."};
 return {before,after};
}
