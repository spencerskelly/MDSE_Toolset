/* Immutable Procedure version lineage. Each applied Procedure version leaves one
 * create-only witness in the engineering vault: exact note before and after, exact
 * reviewed proposal, prior witness hash and author. The typed section in the note
 * stays the only authority; a witness is evidence, never a second definition.
 * Hash chaining detects later edits. It is not a signature or an authenticated
 * approval: a coordinated rewrite of every record is only visible in Git history. */
import {buildIndex} from "./index.ts";
import type {Note} from "./index.ts";
import {sha256Text} from "../../importer/src/sha256.ts";
import {readNativeDefinition,nativeProcedureReferences,nativeDraftTarget,procedureTransitionIssue,procedureNewMemberIssue,procedureReferenceUpdateIssue,replaceProcedureReference,nativeSectionText} from "./native_definition.ts";
import type {NativeProcedure} from "./native_definition.ts";

export const DEFINITION_HISTORY_DIR="_ops/DefinitionHistory";
const nlMax=900000; // below the 1 MiB protected-publication Markdown limit
type NlImage={sha256:string;content:string}; // schema type
type NlProposal={path:string;flowId:string;guid:string;sha256:string;content:string}; // schema type
type NlEvent="First encoding"|"Revision"|"Undo"|"Adopted edit"|"Reference update"; // schema type
type NlNote={path:string;sha256:string;content:string}; // schema type
type NlReference={ownerUid:string;before:NlNote;after:NlNote}; // schema type
export type ProcedureWitness={schema:1;kind:"mdse-procedure-version-witness";ownerUid:string;noteId:string;path:string;sequence:number;event:NlEvent;predecessor:"Unstructured note"|"Unwitnessed typed section"|"Witnessed version";priorWitness:string|null;undoes:number|null;author:string;at:string;proposal:NlProposal|null;before:NlImage;after:NlImage;references?:NlNote[];reference?:NlReference;reason?:string}; // schema type; reference and reason only on the events that need them
type NlEntry={file:string;hash:string;witness:ProcedureWitness;beforeSection:string|null;afterSection:string|null;value:NativeProcedure|null}; // schema type
export type ProcedureLineage={state:"none"}|{state:"held";reason:string}|{state:"valid";entries:NlEntry[];head:NlEntry;allocated:string[]}; // schema type
export type ProcedureLineageStatus={state:"none"|"current"|"interrupted"|"modified"|"held";reason:string;lineage:ProcedureLineage;proposals:{path:string;issue:"changed"|"missing"}[]}; // schema type
type NlWrite={path:string;before:string|null;after:string}; // schema type
export type LineageRecoveryPin={path:string;action:"complete"|"withdraw"|"restore-section"|"restore-proposal"|"adopt-edit"|"replace-reference";headHash:string;at:string;proposalPath?:string;reason?:string;refUid?:string;priorText?:string}; // schema type

const nlEol=(s:string):string=>s.replace(/\r\n/g,"\n");
const nlImage=(content:string):NlImage=>({sha256:sha256Text(content),content});
const nlUid=(uid:string):boolean=>/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(uid);
const nlKeys=["schema","kind","ownerUid","noteId","path","sequence","event","predecessor","priorWitness","undoes","author","at","proposal","before","after"];
const nlExtra=(w:ProcedureWitness):string[]=>[...(w.references===undefined?[]:["references"]),...(w.event==="Reference update"?["reference","reason"]:w.event==="Adopted edit"?["reason"]:[])];
const nlNote=(path:string,content:string):NlNote=>({path,sha256:sha256Text(content),content});
const nlNoteOk=(x:NlNote):boolean=>!!x&&Object.keys(x).join()==="path,sha256,content"&&typeof x.path==="string"&&!!x.path&&typeof x.content==="string"&&sha256Text(x.content)===x.sha256;
const nlReason=(s:unknown):s is string=>typeof s==="string"&&!!s.trim()&&s===s.trim()&&s.length<=2000;
export const procedureWitnessHash=(w:ProcedureWitness):string=>sha256Text(JSON.stringify(w));
export const procedureWitnessPath=(uid:string,sequence:number):string=>DEFINITION_HISTORY_DIR+"/"+uid+"/v"+String(sequence).padStart(4,"0")+".md";
export const isDefinitionHistoryPath=(path:string):boolean=>path.normalize("NFKC").toLowerCase().startsWith(DEFINITION_HISTORY_DIR.toLowerCase()+"/");

