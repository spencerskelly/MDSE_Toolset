/* Private, local recoverable DB checkpoints. Not engineering publication
 * or a native durability guarantee. No automatic restore, reset or deletion.
 * Full database images are retained on first save and changed kept state.
 * Host must guard archive creation and read back exact bytes. */
import {Sha256} from "../../importer/src/sha256.ts";
import type {MdseDb} from "./mdse_db.ts";
import {desktopEvidenceWriter} from "./workspace_coordination.ts";
const localDbHash=(bytes:Uint8Array)=>new Sha256().update(bytes).hex();
export interface LocalDbSnapshotHost {
 read(path:string):Promise<Uint8Array|null>;
 retain(path:string,bytes:Uint8Array):Promise<void>;
 /** Original two-argument adapter contract; never pass baseline as a third argument. */
 write?(path:string,bytes:Uint8Array):Promise<void>;
 /** Explicit opt-in for guarded replacement; not inferred from function arity. */
 compareWrite?(path:string,expected:Uint8Array|null,bytes:Uint8Array):Promise<void>;
 verifyCheckpoint?(path:string,bytes:Uint8Array):Promise<void>;
}
const localDbLimit=64*1024*1024;
const localDbSame=(a:Uint8Array|null,b:Uint8Array|null)=>a===null||b===null?a===b:a.length===b.length&&a.every((v,i)=>v===b[i]);
export function localDbRecoveryRoot(path:string):string{
 if(path!==".mdse/workbench.db"&&path!==".mdse/testbench.db")throw Error("Unsupported local database path");
 return ".mdse/local-db-recovery/"+path.slice(6,-3);
}
export function localDbSnapshots(host:LocalDbSnapshotHost,path:string,loaded:Uint8Array|null,keptState:string){
 const root=localDbRecoveryRoot(path);
 if(typeof host.compareWrite!=="function"&&typeof host.write!=="function")throw Error("Local database write capability unavailable");
 let expected=loaded===null?null:new Uint8Array(loaded),kept=keptState,first=true,busy=false;
 async function archive(bytes:Uint8Array){
  if(!bytes.length||bytes.length>localDbLimit)throw Error("Local database checkpoint size outside supported range");
  const sha256=localDbHash(bytes),rel=root+"/"+sha256+".db";
  if(await host.read(rel)===null)await host.retain(rel,new Uint8Array(bytes));
  const retained=await host.read(rel);
  if(retained===null||retained.length!==bytes.length||localDbHash(retained)!==sha256)throw Error("Local database checkpoint missing or corrupt: "+rel);
  await host.verifyCheckpoint?.(rel,bytes);
 }
 async function save(source:Uint8Array,nextKept:string){
  if(busy)throw Error("Local database snapshot busy");
  busy=true;
  try{
   const next=new Uint8Array(source);
   if(!next.length||next.length>localDbLimit)throw Error("Local database exceeds checkpoint size limit");
   if(!localDbSame(await host.read(path),expected))throw Error("Local database changed since load or last verified save; preserve files and review");
   if(first||kept!==nextKept){
    if(expected!==null)await archive(expected);
    await archive(next);
   }
   if(!localDbSame(await host.read(path),expected))throw Error("Local database changed during checkpoint; preserve files and review");
   if(!localDbSame(next,expected)){
    if(host.compareWrite)await host.compareWrite(path,expected===null?null:new Uint8Array(expected),new Uint8Array(next));
    else if(host.write)await host.write(path,new Uint8Array(next));
    else throw Error("Local database write capability unavailable");
   }
   if(!localDbSame(await host.read(path),next))throw Error("Local database readback failed; retained checkpoints preserved");
   expected=next;kept=nextKept;first=false;
  }finally{busy=false;}
 }
 return {save};
}

/** Desktop local-only database host. File flush and verified staging, not
 * shared transaction authority or a Windows directory/power-loss guarantee.
 * Caller owns workspace coordination. Never delete an uncertain staging file. */
