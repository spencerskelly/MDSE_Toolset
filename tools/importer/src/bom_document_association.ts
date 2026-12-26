/* Candidate read-only association handoff. Never mutate notes or authorize
 * external-file writes. Existing BOM notes do not have a governed namespace
 * field: require explicit single-namespace scope and exact BOM source witness. */
import MDSE from "../../core/src/mdse_core.js";
import { sha256Text } from "./sha256.ts";
import { documentSafeRelative } from "../../core/src/document_identity.ts";
import { extRefsOf, EXT_FILE_TYPES, isRedlineName, drawingRevisionMatches } from "../../workbench/src/ext_files.ts";
import type { StorageReview, ReferenceStorageRow } from "./bom_document_storage.ts";

export interface AssociationRow {
 documentKey:string;documentRevision:string;companyNamespace:string;internalPN:string;internalCL1:string;
 root:string;file:string;kind:string;sha256:string;size:number|null;
 status:"propose-link"|"already-linked"|"pending-install"|"held";
 targetUid:string|null;targetId:string|null;targetPath:string|null;targetSha256:string|null;
 reason:string;
}
const uidOK=(s:string)=>/^\d{17}[a-z-]{13}$/.test(s);
const normalized=(s:string)=>s.normalize("NFKC").toLowerCase();
interface NoteIdentity {path:string;text:string;uid:string;id:string;pn:string;revision:string;namespace:string;valid:boolean;sourceHashes:string[]}
function inspectNote(path:string,text:string):NoteIdentity|null{
 const normalizedText=text.replace(/\r\n/g,"\n"),m=/^---\n([\s\S]*?)\n---(?:\n|$)/.exec(normalizedText);
 if(!m)return null;
 let valid=true;
 const get=(k:string)=>{
  const vals=[...m[1]!.matchAll(new RegExp("^"+k+":(?:[ \\t]*(.*))$","gm"))];
  if(vals.length>1)valid=false;
  const raw=vals[0]?.[1]?.trim()??"";
  if(raw.startsWith('"')){try{const v=JSON.parse(raw);if(typeof v==="string")return v;valid=false;return "";}catch{valid=false;return "";}}
  if(raw.startsWith("'")&&raw.endsWith("'"))return raw.slice(1,-1).replace(/''/g,"'");
  if(/[\[\]{}]/.test(raw)||raw.startsWith("'")||raw.startsWith("|")||raw.startsWith(">"))valid=false;
  return raw;
 };
 const uid=get("uid"),id=get("id"),pn=get("partNumber"),revision=get("revision"),cl1=get("cl1"),namespace=get("companyNamespace");
 if(revision&&cl1&&revision!==cl1)valid=false;
 const type=get("type"),subtype=get("subtype"),ea=get("eaType"),role=get("sourceRole"),status=get("status");
 const source=normalizedText.slice(m[0].length).split(/^## Source: EA[ \t]*$/m);
 const hashes=source.length===2?[...source[1]!.split(/^## SysML v2[ \t]*$/m)[0]!.matchAll(/^- BOM source: [^\n]+ \(SHA-256 ([a-f0-9]{64})\)[ \t]*$/gm)].map(x=>x[1]!):[];
 valid=valid&&type==="Object"&&subtype==="part"&&ea==="BOM"&&role==="authoritative-model"&&status!=="obsolete"&&status!=="superseded"&&uidOK(uid)&&(/^OBJ-\d{5,}$/.test(id)||MDSE.validPhysicalStorageId(text));
 return {path,text,uid,id,pn,revision:revision||cl1,namespace,valid,sourceHashes:hashes};
}
export function previewDocumentAssociations(review:StorageReview,notes:Iterable<readonly [string,string]>,bomSha256:string,scopeNamespace:string){
 const result:{schema:"mdse-document-association-preview/1";authorizesWrite:false;namespace:string;bomSha256:string;rows:AssociationRow[];counts:Record<AssociationRow["status"],number>}={schema:"mdse-document-association-preview/1",authorizesWrite:false,namespace:scopeNamespace,bomSha256,rows:[],counts:{"propose-link":0,"already-linked":0,"pending-install":0,held:0}};
 const byPn=new Map<string,NoteIdentity[]>(),uids=new Map<string,number>(),ids=new Map<string,number>(),paths=new Map<string,number>();
 for(const [path,text] of notes){
  if(!/\.md$/i.test(path))continue;
  paths.set(normalized(path),(paths.get(normalized(path))??0)+1);
  const n=inspectNote(path,text);if(!n)continue;
  if(n.uid)uids.set(n.uid,(uids.get(n.uid)??0)+1);
  if(n.id)ids.set(n.id,(ids.get(n.id)??0)+1);
  if(n.pn){const candidates=byPn.get(n.pn)??[];candidates.push(n);byPn.set(n.pn,candidates);}
 }
 const push=(r:ReferenceStorageRow,status:AssociationRow["status"],reason:string,n?:NoteIdentity)=>{
  result.counts[status]++;
  result.rows.push({documentKey:r.documentKey,documentRevision:r.documentRevision,companyNamespace:r.companyNamespace,internalPN:r.internalPN,internalCL1:r.internalCL1,root:r.root,file:r.file,kind:r.kind,sha256:r.sha256,size:r.size,status,targetUid:n?.uid??null,targetId:n?.id??null,targetPath:n?.path??null,targetSha256:n?sha256Text(n.text):null,reason});
 };
 for(const r of review.references){
  if(review.findings.length||r.storageStatus==="held"){push(r,"held","Storage review has unresolved findings");continue;}
  if(!scopeNamespace||r.companyNamespace!==scopeNamespace||!/^[a-f0-9]{64}$/.test(bomSha256)){push(r,"held","Explicit selected single-namespace and BOM scope required");continue;}
  // Match the exact PN and CL1. Never fall back to the master or latest revision.
  const hits=(byPn.get(r.internalPN)??[]).filter(n=>n.revision===r.internalCL1);
  if(hits.length!==1){push(r,"held",hits.length?"Ambiguous part/revision identity":"Exact part/revision note is absent; import or reconcile BOM first");continue;}
  const n=hits[0]!;
  if(!n.valid||!documentSafeRelative(n.path)||uids.get(n.uid)!==1||ids.get(n.id)!==1||paths.get(normalized(n.path))!==1||(n.namespace&&n.namespace!==scopeNamespace)||!n.sourceHashes.includes(bomSha256)){push(r,"held","Note identity, lifecycle, namespace or selected BOM source witness is not uniquely verified");continue;}
  if(!documentSafeRelative(r.file)||!Object.hasOwn(EXT_FILE_TYPES,r.kind)||!EXT_FILE_TYPES[r.kind as keyof typeof EXT_FILE_TYPES].test(r.file)||!r.sha256.match(/^[a-f0-9]{64}$/)){push(r,"held","Unsupported reference path, kind or fingerprint",n);continue;}
  if(r.kind==="drawing"&&(isRedlineName(r.file)||!r.internalCL1||!drawingRevisionMatches(r.internalCL1,r.documentRevision))){push(r,"held","Drawing needs exact revision applicability and no redline; use dedicated drawing workflow",n);continue;}
  const current=extRefsOf(n.text).map(x=>x.ref).filter(x=>normalized(x.root)===normalized(r.root)&&normalized(x.file)===normalized(r.file));
  if(current.length>1||current.some(x=>x.kind!==r.kind||x.root!==r.root||x.file!==r.file||x.sha256!==r.sha256||x.size!==r.size||x.rev!==r.documentRevision)){push(r,"held","Existing reference conflicts; preserve both evidence and note",n);continue;}
  if(r.storageStatus==="missing-copy"){push(r,"pending-install","Reference bytes not observed at destination; install and rerun storage review",n);continue;}
  if(!Number.isSafeInteger(r.size)||r.size===null||r.size<0){push(r,"held","Verified size required",n);continue;}
  if(current.length){push(r,"already-linked","Existing reference matches the observed bytes and revision",n);continue;}
  push(r,"propose-link","Exact existing BOM note and observed storage; native review and write still required",n);
 }
 return result;
}