/** Retained versions are create-only for every tool write, including Undo. */
export function definitionHistoryWriteIssue(writes:readonly {path:string;before:string|null;after:string|null;remove?:boolean}[]):string{
 return writes.some(w=>isDefinitionHistoryPath(w.path)&&(w.before!==null||w.after===null||w.remove))?"Retained definition history cannot be overwritten or removed.":"";
}

export function renderProcedureWitness(w:ProcedureWitness):string{
 return ["---","mdseHistory: procedure-version","ownerUid: "+w.ownerUid,"version: "+w.sequence,"event: "+JSON.stringify(w.event),"---","",
  "# Procedure version "+w.sequence+" — "+w.event,"",
  "Retained evidence written by the MDSE Workbench. Do not edit, move or delete. The Procedure note remains the only definition; this record is not an approval or release.","",
  "- Procedure: "+w.noteId+" · UID "+w.ownerUid,
  "- Note at this version: "+w.path,
  "- Predecessor: "+w.predecessor+(w.priorWitness?" · witness SHA-256 "+w.priorWitness:""),
  ...(w.undoes===null?[]:["- Undoes version: "+w.undoes]),
  "- Author: "+w.author+" · "+(w.event==="Undo"?"undone ":w.event==="Adopted edit"?"edit adopted ":w.event==="Reference update"?"reference updated ":"proposal checked ")+w.at,
  ...(w.event!=="Adopted edit"?[]:["- Edit made outside the reviewed revision path. MDSE does not know who made it.","- Adoption reason: "+JSON.stringify(w.reason)]),
  ...(!w.reference?[]:["- Reference updated: UID "+w.reference.ownerUid,"- Referenced note before: "+w.reference.before.path+" · SHA-256 "+w.reference.before.sha256,"- Referenced note after: "+w.reference.after.path+" · SHA-256 "+w.reference.after.sha256,"- Why the Procedure still applies: "+JSON.stringify(w.reason)]),
  ...(w.references??[]).map(r=>"- Referenced note retained: "+r.path+" · SHA-256 "+r.sha256),
  ...(w.proposal?["- Proposal: "+w.proposal.path+" · SHA-256 "+w.proposal.sha256]:[]),
  "- Note before: SHA-256 "+w.before.sha256,"- Note after: SHA-256 "+w.after.sha256,
  "- Witness SHA-256: "+procedureWitnessHash(w),"","```mdse-history",JSON.stringify(w,null,1),"```",""].join("\n");
}
/** Exact canonical record or null. Line-ending conversion alone is tolerated. */
export function parseProcedureWitness(raw:string):ProcedureWitness|null{
 const text=nlEol(raw),m=/\n```mdse-history\n([\s\S]*?)\n```\n$/.exec(text);if(!m)return null;
 try{
  const w=JSON.parse(m[1]!) as ProcedureWitness;
  if(!w||typeof w!=="object"||Object.keys(w).join()!==[...nlKeys,...nlExtra(w)].join()||w.schema!==1||w.kind!=="mdse-procedure-version-witness"||!nlUid(w.ownerUid)||![w.noteId,w.path,w.author,w.at].every(x=>typeof x==="string"&&!!x.trim())||!Number.isFinite(Date.parse(w.at))||!Number.isSafeInteger(w.sequence)||w.sequence<1||!["First encoding","Revision","Undo","Adopted edit","Reference update"].includes(w.event))return null;
  const image=(x:NlImage)=>!!x&&Object.keys(x).join()==="sha256,content"&&typeof x.content==="string"&&sha256Text(x.content)===x.sha256;
  if(!image(w.before)||!image(w.after))return null;
  if(w.references!==undefined&&(w.event==="Undo"||!Array.isArray(w.references)||!w.references.length||!w.references.every(nlNoteOk)))return null;
  if(w.event==="Reference update"&&(!w.reference||Object.keys(w.reference).join()!=="ownerUid,before,after"||typeof w.reference.ownerUid!=="string"||!nlNoteOk(w.reference.before)||!nlNoteOk(w.reference.after)))return null;
  if(w.event==="Adopted edit"||w.event==="Reference update"){if(w.proposal!==null||w.undoes!==null||!nlReason(w.reason))return null;}
  else if(w.event==="Undo"?w.proposal!==null||w.undoes!==w.sequence-1:w.undoes!==null||!w.proposal||Object.keys(w.proposal).join()!=="path,flowId,guid,sha256,content"||typeof w.proposal.content!=="string"||sha256Text(w.proposal.content)!==w.proposal.sha256)return null;
  return renderProcedureWitness(w)===text?w:null;
 }catch{return null;}
}