export function localDbDesktopHost(fs:typeof import("node:fs"),path:typeof import("node:path"),vaultRoot:string,primary:string):LocalDbSnapshotHost {
 localDbRecoveryRoot(primary);
 const guard=desktopEvidenceWriter(fs,path,vaultRoot),root=guard.root;
 const stat=(p:string)=>{try{return fs.lstatSync(p,{bigint:true});}catch(e){if((e as NodeJS.ErrnoException).code==="ENOENT")return null;throw e;}};
 const checkRoot=()=>{if(fs.realpathSync(vaultRoot)!==root)throw Error("Local DB root changed");guard.checkDir(root);};
 function locate(rel:string,parents=false){
  if(rel!==primary) localDbCheckpointHash(primary,rel);
  checkRoot();let at=root;const parts=rel.split("/");
  for(const [i,name] of parts.entries()){
   guard.checkDir(at);
   if(fs.readdirSync(at).some(n=>n!==name&&n.normalize("NFKC").toLowerCase()===name.normalize("NFKC").toLowerCase()))throw Error("Local DB path alias");
   const next=path.join(at,name),s=stat(next);
   if(i===parts.length-1)return next;
   if(!s){if(!parents)return null;fs.mkdirSync(next,{mode:0o700});}
   guard.checkDir(next);at=next;
  }
  throw Error("Invalid local DB path");
 }
 const safe=(s:import("node:fs").BigIntStats|null):s is import("node:fs").BigIntStats=>!!s&&s.isFile()&&!s.isSymbolicLink()&&s.nlink===1n&&s.ino!==0n&&s.size<=BigInt(localDbLimit);
 const same=(a:import("node:fs").BigIntStats,b:import("node:fs").BigIntStats|null)=>safe(a)&&safe(b)&&a.dev===b.dev&&a.ino===b.ino&&a.size===b.size&&a.mtimeNs===b.mtimeNs&&a.ctimeNs===b.ctimeNs;
 function readAt(file:string,sync=false){
  checkRoot();guard.checkDir(path.dirname(file));
  const before=stat(file);if(!before)return null;
  if(!safe(before))throw Error("Unsafe or oversized local DB file");
  const fd=fs.openSync(file,sync?"r+":"r");
  try{
   if(!same(before,fs.fstatSync(fd,{bigint:true})))throw Error("Local DB identity changed before read");
   const bytes=new Uint8Array(fs.readFileSync(fd));if(sync)fs.fsyncSync(fd);
   const after=fs.fstatSync(fd,{bigint:true});
   guard.checkDir(path.dirname(file));
   if(!same(before,after)||!same(after,stat(file))||BigInt(bytes.length)!==after.size)throw Error("Local DB changed during read");
   return bytes;
  }finally{fs.closeSync(fd);}
 }
 const read=async(rel:string)=>{const file=locate(rel);return file?readAt(file):null;};
 function create(file:string,bytes:Uint8Array){
  if(!bytes.length||bytes.length>localDbLimit)throw Error("Local DB size outside supported range");
  guard.checkDir(path.dirname(file));
  const fd=fs.openSync(file,"wx",0o600);
  try{fs.writeFileSync(fd,bytes);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
  if(!localDbSame(readAt(file),bytes))throw Error("Local DB staged bytes differ");
 }
 return {
  read,
  retain:async(rel,bytes)=>{localDbCheckpointHash(primary,rel);const file=locate(rel,true)!;create(file,bytes);},
  verifyCheckpoint:async(rel,bytes)=>{localDbCheckpointHash(primary,rel);const file=locate(rel);if(!file||!localDbSame(readAt(file,true),bytes))throw Error("Local DB checkpoint file verification failed");},
  compareWrite:async(rel,expected,bytes)=>{
   if(rel!==primary)throw Error("Local DB primary path required");
   const file=locate(rel,true)!;
   if(!localDbSame(readAt(file),expected))throw Error("Local DB changed before staged replacement");
   if(expected===null){create(file,bytes);return;}
   const tmp=file+".mdse-pending-"+crypto.randomUUID()+".tmp";
   try{
    create(tmp,bytes);
    if(locate(rel)!==file||!localDbSame(readAt(file),expected))throw Error("Local DB changed during staging");
    // Same-directory rename on a cooperative filesystem; never unlink the
    // primary to make a failed rename succeed. A failed rename retains staging.
    fs.renameSync(tmp,file);
    if(!localDbSame(readAt(file,true),bytes))throw Error("Local DB replacement readback failed");
   }catch(e){throw Error("Local DB replacement held; preserve checkpoints and any staging file "+path.basename(tmp)+": "+(e instanceof Error?e.message:String(e)));}
  }
 };
}

/** Listing is a candidate inventory, not proof of validity or chronological
 * order. Select one checkpoint and independently verify it before export. */
export interface LocalDbRecoveryHost {
 list(root:string):Promise<{files:string[];folders:string[]}>;
 read(path:string):Promise<Uint8Array|null>;
}
export function localDbCheckpointHash(path:string,rel:string):string{
 const prefix=localDbRecoveryRoot(path)+"/";
 const name=rel.startsWith(prefix)?rel.slice(prefix.length):"";
 if(!/^[a-f0-9]{64}\.db$/.test(name))throw Error("Invalid local database checkpoint path");
 return name.slice(0,-3);
}
export async function listLocalDbCheckpoints(host:LocalDbRecoveryHost,path:string){
 const inventory=await host.list(localDbRecoveryRoot(path));
 if(inventory.files.length+inventory.folders.length>2000)throw Error("Local checkpoint listing exceeds 2000 entries; inspect retained directory manually");
 const candidates:string[]=[],held:string[]=[],seen=new Set<string>();
 for(const rel of inventory.files){
  try{localDbCheckpointHash(path,rel);if(seen.has(rel))throw Error("Duplicate checkpoint");seen.add(rel);candidates.push(rel);}
  catch{held.push(rel);}
 }
 held.push(...inventory.folders);
 return {candidates:candidates.sort(),held:held.sort()};
}
export async function inspectLocalDbCheckpoint(host:LocalDbRecoveryHost,path:string,rel:string,open:(bytes:Uint8Array)=>MdseDb){
 const sha256=localDbCheckpointHash(path,rel),bytes=await host.read(rel);
 if(bytes===null||!bytes.length||bytes.length>localDbLimit||localDbHash(bytes)!==sha256)throw Error("Checkpoint missing, oversized or corrupt");
 const db=open(new Uint8Array(bytes));
 try{
  if(db.opened!=="opened")throw Error("Checkpoint must open without reset or migration");
  const tables=db.schema.tables.filter(t=>t.kept).map(t=>{
   const rows=db.all("SELECT * FROM "+t.name);
   if(rows.some(row=>Object.values(row).some(v=>v!==null&&typeof v!=="string"&&typeof v!=="number")))throw Error("Unsupported retained draft value");
   return {name:t.name,rows:rows.sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)))};
  });
  const result={schema:1,kind:"local-draft-recovery-export",database:path,checkpoint:rel,sha256,bytes:bytes.length,dbSchema:db.schema.name,dbVersion:db.schema.version,tables};
  const json=JSON.stringify(result,null,2);
  if(new TextEncoder().encode(json).length>8*1024*1024)throw Error("Draft export exceeds 8 MiB; retain the original checkpoint for manual inspection");
  const current=await host.read(rel);
  if(current===null||current.length!==bytes.length||localDbHash(current)!==sha256)throw Error("Checkpoint changed during inspection");
  return {result,json,drafts:tables.reduce((n,t)=>n+t.rows.length,0),authorizesWrite:false as const};
 }finally{db.close();}
}
/** Shared lightweight recovery view. Only reads retained files and displays
 * a selectable JSON export. It does not mutate the live database or vault. */
