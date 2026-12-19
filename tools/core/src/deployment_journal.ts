/* Local deployment records. No automatic rollback, retry or repair.
 * Browser record creation is guarded/readback only, not exclusive or durable.
 * This module is intentionally host-independent. */
import {txValidate} from "./transaction.ts";
import {Sha256} from "../../importer/src/sha256.ts";
import type {TxMeta,TxWrite,TxReceipt} from "./transaction.ts";
export const DEPLOYMENT_JOURNAL_ROOT=".mdse/deployment-journal";
export const DEPLOYMENT_RECORD_LIMIT=64*1024*1024;
export interface DeploymentJournalReader{
 list():Promise<readonly string[]>;
 read(path:string):Promise<string|null>;
}
export interface DeploymentReleaseWitness{path:string;bundledHash:string;beforeHash:string|null;afterHash:string}
export interface DeploymentReleasePin{schema:1;fingerprint:string;files:DeploymentReleaseWitness[]}
export interface DeploymentIntent{schema:1;kind:"vault-update";meta:TxMeta;operations:readonly TxWrite<string>[];release?:DeploymentReleasePin}
export const deploymentTextHash=(s:string|null):string|null=>s===null?null:new Sha256().update(new TextEncoder().encode(s)).hex();
const deploymentHashOk=(s:unknown)=>typeof s==="string"&&/^[a-f0-9]{64}$/.test(s);
const deploymentActorOk=(s:unknown)=>typeof s==="string"&&/^[A-Za-z0-9_-]{3,80}$/.test(s);
const deploymentReasonOk=(s:unknown)=>typeof s==="string"&&!!s.trim()&&s.length<=1000&&!/[\x00-\x1f\x7f]/.test(s);
const deploymentAlias=(s:string)=>s.normalize("NFKC").toLowerCase();
export function deploymentReleaseFingerprint(files:readonly {path:string;bundledHash:string}[]){
 return deploymentTextHash(JSON.stringify(files.map(f=>({path:f.path,bundledHash:f.bundledHash}))))!;
}
function deploymentValidatePin(p:DeploymentIntent){
 const pin=p.release;
 if(!pin||pin.schema!==1||!Array.isArray(pin.files)||!pin.files.length||pin.files.length>2000||!deploymentHashOk(pin.fingerprint))throw Error("Complete pinned release witness unavailable");
 txValidate(pin.files.map(f=>({path:f.path,before:null,after:null})));
 const seen=new Set<string>(),ops=new Map(p.operations.map(w=>[w.path,w]));
 for(const [i,f] of pin.files.entries()){
  const key=deploymentAlias(f.path);
  if(seen.has(key)||key.startsWith(".mdse/")||key.startsWith(".git/")||(i>0&&pin.files[i-1]!.path>=f.path)||!deploymentHashOk(f.bundledHash)||!deploymentHashOk(f.afterHash)||(f.beforeHash!==null&&!deploymentHashOk(f.beforeHash)))throw Error("Invalid release inventory witness");
  seen.add(key);
  const w=ops.get(f.path);
  if(w?(deploymentTextHash(w.before)!==f.beforeHash||deploymentTextHash(w.after)!==f.afterHash):f.beforeHash!==f.afterHash)throw Error("Release witness differs from retained operations");
 }
 const releasePaths=new Set(pin.files.map(f=>f.path));
 for(const w of p.operations)if(!releasePaths.has(w.path)&&!/^99_System\/11_Import\/(?:Update \d{4}-\d{2}-\d{2} \d{2}\.\d{2}\/Replaced\/.+|Vault Update \d{4}-\d{2}-\d{2} \d{2}\.\d{2}\.md)$/.test(w.path))throw Error("Unexpected deployment target outside release inventory");
 if(deploymentReleaseFingerprint(pin.files)!==pin.fingerprint)throw Error("Release fingerprint differs");
 return pin;
}
function deploymentParseIntent(raw:string,id:string):DeploymentIntent{
 if(new TextEncoder().encode(raw).length>DEPLOYMENT_RECORD_LIMIT)throw Error("Oversized deployment intent");
 const p=JSON.parse(raw) as DeploymentIntent;
 if(p.schema!==1||p.kind!=="vault-update"||p.meta?.id!==id||!p.meta.actor||!Array.isArray(p.operations)||!p.operations.length||p.operations.length>2000)throw Error("Invalid deployment intent");
 txValidate(p.operations);
 const seen=new Set<string>();
 for(const w of p.operations){
  const key=deploymentAlias(w.path);
  if(seen.has(key)||key.startsWith(".mdse/")||key.startsWith(".git/")||!(w.before===null||typeof w.before==="string")||typeof w.after!=="string"||w.before===w.after)throw Error("Invalid deployment target or retained image");
  seen.add(key);
 }
 if(p.release!==undefined)deploymentValidatePin(p);
 return p;
}
export interface DeploymentTerminalPreview{
 schema:1;kind:"deployment-terminal-v1";id:string;intentHash:string;receiptHash:null;
 disposition:"accept-after";releaseFingerprint:string;targets:{path:string;sha256:string}[];authorizesWrite:false;
}
function deploymentExpectedTerminal(id:string,raw:string):DeploymentTerminalPreview{
 const p=deploymentParseIntent(raw,id),pin=deploymentValidatePin(p);
 const targets=p.operations.map(w=>({path:w.path,sha256:deploymentTextHash(w.after)!}));
 return {schema:1,kind:"deployment-terminal-v1",id,intentHash:deploymentTextHash(raw)!,receiptHash:null,disposition:"accept-after",releaseFingerprint:pin.fingerprint,targets,authorizesWrite:false};
}
function deploymentValidateResolution(id:string,raw:string,body:string){
 const r=JSON.parse(body);
 if(!deploymentActorOk(r.actor)||!deploymentReasonOk(r.reason)||!Number.isFinite(Date.parse(r.at))||r.sourceWrites!==false||r.activatesPlugins!==false||r.releasesProduct!==false)throw Error("Invalid deployment recovery metadata");
 const {actor,reason,at,sourceWrites,activatesPlugins,releasesProduct,...preview}=r;
 if(JSON.stringify(preview)!==JSON.stringify(deploymentExpectedTerminal(id,raw)))throw Error("Reviewed deployment evidence changed");
}

