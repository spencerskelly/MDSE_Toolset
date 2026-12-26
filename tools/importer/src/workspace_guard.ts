/* File System Access API cannot guarantee exclusive creation across Node writers.
 * Managed vaults are preview/export only in the browser. Never create a lock
 * using getFileHandle({create:true}) — it is not create-exclusive. */
export async function browserWorkspaceWritable(root:Pick<FileSystemDirectoryHandle,"getDirectoryHandle"|"getFileHandle">):Promise<void>{
 try{await root.getFileHandle(".mdse-workspace.json");throw Error("Shared workspace enrollment present: direct browser writes disabled.");}
 catch(e){if((e as DOMException).name!=="NotFoundError")throw e;}
 try{await root.getDirectoryHandle(".git");throw Error("Git-backed workspace requires desktop enrollment: direct browser writes disabled.");}
 catch(e){if((e as DOMException).name==="TypeMismatchError")throw Error("Cannot establish browser journal safety for linked Git workspace; direct browser writes disabled.");if((e as DOMException).name!=="NotFoundError")throw e;}
 let dir:FileSystemDirectoryHandle;
 try{dir=await root.getDirectoryHandle(".mdse");}catch(e){if((e as DOMException).name==="NotFoundError")return;throw Error("Cannot inspect workspace coordination directory");}
 for(const name of ["workspace-coordination.json","workspace-lease.json"]){
  try{await dir.getFileHandle(name);}
  catch(e){if((e as DOMException).name==="NotFoundError")continue;throw Error("Cannot establish browser workspace write safety");}
  throw Error("Managed or occupied workspace: direct browser writes disabled. Preview or export a ZIP; use a coordinated desktop import workflow.");
 }
}

/** Separate outer preflight; never run inside a deployment's own writes. */
import {inspectDeploymentJournal,DEPLOYMENT_RECORD_LIMIT} from "../../core/src/deployment_journal.ts";
export async function browserDeploymentReady(root:Pick<FileSystemDirectoryHandle,"getDirectoryHandle">):Promise<void>{
 let dir:FileSystemDirectoryHandle;
 try{dir=await (await root.getDirectoryHandle(".mdse")).getDirectoryHandle("deployment-journal");}
 catch(e){if((e as DOMException).name==="NotFoundError")return;throw Error("Cannot inspect deployment journal");}
 const list=async()=>{
  const names:string[]=[];
  for await(const [name,h] of (dir as unknown as {entries():AsyncIterable<[string,FileSystemHandle]>}).entries()){
   if(h.kind!=="file")throw Error("Unexpected deployment journal folder");
   names.push(name);if(names.length>2000)throw Error("Deployment journal listing limit exceeded");
  }
  return names;
 };
 const read=async(path:string)=>{
  try{const f=await (await dir.getFileHandle(path.split("/").at(-1)!)).getFile();
   if(f.size>DEPLOYMENT_RECORD_LIMIT)throw Error("Deployment journal record oversized");
   return new TextDecoder("utf-8",{fatal:true,ignoreBOM:true}).decode(await f.arrayBuffer());
  }catch(e){if((e as DOMException).name==="NotFoundError")return null;throw e;}
 };
 const holds=await inspectDeploymentJournal({list,read});
 if(holds.length)throw Error("Unresolved deployment evidence: "+holds.slice(0,5).map(h=>h.id+" "+h.detail).join("; "));
}


import {LEGACY_BROWSER_RECORD_LIMIT} from "../../core/src/legacy_import_journal.ts";
type BrowserGuardDirectory=Pick<FileSystemDirectoryHandle,"getDirectoryHandle"|"getFileHandle">;
async function browserGuardFolder(root:BrowserGuardDirectory,parts:string[]):Promise<FileSystemDirectoryHandle|null>{
 let dir=root;
 try{for(const part of parts)dir=await dir.getDirectoryHandle(part);return dir as FileSystemDirectoryHandle;}
 catch(e){if((e as DOMException).name==="NotFoundError")return null;throw Error("Cannot establish browser journal safety: "+parts.join("/"));}
}
/** Native journal presence is an explicit desktop handoff even if a managed
 * marker is missing. Browser cannot validate native binary/Git evidence.
 * Empty native directories are permitted; a linked Git marker is held. */
