import {portableLocationMap,portableDocumentRootAllowed} from "../../core/src/portable_locations.ts";
import { documentSafeRelative } from "../../core/src/document_identity.ts";
import { fileSha256 } from "./sha256.ts";
import type { DocumentCollectionPlan, CollectionReference } from "./bom_document_collection.ts";

/* A scoped observation, not proof of filesystem ownership, durable installation
 * or a cross-process snapshot. No directory or file creation methods are used. */
export interface StorageEntry {file:string;kind:"file"|"directory";size?:number;sha256?:string}
export interface RootObservation {root:string;entries:StorageEntry[];observedAt:string}
export interface ReferenceStorageRow extends CollectionReference {storageStatus:"reuse"|"missing-copy"|"verified-original"|"held";reason:string}
export interface StorageReview {schema:"mdse-document-storage-review/1";authorizesWrite:false;findings:{code:string;detail:string}[];references:ReferenceStorageRow[];copies:DocumentCollectionPlan["copies"];observations:{root:string;observedAt:string;entries:number}[]}
const norm=(p:string)=>p.normalize("NFKC").toLowerCase();
const validHash=(s:unknown)=>typeof s==="string"&&/^[a-f0-9]{64}$/.test(s);
const extension=(p:string)=>p.split(".").at(-1)?.toLowerCase().replace(/^jpeg$/,"jpg");
export function reviewDocumentStorage(plan:DocumentCollectionPlan,observations:readonly RootObservation[]):StorageReview{
 const result:StorageReview={schema:"mdse-document-storage-review/1",authorizesWrite:false,findings:[...plan.findings],references:[],copies:[],observations:observations.map(o=>({root:o.root,observedAt:o.observedAt,entries:o.entries.length}))};
 const indexed=new Map<string,Map<string,StorageEntry>>();
 for(const o of observations){
  if(indexed.has(o.root)||o.entries.length>10000){result.findings.push({code:"ROOT_SCOPE",detail:"Duplicate or oversized observation: "+o.root});continue;}
  const rows=new Map<string,StorageEntry>();indexed.set(o.root,rows);
  for(const e of o.entries){
   const key=norm(e.file);
   if(!documentSafeRelative(e.file)||rows.has(key)){result.findings.push({code:"PATH_COLLISION",detail:o.root+": "+e.file});continue;}
   if(e.kind==="file"&&(!Number.isSafeInteger(e.size)||(e.size??-1)<0||(e.sha256!==undefined&&!validHash(e.sha256)))){result.findings.push({code:"INVALID_OBSERVATION",detail:o.root+": "+e.file});continue;}
   rows.set(key,e);
  }
 }
 const missing=new Set<string>();
 for(const ref of plan.references){
  const rows=indexed.get(ref.root);
  const hold=(reason:string)=>{result.findings.push({code:"STORAGE_HOLD",detail:ref.root+"/"+ref.file+": "+reason});result.references.push({...ref,storageStatus:"held",reason});};
  const add=(state:ReferenceStorageRow["storageStatus"],reason:string,e?:StorageEntry)=>result.references.push({...ref,file:e?.file??ref.file,size:e?.size??ref.size,storageStatus:state,reason});
  if(!rows){hold("Mapped root has not been observed");continue;}
  if(!documentSafeRelative(ref.file)){hold("Unsafe relative path");continue;}
  const parts=ref.file.split("/");let parentConflict=false;
  for(let i=1;i<parts.length;i++){const p=parts.slice(0,i).join("/"),e=rows.get(norm(p));if(e&&(e.kind!=="directory"||e.file!==p)){parentConflict=true;break;}}
  if(parentConflict){hold("Parent path conflicts with a file or spelling variant");continue;}
  const exact=rows.get(norm(ref.file));
  if(exact){
   if(exact.file!==ref.file||exact.kind!=="file"||exact.sha256!==ref.sha256||(ref.size!==null&&exact.size!==ref.size)){hold("Existing destination differs, is unverified or has a spelling collision");continue;}
   add(ref.disposition==="link-only"?"verified-original":"reuse","Exact path and content verified",exact);continue;
  }
  if(ref.disposition==="link-only"){hold("Controlled original not found at specified path; never substitute");continue;}
  const sameSize=[...rows.values()].filter(e=>e.kind==="file"&&e.size===ref.size);
  if(sameSize.some(e=>!validHash(e.sha256))){hold("Candidate of matching size was not fingerprinted");continue;}
  const matches=sameSize.filter(e=>e.sha256===ref.sha256);
  if(matches.length>1){hold("Multiple matching files; choose canonical location in a new reviewed proposal");continue;}
  if(matches.length===1){const e=matches[0]!;if(extension(e.file)!==extension(ref.file)){hold("Matching bytes have inconsistent file extension");continue;}add("reuse","Identical content at existing relative path",e);continue;}
  add("missing-copy","No matching bytes observed; stage only, recheck before installation");missing.add(ref.sha256);
 }
 result.copies=plan.copies.filter(c=>missing.has(c.sha256));
 return result;
}
interface ReadFile extends Pick<File,"size"|"lastModified"|"slice">{}
interface ReadEntry {kind:"file"|"directory";name:string}
export interface ReadDirectory extends ReadEntry {kind:"directory";entries():AsyncIterable<[string,ReadEntry]>}
interface ReadFileHandle extends ReadEntry {kind:"file";getFile():Promise<ReadFile>}
/** Scan only relevant bytes, but enumerate all paths for collisions. Bounded by
 * file/dir count, depth, observed file size and total relevant bytes. */
