/* Revision-bound redline working copies, distinct from immutable managed documents.
 * The original link and bytes are never modified. The edited copy is not a release. */
import MDSE from "../../core/src/mdse_core.js";
import {documentSafeRelative,verifyDocumentBytes} from "../../core/src/document_identity.ts";
import {sha256Text,Sha256} from "../../importer/src/sha256.ts";
const redlineSha256=(b:Uint8Array):string=>new Sha256().update(b).hex();
import {drawingRevisionMatches,extRefsOf,isRedlineName,userZoneEnd,withExtRef,withCommentSection} from "./ext_files.ts";
import type {ExtRef,PdfComment} from "./ext_files.ts";
export const REDLINE_ROOT="Redlines";
export const REDLINE_COPY_LIMIT=25*1024*1024;
export interface RedlineFlowIdentity {flowId:string;guid:string;author:string;at:string}
export interface RedlineCopyPlan {notePath:string;before:string;after:string;copyPath:string;uid:string;revision:string;source:ExtRef;flow:RedlineFlowIdentity}
export function redlineTarget(note:string){
 const n=MDSE.parse(note),m=n.meta;
 if(!m.type||!m.id||!/^\d{17}[a-z-]{13}$/.test(m.uid??"")||new Set(n.keys).size!==n.keys.length)throw Error("Select a governed note (with id and uid) that links the file to redline.");
 return {uid:m.uid!,revision:m.revision??"",pn:m.partNumber||m.id!};   // D-0210: any governed note; the part number, else the note id, names the export
}
/** WKB-087: any PDF, PNG or JPEG linked on the note with its hash; a drawing on a revision note must be that revision. */
export function redlineSourceChoices(note:string):ExtRef[]{
 try{
  const t=redlineTarget(note);
  return extRefsOf(note).map(x=>x.ref).filter(r=>r.drawingRole!=="redline"&&!isRedlineName(r.file)&&!r.file.toLowerCase().startsWith("redlines/")&&documentSafeRelative(r.file)&&/\.(pdf|png|jpe?g)$/i.test(r.file)&&/^[a-f0-9]{64}$/.test(r.sha256)&&Number.isSafeInteger(r.size)&&r.size>0&&r.size<=REDLINE_COPY_LIMIT&&(r.kind!=="drawing"||!t.revision||drawingRevisionMatches(t.revision,r.rev)));
 }catch{return [];}
}
function rlRecordEqual(actual:any,expected:Record<string,unknown>):boolean{
 return !!actual&&typeof actual==="object"&&Object.keys(actual).length===Object.keys(expected).length&&Object.entries(expected).every(([key,value])=>actual[key]===value);
}
function redlineFlowValid(flow:RedlineFlowIdentity){
 if(!/^RDL-\d{4}-\d{4,}$/.test(flow.flowId)||!/^\d{17}[a-z-]{13}$/.test(flow.guid)||!/^[A-Za-z0-9_-]{3,80}$/.test(flow.author)||!Number.isFinite(Date.parse(flow.at)))throw Error("Explicit redline flow GUID, author and date required");
}
export function planRedlineCopy(notePath:string,before:string,source:ExtRef,flow:RedlineFlowIdentity):RedlineCopyPlan{
 redlineFlowValid(flow);const t=redlineTarget(before);
 if(!documentSafeRelative(notePath)||!notePath.endsWith(".md"))throw Error("Unsafe revision note path");
 const matches=redlineSourceChoices(before).filter(r=>JSON.stringify(r)===JSON.stringify(source));
 if(matches.length!==1)throw Error("Select exactly one linked, fingerprinted file (a drawing must match the note\u2019s revision).");
 const ext=source.file.slice(source.file.lastIndexOf(".")+1).toLowerCase();
 const key=sha256Text(JSON.stringify([source.root,source.file,source.sha256]));
 const copyPath=REDLINE_ROOT+"/"+t.uid+"/"+flow.guid+"/"+key+"-REDLINE."+ext;
 const marker="<!-- mdse-redline:"+flow.guid+":"+key+" -->",embed="![["+copyPath+"]]";
 const existing=before.split(marker).length-1;
 if(existing>1||existing===1&&before.split(embed).length!==2||existing===0&&before.includes(copyPath))throw Error("Conflicting redline association; review existing record.");
 let after=before;
 const record={schema:1,kind:"redline-working-copy",targetUid:t.uid,partNumber:t.pn,baselineRevision:t.revision||source.rev,sourceKind:source.kind,flowId:flow.flowId,flowGuid:flow.guid,author:flow.author,createdAt:flow.at,sourceRoot:source.root,sourceFile:source.file,sourceRevision:source.rev,sourceSha256:source.sha256,sourceSize:source.size,copyPath,productionApproved:false};
 const copies=redlineWorkingCopies(before).filter(w=>w.guid===flow.guid);
 if(!existing&&copies.length)throw Error("Redline flow already has a working copy; preserve it for review.");
 if(existing){
  if(copies.length!==1||copies[0]!.flowId!==flow.flowId||copies[0]!.copyPath!==copyPath||!rlRecordEqual(copies[0]!.record,record))
   throw Error("Conflicting redline provenance; preserve the working copy for review.");
 }else{
  const nl=before.includes("\r\n")?"\r\n":"\n",normalized=before.replace(/\r\n/g,"\n"),at=userZoneEnd(normalized),head=normalized.slice(0,at),tail=normalized.slice(at);
  const section=["","## Redline working copy — "+flow.flowId,"","> [!warning] REDLINE — draft; not a released drawing. Edit only the vault working copy.","",marker,"",embed,"","[["+copyPath+"|Open redline working copy]]","","\x60\x60\x60mdse-redline",JSON.stringify(record),"\x60\x60\x60",""].join("\n");
  after=(head+(head.endsWith("\n")?"":"\n")+section+"\n"+tail).replace(/\n/g,nl);
 }
 return {notePath,before,after,copyPath,uid:t.uid,revision:t.revision,source:{...source},flow:{...flow}};
}
export function redlineOpenPath(note:string,flow:RedlineFlowIdentity,copyPath:string):boolean{
 try{redlineFlowValid(flow);const t=redlineTarget(note),prefix=REDLINE_ROOT+"/"+t.uid+"/"+flow.guid+"/";
 if(!copyPath.startsWith(prefix))return false;
 const suffix=copyPath.slice(prefix.length),key=/^([a-f0-9]{64})-REDLINE\.(?:pdf|png|jpe?g)$/.exec(suffix)?.[1];
 if(!key||note.split("<!-- mdse-redline:"+flow.guid+":"+key+" -->").length!==2||note.split("![["+copyPath+"]]").length!==2)return false;
 const copies=redlineWorkingCopies(note).filter(w=>w.guid===flow.guid);
 if(copies.length!==1||copies[0]!.copyPath!==copyPath)return false;
 const r=copies[0]!.record;
 const sources=redlineSourceChoices(note).filter(s=>s.kind===r.sourceKind&&s.root===r.sourceRoot&&s.file===r.sourceFile&&s.rev===r.sourceRevision&&s.sha256===r.sourceSha256&&s.size===r.sourceSize);
 if(sources.length!==1)return false;
 return planRedlineCopy("Redline.md",note,sources[0]!,flow).copyPath===copyPath;
 }catch{return false;}
}
export function validateRedlineBytes(bytes:Uint8Array,path:string){
 if(!bytes.length||bytes.length>REDLINE_COPY_LIMIT)throw Error("Redline file must be 1 byte–25 MiB");
 const starts=(v:number[])=>v.every((x,i)=>bytes[i]===x);
 if(/\.pdf$/i.test(path)&&starts([37,80,68,70,45])||/\.png$/i.test(path)&&starts([137,80,78,71,13,10,26,10])||/\.jpe?g$/i.test(path)&&starts([255,216,255]))return;
 throw Error("Unsupported drawing signature");
}
export interface RedlineCopyHost {
 note(path:string):Promise<string|null>;
 readSource(ref:ExtRef):Promise<Uint8Array|null>;
 readCopy(path:string):Promise<Uint8Array|null>;
 createCopy(path:string,bytes:Uint8Array):Promise<void>;
 verifyCopy(path:string,bytes:Uint8Array):Promise<void>;
 link(plan:RedlineCopyPlan):Promise<void>;
}
export async function applyRedlineCopy(host:RedlineCopyHost,plan:RedlineCopyPlan){
 const fresh=await host.note(plan.notePath);
 if(fresh!==plan.before||JSON.stringify(planRedlineCopy(plan.notePath,plan.before,plan.source,plan.flow))!==JSON.stringify(plan))throw Error("Revision note or proposal changed; review again.");
 const existing=await host.readCopy(plan.copyPath);
 if(plan.before===plan.after){
  if(!existing)throw Error("Linked redline copy is missing; preserve the association for review.");
  validateRedlineBytes(existing,plan.copyPath);
  await host.verifyCopy(plan.copyPath,existing);
  return {path:plan.copyPath,reused:true};
 }
 if(existing!==null)throw Error("Redline destination already exists without this association; preserve it for review: "+plan.copyPath);
 const source=await host.readSource(plan.source);
 if(!source||!await verifyDocumentBytes(source,plan.source))throw Error("Original drawing changed or is unavailable; review and relink before copying.");
 validateRedlineBytes(source,plan.copyPath);
 if(await host.note(plan.notePath)!==plan.before)throw Error("Revision note changed before copy; review again.");
 // Host retains the exact initial binary image in the normal transaction journal.
 // Separate note transaction: if association fails, preserve the copy; no rollback or overwrite.
 await host.createCopy(plan.copyPath,new Uint8Array(source));
 try{
  if(!await verifyDocumentBytes(await host.readCopy(plan.copyPath),plan.source))throw Error("Initial copy readback differs");
  await host.verifyCopy(plan.copyPath,source);
  if(await host.note(plan.notePath)!==plan.before)throw Error("Revision note changed");
  await host.link(plan);
  if(await host.note(plan.notePath)!==plan.after)throw Error("Association readback differs");
 }catch(e){throw Error("Preserve copied redline for review: "+plan.copyPath+" — "+(e instanceof Error?e.message:String(e)));}
 return {path:plan.copyPath,reused:false};
}