const deploymentId=/^TX-\d+-[a-f0-9]{16}$/;
export function deploymentJournalPath(id:string,kind:"intent"|"receipt"|"resolution"){
 if(!deploymentId.test(id))throw Error("Invalid deployment operation ID");
 return DEPLOYMENT_JOURNAL_ROOT+"/"+id+"."+kind+".json";
}
export async function inspectDeploymentJournal(store:DeploymentJournalReader){
 const names=await store.list(),ids=new Set<string>(),holds:{id:string;detail:string}[]=[];
 if(names.length>2000)throw Error("Deployment journal listing limit exceeded");
 for(const name of names){
  const m=/^(TX-\d+-[a-f0-9]{16})\.(intent|receipt|resolution)\.json$/.exec(name);
  if(!m)throw Error("Unexpected deployment journal entry: "+name);
  ids.add(m[1]!);
 }
 for(const id of [...ids].sort()){
  try{
   const raw=await store.read(deploymentJournalPath(id,"intent")),terminal=await store.read(deploymentJournalPath(id,"receipt"));
   if(raw===null)throw Error("Missing deployment intent");
   const p=deploymentParseIntent(raw,id),resolution=await store.read(deploymentJournalPath(id,"resolution"));
   if(resolution!==null){
    if(terminal!==null)throw Error("Contradictory deployment receipt and resolution");
    deploymentValidateResolution(id,raw,resolution);continue;
   }
   if(terminal===null)throw Error("Deployment has no verified completion receipt");
   const r=JSON.parse(terminal) as TxReceipt,targets=p.operations.map(w=>w.path);
   if(r.id!==id||r.state!=="completed"||JSON.stringify(r.attempted)!==JSON.stringify(targets)||JSON.stringify(r.verified)!==JSON.stringify(targets)||!Array.isArray(r.conflicts)||r.conflicts.length)throw Error("Invalid deployment completion receipt");
  }catch(e){holds.push({id,detail:e instanceof Error?e.message:String(e)});}
 }
 return holds;
}