export async function browserNativeJournalReady(root:BrowserGuardDirectory):Promise<void>{
 for(const parts of [[".mdse","enrollment-journal"],[".mdse","document-operations"],[".mdse","sync-journal"],[".git","mdse-private-stage"]]){
  const dir=await browserGuardFolder(root,parts);
  if(!dir)continue;
  for await(const _entry of (dir as unknown as {entries():AsyncIterable<[string,FileSystemHandle]>}).entries())throw Error("Desktop journal evidence present: "+parts.join("/")+". Direct browser writes disabled; preview/export and use desktop review.");
 }
}
/** Outer boundary only, before a new browser journal is created. Operation logs,
 * import receipts and earlier browser import records no longer stop a run here:
 * browserImportHolds turns them into note-level holds (IMP-143, D-0201). */
export async function browserAllJournalsReady(root:BrowserGuardDirectory):Promise<void>{
 await browserWorkspaceWritable(root);
 await browserNativeJournalReady(root);
 await browserDeploymentReady(root);
}
import {browserNoteHolds} from "../../core/src/browser_journal_holds.ts";
import type {BrowserJournalStore,BrowserJournalEntry,NoteHold} from "../../core/src/browser_journal_holds.ts";
export function browserJournalStore(root:BrowserGuardDirectory):BrowserJournalStore{
 const folder=async(rel:string)=>browserGuardFolder(root,rel.split("/"));
 return {
  list:async(rel:string)=>{
   const dir=await folder(rel);if(!dir)return [];
   const out:BrowserJournalEntry[]=[];
   for await(const [name,h] of (dir as unknown as {entries():AsyncIterable<[string,FileSystemHandle]>}).entries()){out.push({name,kind:h.kind});if(out.length>10000)throw Error("Journal inventory exceeds inspection limit: "+rel);}
   return out;
  },
  read:async(rel:string)=>{
   const parts=rel.split("/"),dir=await folder(parts.slice(0,-1).join("/"));if(!dir)return null;
   try{
    const file=await (await dir.getFileHandle(parts.at(-1)!)).getFile();
    if(file.size>LEGACY_BROWSER_RECORD_LIMIT)throw Error("Journal record oversized: "+rel);
    return new TextDecoder("utf-8",{fatal:true}).decode(await file.arrayBuffer());
   }catch(e){if((e as DOMException).name==="NotFoundError"||(e as DOMException).name==="TypeMismatchError")return null;throw e;}
  }
 };
}
/** Note-level holds from unfinished operations; finished logs and receipts give none. */
export async function browserImportHolds(root:BrowserGuardDirectory):Promise<NoteHold[]>{
 return browserNoteHolds(browserJournalStore(root));
}

/** D-0200: transient sync/antivirus locks are retried for about 30 s in all (60 ms doubling, 9 retries). */
export const BROWSER_IO_RETRIES=9;
export const browserIoBackoff=(attempt:number):number=>60*2**attempt;

/** A filesystem-state error is not permission to overwrite a different file.
 * Retry only after fresh readback; never retry an unexpected content state.
 * Browser read/write is not atomic compare-and-swap. */
export function browserTransientIo(e:unknown):boolean {
 const name=(e as {name?:string}|null)?.name;
 return name==="InvalidStateError"||name==="NoModificationAllowedError"||name==="NotReadableError";
}
export async function browserReadWithRetry<T>(read:()=>Promise<T>,pause:(ms:number)=>Promise<void>,refresh:()=>void,maxRetries=BROWSER_IO_RETRIES,backoff=browserIoBackoff):Promise<T>{
 for(let i=0;;i++){
  try{return await read();}
  catch(e){if(!browserTransientIo(e)||i>=maxRetries)throw e;refresh();await pause(backoff(i));}
 }
}
export async function browserGuardedCompareWrite<T>(o:{
 path:string;expected:T|null;next:T|null;read:()=>Promise<T|null>;equal:(a:T,b:T)=>boolean;
 mutate:()=>Promise<void>;pause:(ms:number)=>Promise<void>;refresh:()=>void;onRetry?:(attempt:number)=>void;
 maxRetries?:number;backoff?:(attempt:number)=>number;
}):Promise<void>{
 const same=(a:T|null,b:T|null)=>a===null||b===null?a===b:o.equal(a,b);
 const limit=o.maxRetries??BROWSER_IO_RETRIES,backoff=o.backoff??browserIoBackoff;
 for(let i=0;;i++){
  const current=await o.read();
  if(!same(current,o.expected))throw Error("Target changed before write; preserved: "+o.path);
  try{await o.mutate();return;}
  catch(e){
   if(!browserTransientIo(e))throw e;
   // Failed close may have committed; re-open after invalidating cached handles.
   o.refresh();await o.pause(backoff(i));
   const observed=await o.read();
   if(same(observed,o.next))return; // transaction still performs independent readback
   if(!same(observed,o.expected))throw Error("Unexpected content after transient write failure; preserved: "+o.path+" ("+String((e as Error).message||e)+")");
   if(i>=limit)throw Error("Transient write failure after "+(i+1)+" attempt(s); original content still matches: "+o.path+" ("+String((e as Error).message||e)+")");
   o.onRetry?.(i+1);
   // Loop performs another fresh comparison immediately before the next mutation.
  }
 }
}

