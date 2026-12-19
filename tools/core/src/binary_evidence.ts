/* Retained binary creation. Never overwrite, delete, or auto-repair a target.
 * Host owns coordination, evidence persistence, and publication capability. */
import {txExecute} from "./transaction.ts";
import type {TxMeta,TxReceipt} from "./transaction.ts";
import {documentSafeRelative,documentContentHash,verifyDocumentBytes} from "./document_identity.ts";
export const BINARY_EVIDENCE_LIMIT=25*1024*1024;
export interface BinaryCreateHost {
 read(path:string):Promise<Uint8Array|null>;
 create(path:string,bytes:Uint8Array):Promise<void>;
 /** Managed hosts provide independent on-disk absence/persistence checks.
  * Legacy readback-only hosts remain explicitly weaker. */
 verifyTarget?(path:string,expected:Uint8Array|null):void|Promise<void>;
 retain(path:string,bytes:Uint8Array):Promise<void>;
 record(path:string,value:unknown):Promise<void>;
}
export async function retainedBinaryCreate(host:BinaryCreateHost,meta:TxMeta,path:string,source:Uint8Array):Promise<TxReceipt>{
 if(!/^TX-\d+-[a-f0-9]{16}(?:[a-f0-9]{16})?$/.test(meta.id)||!meta.actor||!documentSafeRelative(path)||path.normalize("NFKC").toLowerCase().startsWith("_ops/transactions/")||!(source instanceof Uint8Array)||!source.length||source.length>BINARY_EVIDENCE_LIMIT)throw Error("Unsafe or oversized binary evidence");
 const bytes=new Uint8Array(source),afterHash=await documentContentHash(bytes),journal="_ops/Transactions/"+meta.id,afterArchive=journal+"/after.bin";
 const same=(a:Uint8Array,b:Uint8Array)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
 return txExecute<Uint8Array>({
  read:p=>host.read(p),equal:same,
  compareWrite:async(p,before,after)=>{
   if(before!==null||after===null||await host.read(p)!==null)throw Error("Evidence destination appeared; preserve existing file");
   await host.verifyTarget?.(p,null);
   await host.create(p,new Uint8Array(after));
   await host.verifyTarget?.(p,after);
  },
  prepare:async()=>{
   await host.retain(afterArchive,new Uint8Array(bytes));
   if(!await verifyDocumentBytes(await host.read(afterArchive),{sha256:afterHash,size:bytes.length}))throw Error("Retained binary image readback failed");
   await host.record(journal+"/prepared.json",{meta,kind:"binary-create-v1",path,beforeHash:null,afterHash,afterSize:bytes.length,afterArchive});
  },
  finish:async r=>{if(r.state==="completed")await host.verifyTarget?.(path,bytes);await host.record(journal+"/receipt.json",r);}
 },meta,[{path,before:null,after:bytes}],"hold");
}
