/* Import write guard, read-only (IMP-143, D-0201). Classifies the operation logs and
 * import receipts a browser can see in the vault. A finished log or a receipt never
 * holds a write. An unfinished one holds only the notes it names; a log whose targets
 * cannot be read holds the whole run. No recovery, replay or authorization. */
import {Sha256} from "../../importer/src/sha256.ts";
import {inspectLegacyBrowserImports,LEGACY_BROWSER_IMPORT_ROOT} from "./legacy_import_journal.ts";
import {noteReferences} from "./note_refs.ts";
export interface BrowserJournalEntry {name:string;kind:"file"|"directory"}
export interface BrowserJournalStore {
 /** Entries of a vault folder; [] when the folder does not exist. */
 list(dir:string):Promise<BrowserJournalEntry[]>;
 /** Text of a vault file; null when it does not exist. */
 read(path:string):Promise<string|null>;
}
export interface NoteHold {kind:"transaction"|"import"|"browser-import";id:string;detail:string;paths:string[]|null}
export const BROWSER_TX_ROOT="_ops/Transactions";
export const BROWSER_RECEIPT_ROOT="_ops/ImportReceipts";
const bjhTxId=/^TX-\d+-[a-f0-9]{16}$/;
const bjhKey=/^([a-f0-9]{64})(?:\.(intent|reconciliation|resolution))?\.json$/;
const bjhLegacyFolder=/^Import .+ (TX-\d+-[a-f0-9]{16})$/;
const bjhHash=(s:string):string=>new Sha256().update(new TextEncoder().encode(s)).hex();
const bjhParse=(s:string|null):any=>{if(s===null)return null;try{return JSON.parse(s);}catch{return null;}};
function bjhTargets(p:any):string[]|null{
 if(Array.isArray(p?.operations)){
  const out=p.operations.map((w:any)=>w?.path);
  return out.length&&out.every((x:unknown)=>typeof x==="string"&&x.length>0)?out as string[]:null;
 }
 return typeof p?.path==="string"&&p.path?[p.path]:null;
}
/** One operation log folder (prepared.json, receipt.json, resolution.json). */
export async function classifyOperationLog(store:BrowserJournalStore,dir:string,id:string):Promise<{finished:boolean;detail:string;paths:string[]|null}>{
 const prepared=await store.read(dir+"/prepared.json"),receipt=await store.read(dir+"/receipt.json"),resolution=await store.read(dir+"/resolution.json");
 const p=bjhParse(prepared),paths=bjhTargets(p);
 if(!p||p.meta?.id!==id)return {finished:false,detail:"Prepared intent missing or invalid",paths};
 if(resolution!==null){
  const r=bjhParse(resolution);
  if(receipt===null&&r?.schema===1&&r.kind==="reviewed-terminal-v1"&&r.id===id&&r.preparedHash===bjhHash(prepared!)&&["accept-before","accept-after"].includes(r.disposition))return {finished:true,detail:"Reviewed terminal disposition",paths};
  return {finished:false,detail:"Reviewed resolution invalid or contradicts a receipt",paths};
 }
 const r=bjhParse(receipt);
 if(!r)return {finished:false,detail:"No terminal receipt",paths};
 if(r.id!==id||!["completed","recovered"].includes(r.state)||!Array.isArray(r.attempted)||!Array.isArray(r.verified)||!Array.isArray(r.conflicts)||r.conflicts.length)return {finished:false,detail:"Receipt unresolved or malformed",paths};
 if(r.state==="completed"&&(paths===null||JSON.stringify(r.verified)!==JSON.stringify(paths)))return {finished:false,detail:"Incomplete completion evidence",paths};
 return {finished:true,detail:"Terminal evidence present",paths};
}
/** Every hold visible in the vault. Receipts never hold; their unfinished linked transaction does. */
export async function browserNoteHolds(store:BrowserJournalStore):Promise<NoteHold[]>{
 const holds:NoteHold[]=[];
 const tx=await store.list(BROWSER_TX_ROOT);
 if(tx.length>5000)holds.push({kind:"transaction",id:"inventory",detail:"Transaction log inspection limit exceeded",paths:null});
 else for(const e of tx){
  if(e.kind!=="directory"||!bjhTxId.test(e.name)){holds.push({kind:"transaction",id:e.name,detail:"Unrecognized transaction log entry",paths:null});continue;}
  const c=await classifyOperationLog(store,BROWSER_TX_ROOT+"/"+e.name,e.name);
  if(!c.finished)holds.push({kind:"transaction",id:e.name,detail:c.detail,paths:c.paths});
 }
 const files=await store.list(BROWSER_RECEIPT_ROOT),keys=new Map<string,Set<string>>();
 for(const e of files){
  const m=bjhKey.exec(e.name);
  if(!m||e.kind!=="file")continue;   // other receipt names (schema 3) are records: written last, never a hold
  if(!keys.has(m[1]!))keys.set(m[1]!,new Set());
  keys.get(m[1]!)!.add(m[2]??"decision");
 }
 for(const [key,parts] of keys){
  if(parts.has("resolution")||!parts.has("intent"))continue;   // reviewed, or a decision-only legacy record
  // The decision record is written inside the import transaction and the reconciliation after it completes,
  // so together they show a finished import even when its log is on another PC (SharePoint vault, D-0201).
  if(parts.has("decision")&&parts.has("reconciliation"))continue;
  const i=bjhParse(await store.read(BROWSER_RECEIPT_ROOT+"/"+key+".intent.json"));
  const paths=Array.isArray(i?.targets)&&i.targets.every((t:any)=>typeof t?.path==="string"&&t.path)?i.targets.map((t:any)=>t.path as string):null;
  if(!i||!bjhTxId.test(i.txId??"")){holds.push({kind:"import",id:key,detail:"Import intent unreadable",paths});continue;}
  const c=await classifyOperationLog(store,BROWSER_TX_ROOT+"/"+i.txId,i.txId);
  if(!c.finished)holds.push({kind:"import",id:key,detail:"Linked transaction: "+c.detail,paths});
 }
 const legacy=await store.list(LEGACY_BROWSER_IMPORT_ROOT);
 const folderOf=new Map<string,string>();
 for(const e of legacy){const m=bjhLegacyFolder.exec(e.name);if(m&&e.kind==="directory")folderOf.set(m[1]!,e.name);}
 const result=await inspectLegacyBrowserImports({list:async()=>legacy,read:(folder,name)=>store.read(LEGACY_BROWSER_IMPORT_ROOT+"/"+folder+"/"+name)});
 for(const h of result.holds){
  const folder=folderOf.get(h.id);
  const paths=folder?bjhTargets(bjhParse(await store.read(LEGACY_BROWSER_IMPORT_ROOT+"/"+folder+"/prepared.json"))):null;
  holds.push({kind:"browser-import",id:h.id,detail:h.detail,paths});
 }
 return holds;
}
/** The writes to make and the writes held: held notes, and every note that refers to a held note (by id or wiki-link), transitively. */
export function splitHeldWrites<T extends {path:string;content?:string}>(writes:readonly T[],holds:readonly NoteHold[]):{write:T[];held:T[];blocked:NoteHold[]}{
 const blocked=holds.filter(h=>h.paths===null);
 if(blocked.length)return {write:[],held:[...writes],blocked};
 const key=(p:string)=>p.normalize("NFKC").toLowerCase(),heldPaths=new Set(holds.flatMap(h=>h.paths!).map(key));
 if(!heldPaths.size)return {write:[...writes],held:[],blocked:[]};
 // held notes not in this run are known by file name only
 const notes=writes.map(w=>({path:w.path,text:typeof w.content==="string"?w.content:null}));
 for(const p of heldPaths)if(!writes.some(w=>key(w.path)===p))notes.push({path:p,text:null});
 const refs=noteReferences(notes),referrers=new Map<string,string[]>();
 for(const [from,tos] of refs)for(const to of tos)(referrers.get(key(to))??referrers.set(key(to),[]).get(key(to))!).push(from);
 const held=new Set<string>(),queue=[...heldPaths];
 while(queue.length){const p=queue.pop()!;if(held.has(p))continue;held.add(p);for(const r of referrers.get(p)??[])queue.push(key(r));}
 return {write:writes.filter(w=>!held.has(key(w.path))),held:writes.filter(w=>held.has(key(w.path))),blocked:[]};
}
