/* Cross-application read-only readiness check of specialized journals.
 * Run at the OUTER operation boundary under existing workspace coordination,
 * never between a parent intent and its nested binary/note transactions.
 * No recovery, replay, authorization, or proof of current target state. */
import {transactionEvidenceStore} from "./transaction_evidence.ts";
import {inspectImportHistory,IMPORT_HISTORY_ROOT} from "./import_history.ts";
import {gitOperationJournal,gitScopeFingerprint,GIT_JOURNAL_ROOT} from "./git_operation_journal.ts";
import {documentSafeRelative} from "./document_identity.ts";
import {validateDocumentParentResolution} from "./document_parent_recovery.ts";
import {inspectDeploymentJournal,DEPLOYMENT_JOURNAL_ROOT} from "./deployment_journal.ts";
import {inspectPrivateStageHistory} from "./private_stage_history.ts";
import type {PrivateStageNative} from "./private_stage_history.ts";
import {inspectLegacyBrowserImports,LEGACY_BROWSER_IMPORT_ROOT,LEGACY_BROWSER_RECORD_LIMIT} from "./legacy_import_journal.ts";
import {inspectWorkspaceEnrollmentJournal} from "./workspace_coordination.ts";
type HoldFs=typeof import("node:fs");
type HoldPath=typeof import("node:path");
export interface WorkspaceJournalHold {kind:"transaction"|"import"|"document"|"git"|"deployment"|"private-stage"|"browser-import"|"enrollment";id:string;detail:string}
const documentJournalRoot=".mdse/document-operations";
/** localLogs: this PC's log folder for a SharePoint vault (GOV-035, D-0201), or null. */
export async function inspectWorkspaceJournalHolds(fs:HoldFs,path:HoldPath,vaultRoot:string,native?:PrivateStageNative,localLogs?:string|null){
 const root=fs.realpathSync(vaultRoot),holds:WorkspaceJournalHold[]=[],legacyImports:string[]=[];
 const stat=(p:string)=>{try{return fs.lstatSync(p);}catch(e){if((e as NodeJS.ErrnoException).code==="ENOENT")return null;throw e;}};
 function locate(rel:string,folder:boolean){
  if(!/^(?:_ops\/(?:ImportReceipts|Transactions)|\.mdse\/(?:document-operations|sync-journal|deployment-journal))(?:\/[A-Za-z0-9_.-]+){0,2}$/.test(rel)||rel.split("/").some(x=>x==="."||x===".."))throw Error("Unsafe journal path");
  let at=root;
  for(const [i,part] of rel.split("/").entries()){
   if(fs.readdirSync(at).some(n=>n!==part&&n.normalize("NFKC").toLowerCase()===part.normalize("NFKC").toLowerCase()))throw Error("Journal path alias: "+rel);
   at=path.join(at,part);const s=stat(at);if(!s)return null;
   if(s.isSymbolicLink()||(i<rel.split("/").length-1||folder?!s.isDirectory():!s.isFile()))throw Error("Unsafe journal entry: "+rel);
  }
  return at;
 }
 const list=async(rel:string)=>{const p=locate(rel,true);if(p===null)return [];const names=fs.readdirSync(p);if(names.length>2000)throw Error("Specialized journal listing limit exceeded");return names;};
 const readVault=async(rel:string)=>{const p=locate(rel,false);if(p===null)return null;const s=stat(p);if(!s||s.size>(rel.startsWith(GIT_JOURNAL_ROOT+"/")?2:64)*1024*1024)throw Error("Journal record oversized");return new TextDecoder("utf-8",{fatal:true}).decode(fs.readFileSync(p));};
 const read=async(rel:string)=>{
  const v=await readVault(rel);
  if(v!==null||!localLogs||!rel.startsWith("_ops/Transactions/")||rel.split("/").some(x=>!x||x==="."||x===".."))return v;
  const p=path.join(localLogs,...rel.split("/"));
  try{return new TextDecoder("utf-8",{fatal:true}).decode(fs.readFileSync(p));}catch(e){if((e as NodeJS.ErrnoException).code==="ENOENT")return null;throw e;}
 };
 const error=(kind:WorkspaceJournalHold["kind"],e:unknown)=>holds.push({kind,id:"inventory",detail:e instanceof Error?e.message:String(e)});
 try{
  for(const row of transactionEvidenceStore(fs,path,root).inspect())if(row.state==="review")holds.push({kind:"transaction",id:row.id,detail:row.detail});
  if(localLogs)for(const row of transactionEvidenceStore(fs,path,localLogs).inspect())if(row.state==="review")holds.push({kind:"transaction",id:row.id,detail:"On this PC: "+row.detail});
 }catch(e){error("transaction",e);}
 try{
  for(const row of await inspectImportHistory({list:()=>list(IMPORT_HISTORY_ROOT),read,inspectHistoricalChild:async(id)=>transactionEvidenceStore(fs,path,root).inspectHistoricalCompletedChild(id)})){
   if(row.state==="unresolved")holds.push({kind:"import",id:row.fingerprint,detail:row.detail});
   if(row.state==="legacy")legacyImports.push(row.fingerprint);
  }
 }catch(e){error("import",e);}
 try{
  const ids=new Set<string>();
  for(const name of await list(documentJournalRoot)){
   const m=/^([A-Za-z0-9_-]{12,100})\.(intent|outcome|resolution)\.json$/.exec(name);
   if(!m)throw Error("Unexpected document journal entry");ids.add(m[1]!);
  }
  if(ids.size>1000)throw Error("Document history exceeds inspection limit");
  for(const id of [...ids].sort()){
   try{
    const raw=await read(documentJournalRoot+"/"+id+".intent.json"),out=await read(documentJournalRoot+"/"+id+".outcome.json");
    if(raw===null)throw Error("Document intent missing");
    const p=JSON.parse(raw),{fingerprint,...data}=p;
    if(p.schema!==1||!documentSafeRelative(p.notePath??"")||!p.notePath.endsWith(".md")||!p.ref||p.ref.root!=="vault"||!documentSafeRelative(p.ref.file??"")||!/^[a-f0-9]{64}$/.test(p.sha256??"")||p.ref.sha256!==p.sha256||!p.ref.file.startsWith("Documents/Managed/"+p.sha256+"/")||typeof p.before!=="string"||typeof p.after!=="string"||!["create","reuse"].includes(p.action)||await gitScopeFingerprint(data)!==fingerprint)throw Error("Invalid document intent or fingerprint");
    const resolution=await read(documentJournalRoot+"/"+id+".resolution.json");
    if(resolution!==null){
     await validateDocumentParentResolution(id,raw,out,resolution,async(txId)=>transactionEvidenceStore(fs,path,root).inspectHistoricalCompletedChild(txId));
     continue;
    }
    const outcome=out===null?null:JSON.parse(out);
    if(outcome?.state!=="verified"||typeof outcome.detail!=="string"||!outcome.detail)throw Error("Document association lacks verified outcome");
   }catch(e){holds.push({kind:"document",id,detail:e instanceof Error?e.message:String(e)});}
  }
 }catch(e){error("document",e);}
 try{
  const pending=await gitOperationJournal({list,read,create:async()=>{throw Error("Read-only journal inspection");}}).pending();
  for(const id of pending)holds.push({kind:"git",id,detail:"Git operation outcome unresolved"});
 }catch(e){error("git",e);}
 try{
  for(const h of await inspectDeploymentJournal({list:()=>list(DEPLOYMENT_JOURNAL_ROOT),read}))holds.push({kind:"deployment",...h});
 }catch(e){error("deployment",e);}
 try{
  for(const h of await inspectPrivateStageHistory(fs,path,root,native))holds.push({kind:"private-stage",...h});
 }catch(e){error("private-stage",e);}
 try{
  const legacyFolder=(parts:string[])=>{
   let at=root;
   for(const part of parts){
    if(fs.readdirSync(at).some(n=>n!==part&&n.normalize("NFKC").toLowerCase()===part.normalize("NFKC").toLowerCase()))throw Error("Browser import path alias");
    at=path.join(at,part);const s=stat(at);if(!s)return null;
    if(!s.isDirectory()||s.isSymbolicLink())throw Error("Unsafe browser import folder");
   }
   return at;
  };
  const folder=legacyFolder(LEGACY_BROWSER_IMPORT_ROOT.split("/"));
  if(folder){
   const report=await inspectLegacyBrowserImports({
    list:async()=>fs.readdirSync(folder).map(name=>{
     const s=stat(path.join(folder,name));
     if(!s)throw Error("Browser import inventory changed");
     return {name,kind:s.isDirectory()&&!s.isSymbolicLink()?"directory" as const:"file" as const};
    }),
    read:async(name,record)=>{
     const dir=legacyFolder([...LEGACY_BROWSER_IMPORT_ROOT.split("/"),name]);if(!dir)return null;
     if(fs.readdirSync(dir).some(n=>n!==record&&n.normalize("NFKC").toLowerCase()===record.toLowerCase()))throw Error("Browser import record alias");
     const p=path.join(dir,record),s=stat(p);if(!s)return null;
     if(!s.isFile()||s.isSymbolicLink()||s.nlink!==1||s.size>LEGACY_BROWSER_RECORD_LIMIT)throw Error("Unsafe or oversized browser import record");
     return new TextDecoder("utf-8",{fatal:true}).decode(fs.readFileSync(p));
    }
   });
   for(const hold of report.holds)holds.push({kind:"browser-import",...hold});
  }
 }catch(e){error("browser-import",e);}
 const enrollment=inspectWorkspaceEnrollmentJournal(fs,path,root);
 if(enrollment.state==="held")holds.push({kind:"enrollment",id:"local",detail:enrollment.detail});
 return {state:holds.length?"held" as const:"clear" as const,holds,legacyImports,authorizesWrite:false as const};
}
export async function assertWorkspaceJournalReady(fs:HoldFs,path:HoldPath,root:string,native?:PrivateStageNative,localLogs?:string|null){
 const report=await inspectWorkspaceJournalHolds(fs,path,root,native,localLogs);
 if(report.holds.length)throw Error("Workspace integrity held: "+report.holds.slice(0,5).map(h=>h.kind+" "+h.id+" — "+h.detail).join("; "));
 return report;
}
