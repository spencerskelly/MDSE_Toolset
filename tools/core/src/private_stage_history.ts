/* Read-only private Git staging journal. Native Git is injected and invoked
 * only for a workspace with a private-stage journal (or linked Git metadata).
 * No lease, index installation, repair, replay or source mutation. */
import {Sha256} from "../../importer/src/sha256.ts";
import {documentSafeRelative} from "./document_identity.ts";
import {gitScopeFingerprint} from "./git_operation_journal.ts";
import {sameGitDirectory} from "./git_read_adapter.ts";
import {parseStageEntries,verifyPreparedIndex} from "./private_stage_index.ts";
type PrivateStageFs=typeof import("node:fs");
type PrivateStagePath=typeof import("node:path");
export type PrivateStageNative=()=>Pick<typeof import("node:child_process"),"execFileSync">;
const psId=(v:unknown):v is string=>typeof v==="string"&&/^[A-Za-z0-9_-]{12,100}$/.test(v);
const psActor=(v:unknown)=>typeof v==="string"&&/^[A-Za-z0-9_-]{3,80}$/.test(v);
const psDigest=(v:unknown)=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const psOid=(v:unknown)=>typeof v==="string"&&/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(v);
const psDate=(v:unknown)=>typeof v==="string"&&Number.isFinite(Date.parse(v));
const psReason=(v:unknown)=>typeof v==="string"&&!!v.trim()&&v.length<=1000&&!/[\x00-\x1f\x7f]/.test(v);
const psHash=(v:Uint8Array)=>new Sha256().update(v).hex();
const psEqual=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
function psStat(fs:PrivateStageFs,p:string){try{return fs.lstatSync(p);}catch(e){if((e as NodeJS.ErrnoException).code==="ENOENT")return null;throw e;}}
function psRead(fs:PrivateStageFs,p:string){
 const st=psStat(fs,p);if(!st)return null;
 if(!st.isFile()||st.isSymbolicLink()||st.nlink!==1||st.size>32*1024*1024)throw Error("Unsafe or oversized private stage record");
 const bytes=fs.readFileSync(p),end=fs.lstatSync(p);
 if(st.dev!==end.dev||st.ino!==end.ino||st.size!==end.size||st.mtimeMs!==end.mtimeMs||st.ctimeMs!==end.ctimeMs||end.nlink!==1||bytes.length!==st.size)throw Error("Private stage record changed during read");
 return bytes;
}
function psRecord(fs:PrivateStageFs,p:string):{value:any;hash:string|null}{
 const b=psRead(fs,p);if(b===null)return {value:null,hash:null};
 const value=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(b));
 if(!value||typeof value!=="object"||Array.isArray(value))throw Error("Invalid private stage record");
 return {value,hash:psHash(b)};
}
function psFolder(fs:PrivateStageFs,p:string){
 const st=psStat(fs,p);
 if(st&&(!st.isDirectory()||st.isSymbolicLink()))throw Error("Unsafe private staging directory");
 return st!==null;
}
export async function inspectPrivateStageHistory(fs:PrivateStageFs,path:PrivateStagePath,root:string,native?:PrivateStageNative):Promise<{id:string;detail:string}[]>{
 const dot=path.join(root,".git"),marker=psStat(fs,dot);
 if(!marker)return [];
 if(marker.isSymbolicLink()||(!marker.isDirectory()&&!marker.isFile()))throw Error("Unsafe Git metadata marker");
 if(marker.isDirectory()&&!psFolder(fs,path.join(dot,"mdse-private-stage")))return [];
 if(!native)throw Error("Private staging inspection requires native Git access");
 const cp=native(),env={...process.env,GIT_TERMINAL_PROMPT:"0",GCM_INTERACTIVE:"Never"};
 for(const k of Object.keys(env))if(k.startsWith("GIT_")&&k!=="GIT_TERMINAL_PROMPT")delete (env as Record<string,unknown>)[k];
 const run=(args:string[],index?:string,input?:string)=>cp.execFileSync("git",["--no-optional-locks","--literal-pathspecs","-c","core.fsmonitor=false","-c","core.splitIndex=false","-c","core.sparseCheckout=false","-c","protocol.ext.allow=never","-c","protocol.file.allow=never","-C",root,...args],{encoding:"utf8",env:index?{...env,GIT_INDEX_FILE:index}:env,input,timeout:15000,maxBuffer:32*1024*1024,windowsHide:true,stdio:[input===undefined?"ignore":"pipe","pipe","pipe"]});
 if(!sameGitDirectory(fs,run(["rev-parse","--show-toplevel"]).trim(),root))throw Error("Vault must be Git working-tree root");
 const gitDir=fs.realpathSync(run(["rev-parse","--absolute-git-dir"]).trim()),base=path.join(gitDir,"mdse-private-stage");
 if(marker.isDirectory()&&!sameGitDirectory(fs,gitDir,dot))throw Error("Git metadata location changed");
 if(!psFolder(fs,base))return [];
 const inventory=fs.readdirSync(base).sort();
 if(inventory.length>2000||inventory.some(n=>!psId(n)))throw Error("Unexpected private staging inventory or legacy lease");
 const keys=new Set<string>(),holds:{id:string;detail:string}[]=[];
 for(const id of inventory){
  const key=id.normalize("NFKC").toLowerCase();
  if(keys.has(key))throw Error("Private staging operation alias");
  keys.add(key);
  try{
   const dir=path.join(base,id);
   if(!psFolder(fs,dir))throw Error("Private staging operation missing");
   const names=fs.readdirSync(dir).sort();
   if(names.some(n=>!["intent.json","outcome.json","resolution.json","index"].includes(n)))throw Error("Unexpected private staging record or index lock");
   const get=(name:string)=>psRecord(fs,path.join(dir,name+".json"));
   const ir=get("intent"),or=get("outcome"),rr=get("resolution"),i=ir.value,o=or.value,r=rr.value;
   if(!i||![1,2].includes(i.schema)||i.id!==id||!psActor(i.actor)||!psDate(i.at)||typeof i.path!=="string"||!documentSafeRelative(i.path)||!i.path.toLowerCase().endsWith(".md")||!psDigest(i.planFingerprint)||!psOid(i.candidateOid)||!i.before||!psOid(i.before.head)||typeof i.before.branch!=="string"||!i.before.branch||/^(main|master|trunk|release|production)(\/|$)/i.test(i.before.branch)||!Array.isArray(i.before.mergeHeads)||i.before.mergeHeads.length!==1||!i.before.mergeHeads.every(psOid)||typeof i.before.index!=="string"||typeof i.before.worktreeText!=="string"||!psDigest(i.before.workspaceFingerprint))throw Error("Invalid retained private staging intent");
   if(o!==null&&(o.schema!==1||o.id!==id||!["prepared-index","uncertain"].includes(o.state)||typeof o.detail!=="string"||!o.detail.trim()||(o.state==="prepared-index"?!psDigest(o.indexFingerprint):o.indexFingerprint!==null)))throw Error("Invalid retained private staging outcome");
   if(r===null&&o?.state!=="prepared-index")throw Error("Missing terminal evidence");
   if(i.schema===2){
    if(typeof i.candidateText!=="string"||new TextEncoder().encode(i.candidateText).length>1024*1024||run(["hash-object","--no-filters","--stdin"],undefined,i.candidateText).trim()!==i.candidateOid||run(["cat-file","blob",i.candidateOid])!==i.candidateText)throw Error("Retained candidate source or Git object differs");
   }else if(Object.hasOwn(i,"candidateText"))throw Error("Unexpected legacy candidate source");
   const stages=parseStageEntries(i.before.index).filter(e=>e.path===i.path).sort((a,b)=>a.stage-b.stage);
   const index=path.join(dir,"index"),bytes=psRead(fs,index);
   if(bytes===null)throw Error("Private index missing");
   const entries=run(["ls-files","--stage","-z"],index);
   verifyPreparedIndex(i.before.index,entries,i.path,stages.map(e=>e.oid),i.candidateOid);
   const indexFingerprint=await gitScopeFingerprint(entries),indexHash=psHash(bytes);
   if(o?.state==="prepared-index"&&o.indexFingerprint!==indexFingerprint)throw Error("Prepared index fingerprint mismatch");
   if(r!==null){
    if(o?.state==="prepared-index"||!psActor(r.actor)||!psReason(r.reason)||!psDate(r.at)||!psDigest(r.liveIndexHash))throw Error("Invalid or contradictory private staging resolution");
    const {actor,reason,at,liveIndexHash,...evidence}=r;
    const expected={schema:1,kind:"reviewed-private-stage-v1",id,intentHash:ir.hash,outcomeHash:or.hash,planFingerprint:i.planFingerprint,indexFingerprint,indexHash,authorizesInstall:false,sourceWrites:false};
    if(!psEqual(evidence,expected))throw Error("Reviewed private staging evidence changed");
   }
   const after=psRead(fs,index);
   if(after===null||psHash(after)!==indexHash||!psEqual(names,fs.readdirSync(dir).sort())||get("intent").hash!==ir.hash||get("outcome").hash!==or.hash||get("resolution").hash!==rr.hash)throw Error("Private staging evidence changed during inspection");
  }catch(e){holds.push({id,detail:"Unresolved private staging operation: "+(e instanceof Error?e.message:String(e))});}
 }
 if(!psEqual(inventory,fs.readdirSync(base).sort()))throw Error("Private staging inventory changed during inspection");
 return holds;
}