/** New-file creation has a distinct intermediate state: create:true may
 * leave an empty file before createWritable/close succeeds. Retry only a
 * placeholder whose handle this invocation acquired from an absent path,
 * whose identity still matches, and whose content is still zero bytes.
 * The browser cannot prove exclusive creation; use only in an isolated
 * single-writer folder. No automatic deletion of an ambiguous placeholder. */
export async function browserCreateWithRetry<H,T>(o:{
 path:string;next:T;lookup:()=>Promise<H|null>;create:()=>Promise<H>;
 sameEntry:(a:H,b:H)=>Promise<boolean>;read:(h:H)=>Promise<T>;empty:(v:T)=>boolean;
 equal:(a:T,b:T)=>boolean;write:(h:H)=>Promise<void>;pause:(ms:number)=>Promise<void>;
 refresh:()=>void;onRetry?:(attempt:number)=>void;maxRetries?:number;backoff?:(attempt:number)=>number;
}):Promise<void>{
 let owned:H|null=null;
 const limit=o.maxRetries??BROWSER_IO_RETRIES,backoff=o.backoff??browserIoBackoff;
 for(let i=0;;i++){
  try{
   const found=await o.lookup();
   if(owned===null){
    if(found!==null)throw Error("New target appeared; preserved: "+o.path);
    owned=await o.create();
   }else if(found===null||!await o.sameEntry(owned,found))throw Error("New target identity changed; preserved: "+o.path);
   const fresh=await o.lookup();
   if(fresh===null||!await o.sameEntry(owned,fresh))throw Error("New target identity changed; preserved: "+o.path);
   const current=await o.read(fresh);
   if(o.equal(current,o.next))return;
   if(!o.empty(current))throw Error("New target is no longer empty; preserved: "+o.path);
   await o.write(fresh);
   return;
  }catch(e){
   if(!browserTransientIo(e)||i>=limit)throw e;
   o.refresh();await o.pause(backoff(i));o.onRetry?.(i+1);
   // No handle returned means creation could have failed after creating a
   // file. A later lookup finding one must hold, not adopt it.
  }
 }
}

/** Decode a vault Markdown snapshot without silently substituting malformed bytes.
 * Like File.text(), a valid leading UTF-8 BOM is removed for parsing. Guarded
 * mutations still compare actual target bytes against the planned baseline. */
export function browserDecodeVaultMarkdown(bytes: ArrayBuffer, path: string): string {
 try { return new TextDecoder("utf-8", {fatal:true}).decode(bytes); }
 catch (_) { throw Error("Invalid UTF-8 in vault note: "+path+". Preserve the original and review its encoding before importing."); }
}

/** Verify every generated file, including non-text plugin payloads, before setup is reported complete. */
export async function verifyNewVaultReadback(files: readonly {path:string; content?:string; bytes?:Uint8Array}[], read:(path:string)=>Promise<Uint8Array|null>):Promise<void>{
 const enc=new TextEncoder();
 for(const f of files){
  if(f.bytes===undefined&&f.content===undefined)throw Error("Setup file has no payload: "+f.path);
  const expected=f.bytes??enc.encode(f.content),actual=await read(f.path);
  if(actual===null||actual.length!==expected.length||!actual.every((v,i)=>v===expected[i]))throw Error("Setup readback differs: "+f.path);
 }
}
