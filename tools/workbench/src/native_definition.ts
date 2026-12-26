/* One typed section in an existing governed plain note. No migration, relationship
 * assertion, quantity conversion, lifecycle authority or write on read. */
import {buildIndex} from "./index.ts";
import type {Note} from "./index.ts";
import {sha256Text} from "../../importer/src/sha256.ts";

type NativeRef={ownerUid:string;kind:string;path:string;sha256:string;purpose:string}; // schema type
type NativeStep={id:string;state:"Active"|"Withdrawn";action:string;expected:string;prerequisite:string;evidence:string}; // schema type
export type NativeProcedure={schema:1|2;lineage?:{version:number;head:string};ownerUid:string;kind:"Procedure";purpose:string;applicability:string;entry:string;exit:string;safety:string;refs:NativeRef[];order:string[];steps:NativeStep[]}; // schema type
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
 const keys=["schema","ownerUid","kind","purpose","applicability","entry","exit","safety","refs","order","steps"];
 if(!ndKeys(x,keys)&&!ndKeys(x,[...keys,"lineage"]))return false;
 if(x.schema===1?Object.hasOwn(x,"lineage"):x.schema!==2||!ndKeys(x.lineage,["version","head"])||typeof x.lineage.version!=="number"||!Number.isSafeInteger(x.lineage.version)||x.lineage.version<1||typeof x.lineage.head!=="string"||!/^[a-f0-9]{64}$/.test(x.lineage.head))return false;
 if(x.ownerUid!==n.uid||x.kind!==n.type||x.kind!=="Procedure"||![x.purpose,x.applicability,x.entry,x.exit,x.safety].every(ndText)||!Array.isArray(x.refs)||!Array.isArray(x.order)||!Array.isArray(x.steps))return false;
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
function ndDraftTarget(files:Map<string,string>,path:string,kind:NativeDefinition["kind"]):{error:string}|{n:Note;before:string;at:number}{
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
 const target=ndDraftTarget(files,path,value.kind);if("error" in target)return target;
 const {n,before,at}=target;
 if(value.kind==="Procedure"&&[...files.keys()].some(p=>p.toLowerCase().startsWith(lineageDir(n.uid).toLowerCase())))return {error:"Existing Procedure lineage evidence retained; reconcile missing anchor."};
 if(readNativeDefinition(before,n).state!=="absent")return {error:"Existing or incompatible native section retained; review member lineage separately."};
 if(value.kind==="Failure Mode"&&/(?:^|\n)[ \t]*(?:[-*|][ \t]+)?(?:#{1,6}[ \t]+)?(?:\*\*)?(?:severity|occurrence|detection rating|rating|risk rating|risk priority number|rpn|action priority|sod|s\/o\/d|fme\.(?:s|o|d|ap|ratingMode))(?:\*\*)?(?=[ \t]*[:|=]|[ \t]*\r?$)/im.test(before))return {error:"Possible historical rating evidence: retain the original Failure Mode for separate review."};
 if(value.schema!==1||!(ndProcedure(value,n)||ndOther(value,n)))return {error:"Invalid native content: active Procedure steps require evidence; Setup capabilities must be explicitly Unknown; Failure Mode must be Unrated with an exact subject."};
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
/** Preview-only subsequent Procedure revision. Preserve the prior active-member
 * ordering unless explicitly withdrawn; no deletion, recycling or resurrection.
 * Prior full bytes remain the before witness. Never returns a write plan. */
export function previewNativeProcedureRevision(files:Map<string,string>,path:string,value:NativeProcedure,seedHash:string):ReturnType<typeof previewNativeAdditive>{
 const target=ndDraftTarget(files,path,"Procedure");if("error" in target)return target;
 const {n,before}=target,old=readNativeDefinition(before,n);
 if(old.state!=="valid"||old.value.kind!=="Procedure"||sha256Text(before)!==seedHash)return {error:"Load the current exact typed Procedure into a fresh draft first; source changed or incompatible."};
 if(value.schema!==1||!ndProcedure(value,n))return {error:"Invalid proposed procedure content."};
 const lineageIssue=procedureLineageIssue(files,path);if(lineageIssue)return {error:lineageIssue};
 const oldRefIssue=nativeProcedureReferences(old.value,files),newRefIssue=nativeProcedureReferences(value,files);if(oldRefIssue||newRefIssue)return {error:oldRefIssue||newRefIssue};
 const oldSteps=old.value.steps,oldIds=new Set(oldSteps.map(r=>r.id)),newById=new Map(value.steps.map(r=>[r.id,r]));
 if(oldSteps.some(r=>!nativeStepNumber(r.id))||value.steps.some(r=>!nativeStepNumber(r.id)))return {error:"Unsupported prior step identity; retain for separate review."};
 const same=(a:NativeStep,b:NativeStep)=>a.id===b.id&&a.state===b.state&&a.action===b.action&&a.expected===b.expected&&a.prerequisite===b.prerequisite&&a.evidence===b.evidence;
 for(const r of oldSteps){
  const next=newById.get(r.id);if(!next)return {error:"Retain prior member "+r.id+"; withdraw rather than delete."};
  if(r.state==="Withdrawn"&&!same(r,next)||next.state==="Withdrawn"&&!same({...r,state:"Withdrawn"},next))return {error:"Withdrawn member content must remain unchanged: "+r.id};
 }
 let priorIds=[...oldIds];
 const added=value.steps.filter(r=>!oldIds.has(r.id));
 for(const r of added){const expected=nextNativeStepId(priorIds);if(!expected||r.id!==expected||r.state!=="Active")return {error:"New active member IDs must be consecutive after the highest prior ID."};priorIds=[r.id];}
 const oldOrder=old.value.order.filter(id=>newById.get(id)?.state==="Active");
 if(JSON.stringify(value.order.slice(0,oldOrder.length))!==JSON.stringify(oldOrder)||value.order.slice(oldOrder.length).some(id=>oldIds.has(id)))return {error:"Retain existing active order; new members append. Reorder requires separate review."};
 // Do not silently remove existing reference context. New pins can be added; a
 // reference change/removal needs a separate explicit lineage contract.
 for(const r of old.value.refs)if(!value.refs.some(q=>q.ownerUid===r.ownerUid&&q.kind===r.kind&&q.path===r.path&&q.sha256===r.sha256&&q.purpose===r.purpose))return {error:"Retain exact prior reference context; reference changes need separate review."};
 const eol=before.includes("\r\n")?"\r\n":"\n",after=before.slice(0,old.start)+ndSection(value,eol)+before.slice(old.end);
 if(readNativeDefinition(after,n).state!=="valid")return {error:"Revised section cannot be recognized exactly."};
 return {before,after};
}

/** Candidate-only immutable version witness. A single typed section carries a
 * hash anchor, while exact prior/proposed bytes and original proposal remain
 * in create-only operational evidence, not a competing model definition.
 * No desktop Apply or Undo route is enabled for this new transaction. */
export type ProcedureVersionWitness={
 schema:1;ownerUid:string;path:string;version:number;parent:string|null;
 proposalPath:string;proposal:string;actor:string;before:string;proposed:string;
};
const lineageRoot="_ops/ProcedureLineage/";
function lineageDir(uid:string):string{return lineageRoot+sha256Text(uid)+"/";}
function witnessRaw(w:ProcedureVersionWitness):string{return "# Procedure version witness\n\nNot lifecycle approval. Retain exact historical bytes.\n\n```mdse-procedure-version\n"+JSON.stringify(w,null,2)+"\n```\n";}
function witnessPath(w:ProcedureVersionWitness):string{return lineageDir(w.ownerUid)+sha256Text(witnessRaw(w))+".md";}
function decodeWitness(raw:string):ProcedureVersionWitness|null{
 const m=/^# Procedure version witness\n\nNot lifecycle approval\. Retain exact historical bytes\.\n\n```mdse-procedure-version\n([\s\S]*?)\n```\n$/.exec(raw);
 if(!m)return null;
 try{
  const x=ndJSON(m[1]!);
  if(!ndKeys(x,["schema","ownerUid","path","version","parent","proposalPath","proposal","actor","before","proposed"])||x.schema!==1||typeof x.version!=="number"||!Number.isSafeInteger(x.version)||x.version<1||!(x.parent===null||typeof x.parent==="string"&&/^[a-f0-9]{64}$/.test(x.parent))||![x.ownerUid,x.path,x.proposalPath,x.proposal,x.actor,x.before,x.proposed].every(ndText)||!/^_ops\/Flows\/VCS-\d{4}-\d+\.md$/.test(String(x.proposalPath)))return null;
  const w=x as ProcedureVersionWitness;
  return witnessRaw(w)===raw?w:null;
 }catch{return null;}
}
function anchoredProcedure(raw:string,n:Note,w:ProcedureVersionWitness):string|null{
 const r=readNativeDefinition(raw,n);
 if(r.state!=="valid"||r.value.kind!=="Procedure"||r.value.schema!==1)return null;
 const value:NativeProcedure={...r.value,schema:2,lineage:{version:w.version,head:sha256Text(witnessRaw(w))}};
 return raw.slice(0,r.start)+ndSection(value,raw.includes("\r\n")?"\r\n":"\n")+raw.slice(r.end);
}
/** Validate exact current full bytes and walk every predecessor. A missing,
 * forked, unreferenced, tampered or restored record holds, rather than
 * silently treating an anchored note as a legacy first revision. */
export function procedureLineageIssue(files:Map<string,string>,path:string):string{
 const n=buildIndex(files).notes.get(path),raw=files.get(path);
 if(!n||raw===undefined)return "Procedure source unavailable.";
 const initial=readNativeDefinition(raw,n);
 if(initial.state!=="valid"||initial.value.kind!=="Procedure")return "Exact typed Procedure required.";
 const dir=lineageDir(n.uid),paths=[...files.keys()].filter(p=>p.toLowerCase().startsWith(dir.toLowerCase()));
 let anchor=initial.value.lineage,current=raw;
 const seen=new Set<string>(),proposals=new Set<string>();
 while(anchor){
  const wp=dir+anchor.head+".md",bytes=files.get(wp),w=bytes?decodeWitness(bytes):null;
  if(!w||sha256Text(bytes!)!==anchor.head||w.ownerUid!==n.uid||w.path!==path||w.version!==anchor.version||seen.has(wp)||proposals.has(w.proposalPath)||files.get(w.proposalPath)!==w.proposal||anchoredProcedure(w.proposed,n,w)!==current)return "Missing, changed or inconsistent Procedure version/proposal witness.";
  seen.add(wp);proposals.add(w.proposalPath);
  const prior=readNativeDefinition(w.before,n);
  if(prior.state!=="valid"||prior.value.kind!=="Procedure")return "Invalid historical Procedure source.";
  const parent=prior.value.lineage;
  if((parent?.head??null)!==w.parent||(parent?.version??0)+1!==w.version)return "Invalid Procedure parent/version chain.";
  current=w.before;anchor=parent;
 }
 if(paths.length!==seen.size||paths.some(p=>!seen.has(p)))return "Orphan, competing or restored Procedure lineage witness; reconcile history.";
 return "";
}
/** Build exact candidate transaction without exposing it as an executable
 * EditPlan. The caller must validate the saved checked proposal and actor. */
export function previewProcedureLineage(files:Map<string,string>,path:string,proposed:string,proposalPath:string,proposal:string,actor:string):{error:string}|{before:string;after:string;witnessPath:string;witness:string;version:number}{
 const issue=procedureLineageIssue(files,path);if(issue)return {error:issue};
 const n=buildIndex(files).notes.get(path)!,before=files.get(path)!,prior=readNativeDefinition(before,n),next=readNativeDefinition(proposed,n);
 if(prior.state!=="valid"||prior.value.kind!=="Procedure"||next.state!=="valid"||next.value.kind!=="Procedure"||next.value.schema!==1||files.get(proposalPath)!==proposal)return {error:"Exact current Procedure and saved proposal required."};
 const preview=previewNativeProcedureRevision(files,path,next.value,sha256Text(before));
 if("error" in preview||preview.after!==proposed||preview.before===preview.after)return {error:"Exact changed member-preserving Procedure preview required."};
 const parent=prior.value.lineage,version=(parent?.version??0)+1;
 if(!Number.isSafeInteger(version))return {error:"Procedure version limit reached."};
 const w:ProcedureVersionWitness={schema:1,ownerUid:n.uid,path,version,parent:parent?.head??null,proposalPath,proposal,actor,before,proposed};
 const witness=witnessRaw(w),wp=witnessPath(w),after=anchoredProcedure(proposed,n,w);
 if(!after||!decodeWitness(witness)||files.has(wp))return {error:"Invalid or existing immutable Procedure witness."};
 const simulated=new Map(files);simulated.set(path,after);simulated.set(wp,witness);
 const held=procedureLineageIssue(simulated,path);if(held)return {error:held};
 return {before,after,witnessPath:wp,witness,version};
}
