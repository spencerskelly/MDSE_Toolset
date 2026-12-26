// Private, scoped snapshot for manual external AI intake. No network or vault writes.
import fs from "node:fs";
import path from "node:path";
import {createHash} from "node:crypto";
import MDSE from "../../tools/core/src/mdse_core.js";
import {publicationPathProblems} from "../../tools/core/src/publication_scope.ts";
import {workspaceVaultUid} from "../../tools/core/src/workspace_coordination.ts";
import {readLocalVault} from "./import-preview.mjs";
const check=(ok,msg)=>{if(!ok)throw Error(msg);};
const exact=x=>typeof x==="string"&&x.length>0&&x.length<=200&&x.trim()===x&&!/[\x00-\x1f\x7f]/.test(x);
const uid=x=>typeof x==="string"&&/^\d{17}[a-z-]{13}$/.test(x);
const bytes=x=>JSON.stringify(x,null,2)+"\n";
const hash=x=>createHash("sha256").update(x).digest("hex");
const sensitive=p=>p.split("/").some(x=>["99_system","_ops"].includes(x.normalize("NFKC").toLowerCase()));
const within=(root,p)=>{const rel=path.relative(root,p);return rel===""||(!path.isAbsolute(rel)&&rel!==".."&&!rel.startsWith(".."+path.sep));};
export function validateContextConfig(config,queue,source){
 check(config&&Object.keys(config).every(k=>["schema","vaultRoot","approvedRoots","partNumbers","uids"].includes(k))&&config.schema==="mdse-intake-context-request/0.1","Invalid context request");
 check(typeof config.vaultRoot==="string"&&path.isAbsolute(config.vaultRoot),"Absolute local vault path required");
 const vaultRoot=fs.realpathSync.native(config.vaultRoot);
 check(vaultRoot===path.resolve(config.vaultRoot)&&fs.lstatSync(vaultRoot).isDirectory(),"Use canonical vault directory");
 for(const p of [queue,source].filter(Boolean))check(!within(vaultRoot,p)&&!within(p,vaultRoot),"Vault, intake source and queue must be separate");
 const repo=fs.realpathSync(path.resolve(import.meta.dirname,"../.."));check(!within(repo,queue)&&!within(queue,repo)&&!within(repo,vaultRoot)&&!within(vaultRoot,repo),"Private context must stay outside toolset repository");
 const {approvedRoots,partNumbers,uids}=config;
 check(Array.isArray(approvedRoots)&&approvedRoots.length>0&&approvedRoots.length<=30&&new Set(approvedRoots).size===approvedRoots.length,"Explicit approved note roots required");
 for(const root of approvedRoots){check(exact(root)&&!sensitive(root)&&publicationPathProblems(root+"/probe.md",{roots:[root],extensions:[".md"]}).length===0,"Invalid or sensitive note root");}
 check(Array.isArray(partNumbers)&&Array.isArray(uids)&&partNumbers.length+uids.length>0&&partNumbers.length+uids.length<=100&&partNumbers.every(exact)&&uids.every(uid)&&new Set(partNumbers).size===partNumbers.length&&new Set(uids).size===uids.length,"Explicit exact PN or UID selectors required");
 return {schema:config.schema,vaultRoot,approvedRoots:[...approvedRoots].sort(),partNumbers:[...partNumbers].sort(),uids:[...uids].sort()};
}
export function captureVaultContext(config){
 const vault=readLocalVault(config.vaultRoot),policy={roots:config.approvedRoots,extensions:[".md"]},notes=[],counts=new Map(),identities=new Set(),matchedPn=new Set(),matchedUid=new Set();
 const vaultUid=workspaceVaultUid(vault.files.get(".vault.yaml")??null);
 check(vaultUid&&vault.noteHashes.has(".vault.yaml"),"Initialized vault UID required for AI context");
 let total=0;
 // Inspect identities across the local snapshot to detect UID ambiguity, but export only selected approved-root notes.
 const candidate=[];
 for(const [p,content] of vault.files){
  if(!/\.md$/i.test(p)||!content.startsWith("---"))continue;
  let parsed;try{parsed=MDSE.parse(content);}catch{continue;}
  const m=parsed.meta;if(uid(m.uid))counts.set(m.uid,(counts.get(m.uid)??0)+1);
  if(sensitive(p)||publicationPathProblems(p,policy).length)continue;
  const byPn=config.partNumbers.includes(m.partNumber)&&["Object","Document"].includes(m.type),byUid=config.uids.includes(m.uid);
  if(!byPn&&!byUid)continue;
  check(uid(m.uid)&&exact(m.type)&&["uid","partNumber","revision","type"].every(k=>parsed.keys.filter(x=>x===k).length<=1),"Selected note has ambiguous identity");
  if(byPn)matchedPn.add(m.partNumber);if(byUid)matchedUid.add(m.uid);
  candidate.push({p,content,m});
 }
 for(const {p,content,m} of candidate.sort((a,b)=>a.p.localeCompare(b.p))){
  check(counts.get(m.uid)===1,"Selected UID is not unique in vault");
  if(m.partNumber){const identity=JSON.stringify([m.type,m.partNumber,m.revision??""]);check(!identities.has(identity),"Selected PN/revision identity is ambiguous");identities.add(identity);}
  total+=Buffer.byteLength(content);check(notes.length<100&&total<=16*1024*1024,"Context exceeds 100 notes or 16 MiB; narrow the request");
  notes.push({uid:m.uid,type:m.type,partNumber:m.partNumber??null,revision:m.revision??null,status:m.status??null,relativePath:p,noteSha256:vault.noteHashes.get(p),content});
 }
 // No whole-vault fingerprint, absolute directory, inventory of nonselected notes or private settings leaves the machine.
 return {schema:"mdse-intake-vault-context/0.2",vaultUid,vaultMarkerSha256:vault.noteHashes.get(".vault.yaml"),selection:{partNumbers:config.partNumbers,uids:config.uids},scopeSha256:hash(bytes([config.approvedRoots,config.partNumbers,config.uids])),unmatchedPartNumbers:config.partNumbers.filter(x=>!matchedPn.has(x)),unmatchedUids:config.uids.filter(x=>!matchedUid.has(x)),notes,scope:"selected local notes only; no claim of global absence, current release, or authority",authorizesVaultWrite:false};
}
export function contextDigest(context){return hash(bytes(context));}