export async function observeDocumentRoot(root:string,handle:ReadDirectory,refs:readonly CollectionReference[],progress?:(count:number)=>void):Promise<RootObservation>{
 const selected=refs.filter(r=>r.root===root);
 if(!selected.length)throw Error("Root not used by this batch");
 const sizes=new Set(selected.filter(r=>r.disposition==="stage-copy").map(r=>r.size));
 const exact=new Set(selected.map(r=>norm(r.file)));
 const entries:StorageEntry[]=[],seen=new Set<string>();let hashed=0;
 async function walk(dir:ReadDirectory,prefix:string,depth:number){
  if(depth>32)throw Error("Directory depth exceeds scan limit");
  for await(const [name,h] of dir.entries()){
   const path=prefix+name,key=norm(path);
   if(name!==h.name||!documentSafeRelative(path)||seen.has(key))throw Error("Unsafe or colliding observed path: "+path);
   seen.add(key);
   if(seen.size>10000)throw Error("Root exceeds 10,000 entries; narrow scope with reviewed mapping or use qualified IT tooling");
   if(h.kind==="directory"){entries.push({file:path,kind:"directory"});await walk(h as ReadDirectory,path+"/",depth+1);}
   else if(h.kind==="file"){
    const fileHandle=h as ReadFileHandle,f=await fileHandle.getFile();
    const row:StorageEntry={file:path,kind:"file",size:f.size};
    if(!Number.isSafeInteger(f.size)||f.size<0)throw Error("Invalid observed size: "+path);
    if(exact.has(key)||sizes.has(f.size)){
     hashed+=f.size;if(f.size>128*1024*1024||hashed>1024*1024*1024)throw Error("Relevant byte scan limit exceeded");
     row.sha256=await fileSha256(f);
     const next=await fileHandle.getFile();
     if(next.size!==f.size||next.lastModified!==f.lastModified)throw Error("File changed during observation: "+path);
    }
    entries.push(row);
   }else throw Error("Unknown directory entry");
   progress?.(entries.length);
  }
 }
 await walk(handle,"",0);
 return {root,entries,observedAt:new Date().toISOString()};
}
/** Compatibility entrypoint used by the Importer. */
export function documentLocationMap(input:unknown,vaultUid:string,required:readonly string[]):Map<string,string>{if(required.some(id=>!portableDocumentRootAllowed(id)))throw Error("Requested root is not an engineering document location");return portableLocationMap(input,vaultUid,required);}
