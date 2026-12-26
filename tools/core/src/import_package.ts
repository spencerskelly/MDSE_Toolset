/* Versioned BOM import handoff. Hashes identify content, not authorization.
 * Approved BOM planner output is one dependency-closed group; never split it
 * into arbitrary file selections after planning. No executable or binary payload. */
import MDSE from "./mdse_core.js";
import {decodeAttachmentPayload} from "./document_identity.ts";
import {eaSourceGuid,validateEaEvidence} from "./ea_import_evidence.ts";
import type {EaImportEvidence} from "./ea_import_evidence.ts";
import {bomOwnedHash} from "./bom_own.ts";
import {validateImportRowEvidence} from "./import_reconciliation.ts";
import type {ImportRowEvidence} from "./import_reconciliation.ts";
export const IMPORT_PACKAGE_LIMIT=64*1024*1024;
export interface ImportSource {kind:"BOM"|"sales"|"EA";name:string;sha256:string}
export interface ImportWrite {path:string;before:string|null;after:string}
export interface BomIntakeDecision {pn:string;abstractUid:string|null;objectType:"Part"|"Assembly"|"Product";controlMethod?:"revision";reason:string}
/** DEC-043: a person's statement that one source file is the complete, latest BOM for one existing revision.
 * It permits changed and removed structure lines on that note only. It is not proof of completeness or an approval. */