type NlSection={ok:true;text:string|null;value:NativeProcedure|null}|{ok:false}; // schema type
function nlSection(raw:string,n:Note|undefined):NlSection{
 if(!n||n.type!=="Procedure")return {ok:false};
 const r=readNativeDefinition(raw,n);
 if(r.state==="absent")return {ok:true,text:null,value:null};
 return r.state==="valid"&&r.value.kind==="Procedure"?{ok:true,text:nlEol(raw.slice(r.start,r.end)),value:r.value}:{ok:false};
}
const nlImageSection=(path:string,content:string,uid:string):NlSection=>{const n=buildIndex(new Map([[path,content]])).notes.get(path);return n?.uid===uid?nlSection(content,n):{ok:false};};

/** Read and re-verify the whole chain: contiguous versions, prior hashes, exact images and
 * every member transition. Any gap, fork, sync copy or edit holds; nothing is repaired on read. */
export function readProcedureLineage(files:ReadonlyMap<string,string>,uid:string):ProcedureLineage{
 const prefix=(DEFINITION_HISTORY_DIR+"/"+uid+"/").toLowerCase(),paths=[...files.keys()].filter(p=>p.toLowerCase().startsWith(prefix));
 if(!paths.length)return {state:"none"};
 const hold=(reason:string):ProcedureLineage=>({state:"held",reason:"Procedure history held: "+reason});
 const entries:NlEntry[]=[],allocated=new Set<string>();
 for(let i=1;i<=paths.length;i++){
  const file=procedureWitnessPath(uid,i),raw=files.get(file);
  if(raw===undefined)return hold("version "+i+" is missing or an unexpected file is present. Restore the retained files from Git.");
  const w=parseProcedureWitness(raw);
  if(!w||w.ownerUid!==uid||w.sequence!==i)return hold("version "+i+" was changed after it was recorded. Restore it from Git.");
  const prior=entries.at(-1);
  if(w.priorWitness!==(prior?.hash??null))return hold("version "+i+" does not follow the retained previous version.");
  const a=nlImageSection(w.path,w.before.content,uid),b=nlImageSection(w.path,w.after.content,uid);
  if(!a.ok||!b.ok)return hold("version "+i+" has an unreadable Procedure image.");
  if(prior&&(prior.afterSection!==a.text||w.predecessor!=="Witnessed version"))return hold("version "+i+" does not start from the previous version.");
  if(!prior&&w.predecessor!==(a.text===null?"Unstructured note":"Unwitnessed typed section"))return hold("version 1 predecessor is inconsistent.");
  for(const s of a.value?.steps??[])allocated.add(s.id);
  let issue="";
  if(w.event==="Undo")issue=!prior||prior.witness.event==="Undo"||b.text!==prior.beforeSection?"does not restore the undone version's predecessor":"";
  else if(w.event==="Adopted edit")issue=!prior||!a.value||!b.value?"adopted edit needs a retained and a valid edited section":procedureTransitionIssue(a.value,b.value,[...allocated]);
  else if(w.event==="Reference update")issue=!a.value||!b.value?"reference update needs a typed section":procedureReferenceUpdateIssue(a.value,b.value,w.reference!.ownerUid,w.reference!.before,w.reference!.after);
  else if(!b.value||w.event!==(a.value?"Revision":"First encoding"))issue="event does not match its content";
  else issue=a.value?procedureTransitionIssue(a.value,b.value,[...allocated]):procedureNewMemberIssue(b.value.steps,[...allocated]);
  if(!issue&&(w.references??[]).some(r=>!b.value?.refs.some(q=>q.path===r.path&&q.sha256===r.sha256)))issue="retained reference is not used by this version";
  if(issue)return hold("version "+i+": "+issue);
  for(const s of b.value?.steps??[])allocated.add(s.id);
  entries.push({file,hash:procedureWitnessHash(w),witness:w,beforeSection:a.text,afterSection:b.text,value:b.value});
 }
 return {state:"valid",entries,head:entries.at(-1)!,allocated:[...allocated]};
}

