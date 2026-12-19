/* Historical browser import records. These were readback-only, hash-only
 * journals, not durable desktop transactions. Never recover or replay them. */
import {txValidate} from "./transaction.ts";
export const LEGACY_BROWSER_IMPORT_ROOT="99_System/11_Import";
export const LEGACY_BROWSER_RECORD_LIMIT=64*1024*1024;
export interface LegacyBrowserImportStore {
 list():Promise<readonly {name:string;kind:"file"|"directory"}[]>;
 read(folder:string,name:"prepared.json"|"receipt.json"):Promise<string|null>;
}
const lbiHash=(v:unknown)=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const lbiId=/^TX-\d+-[a-f0-9]{16}$/;
const lbiFolder=/^Import .+ (TX-\d+-[a-f0-9]{16})$/;
export async function inspectLegacyBrowserImports(store:LegacyBrowserImportStore){
 const entries=await store.list(),holds:{id:string;detail:string}[]=[],historical:string[]=[];
 if(entries.length>10000)throw Error("Legacy import inventory exceeds inspection limit");
 const ids=new Set<string>(),names=new Set<string>();
 for(const e of entries){
  // Older, undifferentiated archives and reports are not transaction evidence.
  if(!/^Import .+ TX-/i.test(e.name))continue;
  const match=lbiFolder.exec(e.name),id=match?.[1]??"inventory";
  try{
   const key=e.name.normalize("NFKC").toLowerCase();
   if(!match||e.kind!=="directory"||names.has(key)||ids.has(id)||/[\\/\x00-\x1f\x7f]/.test(e.name))throw Error("Invalid or aliased browser import folder");
   names.add(key);ids.add(id);
   const prepared=await store.read(e.name,"prepared.json"),receipt=await store.read(e.name,"receipt.json");
   if(prepared===null||receipt===null)throw Error("Browser import lacks complete terminal evidence");
   const p=JSON.parse(prepared),r=JSON.parse(receipt);
   if(!p||p.meta?.id!==id||!lbiId.test(id)||typeof p.meta.actor!=="string"||!p.meta.actor.trim()||p.meta.context!=="Importer guarded write"||typeof p.meta.at!=="string"||!Number.isFinite(Date.parse(p.meta.at))||!Array.isArray(p.operations)||!p.operations.length||p.operations.length>100000)throw Error("Invalid browser import intent");
   const paths:string[]=[],keys=new Set<string>();
   for(const w of p.operations){
    if(!w||typeof w.path!=="string"||!(w.beforeHash===null||lbiHash(w.beforeHash))||!lbiHash(w.afterHash)||w.beforeHash===w.afterHash||w.beforeArchive!==(w.beforeHash===null?null:LEGACY_BROWSER_IMPORT_ROOT+"/"+e.name+"/Replaced/"+w.path))throw Error("Invalid browser import target witness");
    const k=w.path.normalize("NFKC").toLowerCase();if(keys.has(k))throw Error("Browser import target alias");keys.add(k);paths.push(w.path);
   }
   txValidate(paths.map(path=>({path,before:null,after:null})));
   if(!r||r.id!==id||!["completed","recovered"].includes(r.state)||!Array.isArray(r.attempted)||!Array.isArray(r.verified)||!Array.isArray(r.conflicts)||r.conflicts.length)throw Error("Browser import outcome unresolved or malformed");
   const equal=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
   if(!equal(r.attempted,paths.slice(0,r.attempted.length))||!equal(r.verified,r.attempted.slice(0,r.verified.length))||(r.state==="completed"&&(!equal(r.attempted,paths)||!equal(r.verified,paths))))throw Error("Browser import receipt does not match retained targets");
   if(await store.read(e.name,"prepared.json")!==prepared||await store.read(e.name,"receipt.json")!==receipt)throw Error("Browser import evidence changed during inspection");
   historical.push(id);
  }catch(e){holds.push({id,detail:e instanceof Error?e.message:String(e)});}
 }
 return {holds,historical,authorizesWrite:false as const};
}
