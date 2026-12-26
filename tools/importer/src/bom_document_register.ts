import { sha256Text } from "./sha256.ts";
import { documentSafeRelative } from "../../core/src/document_identity.ts";
import type { StorageReview } from "./bom_document_storage.ts";
type Draft=Omit<StorageReview,"copies">&{copies:{path:string;sha256:string;size:number}[];bomSha256:string;vaultUid:string;locationMapSha256:string;reviewer:string;observedOnly:true};
const hash=(v:string)=>/^[a-f0-9]{64}$/.test(v);
const date=(v:string)=>typeof v==="string"&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
/** Existing register's inventory assertions, not observations or receipts.
 * Deterministic event IDs permit idempotent append of the exact same draft.
 * No schema expansion, no claims of installation/release/model approval. */
export function registerInventoryDraft(draft:Draft){
 if(draft.schema!=="mdse-document-storage-review/1"||draft.authorizesWrite!==false||draft.observedOnly!==true||draft.findings.length||!hash(draft.bomSha256)||!hash(draft.locationMapSha256)||!/^\d{17}[a-z-]{13}$/.test(draft.vaultUid)||!/^[A-Za-z0-9_-]{1,100}$/.test(draft.reviewer)||!draft.references.length||draft.references.length>5000)throw Error("Unresolved or invalid storage draft");
 const serialized=JSON.stringify(draft,null,2),reportSha256=sha256Text(serialized);
 const atByRoot=new Map(draft.observations.map(o=>[o.root,o.observedAt]));
 if(atByRoot.size!==draft.observations.length)throw Error("Ambiguous root timestamps");
 const sourceId="BOM-"+draft.vaultUid+"-"+draft.bomSha256;
 return draft.references.map((r,i)=>{
  const at=atByRoot.get(r.root);
  if(!at||!date(at)||!/^[A-Za-z0-9_-]{1,100}$/.test(r.root)||!documentSafeRelative(r.file)||!hash(r.sha256)||!Number.isSafeInteger(r.size)||r.size===null||r.size<0||!["reuse","verified-original","missing-copy"].includes(r.storageStatus)||r.reviewer!==draft.reviewer)throw Error("Invalid document inventory proposal");
  // Inventory is a reported external assertion. Missing-copy means expected
  // package bytes, not a located file; do not supply a reported destination hash.
  const missing=r.storageStatus==="missing-copy";
  const sourceIdentity=JSON.stringify({documentKey:r.documentKey,documentRevision:r.documentRevision,companyNamespace:r.companyNamespace,internalPN:r.internalPN,internalCL1:r.internalCL1,manufacturerKey:r.manufacturerKey,manufacturerPN:r.manufacturerPN,storageStatus:r.storageStatus,expectedSha256:r.sha256,locationMapSha256:draft.locationMapSha256});
  if(sourceIdentity.length>2000)throw Error("Document identity too long for existing register schema");
  return {id:"BOMDOC-"+sha256Text(JSON.stringify([reportSha256,i])),type:"inventory",actor:draft.reviewer,at,data:{root:r.root,relativePath:r.file,reportSha256,sourceId,sheetRow:i+2,reportedAccess:missing?"unknown":"full",reportedSha256:missing?null:r.sha256,reportedSize:missing?null:r.size,family:null,sourceIdentity}};
 });
}