/** Compare the live note and live proposal records with the retained chain. */
export function procedureLineageStatus(files:Map<string,string>,path:string):ProcedureLineageStatus{
 const n=buildIndex(files).notes.get(path),raw=files.get(path),none:ProcedureLineage={state:"none"};
 if(!n||raw===undefined||n.type!=="Procedure"||!n.uid)return {state:"held",reason:"Select an exact Procedure note.",lineage:none,proposals:[]};
 const lineage=readProcedureLineage(files,n.uid);
 if(lineage.state==="none")return {state:"none",reason:"",lineage,proposals:[]};
 if(lineage.state==="held")return {state:"held",reason:lineage.reason,lineage,proposals:[]};
 const proposals:ProcedureLineageStatus["proposals"]=[];
 for(const {witness:w} of lineage.entries)if(w.proposal){
  const live=files.get(w.proposal.path);
  if(live===undefined)proposals.push({path:w.proposal.path,issue:"missing"});
  else if(nlEol(live)!==nlEol(w.proposal.content))proposals.push({path:w.proposal.path,issue:"changed"});
 }
 const live=nlSection(raw,n),head=lineage.head;
 if(live.ok&&live.text===head.afterSection){
  const changed=proposals.find(p=>p.issue==="changed");
  return changed?{state:"held",reason:"Applied proposal changed after Apply: "+changed.path+". Restore the retained proposal.",lineage,proposals}:{state:"current",reason:"",lineage,proposals};
 }
 if(live.ok&&live.text===head.beforeSection)return {state:"interrupted",reason:"Version "+head.witness.sequence+" is recorded but the note still has the previous content (interrupted write or reverted note). Complete or withdraw it first.",lineage,proposals};
 return {state:"modified",reason:"The Procedure section was changed outside the reviewed revision path after version "+head.witness.sequence+". Restore the retained section or review adopting the edit first.",lineage,proposals};
}
/** Highest member ID ever recorded, including undone versions; blank when none. */
export function highestProcedureMember(l:ProcedureLineage):string{
 return l.state==="valid"?l.allocated.reduce((a,b)=>Number(b.slice(5))>Number(a.slice(5)||0)?b:a,""):"";
}
/** Retained version whose exact proposal lives at this path, or null. */
export function witnessedProposal(files:ReadonlyMap<string,string>,path:string):{file:string;sequence:number}|null{
 for(const [file,raw] of files){
  if(!isDefinitionHistoryPath(file)||!raw.includes(path))continue;
  const w=parseProcedureWitness(raw);if(w?.proposal?.path===path)return {file,sequence:w.sequence};
 }
 return null;
}