/** New pinned releases only. Legacy intents cannot prove completeness.
 * The host must independently verify the exact pinned bundle and the
 * current complete installed configuration before returning eligible. */
export interface DeploymentRecoveryHost extends DeploymentJournalReader{
 readTarget(path:string):Promise<string|null>;
 verifyPinnedRelease(fingerprint:string):Promise<void>;
 createExclusive(path:string,text:string):Promise<void>;
}
export async function previewDeploymentTerminal(host:DeploymentRecoveryHost,id:string):Promise<DeploymentTerminalPreview>{
 const ip=deploymentJournalPath(id,"intent"),rp=deploymentJournalPath(id,"receipt"),dp=deploymentJournalPath(id,"resolution"),raw=await host.read(ip);
 if(raw===null||await host.read(rp)!==null||await host.read(dp)!==null)throw Error("Missing deployment intent or existing terminal evidence");
 const p=deploymentParseIntent(raw,id),pin=deploymentValidatePin(p),expected=deploymentExpectedTerminal(id,raw);
 const inspect=async()=>{
  const states:string[]=[];
  for(const w of p.operations){const live=await host.readTarget(w.path);states.push(live===w.after?"after":live===w.before?"before":"other");}
  for(const f of pin.files){const live=deploymentTextHash(await host.readTarget(f.path));if(live!==f.afterHash&&live!==f.beforeHash)states.push("other");else if(f.afterHash!==f.beforeHash)states.push(live===f.afterHash?"after":"before");}
  if(states.every(s=>s==="before"))throw Error("Original state matches retained deployment targets; prior release is not independently verified. Cancellation remains held.");
  if(states.some(s=>s!=="after"))throw Error("Mixed or unexpected deployment content; preserve hold");
 };
 await inspect();await host.verifyPinnedRelease(pin.fingerprint);await inspect();
 // Only a single pending deployment is eligible, not a guessed sequence.
 const holds=await inspectDeploymentJournal(host);
 if(holds.length!==1||holds[0]?.id!==id)throw Error("Other deployment evidence remains unresolved");
 if(await host.read(ip)!==raw||await host.read(rp)!==null||await host.read(dp)!==null)throw Error("Deployment evidence changed; inspect again");
 return expected;
}
export async function recordDeploymentTerminal(host:DeploymentRecoveryHost,approved:DeploymentTerminalPreview,actor:string,reason:string,assertRecoveryAuthority:()=>Promise<void>){
 if(!deploymentActorOk(actor)||!deploymentReasonOk(reason)||typeof assertRecoveryAuthority!=="function")throw Error("Explicit recovery authority, actor and reason required");
 await assertRecoveryAuthority();
 const first=await previewDeploymentTerminal(host,approved.id);
 if(JSON.stringify(first)!==JSON.stringify(approved))throw Error("Deployment recovery preview changed");
 await assertRecoveryAuthority();
 const last=await previewDeploymentTerminal(host,approved.id);
 if(JSON.stringify(last)!==JSON.stringify(first))throw Error("Deployment recovery preview changed");
 const r={...last,actor,reason:reason.trim(),at:new Date().toISOString(),sourceWrites:false,activatesPlugins:false,releasesProduct:false};
 const path=deploymentJournalPath(last.id,"resolution"),body=JSON.stringify(r);
 if(await host.read(path)!==null)throw Error("Deployment resolution already exists");
 await host.createExclusive(path,body);
 if(await host.read(path)!==body)throw Error("Deployment resolution readback failed");
 if((await inspectDeploymentJournal(host)).some(h=>h.id===last.id))throw Error("Deployment disposition remains held");
 return r;
}
