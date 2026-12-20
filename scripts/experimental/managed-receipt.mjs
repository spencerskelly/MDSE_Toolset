// Read-only adapter to Core managed-import history. A link is package evidence,
// not a new receipt, proof of complete source coverage, or permission to write.
import fs from "node:fs";
import path from "node:path";
import {createHash} from "node:crypto";
import {inspectImportHistory,reviewImportHistory,IMPORT_HISTORY_ROOT} from "../../tools/core/src/import_history.ts";
import {importPackageHash} from "../../tools/core/src/import_package.ts";
import MDSE from "../../tools/core/src/mdse_core.js";
import {readLocalVault} from "./import-preview.mjs";
import {inspectRegister,appendEvents} from "./document-register.mjs";
const json=x=>JSON.stringify(x,null,2)+"\n";
const hash=x=>createHash("sha256").update(x).digest("hex");
const digest=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const check=(ok,msg)=>{if(!ok)throw Error(msg);};
const validTime=x=>typeof x==="string"&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
const token=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(x);
const uid=x=>typeof x==="string"&&/^\d{17}[a-z-]{13}$/.test(x);
function readEvidence(root,fingerprint){
 const names=[".intent.json",".json",".reconciliation.json",".resolution.json"].map(s=>fingerprint+s);
 const cache=new Map(),hashes=new Map();
 let total=0;
 const read=async rel=>{
  check(names.some(n=>rel===IMPORT_HISTORY_ROOT+"/"+n)||/^_ops\/Transactions\/TX-\d+-[a-f0-9]{16}\/receipt\.json$/.test(rel),"Unexpected evidence path");
  if(cache.has(rel))return cache.get(rel);
  const abs=path.join(root,...rel.split("/"));
  // Check every existing ancestor, including a missing file under a symlink.
  let parent=root;
  for(const seg of rel.split("/").slice(0,-1)){
   parent=path.join(parent,seg);
   if(!fs.existsSync(parent)){cache.set(rel,null);return null;}
   check(fs.lstatSync(parent).isDirectory()&&fs.realpathSync.native(parent)===parent,"Unsafe receipt directory");
  }
  let st;try{st=fs.lstatSync(abs);}catch(e){if(e.code==="ENOENT"){cache.set(rel,null);return null;}throw e;}
  check(st.isFile()&&!st.isSymbolicLink()&&fs.realpathSync.native(abs)===abs&&st.size<=64*1024*1024,"Unsafe or oversized receipt");
  const bytes=fs.readFileSync(abs),after=fs.lstatSync(abs);
  check(after.isFile()&&after.ino===st.ino&&after.dev===st.dev&&after.size===st.size&&bytes.length===st.size&&after.mtimeMs===st.mtimeMs&&after.ctimeMs===st.ctimeMs&&fs.realpathSync.native(abs)===abs,"Receipt changed during read");
  total+=bytes.length;check(total<=160*1024*1024,"Receipt read limit");
  const text=new TextDecoder("utf-8",{fatal:true}).decode(bytes);cache.set(rel,text);hashes.set(rel,hash(bytes));return text;
 };
 return {list:async()=>{const found=[];for(const n of names)if(await read(IMPORT_HISTORY_ROOT+"/"+n)!==null)found.push(n);return found;},read,hashes};
}
function outside(a,b){const r=path.relative(a,b);return path.isAbsolute(r)||r===".."||r.startsWith(".."+path.sep);}
export async function previewManagedReceipt(register,vaultRoot,fingerprint,at){
 check(digest(fingerprint)&&validTime(at),"Structured package fingerprint and UTC date required");
 const vault=readLocalVault(vaultRoot),registerRoot=fs.realpathSync.native(register);
 check(outside(vault.root,registerRoot)&&outside(registerRoot,vault.root),"Use a separate private register outside the vault");
 const reg=inspectRegister(registerRoot),store=readEvidence(vault.root,fingerprint);
 const entry=(await inspectImportHistory(store)).find(e=>e.fingerprint===fingerprint);
 check(entry,"Managed package receipt not found");
 const result={schema:"mdse-register-receipt-preview/0.1",at,registerHead:reg.head,fingerprint,history:entry,receiptEvidence:[],sourceMatches:[],targets:[],coverage:"unverified",holds:[],authorizesVaultWrite:false,authorizesFileAction:false,authorizesRelease:false,marksImported:false};
 if(entry.state!=="applied")result.holds.push("managed-transaction-not-applied");
 else {
  const {intent,current,historical}=await reviewImportHistory(store,fingerprint,vault.files,at);
  if(!historical)result.holds.push("original-reconciliation-unavailable");
  if(await importPackageHash(vault.files.get(".vault.yaml"))!==intent.vaultFingerprint)result.holds.push("vault-marker-differs-from-intent");
  // Core history validation does not fully validate the source list.
  if(!Array.isArray(intent.sources)||!intent.sources.length||intent.sources.length>2||intent.sources.some(s=>!s||!["BOM","sales","EA"].includes(s.kind)||typeof s.name!=="string"||!s.name||s.name.length>512||!digest(s.sha256)))result.holds.push("invalid-source-identities");
  if(!result.holds.length){
   const currentIds=new Set(reg.locations.map(o=>o.id));
   for(const [i,s] of intent.sources.entries()){
    const ambiguous=intent.sources.filter(x=>x.sha256===s.sha256).length!==1;
    const matches=reg.historicalObservations.filter(o=>o.data.access==="full"&&o.data.sha256===s.sha256);
    result.sourceMatches.push({sourceIndex:i,kind:s.kind,name:s.name,sha256:s.sha256,ambiguous,observations:matches.map(o=>({observationId:o.id,revisionId:o.data.revisionId,current:currentIds.has(o.id),root:o.data.root,relativePath:o.data.relativePath})),reportedOnly:reg.inventoryAssertions.filter(o=>o.data.reportedSha256===s.sha256).map(o=>o.id)});
   }
   result.coverage=historical.recovery?"reconstructed-current-evidence":!historical.counts?"no-structured-row-coverage":historical.counts.held||historical.counts.missing||historical.counts.differs?"partial-row-evidence":"limited-witness-coverage";
   result.historicalCounts=historical.counts;result.currentCounts=current.counts;
   const witnessUids=new Map();
   for(const r of intent.rowEvidence?.rows??[])for(const n of r.required){const set=witnessUids.get(n.path)??new Set();set.add(n.uid);witnessUids.set(n.path,set);}
   const states=new Map(current.noteStates.map(n=>[n.path,n.state])),wanted=new Set([...witnessUids.values()].flatMap(s=>[...s])),uidLocations=new Map();
   if(wanted.size)for(const [p,raw] of vault.files){if(!/\.md$/i.test(p))continue;try{const n=MDSE.parse(raw),u=n.meta.uid;if(wanted.has(u)){const found=uidLocations.get(u)??[];found.push({path:p,unambiguousField:n.keys.filter(k=>k==="uid").length===1});uidLocations.set(u,found);}}catch{}}
   for(const t of intent.targets){
    const state=states.get(t.path),raw=vault.files.get(t.path);
    let currentUid=null;try{const m=MDSE.parse(raw??"");if(uid(m.meta.uid)&&m.keys.filter(k=>k==="uid").length===1)currentUid=m.meta.uid;}catch{}
    const witnesses=[...(witnessUids.get(t.path)??[])];
    result.targets.push({path:t.path,afterHash:t.afterHash,currentState:state,currentSha256:vault.noteHashes.get(t.path)??null,currentUid,historicalWitnessUid:witnesses.length===1?witnesses[0]:null,identityVerifiedAtPath:state==="after"&&currentUid!==null,currentWitnessLocations:witnesses.length===1?uidLocations.get(witnesses[0])??[]:[]});
   }
  }
 }
 result.receiptEvidence=[...store.hashes].map(([path,sha256])=>({path,sha256}));
 return {...result,previewSha256:hash(json(result))};
}
export async function recordManagedReceipt(register,vaultRoot,fingerprint,at,observationId,actor,previewSha256){
 check(token(observationId)&&token(actor)&&digest(previewSha256),"Explicit observation, reviewer and preview digest required");
 const p=await previewManagedReceipt(register,vaultRoot,fingerprint,at);
 check(p.previewSha256===previewSha256&&!p.holds.length&&p.history.state==="applied","Preview changed or transaction held; inspect again");
 const matches=p.sourceMatches.filter(s=>!s.ambiguous&&s.observations.some(o=>o.observationId===observationId));
 check(matches.length===1,"Source observation does not uniquely match actual receipt bytes");
 const s=matches[0],o=s.observations.find(x=>x.observationId===observationId);
 const data={observationId,sourceIndex:s.sourceIndex,sourceSha256:s.sha256,packageFingerprint:fingerprint,txId:p.history.txId,previewSha256,receiptEvidence:p.receiptEvidence,coverage:p.coverage,historicalCounts:p.historicalCounts,currentCounts:p.currentCounts,targets:p.targets};
 const event={id:"receipt-"+hash(json([fingerprint,observationId,previewSha256])).slice(0,48),type:"receipt-linked",actor,at,data};
 // An obsolete source observation remains historical; this never marks a new version imported.
 return {...appendEvents(register,[event],p.registerHead),currentObservation:o.current,marksImported:false};
}