const nlNotes=(w:ProcedureWitness):NlNote[]=>[...(w.references??[]),...(w.reference?[w.reference.before,w.reference.after]:[])];
/** Exact earlier text of a note, from any retained Procedure record in this vault. */
function nlRetainedText(files:ReadonlyMap<string,string>,sha256:string):string|null{
 for(const [file,raw] of files){
  if(!isDefinitionHistoryPath(file)||!raw.includes(sha256))continue;
  const w=parseProcedureWitness(raw),found=w&&[w.before,w.after,...nlNotes(w)].find(x=>x.sha256===sha256);if(found)return found.content;
 }
 return null;
}
export type ProcedureReferenceReview={ownerUid:string;purpose:string;before:{path:string;sha256:string;content:string|null};after:NlNote|null;issue:string}; // schema type
/** References that no longer match their recorded path or hash. `before.content` is null when no exact earlier text is retained. */
export function procedureReferenceReviews(files:Map<string,string>,path:string):ProcedureReferenceReview[]{
 const ix=buildIndex(files),n=ix.notes.get(path),live=n?nlSection(files.get(path)??"",n):null;
 if(!live?.ok||!live.value)return [];
 const value=live.value;
 return value.refs.filter(r=>nativeProcedureReferences({...value,refs:[r]},files)).map(r=>{
  const found=[...ix.notes.values()].filter(x=>x.uid===r.ownerUid),raw=found.length===1?files.get(found[0]!.path):undefined;
  const after=raw===undefined?null:nlNote(found[0]!.path,raw),bad=!after||!!nativeProcedureReferences({...value,refs:[{...r,path:after.path,sha256:after.sha256}]},files);
  const content=after?.sha256===r.sha256?after.content:nlRetainedText(files,r.sha256);
  return {ownerUid:r.ownerUid,purpose:r.purpose,before:{path:r.path,sha256:r.sha256,content},after,issue:bad?"The referenced note is missing, duplicated, retired or of another class. It cannot be replaced here: "+r.path:""};
 });
}
/** Accept an earlier copy only when it is the exact text the Procedure recorded, allowing for line-ending conversion. */
export function matchReferenceCopy(text:string,sha256:string):string|null{
 const lf=nlEol(text);return [text,lf,lf.replace(/\n/g,"\r\n")].find(x=>sha256Text(x)===sha256)??null;
}

