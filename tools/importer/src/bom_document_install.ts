/* NOT wired to browser or Workbench. A qualified native host must bind the
 * exact approval, author, vault and physical roots, retain coordination for the
 * full callback, reject unresolved intents, and provide durable exclusive
 * creation/recording and independent persistence verification. No fallback. */
import { txExecute, type TxMeta } from "../../core/src/transaction.ts";
import { documentSafeRelative,verifyDocumentBytes,documentContentHash } from "../../core/src/document_identity.ts";
import { sha256Text } from "./sha256.ts";
import type { StorageReview } from "./bom_document_storage.ts";
type InstallDraft=Omit<StorageReview,"copies">&{copies:{path:string;sha256:string;size:number}[];bomSha256:string;vaultUid:string;locationMapSha256:string;reviewer:string;observedOnly:true};
const digest=(v:unknown):v is string=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
interface Binding {draftSha256:string;vaultUid:string;locationMapSha256:string;bomSha256:string;actor:string;txId:string}
export interface DocumentInstallHost {
 // Scope includes independent reviewer approval, current root mapping, native
 // durability capability, root/path confinement, lease and fresh duplicate scan.
 withApprovedScope<T>(binding:Binding,run:()=>Promise<T>):Promise<T>;
 read(path:string):Promise<Uint8Array|null>;
 createExclusive(path:string,bytes:Uint8Array):Promise<void>;
 verifyTarget(path:string,expected:Uint8Array|null):Promise<void>;
 retain(path:string,bytes:Uint8Array):Promise<void>;
 readRetained(path:string):Promise<Uint8Array|null>;
 record(path:string,value:unknown):Promise<void>;
}
export async function installApprovedReferenceCopies(host:DocumentInstallHost,draft:InstallDraft,payloads:ReadonlyMap<string,Uint8Array>,meta:TxMeta){
 if(draft.schema!=="mdse-document-storage-review/1"||draft.authorizesWrite!==false||draft.observedOnly!==true||draft.findings.length||!digest(draft.locationMapSha256)||!digest(draft.bomSha256)||!/^\d{17}[a-z-]{13}$/.test(draft.vaultUid)||draft.reviewer!==meta.actor||!/^TX-\d+-[a-f0-9]{16}(?:[a-f0-9]{16})?$/.test(meta.id)||draft.references.length>5000||draft.copies.length>200)throw Error("Invalid reviewed storage draft or actor");
 const binding:Binding={draftSha256:sha256Text(JSON.stringify(draft,null,2)),vaultUid:draft.vaultUid,locationMapSha256:draft.locationMapSha256,bomSha256:draft.bomSha256,actor:meta.actor,txId:meta.id};
 const expected=new Map<string,{sha256:string;size:number;missing:boolean;payload:string|null}>(),rootKinds=new Set(["datasheets","documents","drawings","design-files","validation","regulations"]);
 const aliases:Record<string,string>={datasheets:"Datasheets",documents:"Documents"};
 const seen=new Map<string,string>();
 for(const r of draft.references){
  if(!rootKinds.has(r.root)||!documentSafeRelative(r.file)||!digest(r.sha256)||r.size===null||!Number.isSafeInteger(r.size)||r.size<0||r.reviewer!==meta.actor||!["reuse","verified-original","missing-copy"].includes(r.storageStatus))throw Error("Invalid reference witness");
  const path=r.root+"/"+r.file,key=path.normalize("NFKC").toLowerCase(),prior=seen.get(key);if(prior&&prior!==path)throw Error("Colliding relative path");seen.set(key,path);
  const missing=r.storageStatus==="missing-copy";
  if(missing&&(r.disposition!=="stage-copy"||!Object.hasOwn(aliases,r.root)||!new RegExp("^Collected/"+r.sha256+"\\.(pdf|png|jpg|txt)$").test(r.file)||r.size<=0||r.size>25*1024*1024))throw Error("Missing path is not an eligible public reference copy");
  const e={sha256:r.sha256,size:r.size,missing,payload:missing?aliases[r.root]+"/"+r.file:null};
  const before=expected.get(path);if(before&&JSON.stringify(before)!==JSON.stringify(e))throw Error("Conflicting file expectations");expected.set(path,e);
 }
 const want=[...expected.entries()].filter(([,e])=>e.missing);
 if(!want.length)throw Error("No missing files; do not run an installation transaction");
 if(want.length!==draft.copies.length||want.length!==payloads.size)throw Error("Missing, duplicate or unassigned copy payload");
 const copyRows=new Map(draft.copies.map(c=>[c.path,c]));
 if(copyRows.size!==draft.copies.length)throw Error("Duplicate copy path");
 const writes:{path:string;before:null;after:Uint8Array}[]=[];let total=0;
 for(const [path,e] of want){
  const c=copyRows.get(e.payload!),raw=payloads.get(e.payload!),b=raw instanceof Uint8Array?new Uint8Array(raw):null;
  if(!c||c.sha256!==e.sha256||c.size!==e.size||!b||!await verifyDocumentBytes(b,e))throw Error("Copy fingerprint or path mismatch");
  total+=b.length;if(total>200*1024*1024)throw Error("Batch exceeds supported copy size");
  writes.push({path,before:null,after:b});
 }
 const journal="_ops/Transactions/"+meta.id;
 const verifyReferences=async(after:boolean)=>{
  for(const [path,e] of expected){
   const bytes=await host.read(path);
   if(e.missing&&!after){if(bytes!==null)throw Error("Destination appeared; fresh review required: "+path);await host.verifyTarget(path,null);}
   else{if(!await verifyDocumentBytes(bytes,e))throw Error("Reference differs or unavailable: "+path);await host.verifyTarget(path,bytes);}
  }
 };
 return host.withApprovedScope(binding,async()=>{
  await verifyReferences(false);
  return txExecute<Uint8Array>({
   read:p=>host.read(p),equal:(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]),
   prepare:async()=>{
    const targets=[];
    for(const [i,w] of writes.entries()){
     const archive=journal+"/reference-"+i+".bin",sha256=await documentContentHash(w.after);
     await host.retain(archive,new Uint8Array(w.after));
     if(!await verifyDocumentBytes(await host.readRetained(archive),{sha256,size:w.after.length}))throw Error("Retained image readback failed");
     targets.push({path:w.path,beforeHash:null,afterHash:sha256,size:w.after.length,archive});
    }
    await host.record(journal+"/prepared.json",{kind:"bom-reference-install-v1",binding,meta,targets,references:[...expected].map(([path,e])=>({path,sha256:e.sha256,size:e.size,missing:e.missing}))});
   },
   compareWrite:async(path,before,after)=>{
    if(before!==null||after===null||await host.read(path)!==null)throw Error("Existing target preserved");
    await host.verifyTarget(path,null);await host.createExclusive(path,new Uint8Array(after));await host.verifyTarget(path,after);
   },
   finish:async receipt=>{await verifyReferences(true);await host.record(journal+"/receipt.json",receipt);}
  },meta,writes,"hold");
 });
}