export interface BomScopeConfirmation {path:string;uid:string;pn:string;revision:string;statement:string;actor:string;at:string;sourceSha256:string;gridSha256:string;baselineNoteSha256:string;changed:number;removed:number}
export const BOM_SCOPE_STATEMENT="This file is the complete, latest BOM for this revision. Update changed lines and remove lines it does not list.";
export interface BomIntakeWitness {sheet:string|null;gridSha256:string;scopes?:BomScopeConfirmation[];review?:{originalFingerprint:string;actor:string;decisions:BomIntakeDecision[]};requestRef?:{path:string;hash:string};reason?:string}
export interface ImportPackage {schema:1;kind:"bom-update"|"ea-model";actor:string;createdAt:string;sources:ImportSource[];vaultFingerprint:string;snapshotFingerprint:string;writes:ImportWrite[];proposalReport:string;rowEvidence?:ImportRowEvidence;eaEvidence?:EaImportEvidence;bomIntake?:BomIntakeWitness;fingerprint:string}
const importHashPattern=/^[0-9a-f]{64}$/;
const importIsHash=(v:unknown):v is string=>typeof v==="string"&&importHashPattern.test(v);
export async function importPackageHash(text:string):Promise<string>{
 return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text))),b=>b.toString(16).padStart(2,"0")).join("");
}
export function importSnapshotPath(p:string):boolean{
 return /\.md$/i.test(p)&&!p.split("/").some(s=>s.startsWith("."))&&!/^(99_System|_ops)\//i.test(p);
}
function importPath(p:string){
 if(!importSnapshotPath(p)||p.includes("\\")||/[\x00-\x1f\x7f<>:"|?*]/.test(p)||p.split("/").some(s=>!s||s==="."||s===".."||s.endsWith(".")||s.endsWith(" ")||/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(s)))throw Error("Unsafe import path: "+p);
}
export async function importSnapshotFingerprint(files:ReadonlyMap<string,string>):Promise<string>{
 const rows:string[][]=[];
 const sorted=[...files].filter(([p])=>importSnapshotPath(p)).sort(([a],[b])=>a<b?-1:a>b?1:0);
 // Bound outstanding digest jobs; preserve exact original ordering and digest format.
 for(let i=0;i<sorted.length;i+=64)rows.push(...await Promise.all(sorted.slice(i,i+64).map(async([p,t])=>[p,await importPackageHash(t)])));
 return importPackageHash(JSON.stringify(rows));
}
function importMeta(text:string,kind:ImportPackage["kind"]){
 const n=MDSE.parse(text),m=n.meta;
 if(new Set(n.keys).size!==n.keys.length||!/^\d{17}[a-z-]{13}$/.test(m.uid??"")||!m.id||!m.type||(kind==="bom-update"&&(!["Object","Document"].includes(m.type)||!m.partNumber)))throw Error("Governed part identity required");
 return m;
}
export function importValidateWrites(writes:ImportWrite[],kind:ImportPackage["kind"]="bom-update"){
 if(!Array.isArray(writes)||!writes.length||writes.length>25000)throw Error("Expected 1–25000 note writes");
 const seen=new Set<string>();
 for(const w of writes){
  if(!w||typeof w.path!=="string"||typeof w.after!=="string"||(w.before!==null&&typeof w.before!=="string")||w.before===w.after||w.after.includes("\0"))throw Error("Invalid import write");
  importPath(w.path);const key=w.path.normalize("NFKC").toLowerCase();if(seen.has(key))throw Error("Duplicate or case-colliding import path");seen.add(key);
  const after=importMeta(w.after,kind);
  if(kind==="ea-model"&&!eaSourceGuid(w.after))throw Error("EA note must retain a source GUID: "+w.path);
  if(w.before!==null){const before=importMeta(w.before,kind);
   if(kind==="ea-model"&&(eaSourceGuid(w.before)!==eaSourceGuid(w.after)||(before.partNumber&&bomOwnedHash(w.before)!==bomOwnedHash(w.after))))throw Error("EA replacement would change source identity or BOM-owned data: "+w.path);for(const k of [...new Set(["uid","id","type","subtype","partNumber","revision","status","controlMethod","numberingStatus","partLifecycle","primarySymbol","sourceRole","ecoNumber","jiraKey","jiraUrl","branch","issuedDate","openedOn",...Object.keys(before).filter(k=>/approver|approvedOn/i.test(k)),...Object.keys(after).filter(k=>/approver|approvedOn/i.test(k))])])if(before[k]!==after[k])throw Error("Protected identity or lifecycle change: "+w.path+" / "+k);}
 }
}
export async function createImportPackage(input:Omit<ImportPackage,"schema"|"kind"|"fingerprint">&{kind?:ImportPackage["kind"]}):Promise<ImportPackage>{
 const data={schema:1 as const,kind:"bom-update" as const,...input};
 const pack={...data,fingerprint:await importPackageHash(JSON.stringify(data))};
 return parseImportPackage(JSON.stringify(pack));
}
export async function parseImportPackage(raw:string):Promise<ImportPackage>{
 if(new TextEncoder().encode(raw).length>IMPORT_PACKAGE_LIMIT)throw Error("Import package exceeds 64 MiB");
 const p=JSON.parse(raw) as ImportPackage;
 if(!p||p.schema!==1||!["bom-update","ea-model"].includes(p.kind)||typeof p.actor!=="string"||!/^[A-Za-z0-9_-]{3,80}$/.test(p.actor)||typeof p.createdAt!=="string"||!Number.isFinite(Date.parse(p.createdAt))||!importIsHash(p.vaultFingerprint)||!importIsHash(p.snapshotFingerprint)||!importIsHash(p.fingerprint)||typeof p.proposalReport!=="string"||!Array.isArray(p.sources)||p.sources.length<1||p.sources.length>2||p.sources[0]?.kind!==(p.kind==="ea-model"?"EA":"BOM")||p.sources.some(s=>!s||!["BOM","sales","EA"].includes(s.kind)||typeof s.name!=="string"||!s.name||s.name.length>512||!importIsHash(s.sha256)))throw Error("Invalid BOM change package");
 if((p.kind==="ea-model"&&(p.sources.length!==1||!p.eaEvidence||p.rowEvidence!==undefined))||(p.kind==="bom-update"&&(p.eaEvidence!==undefined||(p.sources.length===2&&p.sources[1]?.kind!=="sales"))))throw Error("Invalid source sequence");
 if(p.bomIntake!==undefined){
  const b=p.bomIntake;
  if(p.kind!=="bom-update"||!b||!(b.sheet===null||typeof b.sheet==="string"&&b.sheet.length<=512)||!importIsHash(b.gridSha256))throw Error("Invalid BOM worksheet witness");
  if(b.scopes!==undefined){
   if(!Array.isArray(b.scopes)||!b.scopes.length||b.scopes.length>25000)throw Error("Invalid BOM completeness confirmation");
   const seen=new Set<string>(),byPath=new Map(Array.isArray(p.writes)?p.writes.map(w=>[w?.path,w] as const):[]);
   for(const c of b.scopes){
    const w=c?byPath.get(c.path):undefined;
    if(!c||seen.has(c.path)||typeof w?.before!=="string"||c.statement!==BOM_SCOPE_STATEMENT||typeof c.actor!=="string"||!/^[A-Za-z0-9_-]{3,80}$/.test(c.actor)||typeof c.at!=="string"||!Number.isFinite(Date.parse(c.at))||c.sourceSha256!==p.sources[0]!.sha256||c.gridSha256!==b.gridSha256||![c.changed,c.removed].every(n=>Number.isSafeInteger(n)&&n>=0)||c.changed+c.removed<1)throw Error("Invalid BOM completeness confirmation");
    const m=MDSE.parse(w.before).meta;
    if(m.uid!==c.uid||m.partNumber!==c.pn||m.revision!==c.revision||!c.revision||await importPackageHash(w.before)!==c.baselineNoteSha256)throw Error("BOM completeness confirmation does not match the note: "+c.path);
    seen.add(c.path);
   }
  }
  if(b.reason!==undefined&&(typeof b.reason!=="string"||!b.reason.trim()||b.reason.length>20000))throw Error("Invalid BOM work reason");
  if(b.requestRef&&(!/^_ops\/Requests\/\d{17}[a-z-]{13}\.md$/.test(b.requestRef.path)||!importIsHash(b.requestRef.hash)))throw Error("Invalid BOM request reference");
  if(b.review!==undefined){
   const r=b.review;
   if(!r||!importIsHash(r.originalFingerprint)||typeof r.actor!=="string"||!/^[A-Za-z0-9_-]{3,80}$/.test(r.actor)||!Array.isArray(r.decisions)||r.decisions.length>25000)throw Error("Invalid BOM classification review");
   const seen=new Set<string>();for(const d of r.decisions){if(!d||typeof d.pn!=="string"||!d.pn||seen.has(d.pn)||!(d.abstractUid===null||typeof d.abstractUid==="string"&&/^\d{17}[a-z-]{13}$/.test(d.abstractUid))||!["Part","Assembly","Product"].includes(d.objectType)||d.controlMethod!==undefined&&d.controlMethod!=="revision"||typeof d.reason!=="string"||!d.reason.trim()||d.reason.length>2000)throw Error("Invalid classification decision");seen.add(d.pn);}
  }
 }
 const {fingerprint,...data}=p;
 if(await importPackageHash(JSON.stringify(data))!==fingerprint)throw Error("Import package fingerprint mismatch");
 importValidateWrites(p.writes,p.kind);if(p.rowEvidence!==undefined)validateImportRowEvidence(p.rowEvidence);if(p.eaEvidence!==undefined){validateEaEvidence(p.eaEvidence);for(const f of p.eaEvidence.attachments)if(f.data!==undefined)await decodeAttachmentPayload(f);}return p;
}
export async function verifyImportTarget(pack:ImportPackage,vaultMarker:string,files:ReadonlyMap<string,string>):Promise<void>{
 if(await importPackageHash(vaultMarker)!==pack.vaultFingerprint)throw Error("Target vault marker differs from package");
 if(await importSnapshotFingerprint(files)!==pack.snapshotFingerprint)throw Error("Target note snapshot changed; rescan and export again");
 const paths=new Map([...files.keys()].map(p=>[p.normalize("NFKC").toLowerCase(),p]));
 for(const w of pack.writes){
  const collision=paths.get(w.path.normalize("NFKC").toLowerCase());
  if(collision&&collision!==w.path)throw Error("Case/Unicode collision: "+w.path);
  if((files.get(w.path)??null)!==w.before)throw Error("Target baseline changed: "+w.path);
 }
}
