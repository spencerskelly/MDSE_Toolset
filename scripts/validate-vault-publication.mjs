#!/usr/bin/env node
// Candidate trusted-runner validation. Reads pinned Git objects, never checks
// out the proposed tree, runs its code, mutates Git, or grants merge authority.
import {execFileSync} from "node:child_process";
import {realpathSync,readFileSync,statSync} from "node:fs";
import path from "node:path";
import {pathToFileURL} from "node:url";
import MDSE from "../tools/core/src/mdse_core.js";
import {publicationReader,publicationPathProblems,publicationOid} from "../tools/core/src/publication_scope.ts";
import {parseCollaborationPolicy} from "../tools/core/src/collaboration_review.ts";
import {newNumberIdentity,NUMBER_POLICY_PATH,NUMBER_REGISTER_PATH} from "../tools/workbench/src/numbering.ts";
import {validateNumberPublication} from "./validate-vault-numbering.mjs";
import {isDefinitionHistoryPath,procedureLineageStatus} from "../tools/workbench/src/native_lineage.ts";
const classes=JSON.parse(readFileSync(new URL("../tools/core/src/classes.json",import.meta.url),"utf8"));
const maxTree=100000,maxNotes=50000,maxNote=1024*1024,maxTotal=256*1024*1024;
const utf=b=>new TextDecoder("utf-8",{fatal:true}).decode(b);
const requireCheck=(ok,code)=>{if(!ok)throw Error(code);};
const key=s=>s.normalize("NFKC").toUpperCase();
const noteKeys=["uid","id","type","subtype","primarySymbol","partNumber","revision","cl1","ecoNumber","numberingStatus","status","partLifecycle"];
function policyFrom(value){
 requireCheck(value&&value.schema===1&&Array.isArray(value.roots)&&Array.isArray(value.extensions)&&Object.keys(value).sort().join(",")==="extensions,roots,schema","Invalid independent publication policy");
 requireCheck(value.roots.length>0&&value.roots.length<=100&&value.extensions.length>0&&value.extensions.length<=30&&value.roots.every(x=>typeof x==="string"&&x.length<=200&&!x.includes(";"))&&value.extensions.every(x=>typeof x==="string"&&/^\.[a-z0-9]+$/.test(x)),"Invalid independent publication scope");
 const p=parseCollaborationPolicy(value.roots.join(";"),value.extensions.join(","));
 requireCheck(p&&p.roots.length===value.roots.length&&p.extensions.length===value.extensions.length&&p.roots.every((x,i)=>x===value.roots[i]),"Ambiguous independent publication scope");
 return p;
}
function readHost(repo){
 const root=realpathSync(repo),env={...process.env};
 for(const k of Object.keys(env))if(/^GIT_/i.test(k))delete env[k];
 Object.assign(env,{GIT_CONFIG_NOSYSTEM:"1",GIT_CONFIG_GLOBAL:process.platform==="win32"?"NUL":"/dev/null",GIT_NO_REPLACE_OBJECTS:"1",GIT_NO_LAZY_FETCH:"1",GIT_TERMINAL_PROMPT:"0",GIT_OPTIONAL_LOCKS:"0"});
 function git(args,input,maxBuffer=32*1024*1024){
  return execFileSync("git",["--no-replace-objects","--no-optional-locks","-c","core.fsmonitor=false","-c","protocol.ext.allow=never","-c","protocol.file.allow=never","-C",root,...args],{env,input,maxBuffer,timeout:60000,stdio:["pipe","pipe","pipe"],windowsHide:true});
 }
 function out(...args){return utf(git(args));}
 const host={run:async args=>{try{return {code:0,stdout:out(...args)};}catch(e){return {code:typeof e.status==="number"?e.status:1,stdout:""};}},sameRoot:async()=>false,exists:async()=>false};
 requireCheck(out("rev-parse","--is-shallow-repository").trim()==="false","Complete repository history required");
 requireCheck(!out("for-each-ref","--format=%(refname)","refs/replace").trim(),"Replacement refs refused");
 const graft=out("rev-parse","--path-format=absolute","--git-path","info/grafts").trim();
 try{statSync(graft);throw Error("History grafts refused");}catch(e){if(e.code!=="ENOENT")throw e;}
 return {git,out,host};
}
function tree(host,oid){
 const raw=host.out("ls-tree","-r","-l","-z","--full-tree",oid);
 requireCheck(!raw||raw.endsWith("\0"),"Incomplete tree inventory");
 const entries=raw?raw.slice(0,-1).split("\0"):[];
 requireCheck(entries.length<=maxTree,"Tree inventory exceeds supported limit");
 const aliases=new Map(),files=new Map(),problems=[];
 for(const row of entries){
  const m=/^([0-7]{6}) (blob|commit) ([a-f0-9]{40}|[a-f0-9]{64}) +(\d+|-)	([\s\S]+)$/.exec(row);
  requireCheck(m,"Invalid tree inventory record");
  const [,mode,kind,blob,size,p]=m;
  // Check all paths and every component, including aliases outside the change
  // scope. A pre-existing config file is not itself a change-scope violation.
  const parts=p.split("/");
  if(parts.some(x=>!x||x==="."||x===".."||/[\\<>:"|?*\x00-\x1f\x7f]/.test(x)||/[. ]$/.test(x)||/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(x)))problems.push({code:"UNSAFE_TREE_PATH",path:p});
  for(let i=1;i<=parts.length;i++){
   const prefix=parts.slice(0,i).join("/"),alias=key(prefix),prior=aliases.get(alias);
   if(prior&&prior!==prefix)problems.push({code:"TREE_PATH_ALIAS",path:prefix,other:prior});
   else aliases.set(alias,prefix);
  }
  if(files.has(p))throw Error("Duplicate tree path");
  files.set(p,{mode,kind,blob,size:size==="-"?null:Number(size)});
 }
 return {files,problems};
}
function readNotes(host,files,cache){
 const notes=[...files].filter(([p])=>/\.md$/i.test(p));
 requireCheck(notes.length<=maxNotes,"Markdown inventory exceeds supported limit");
 let total=0;
 const needed=new Map(),problems=[];
 for(const [p,e] of notes){
  if(e.mode!=="100644"||e.kind!=="blob"||!Number.isSafeInteger(e.size)||e.size<0||e.size>maxNote){problems.push({code:"UNSUPPORTED_MARKDOWN_BLOB",path:p});continue;}
  total+=e.size;requireCheck(total<=maxTotal,"Markdown inventory exceeds byte limit");
  if(!cache.has(e.blob))needed.set(e.blob,e.size);
 }
 const list=[...needed];
 for(let i=0;i<list.length;i+=32){
  const batch=list.slice(i,i+32),limit=batch.reduce((n,[,size])=>n+size+256,0);
  const data=host.git(["cat-file","--batch"],Buffer.from(batch.map(([oid])=>oid+"\n").join("")),limit+1024);
  let pos=0;
  for(const [oid,size] of batch){
   const end=data.indexOf(10,pos);requireCheck(end>=pos,"Incomplete blob header");
   requireCheck(utf(data.subarray(pos,end))===oid+" blob "+size,"Pinned blob identity or size differs");
   pos=end+1;requireCheck(pos+size<data.length&&data[pos+size]===10,"Incomplete pinned blob");
   cache.set(oid,utf(data.subarray(pos,pos+size)));pos+=size+1;
  }
  requireCheck(pos===data.length,"Unexpected blob output");
 }
 return {notes:notes.filter(([,e])=>cache.has(e.blob)).map(([p,e])=>[p,cache.get(e.blob)]),problems};
}
function identities(rows,changed){
 const byUid=new Map(),indexes=new Map(),problems=[];
 function collision(kind,value,p){
  if(!value)return;
  const k=kind+":"+key(value),prior=indexes.get(k);
  if(prior&&prior!==p)problems.push({code:"DUPLICATE_"+kind,path:p,other:prior});
  else indexes.set(k,p);
 }
 for(const [p,text] of rows){
  const fm=/^\uFEFF?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text);
  // Only MDSE-governed records; ordinary documents and test reports may have
  // unrelated frontmatter. A partial MDSE identity must not silently vanish.
  if(!fm){if(/^\uFEFF?---(?:\r?\n|$)/.test(text))problems.push({code:"INVALID_FRONTMATTER",path:p});continue;}
  const looks=/(?:^|\n)\s*(?:["']?(?:uid|id|primarySymbol)["']?)\s*:/i.test(fm[1]);
  if(!looks)continue;
  let n;
  try{n=MDSE.parse(text);}catch{problems.push({code:"INVALID_GOVERNED_FRONTMATTER",path:p});continue;}
  for(const k of noteKeys){
   const matches=fm[1].split(/\r?\n/).filter(line=>new RegExp("^\\s*[\"']?"+k+"[\"']?\\s*:","i").test(line));
   if(matches.length>1||matches.length===1&&!matches[0].startsWith(k+":"))problems.push({code:"AMBIGUOUS_IDENTITY_KEY",path:p,field:k});
  }
  const m=n.meta;
  if(!m.type||!m.uid||!m.id){problems.push({code:"PARTIAL_GOVERNED_IDENTITY",path:p});continue;}
  if(!/^\d{17}[a-z-]{13}$/.test(m.uid)||!/^[A-Z]+-\d{5}$/.test(m.id))problems.push({code:"INVALID_GOVERNED_IDENTITY",path:p});
  if(changed.has(p)){
   for(const issue of MDSE.validate(text,classes))problems.push({code:"NOTE_"+issue.code,path:p});
   if(typeof m.status!=="string"||!m.status.trim())problems.push({code:"INVALID_NOTE_STATUS",path:p});
   if(Object.hasOwn(m,"partLifecycle")&&(!(m.type==="Object"&&m.subtype==="part")||!["proposed","current","obsolete"].includes(m.partLifecycle)))problems.push({code:"INVALID_PART_LIFECYCLE",path:p});
  }
  collision("UID",m.uid,p);collision("ID",m.id,p);collision("SYMBOL",m.primarySymbol,p);
  const number=newNumberIdentity(text);
  if(number)collision(number.kind==="part"?"PART_MASTER":"ECO",number.number,p);
  const rev=m.revision||m.cl1||"";
  if(m.type==="Object"&&m.subtype==="part"&&m.partNumber&&rev)collision("PART_REVISION",JSON.stringify([key(m.partNumber),key(rev)]),p);
  if(m.revision&&m.cl1&&key(m.revision)!==key(m.cl1))problems.push({code:"CONFLICTING_REVISION_FIELDS",path:p});
  byUid.set(m.uid,{path:p,id:m.id,type:m.type,subtype:m.subtype,part:m.partNumber??"",rev,eco:m.ecoNumber??"",numberingStatus:m.numberingStatus??"",status:m.status??"",partLifecycle:m.partLifecycle??""});
 }
 return {byUid,problems};
}
// Inspect only changed Markdown blobs per introduced commit; a UID-preserving
// move in the same commit is not a deletion. Exact Git object reads keep this
// provider-neutral, independent of the working tree and proposed executable.
function changedMarkdown(host,changes,side,cache){
 const entries=changes.filter(c=>/\.md$/i.test(c.path)&&c[side+"Mode"]!=="000000");
 requireCheck(entries.length<=maxNotes,"Changed Markdown inventory exceeds supported limit");
 const ids=[...new Set(entries.map(c=>c[side+"Oid"]))];
 requireCheck(ids.every(publicationOid),"Invalid changed Markdown object identity");
 const objects=new Map();
 for(let i=0;i<ids.length;i+=256){
  const batch=ids.slice(i,i+256);
  const rows=utf(host.git(["cat-file","--batch-check=%(objectname) %(objecttype) %(objectsize)"],Buffer.from(batch.join("\n")+"\n"),batch.length*256+1024)).trimEnd().split("\n");
  requireCheck(rows.length===batch.length,"Incomplete changed object inventory");
  for(let j=0;j<batch.length;j++){
   const [oid,kind,size,...extra]=rows[j].split(" ");
   requireCheck(oid===batch[j]&&/^(blob|commit|tree|tag)$/.test(kind)&&/^\d+$/.test(size)&&!extra.length,"Invalid changed object inventory");
   objects.set(oid,{kind,size:Number(size)});
  }
 }
 const files=new Map(entries.map(c=>[c.path,{...objects.get(c[side+"Oid"]),mode:c[side+"Mode"],blob:c[side+"Oid"]}]));
 return readNotes(host,files,cache);
}
const retired=n=>typeof n.status==="string"&&n.status.trim().toLowerCase()==="retired";
function lifecycleHistory(host,commits){
 const problems=[];
 for(const c of commits){
  if(!c.changes.some(x=>/\.md$/i.test(x.path)))continue;
  const cache=new Map(),before=changedMarkdown(host,c.changes,"old",cache),after=changedMarkdown(host,c.changes,"new",cache);
  const a=identities(before.notes,new Set()),b=identities(after.notes,new Set(after.notes.map(([p])=>p)));
  const add=(code,path)=>problems.push({code,path,commit:c.oid});
  for(const p of [...before.problems,...after.problems,...b.problems]){
   if(["INVALID_NOTE_STATUS","INVALID_PART_LIFECYCLE","UNSUPPORTED_MARKDOWN_BLOB"].includes(p.code)||
     p.code==="AMBIGUOUS_IDENTITY_KEY"&&["status","partLifecycle"].includes(p.field))problems.push({...p,commit:c.oid});
  }
  for(const [uid,old] of a.byUid){
   const current=b.byUid.get(uid);
   if(!current){add("GOVERNED_UID_REMOVED_IN_COMMIT",old.path);continue;}
   if(retired(old)&&!retired(current))add("RETIRED_NOTE_REACTIVATION_REQUIRES_REVIEW",current.path);
   // Concrete part numbers are permanent from first assignment, even in
   // private offline commits that have not yet entered the protected base.
   // A revision identity (CL1) is also preserved after assignment.
   if(old.type==="Object"&&old.subtype==="part"&&old.part){
    if(old.part!==current.part)add("ASSIGNED_PART_NUMBER_CHANGED_IN_COMMIT",current.path);
    if(old.rev&&old.rev!==current.rev)add("ASSIGNED_PART_REVISION_CHANGED_IN_COMMIT",current.path);
   }
   // Retirement can produce a minimal stub (WKB-040); preserve that existing
   // representation. Explicit part availability otherwise cannot silently
   // fall back to Workbench's implicit current classification.
   if(!retired(current)){
    if(old.partLifecycle&&!current.partLifecycle)add("PART_LIFECYCLE_REMOVED",current.path);
    if(old.partLifecycle==="obsolete"&&current.partLifecycle!=="obsolete")add("OBSOLETE_PART_REACTIVATION_REQUIRES_REVIEW",current.path);
   }
  }
 }
 return problems;
}
// Retained Procedure versions are create-only in every introduced commit, and
// each retained chain must verify against its note in the final snapshot.
function definitionHistory(commits,rows,byUid){
 const problems=[];
 for(const c of commits)for(const change of c.changes)if(isDefinitionHistoryPath(change.path)&&change.status!=="A")problems.push({code:"DEFINITION_HISTORY_CHANGED",commit:c.oid,path:change.path});
 const files=new Map(rows),owners=new Map();
 for(const p of files.keys())if(isDefinitionHistoryPath(p)){const uid=p.split("/")[2];(owners.get(uid)??owners.set(uid,[]).get(uid)).push(p);}
 const flows=owners.size?[...files].filter(([p])=>p.startsWith("_ops/Flows/")):[];
 for(const [uid,paths] of owners){
  const note=byUid.get(uid);
  if(!note){problems.push({code:"DEFINITION_HISTORY_OWNER_MISSING",path:paths[0]});continue;}
  const status=procedureLineageStatus(new Map([[note.path,files.get(note.path)],...paths.map(p=>[p,files.get(p)]),...flows]),note.path);
  if(status.state!=="current")problems.push({code:"DEFINITION_HISTORY_HELD",path:note.path,detail:status.reason});
 }
 return problems;
}
export async function validateVaultPublication(repo,base,head,policyValue){
 const policy=policyFrom(policyValue),host=readHost(repo);
 requireCheck(publicationOid(base)&&publicationOid(head)&&base!==head,"Explicit distinct full commit OIDs required");
 for(const oid of [base,head])requireCheck(host.out("cat-file","-t",oid).trim()==="commit","Expected pinned commit object");
 const history=await publicationReader(host.host,policy).history(base,head);
 const problems=[];
 for(const c of history.commits)for(const change of c.changes)for(const issue of change.problems)problems.push({code:"PUBLICATION_SCOPE",commit:c.oid,path:change.path,detail:issue});
 const prior=tree(host,base),next=tree(host,head);
 problems.push(...prior.problems.map(p=>({...p,snapshot:"base"})),...next.problems.map(p=>({...p,snapshot:"head"})));
 const changed=new Set([...next.files].filter(([p,e])=>prior.files.get(p)?.blob!==e.blob||prior.files.get(p)?.mode!==e.mode).map(([p])=>p));
 const cache=new Map(),a=readNotes(host,prior.files,cache),b=readNotes(host,next.files,cache);
 const ai=identities(a.notes,new Set()),bi=identities(b.notes,changed);
 problems.push(...a.problems.map(p=>({...p,snapshot:"base"})),...b.problems.map(p=>({...p,snapshot:"head"})),...ai.problems.map(p=>({...p,snapshot:"base"})),...bi.problems.map(p=>({...p,snapshot:"head"})));
 for(const [uid,old] of ai.byUid){
  const current=bi.byUid.get(uid);
  if(!current)problems.push({code:"GOVERNED_UID_REMOVED",path:old.path});
  else if(old.id!==current.id||old.part!==current.part||old.rev!==current.rev||old.eco!==current.eco)problems.push({code:"ESTABLISHED_IDENTITY_CHANGED",path:current.path,other:old.path});
 }
 // Former identifiers are permanent reservations even if an older vault
 // no longer carries the retired note itself. Check the full pinned snapshots,
 // not a mutable index or an untrusted candidate ledger.
 const beforeIds=MDSE.identityInventory(a.notes),afterIds=MDSE.identityInventory(b.notes);
 for(const [uid,n] of bi.byUid)if(!ai.byUid.has(uid)){
  if(beforeIds.formerIds.has(n.id)||!retired(n)&&[...(afterIds.formerIds.get(n.id)??[])].some(p=>p!==n.path))problems.push({code:"FORMER_MODEL_ID_REUSED",path:n.path});
  if(beforeIds.formerUids.has(uid)||!retired(n)&&[...(afterIds.formerUids.get(uid)??[])].some(p=>p!==n.path))problems.push({code:"FORMER_MODEL_UID_REUSED",path:n.path});
 }
 const retiredIds=new Set([...bi.byUid.values()].filter(retired).map(n=>n.id));
 for(const [value,paths] of beforeIds.formerIds)if(!afterIds.formerIds.has(value)&&!retiredIds.has(value))problems.push({code:"FORMER_MODEL_ID_RESERVATION_REMOVED",path:[...paths][0]});
 for(const [value,paths] of beforeIds.formerUids)if(!afterIds.formerUids.has(value)&&!retired(bi.byUid.get(value)??{}))problems.push({code:"FORMER_MODEL_UID_RESERVATION_REMOVED",path:[...paths][0]});
 // Inspect numbering changes in every introduced commit, not just the final
 // ledger. Read only exact pinned blobs for the two known numbering paths.
 const baseFiles=new Map(a.notes),headFiles=new Map(b.notes);
 let register=baseFiles.get(NUMBER_REGISTER_PATH),numberPolicy=baseFiles.get(NUMBER_POLICY_PATH);
 const numberHistory=[];
 for(const c of history.commits){
  for(const change of c.changes){
   if(![NUMBER_REGISTER_PATH,NUMBER_POLICY_PATH].includes(change.path))continue;
   let text;
   if(change.status!=="D"){
    requireCheck(change.newMode==="100644"&&publicationOid(change.newOid),"Unsafe numbering record object");
    const size=Number(host.out("cat-file","-s",change.newOid).trim());
    requireCheck(Number.isSafeInteger(size)&&size>=0&&size<=maxNote&&host.out("cat-file","-t",change.newOid).trim()==="blob","Unsupported numbering record");
    text=utf(host.git(["cat-file","blob",change.newOid],undefined,maxNote+1024));
   }
   if(change.path===NUMBER_REGISTER_PATH)register=text;else numberPolicy=text;
  }
  numberHistory.push({commit:c.oid,register,policy:numberPolicy});
 }
 requireCheck(register===headFiles.get(NUMBER_REGISTER_PATH)&&numberPolicy===headFiles.get(NUMBER_POLICY_PATH),"Numbering history differs from pinned head");
 const numberReview=validateNumberPublication(baseFiles,headFiles,ai.byUid,bi.byUid,numberHistory);
 problems.push(...numberReview.problems,...lifecycleHistory(host,history.commits),...definitionHistory(history.commits,b.notes,bi.byUid));
 // No candidate-supplied executable, policy, credentials or approval is used.
 // Results are private review records: paths may contain engineering data.
 return {schema:1,status:problems.length?"held":"checks-pass",base,head,commits:history.commits.length,baseNotes:ai.byUid.size,headNotes:bi.byUid.size,legacyUnregisteredNumbers:numberReview.legacyUnregistered,problemCount:problems.length,problems:problems.slice(0,2000),authorizesMerge:false,productionQualified:false,
  limitations:["Checks every introduced commit for path/mode scope; identity and collision checks cover base/head snapshots only.","Number allocation ledger history is checked per commit; master/ledger consistency at final head. Unregistered imported or established legacy numbers are reported, not automatically registered. Changed lifecycle fields, retirement/reactivation holds and UID removal checked per commit. No complete lifecycle transition policy, full YAML or SysML conformance, receipt, approval, secret or artifact validation.","No baseline exceptions; existing invalid identities hold. Separate reviewed migration needed for identity changes or deletion."]};
}
async function main(){
 const [repo,base,head,policyFile,...extra]=process.argv.slice(2);
 requireCheck(repo&&base&&head&&policyFile&&!extra.length,"Usage: node scripts/validate-vault-publication.mjs <trusted-repo> <base-sha> <head-sha> <independent-policy-json>");
 const file=realpathSync(policyFile),root=realpathSync(repo),relative=path.relative(root,file);
 requireCheck(relative&& (path.isAbsolute(relative)||relative===".."||relative.startsWith(".."+path.sep)),"Policy must be independently supplied outside candidate repository");
 requireCheck(statSync(file).isFile()&&statSync(file).size<=65536,"Invalid independent policy file");
 const result=await validateVaultPublication(repo,base,head,JSON.parse(readFileSync(file,"utf8")));
 console.log(JSON.stringify(result,null,2));if(result.status==="held")process.exitCode=2;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href)main().catch(()=>{console.error("MDSE publication inspection held: invalid input, incomplete history, unsupported data or Git inspection failure. Review privately.");process.exitCode=1;});

// Reuse the trusted bounded tree/blob reader for private offline impact review.
// No checkout or candidate executable; all snapshot diagnostics are preserved.
export function readImpactSnapshots(repo,base,head){
 requireCheck(publicationOid(base)&&publicationOid(head)&&base!==head,"Explicit distinct pinned snapshot identities required");
 const host=readHost(repo);
 for(const oid of [base,head])requireCheck(host.out("cat-file","-t",oid).trim()==="commit","Expected pinned commit object");
 const cache=new Map(),a=tree(host,base),b=tree(host,head),old=readNotes(host,a.files,cache),next=readNotes(host,b.files,cache);
 const before=identities(old.notes,new Set()),after=identities(next.notes,new Set());
 const problems=[...a.problems,...old.problems,...before.problems].map(p=>({...p,snapshot:"base"})).concat([...b.problems,...next.problems,...after.problems].map(p=>({...p,snapshot:"head"})));
 const paths=[...new Set([...a.files.keys(),...b.files.keys()])].filter(p=>a.files.get(p)?.blob!==b.files.get(p)?.blob||a.files.get(p)?.mode!==b.files.get(p)?.mode).sort();
 return {base,head,before:new Map(old.notes),after:new Map(next.notes),changedPaths:paths,problems};
}

// A competing branch may have diverged from current protected main.
// Refuse ambiguous merge bases; never compare against a guessed ancestor.
export function readBranchImpactSnapshots(repo,protectedTip,head){
 requireCheck(publicationOid(protectedTip)&&publicationOid(head)&&protectedTip!==head,"Distinct pinned branch and protected commits required");
 const host=readHost(repo);
 for(const oid of [protectedTip,head])requireCheck(host.out("cat-file","-t",oid).trim()==="commit","Expected pinned commit object");
 const bases=host.out("merge-base","--all",protectedTip,head).trim().split(/\r?\n/);
 requireCheck(bases.length===1&&publicationOid(bases[0])&&bases[0]!==head,"Ambiguous or empty branch delta");
 return readImpactSnapshots(repo,bases[0],head);
}

// Validate projected Markdown identities using the same trusted checks as publication.
// This is a preview helper, not a publication gate or authority.
export function inspectProjectedPublicationNotes(notes,changedPaths){
 return identities([...notes],new Set(changedPaths)).problems;
}

// The preview uses the same number history and master consistency rules that
// would apply to one integration commit; final validation still reads Git.
export function inspectProjectedNumberPublication(before,after){
 const a=identities([...before],new Set()),b=identities([...after],new Set());
 return validateNumberPublication(before,after,a.byUid,b.byUid,[{commit:"preview",register:after.get(NUMBER_REGISTER_PATH),policy:after.get(NUMBER_POLICY_PATH)}]).problems;
}