function nlAppend(files:Map<string,string>,n:{uid:string;id:string;path:string},entry:Pick<ProcedureWitness,"event"|"author"|"at"|"proposal"|"reason"|"reference">,before:string,after:string):{error:string}|{write:NlWrite;hash:string;sequence:number}{
 if(!nlUid(n.uid))return {error:"This Procedure UID cannot be recorded in version history."};
 const l=readProcedureLineage(files,n.uid);if(l.state==="held")return {error:l.reason};
 const prior=l.state==="valid"?l.head:null,sequence=(prior?.witness.sequence??0)+1;
 const typed=nlImageSection(n.path,before,n.uid);if(!typed.ok)return {error:"Procedure source cannot be recorded exactly."};
 const base:ProcedureWitness={schema:1,kind:"mdse-procedure-version-witness",ownerUid:n.uid,noteId:n.id,path:n.path,sequence,event:entry.event,predecessor:prior?"Witnessed version":typed.text===null?"Unstructured note":"Unwitnessed typed section",priorWitness:prior?.hash??null,undoes:entry.event==="Undo"?sequence-1:null,author:entry.author,at:entry.at,proposal:entry.proposal,before:nlImage(before),after:nlImage(after)};
 // Retain the exact text of each newly pinned reference once, so a later change can be compared with it.
 const section=nlImageSection(n.path,after,n.uid),have=new Set(l.state==="valid"?l.entries.flatMap(e=>nlNotes(e.witness).map(r=>r.sha256)):[]);
 if(entry.reference)have.add(entry.reference.after.sha256);
 const references=entry.event==="Undo"||!section.ok?[]:(section.value?.refs??[]).flatMap(r=>{const raw=files.get(r.path);return raw===undefined||have.has(r.sha256)||sha256Text(raw)!==r.sha256?[]:[nlNote(r.path,raw)];});
 const tail={...(entry.reference?{reference:entry.reference}:{}),...(entry.reason===undefined?{}:{reason:entry.reason})},size=(x:ProcedureWitness)=>new TextEncoder().encode(renderProcedureWitness(x)).length;
 // A reference too large to retain here never blocks the version; its later comparison needs a backup copy.
 let w:ProcedureWitness={...base,...(references.length?{references}:{}),...tail};
 if(references.length&&size(w)>nlMax)w={...base,...tail};
 const write={path:procedureWitnessPath(n.uid,sequence),before:null,after:renderProcedureWitness(w)};
 if(size(w)>nlMax)return {error:"This Procedure version is too large to retain as one reviewed record."};
 // Prove the extended chain before offering it; a record that cannot be read back is never written.
 const check=readProcedureLineage(new Map([...files,[write.path,write.after]]),n.uid);
 return check.state==="valid"&&check.entries.length===sequence?{write,hash:procedureWitnessHash(w),sequence}:{error:check.state==="held"?check.reason:"Procedure history cannot be extended."};
}
/** Witness for an exact reviewed preview. Written before the note, so an interruption is visible. */
export function planProcedureWitness(files:Map<string,string>,n:{uid:string;id:string;path:string},author:string,at:string,proposal:Omit<NlProposal,"sha256">,before:string,after:string):ReturnType<typeof nlAppend>{
 const typed=nlImageSection(n.path,before,n.uid);
 return nlAppend(files,n,{event:typed.ok&&typed.text!==null?"Revision":"First encoding",author,at,proposal:{path:proposal.path,flowId:proposal.flowId,guid:proposal.guid,sha256:sha256Text(proposal.content),content:proposal.content}},before,after);
}
/** Undo restores the exact prior note and appends an Undo record; the undone version and its member IDs stay reserved. */
export function planProcedureUndo(files:Map<string,string>,applied:readonly {path:string;before:string|null;after:string|null}[],by:string,at:string):NlWrite[]{
 const history=applied.filter(w=>isDefinitionHistoryPath(w.path)),note=applied.find(w=>!isDefinitionHistoryPath(w.path));
 const w=history.length===1&&history[0]!.after!==null?parseProcedureWitness(history[0]!.after):null;
 if(!by||!w||applied.length!==2||!note||note.before===null||note.after===null)throw Error("This Procedure version cannot be undone exactly.");
 const l=readProcedureLineage(files,w.ownerUid);
 if(l.state!=="valid"||l.head.hash!==procedureWitnessHash(w))throw Error(l.state==="held"?l.reason:"A later Procedure version exists; prepare a new revision instead of Undo.");
 if(files.get(note.path)!==note.after)throw Error("The Procedure note changed after Apply; it is preserved. Prepare a new revision instead of Undo.");
 const r=nlAppend(files,{uid:w.ownerUid,id:w.noteId,path:w.path},{event:"Undo",author:by,at,proposal:null},note.after,note.before);
 if("error" in r)throw Error(r.error);
 return [r.write,{path:note.path,before:note.after,after:note.before}];
}

/** Reviewed update of one changed reference. The earlier exact text must be available, so the reviewer
 * compares real content rather than hashes. Writes a version record and the one changed reference. */