export async function renderLocalDbRecovery(el:HTMLElement,host:LocalDbRecoveryHost,path:string,open:(bytes:Uint8Array)=>MdseDb){
 const doc=el.ownerDocument;
 const add=(tag:string,text:string)=>{const node=doc.createElement(tag);node.textContent=text;el.append(node);return node;};
 add("h2","Local database recovery — read-only");
 add("p","Select a retained checkpoint to verify and inspect its unsaved draft records. Checkpoint names identify content, not time. No automatic restoration, deletion or engineering publication.");
 add("p","Retained files: "+localDbRecoveryRoot(path));
 const status=add("p","Reading checkpoint inventory…");
 try{
  const rows=await listLocalDbCheckpoints(host,path);
  status.textContent=rows.candidates.length+" candidate checkpoints; "+rows.held.length+" unexpected entries held.";
  if(rows.held.length)add("pre",rows.held.slice(0,50).join("\n"));
  if(!rows.candidates.length)return;
  const select=doc.createElement("select");select.setAttribute("aria-label","Retained database checkpoint");
  for(const p of rows.candidates){const option=doc.createElement("option");option.value=p;option.textContent=p.slice(p.lastIndexOf("/")+1);select.append(option);}
  el.append(select);
  const button=doc.createElement("button");button.textContent="Inspect selected checkpoint";el.append(button);
  const detail=add("p","No checkpoint inspected.");
  const output=doc.createElement("textarea");output.setAttribute("aria-label","Verified draft recovery JSON");output.readOnly=true;output.rows=12;output.style.width="100%";output.hidden=true;el.append(output);
  select.onchange=()=>{output.value="";output.hidden=true;detail.textContent="Selection changed; inspect again.";};
  button.onclick=async()=>{
   const selected=select.value;button.disabled=true;select.disabled=true;output.value="";output.hidden=true;
   detail.textContent="Verifying selected checkpoint…";
   try{const report=await inspectLocalDbCheckpoint(host,path,selected,open);
    detail.textContent="Verified "+report.drafts+" retained rows. Copy the JSON below for review; the original database and checkpoint remain unchanged.";
    output.value=report.json;output.hidden=false;
   }catch(e){detail.textContent="Held: "+(e instanceof Error?e.message:String(e));}
   finally{button.disabled=false;select.disabled=false;}
  };
 }catch(e){status.textContent="Held: "+(e instanceof Error?e.message:String(e));}
}