// Bind the external workbook workflow to the same scoped export, not a second reader.
// The digest is integrity evidence, not a signature or proof of the AI's behavior.
export function checkWorkbookContext(session,expectedBinding=null,expectedVault=null){
 check(session&&typeof session.exported==="string"&&typeof session.returnedSha256==="string","Context-bound workbook requires original private request, export and returned digest");
 const file=path.resolve(session.exported),parent=fs.realpathSync.native(path.dirname(file));
 check(fs.realpathSync.native(file)===file&&fs.lstatSync(file).isFile()&&fs.lstatSync(file).size<=64*1024*1024,"Invalid private context export");
 const config=validateContextConfig(session.request,parent,null);
 if(expectedVault!==null)check(fs.realpathSync.native(expectedVault)===config.vaultRoot,"Context belongs to a different vault");
 const stored=JSON.parse(fs.readFileSync(file,"utf8"));
 check(stored.schema==="mdse-intake-context-envelope/0.1"&&stored.contextSha256===contextDigest(stored.context)&&stored.contextSha256===session.returnedSha256,"Returned context digest does not bind saved export");
 const current=captureVaultContext(config),currentSha256=contextDigest(current);
 check(currentSha256===stored.contextSha256,"Selected vault context changed; regenerate export and review workbook");
 const binding={schema:"mdse-workbook-context-binding/0.1",contextSha256:stored.contextSha256,requestSha256:hash(bytes(config)),scopeSha256:current.scopeSha256};
 if(expectedBinding)check(bytes(binding)===bytes(expectedBinding),"Workbook context binding mismatch");
 return {binding,notes:current.notes};
}