function nlReplaceReference(files:Map<string,string>,by:string,pin:LineageRecoveryPin,s:ProcedureLineageStatus):{summary:string;writes:NlWrite[];problems:string[];lineageRecovery?:LineageRecoveryPin}{
 const hold=(m:string)=>({summary:"",writes:[],problems:[m]}),l=s.lineage;
 if(s.state!=="none"&&s.state!=="current")return hold(s.reason);
 if((l.state==="valid"?l.head.hash:"unwitnessed")!==pin.headHash)return hold("Procedure history changed; review again.");
 if(!nlReason(pin.reason))return hold("Record why the Procedure still applies (up to 2,000 characters).");
 const target=nativeDraftTarget(files,pin.path,"Procedure");if("error" in target)return hold(target.error);
 const {n,before}=target,old=readNativeDefinition(before,n),r=procedureReferenceReviews(files,pin.path).find(x=>x.ownerUid===pin.refUid);
 if(old.state!=="valid"||old.value.kind!=="Procedure"||!r)return hold("That reference is current or is not used by this Procedure.");
 if(r.issue||!r.after)return hold(r.issue);
 const prior=r.before.content??(pin.priorText===undefined?null:matchReferenceCopy(pin.priorText,r.before.sha256));
 if(prior===null)return hold("The earlier text of "+r.before.path+" is not retained. Choose the copy of that note from your backup; it must match exactly.");
 const after=before.slice(0,old.start)+nativeSectionText(replaceProcedureReference(old.value,r.ownerUid,r.after),before)+before.slice(old.end);
 const w=nlAppend(files,n,{event:"Reference update",author:by,at:pin.at,proposal:null,reason:pin.reason,reference:{ownerUid:r.ownerUid,before:nlNote(r.before.path,prior),after:r.after}},before,after);
 if("error" in w)return hold(w.error);
 return {summary:"Update the reference to "+r.after.path+" as Procedure version "+w.sequence+" (no lifecycle approval).",writes:[w.write,{path:pin.path,before,after}],problems:[],lineageRecovery:pin};
}
/** Explicit, single-write recovery or adoption back onto the retained chain. Never automatic. */
export function planProcedureRecovery(files:Map<string,string>,by:string,pin:LineageRecoveryPin):{summary:string;writes:NlWrite[];problems:string[];lineageRecovery?:LineageRecoveryPin}{
 const hold=(m:string)=>({summary:"",writes:[],problems:[m]});
 const s=procedureLineageStatus(files,pin.path),l=s.lineage;
 if(!by)return hold("Registered author required.");
 if(pin.action==="replace-reference")return nlReplaceReference(files,by,pin,s);
 if(l.state!=="valid")return hold(s.reason||"No retained Procedure history.");
 if(l.head.hash!==pin.headHash)return hold("Procedure history changed; review again.");
 const done=(summary:string,write:NlWrite)=>({summary:summary+" (no lifecycle approval).",writes:[write],problems:[],lineageRecovery:pin});
 if(pin.action==="restore-proposal"){
  const w=l.entries.find(e=>e.witness.proposal?.path===pin.proposalPath)?.witness,live=files.get(pin.proposalPath??"");
  if(!w?.proposal||!s.proposals.some(p=>p.path===pin.proposalPath))return hold("That applied proposal matches its retained record.");
  if(live!==undefined&&!live.includes("\nguid: "+w.proposal.guid+"\n")&&!live.includes("\nguid: "+w.proposal.guid+"\r\n"))return hold("Another flow now uses "+w.proposal.path+". Preserve it for review.");
  return done("Restore the applied proposal retained with version "+w.sequence,{path:w.proposal.path,before:live??null,after:w.proposal.content});
 }
 const target=nativeDraftTarget(files,pin.path,"Procedure");if("error" in target)return hold(target.error);
 const {n,before,at}=target,head=l.head,w=head.witness;
 if(pin.action==="complete"){
  if(s.state!=="interrupted")return hold("No interrupted Procedure version to complete.");
  if(w.author!==by)return hold("Only the recorded author can complete this version; it can be withdrawn.");
  if(before!==w.before.content||pin.path!==w.path)return hold("The note changed since this version was reviewed. Withdraw the version and prepare a fresh revision.");
  // An Undo returns to an earlier exact note, so later reference changes do not block it. A reference
  // update answers only for the reference it reviewed; others keep their own state.
  const ref=w.reference,scope=head.value&&(ref?{...head.value,refs:head.value.refs.filter(r=>r.ownerUid===ref.ownerUid)}:head.value);
  const refs=scope&&w.event!=="Undo"?nativeProcedureReferences(scope,files):"";if(refs)return hold(refs+". Withdraw the version and prepare a fresh revision.");
  return done("Complete recorded Procedure version "+w.sequence,{path:pin.path,before,after:w.after.content});
 }
 if(pin.action==="withdraw"){
  if(s.state!=="interrupted"||w.event==="Undo")return hold("No interrupted Procedure version to withdraw.");
  // The after image is the note exactly as it stands; only its section must match the predecessor.
  const r=nlAppend(files,n,{event:"Undo",author:by,at:pin.at,proposal:null},w.after.content,before);
  return "error" in r?hold(r.error):done("Withdraw recorded Procedure version "+w.sequence+"; its member IDs stay reserved",r.write);
 }
 if(pin.action==="adopt-edit"){
  // Any registered author may adopt. The note is not written: the edit is already there. The same
  // member rules as a reviewed revision apply, so reserved IDs and withdrawn content stay fixed.
  if(s.state!=="modified")return hold("No outside Procedure edit to adopt.");
  if(!nlReason(pin.reason))return hold("Record a reason for adopting this edit (up to 2,000 characters).");
  if(head.afterSection===null)return hold("The retained version has no typed section. Review and remove the added section manually.");
  const live=nlSection(before,n);
  if(!live.ok||!live.value)return hold("The edited section is missing or cannot be read exactly. Repair it or restore the retained section.");
  const refs=nativeProcedureReferences(live.value,files);if(refs)return hold(refs+". This edit cannot be adopted while a reference is unresolved. Restore the retained section, update the reference, then make the edit in a new revision.");
  const r=nlAppend(files,n,{event:"Adopted edit",author:by,at:pin.at,proposal:null,reason:pin.reason},w.after.content,before);
  return "error" in r?hold("This edit cannot be adopted. "+r.error):done("Adopt the outside edit as Procedure version "+r.sequence,r.write);
 }
 if(pin.action!=="restore-section"||s.state!=="modified")return hold("No changed Procedure section to restore.");
 if(head.afterSection===null)return hold("The retained version has no typed section. Review and remove the added section manually.");
 const eol=before.includes("\r\n")?"\r\n":"\n",section=head.afterSection.replace(/\n/g,eol);
 const found=[...before.matchAll(/^## MDSE native definition\r?\n(?:\r?\n)?```mdse-definition\r?\n[\s\S]*?\r?\n```(?=\r?\n|$)/gm)];
 const traces=(before.match(/^##[ \t]+MDSE native definition|^[ \t]*(?:```+|~~~+)[ \t]*mdse-definition/gmi)??[]).length;
 let after="";
 if(found.length===1&&traces===2)after=before.slice(0,found[0]!.index!)+section+before.slice(found[0]!.index!+found[0]![0].length);
 else if(!traces){const prefix=before.slice(0,at);after=prefix+(prefix.endsWith(eol+eol)?"":prefix.endsWith(eol)?eol:eol+eol)+section+eol+eol+before.slice(at);}
 else return hold("The changed section cannot be located safely. Compare the note with "+head.file+" and repair it manually.");
 const check=nlSection(after,n);
 return check.ok&&check.text===head.afterSection?done("Restore the Procedure section retained with version "+w.sequence,{path:pin.path,before,after}):hold("The retained section cannot be restored exactly. Compare the note with "+head.file+".");
}
