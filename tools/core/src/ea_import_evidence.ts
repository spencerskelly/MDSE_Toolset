/* EA ledger evidence: target-note existence, exact content and own source GUID.
 * Connector target matches are NOT verification of SysML relationship semantics. */
import MDSE from "./mdse_core.js";
import {importPackageHash,importSnapshotPath} from "./import_package.ts";
export interface EaImportWitness {table:"t_object"|"t_connector"|"t_package";pk:string;guid:string;disposition:string;target:string;reason:string;ownGuid:string|null;expectedHash:string|null}
export interface ImportAttachmentWitness {path:string;size:number;sha256:string;data?:string}
export interface EaImportEvidence {records:EaImportWitness[];attachments:ImportAttachmentWitness[]}
export interface EaImportResult {table:string;pk:string;target:string;status:"present"|"missing"|"differs"|"held"|"by-rule";reason:string}
export function eaSourceGuid(text:string):string|null{
 try{const n=MDSE.parse(text);const headings=n.h2 as [number,string][];const i=headings.findIndex(h=>h[1]==="## Source: EA");if(i<0||headings.filter(h=>h[1]==="## Source: EA").length!==1)return null;const source=n.text.slice(headings[i]![0],headings[i+1]?.[0]??n.text.length).split("\n") as string[];const matches=source.map(l=>/^- EA GUID: (.+)$/.exec(l)?.[1]?.trim()).filter(Boolean);return matches.length===1?matches[0]!:null;}catch{return null;}
}
export function validateEaEvidence(e:EaImportEvidence){
 if(!e||!Array.isArray(e.records)||e.records.length>500000||!Array.isArray(e.attachments)||e.attachments.length>10000)throw Error("Invalid EA import evidence");
 const keys=new Set<string>(),paths=new Set<string>();
 const safe=(p:string)=>!!p&&!p.startsWith("/")&&!p.includes("\\")&&!/[\x00-\x1f\x7f<>:"|?*]/.test(p)&&p.split("/").every(s=>!!s&&!s.startsWith(".")&&!s.endsWith(" ")&&!s.endsWith("."));
 for(const r of e.records){
  if(!r||!["t_object","t_connector","t_package"].includes(r.table)||typeof r.pk!=="string"||!r.pk||typeof r.guid!=="string"||typeof r.disposition!=="string"||typeof r.reason!=="string"||typeof r.target!=="string"||(r.target&&!safe(r.target))||(r.ownGuid!==null&&typeof r.ownGuid!=="string")||(r.expectedHash!==null&&(typeof r.expectedHash!=="string"||!/^[a-f0-9]{64}$/.test(r.expectedHash)))||keys.has(r.table+":"+r.pk))throw Error("Invalid EA ledger record");
  keys.add(r.table+":"+r.pk);
 }
 for(const f of e.attachments){if(!f||typeof f.path!=="string"||!safe(f.path)||!Number.isSafeInteger(f.size)||f.size<0||f.size>25*1024*1024||(f.data!==undefined&&typeof f.data!=="string")||typeof f.sha256!=="string"||!/^[a-f0-9]{64}$/.test(f.sha256)||paths.has(f.path.normalize("NFKC").toLowerCase()))throw Error("Invalid attachment witness");paths.add(f.path.normalize("NFKC").toLowerCase());}
}
export async function reconcileEaEvidence(e:EaImportEvidence,files:ReadonlyMap<string,string>):Promise<EaImportResult[]>{
 validateEaEvidence(e);
 const hashes=new Map<string,string>(),result:EaImportResult[]=[];
 for(const r of e.records){
  const row=(status:EaImportResult["status"],reason:string)=>({table:r.table,pk:r.pk,target:r.target,status,reason});
  if(r.disposition==="error"){result.push(row("held","Translation error: "+r.reason));continue;}
  if(!r.target){result.push(row("by-rule","No target: "+r.reason));continue;}
  if(r.table==="t_package"){result.push(row("held","Package folder coverage not certified: "+r.reason));continue;}
  if(!importSnapshotPath(r.target)||r.expectedHash===null){result.push(row("held","No complete target-note witness: "+r.reason));continue;}
  const text=files.get(r.target);if(text===undefined){result.push(row("missing","Target note absent"));continue;}
  if(!hashes.has(r.target))hashes.set(r.target,await importPackageHash(text));
  if(hashes.get(r.target)!==r.expectedHash||(r.ownGuid!==null&&eaSourceGuid(text)!==r.ownGuid)){result.push(row("differs","Target content or source GUID differs"));continue;}
  if(r.table==="t_connector"||/defer|flag|review|unmapped|unsupported/i.test(r.disposition)){result.push(row("held","Target matches; connector or deferred semantic mapping requires review: "+r.reason));continue;}
  result.push(row("present","Target note content and own GUID (when applicable) match; semantic completeness not certified"));
 }
 return result;
}