/* ---- D-0210 (WKB-087): Export — the marked-up copy leaves the vault for the named redline folder ---- */
export const REDLINE_EXPORT_ROOT="redlines";
export const REDLINE_KIND_CODE:Record<string,string>={drawing:"DWG",datasheet:"DS",document:"DOC"};
export interface RedlineWorkingCopy {flowId:string;guid:string;copyPath:string;record:any;start:number;end:number}
/** The working-copy sections on a note: heading through the closing fence of its record. */
export function redlineWorkingCopies(note:string):RedlineWorkingCopy[]{
 const t=note.replace(/\r\n/g,"\n"),out:RedlineWorkingCopy[]=[],re=/\n## Redline working copy — (RDL-\d{4}-\d{4,})\n(?:(?!\n## |\n```)[\s\S])*?\n```mdse-redline\n(\{[^\n]*\})\n```\n?/g;
 for(const m of t.matchAll(re)){let record:any;try{record=JSON.parse(m[2]!);}catch{continue;}
  if(record?.kind!=="redline-working-copy"||typeof record.copyPath!=="string"||typeof record.flowGuid!=="string")continue;
  out.push({flowId:m[1]!,guid:record.flowGuid,copyPath:record.copyPath,record,start:m.index!,end:m.index!+m[0].length});}
 return out;
}
const rlSafe=(s:string)=>s.normalize("NFC").replace(/[\\/<>:"|?*\x00-\x1f]/g,"-").replace(/\s+/g," ").trim().replace(/[. ]+$/,"")||"X";
/** `<PN>/<PN> <DWG|DS|DOC> <rev> RL<n>.<ext>` with n one above the highest RL number already used for that name. */
export function redlineExportPath(pn:string,kind:string,rev:string,ext:string,existing:readonly string[]):string{
 const code=REDLINE_KIND_CODE[kind]??"DOC",stem=rlSafe(pn)+" "+code+(rev?" "+rlSafe(rev):""),low=stem.toLowerCase()+" rl";
 let n=0;for(const f of existing){const name=f.slice(f.lastIndexOf("/")+1).toLowerCase();if(name.startsWith(low)){const k=/^(\d+)\./.exec(name.slice(low.length));if(k)n=Math.max(n,Number(k[1]));}}
 return rlSafe(pn)+"/"+stem+" RL"+(n+1)+"."+ext.toLowerCase();
}
/** Retained intents must use the same canonical export name as new exports. */
function rlExportNameMatches(file:string,pn:string,kind:string,rev:string,ext:string):boolean{
 const candidate=redlineExportPath(pn,kind,rev,ext,[]),suffix="1."+ext.toLowerCase(),prefix=candidate.slice(0,-suffix.length);
 if(!file.startsWith(prefix)||!file.endsWith("."+ext.toLowerCase()))return false;
 const num=file.slice(prefix.length,-ext.length-1);
 return /^[1-9][0-9]*$/.test(num)&&Number.isSafeInteger(Number(num));
}
/** The note after Export: the working-copy section gone, the exported file linked as a redline block, its comments under it. */
export function planRedlineExport(notePath:string,before:string,wc:RedlineWorkingCopy,out:{root:string;file:string;sha256:string;size:number;mtime:number;at:string;by:string;comments:PdfComment[]}):{after:string;ref:ExtRef}{
 if(!documentSafeRelative(notePath)||!notePath.endsWith(".md"))throw Error("Unsafe note path");
 const nl=before.includes("\r\n")?"\r\n":"\n",t=before.replace(/\r\n/g,"\n"),r=wc.record;
 if(t.slice(wc.start,wc.end).indexOf(r.copyPath)<0)throw Error("Working-copy section changed; review again.");
 const kind=(["drawing","datasheet","document"].includes(r.sourceKind)?r.sourceKind:"drawing") as ExtRef["kind"],rev=String(r.sourceRevision??"");
 const ref:ExtRef={kind,root:out.root,file:out.file,rev,sha256:out.sha256,size:out.size,mtime:out.mtime,added:out.at.slice(0,19),by:out.by,flow:wc.flowId};
 if(kind==="drawing"){ref.drawingRole="redline";if(rev)ref.baseline=String(r.baselineRevision||rev);}
 let after=t.slice(0,wc.start)+"\n"+t.slice(wc.end);
 after=withExtRef(after,ref);
 const provenance={...r,kind:"redline-export",exportRoot:out.root,exportFile:out.file,exportSha256:out.sha256,exportSize:out.size,exportedAt:out.at,exportedBy:out.by};
 const at=userZoneEnd(after);
 after=after.slice(0,at)+"\n```mdse-redline-export\n"+JSON.stringify(provenance)+"\n```\n\n"+after.slice(at);
 if(out.comments.length)after=withCommentSection(after,ref,out.comments,out.at);
 return {after:after.replace(/\n/g,nl),ref};
}
/** Resolve a completed export by permanent GUID, never by display flow number alone. */
export function redlineCompletedRef(note:string,guid:string):ExtRef|null{
 let target:ReturnType<typeof redlineTarget>;try{target=redlineTarget(note);}catch{return null;}
 const records:any[]=[];
 for(const m of note.matchAll(/\n```mdse-redline-export\r?\n([^\r\n]+)\r?\n```/g)){
  try{const r=JSON.parse(m[1]!);if(r.flowGuid===guid&&r.targetUid===target.uid&&r.kind==="redline-export")records.push(r);}catch{}
 }
 if(records.length!==1)return null;
 const r=records[0],refs=extRefsOf(note).map(x=>x.ref).filter(x=>x.root===r.exportRoot&&x.file===r.exportFile&&x.sha256===r.exportSha256&&x.flow===r.flowId);
 return refs.length===1?refs[0]!:null;
}
/** Exact persisted source/export association. This is a projection of retained evidence, not a fresh binary read. */
export interface RedlineDraftEvidence {
 targetUid:string; partNumber:string; baselineRevision:string; sourceKind:string; sourceRoot:string; sourceFile:string; sourceRevision:string; sourceSha256:string; sourceSize:number;
 exportRoot:string; exportFile:string; exportSha256:string; exportSize:number; verifiedAt:string; verifiedBy:string;
}
export function redlineDraftAssociation(note:string,flow:RedlineFlowIdentity):Omit<RedlineDraftEvidence,"verifiedAt"|"verifiedBy">|null{
 try{
  redlineFlowValid(flow);const target=redlineTarget(note),records:any[]=[];
  for(const m of note.matchAll(/\n```mdse-redline-export\r?\n([^\r\n]+)\r?\n```/g)){const r=JSON.parse(m[1]!);if(r.flowGuid===flow.guid)records.push(r);}
  const r=records[0],ref=redlineCompletedRef(note,flow.guid);
  if(records.length!==1||!ref||redlineWorkingCopies(note).some(w=>w.guid===flow.guid)||r.schema!==1||r.kind!=="redline-export"||r.productionApproved!==false||r.targetUid!==target.uid||r.partNumber!==target.pn||r.flowId!==flow.flowId||r.author!==flow.author||r.createdAt!==flow.at||r.exportedBy!==flow.author)return null;
  const src=redlineSourceChoices(note).filter(s=>s.kind===r.sourceKind&&s.root===r.sourceRoot&&s.file===r.sourceFile&&s.rev===r.sourceRevision&&s.sha256===r.sourceSha256&&s.size===r.sourceSize);
  if(src.length!==1||r.baselineRevision!==(target.revision||src[0]!.rev)||ref.root!==REDLINE_EXPORT_ROOT||ref.kind!==r.sourceKind||ref.rev!==r.sourceRevision||ref.by!==flow.author||ref.size!==r.exportSize||!Number.isSafeInteger(ref.size)||ref.size<=0||ref.size>REDLINE_COPY_LIMIT||! /^[a-f0-9]{64}$/.test(ref.sha256)||ref.sha256===r.sourceSha256)return null;
  const source=src[0]!,ext=source.file.slice(source.file.lastIndexOf(".")+1).toLowerCase();
  if(r.copyPath!==REDLINE_ROOT+"/"+target.uid+"/"+flow.guid+"/"+sha256Text(JSON.stringify([source.root,source.file,source.sha256]))+"-REDLINE."+ext||!rlExportNameMatches(ref.file,target.pn,source.kind,source.rev,ext))return null;
  if(ref.kind==="drawing"&&(ref.drawingRole!=="redline"||(ref.baseline??"")!==(r.baselineRevision||source.rev)))return null;
  return {targetUid:target.uid,partNumber:target.pn,baselineRevision:r.baselineRevision,sourceKind:r.sourceKind,sourceRoot:r.sourceRoot,sourceFile:r.sourceFile,sourceRevision:r.sourceRevision,sourceSha256:r.sourceSha256,sourceSize:r.sourceSize,exportRoot:ref.root,exportFile:ref.file,exportSha256:ref.sha256,exportSize:ref.size};
 }catch{return null;}
}
export interface RedlineExportIntent {schema:1;destinationBinding:string;guid:string;targetUid:string;sourceSha256:string;copyPath:string;copySha256:string;root:string;file:string;size:number;by:string;at:string}
export interface RedlineExportHost {
 readIntent(guid:string):Promise<RedlineExportIntent|null>;
 createIntent(intent:RedlineExportIntent):Promise<void>;
 note(path:string):Promise<string|null>;
 readCopy(path:string):Promise<Uint8Array|null>;
 verifyCopy(path:string,bytes:Uint8Array):Promise<void>;
 destinationBinding():string;
 verifyDest(file:string,bytes:Uint8Array):Promise<void>;
 /** file names already in the destination folder for this part (relative to the redline root) */
 listDest(dir:string):Promise<string[]>;
 /** create a new file; must fail if it exists */
 createDest(file:string,bytes:Uint8Array):Promise<void>;
 readDest(file:string):Promise<Uint8Array|null>;
 statDest(file:string):Promise<{size:number;mtime:number}|null>;
 writeNote(path:string,before:string,after:string):Promise<void>;
 // No deletion interface: non-cooperating editors can save between compare and unlink.
}
/** Reconcile the last step after the note was committed but the local flow link
 * was not saved. The existing intent and both files must agree. No write, new
 * numbering, cleanup or release authority is available through this interface. */
export async function reconcileRedlineExport(
 host:Pick<RedlineExportHost,"note"|"readIntent"|"readCopy"|"verifyCopy"|"destinationBinding"|"readDest"|"verifyDest">,
 notePath:string,before:string,flow:RedlineFlowIdentity
):Promise<{file:string;ref:ExtRef;removed:false}>{
 redlineFlowValid(flow);
 if(!documentSafeRelative(notePath)||!notePath.endsWith(".md")||await host.note(notePath)!==before)throw Error("Revision note changed; review again.");
 const t=redlineTarget(before),records:any[]=[];
 for(const m of before.matchAll(/\n```mdse-redline-export\r?\n([^\r\n]+)\r?\n```/g)){
  let r:any;try{r=JSON.parse(m[1]!);}catch{throw Error("Malformed export provenance; review the note.");}
  if(r?.flowGuid===flow.guid)records.push(r);
 }
 const r=records[0],ref=redlineCompletedRef(before,flow.guid);
 if(records.length!==1||!ref||redlineWorkingCopies(before).some(w=>w.guid===flow.guid)||r.schema!==1||r.kind!=="redline-export"||r.productionApproved!==false||
    r.targetUid!==t.uid||r.partNumber!==t.pn||r.flowId!==flow.flowId||r.author!==flow.author||r.createdAt!==flow.at||r.exportedBy!==flow.author)
  throw Error("Completed export association conflicts with this flow; preserve for review.");
 const sources=redlineSourceChoices(before).filter(s=>s.kind===r.sourceKind&&s.root===r.sourceRoot&&s.file===r.sourceFile&&s.rev===r.sourceRevision&&s.sha256===r.sourceSha256&&s.size===r.sourceSize);
 if(sources.length!==1||r.baselineRevision!==(t.revision||sources[0]!.rev))throw Error("Original source or revision association changed; preserve for review.");
 const source=sources[0]!,ext=source.file.slice(source.file.lastIndexOf(".")+1).toLowerCase();
 const expectedCopy=REDLINE_ROOT+"/"+t.uid+"/"+flow.guid+"/"+sha256Text(JSON.stringify([source.root,source.file,source.sha256]))+"-REDLINE."+ext;
 if(r.copyPath!==expectedCopy||ref.root!==REDLINE_EXPORT_ROOT||ref.kind!==source.kind||ref.rev!==source.rev||ref.by!==flow.author||
    ref.size!==r.exportSize||!Number.isSafeInteger(ref.size)||ref.size<=0||ref.size>REDLINE_COPY_LIMIT||! /^[a-f0-9]{64}$/.test(ref.sha256)||
    !documentSafeRelative(ref.file)||ref.file.split("/").length!==2||!rlExportNameMatches(ref.file,t.pn,source.kind,source.rev,ext)||
    (ref.kind==="drawing"&&(ref.drawingRole!=="redline"||(ref.baseline??"")!==(r.baselineRevision||source.rev))))
  throw Error("Completed export reference is invalid; preserve for review.");
 const binding=host.destinationBinding(),intent=await host.readIntent(flow.guid);
 if(!/^[a-f0-9]{64}$/.test(binding)||!intent||intent.schema!==1||intent.destinationBinding!==binding||intent.guid!==flow.guid||
    intent.targetUid!==t.uid||intent.sourceSha256!==source.sha256||intent.copyPath!==expectedCopy||intent.copySha256!==ref.sha256||
    intent.root!==ref.root||intent.file!==ref.file||intent.size!==ref.size||intent.by!==flow.author||intent.at!==r.exportedAt||
    !Number.isFinite(Date.parse(intent.at))||ref.added!==intent.at.slice(0,19))
  throw Error("Retained export intent missing or conflicts with current destination; preserve for review.");
 const copy=await host.readCopy(expectedCopy),dest=await host.readDest(ref.file);
 const matches=(b:Uint8Array|null):b is Uint8Array=>!!b&&b.length===ref.size&&redlineSha256(b)===ref.sha256;
 if(!matches(copy)||!matches(dest))throw Error("Retained working copy or exported file differs or is missing; preserve both for review.");
 validateRedlineBytes(copy,expectedCopy);validateRedlineBytes(dest,ref.file);
 await host.verifyCopy(expectedCopy,copy);await host.verifyDest(ref.file,dest);
 if(!matches(await host.readCopy(expectedCopy))||!matches(await host.readDest(ref.file))||
    host.destinationBinding()!==binding||JSON.stringify(await host.readIntent(flow.guid))!==JSON.stringify(intent)||await host.note(notePath)!==before)
  throw Error("Export reconciliation changed during review; preserve for retry.");
 return {file:ref.file,ref,removed:false};
}

/** Export one working copy. Order: write the export (never over an existing file), read it back and compare the hash,
 * rewrite the note, read the note back, and retain the working copy for reviewed cleanup. A failure stops before the next step. */
export async function applyRedlineExport(host:RedlineExportHost,notePath:string,before:string,guid:string,o:{root:string;by:string;at:string;comments:PdfComment[];expectedCopySha256?:string}):Promise<{file:string;ref:ExtRef;removed:boolean}>{
 if(o.root!==REDLINE_EXPORT_ROOT||!Number.isFinite(Date.parse(o.at)))throw Error("Explicit redline export root and date required.");
 if(await host.note(notePath)!==before)throw Error("The note changed; review again.");
 const matches=redlineWorkingCopies(before).filter(w=>w.guid===guid);
 if(matches.length!==1)throw Error("Expected exactly one working copy of this redline flow on the note.");
 const wc=matches[0]!;
 const target=redlineTarget(before),r=wc.record;
 if(r.author!==o.by||r.targetUid!==target.uid||r.flowId!==wc.flowId)throw Error("Invalid working-copy association; preserve for review.");
 const sources=redlineSourceChoices(before).filter(s=>s.root===r.sourceRoot&&s.file===r.sourceFile&&s.sha256===r.sourceSha256&&s.rev===r.sourceRevision&&s.size===r.sourceSize);
 if(sources.length!==1)throw Error("Original source association changed; preserve redline for review.");
 if(!redlineOpenPath(before,{flowId:wc.flowId,guid,author:r.author,at:r.createdAt},wc.copyPath))throw Error("Invalid working-copy association; preserve for review.");
 const bytes=await host.readCopy(wc.copyPath);
 if(!bytes)throw Error("The working copy is missing: "+wc.copyPath);
 validateRedlineBytes(bytes,wc.copyPath);
 const t=redlineTarget(before),rev=String(wc.record.sourceRevision??""),ext=wc.copyPath.slice(wc.copyPath.lastIndexOf(".")+1),dir=rlSafe(t.pn);
 const sha=redlineSha256(bytes);
 if(o.expectedCopySha256!==undefined&&sha!==o.expectedCopySha256)throw Error("Working copy changed after comment extraction; save and retry.");
 const binding=host.destinationBinding();
 if(!/^[a-f0-9]{64}$/.test(binding))throw Error("Invalid redline destination root identity");
 await host.verifyCopy(wc.copyPath,bytes);
 const previous=await host.readIntent(guid);
 if(previous&&previous.destinationBinding!==binding)throw Error("Prior export destination root changed or unbound; preserve for review.");
 const intent:RedlineExportIntent=previous??{schema:1,destinationBinding:binding,guid,targetUid:t.uid,sourceSha256:r.sourceSha256,copyPath:wc.copyPath,copySha256:sha,root:o.root,file:redlineExportPath(t.pn,r.sourceKind??"drawing",rev,ext,await host.listDest(dir)),size:bytes.length,by:o.by,at:o.at};
 const file=intent.file;
 if(intent.schema!==1||intent.guid!==guid||intent.targetUid!==t.uid||intent.sourceSha256!==r.sourceSha256||intent.copyPath!==wc.copyPath||intent.copySha256!==sha||intent.size!==bytes.length||intent.root!==o.root||intent.by!==o.by||!documentSafeRelative(file)||!rlExportNameMatches(file,t.pn,r.sourceKind,rev,ext)||!Number.isFinite(Date.parse(intent.at)))throw Error("Prior export intent conflicts with current redline; preserve both for review.");
 if(!previous)await host.createIntent(intent);
 const recorded=await host.readIntent(guid);
 if(JSON.stringify(recorded)!==JSON.stringify(intent))throw Error("Export intent readback differs; no destination write.");
 if(host.destinationBinding()!==binding)throw Error("Export destination root changed; preserve intent.");
 const existing=await host.readDest(file);
 if(existing!==null&&!previous)throw Error("Export destination was claimed concurrently; preserve intent and files for review.");
 if(existing===null)await host.createDest(file,bytes);
 const back=await host.readDest(file);
 if(!back||back.length!==bytes.length||redlineSha256(back)!==sha)throw Error("The exported file does not read back the same; it is kept for review and the working copy stays: "+file);
 await host.verifyDest(file,bytes);
 const st=await host.statDest(file);if(!st||st.size!==bytes.length)throw Error("The exported file cannot be read: "+file);
 const plan=planRedlineExport(notePath,before,wc,{root:o.root,file,sha256:sha,size:bytes.length,mtime:Math.round(st.mtime),at:intent.at,by:intent.by,comments:o.comments});
 if(await host.note(notePath)!==before)throw Error("The note changed during export; the exported file is kept and the working copy stays: "+file);
 const latest=await host.readCopy(wc.copyPath);
 if(!latest||redlineSha256(latest)!==sha)throw Error("Working copy changed during export; both files retained for review: "+file);
 await host.verifyCopy(wc.copyPath,bytes);
 if(host.destinationBinding()!==binding)throw Error("Export destination root changed; preserve intent.");
 await host.verifyDest(file,bytes); // retries must establish persistence too, not just matching bytes
 await host.writeNote(notePath,before,plan.after);
 if((await host.note(notePath))!==plan.after)throw Error("The note does not read back as written; the working copy stays: "+wc.copyPath);
 // Inkling and external writers do not participate in the workspace lease.
 // A compare-then-unlink can delete a newer save. Never auto-delete the retained source.
 return {file,ref:plan.ref,removed:false};
}
