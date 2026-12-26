#!/usr/bin/env node
// Trusted offline publication preparation; never checks out, rebases, updates refs,
// executes candidate code or pushes. The original author branch remains available.
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {mkdtempSync,rmSync,readFileSync,realpathSync,statSync} from "node:fs";
import {tmpdir} from "node:os";
import path from "node:path";
import {pathToFileURL} from "node:url";
import MDSE from "../tools/core/src/mdse_core.js";
import {publicationOid,publicationPathProblems} from "../tools/core/src/publication_scope.ts";
import {NUMBER_REGISTER_PATH,parseNumberRegister,renderNumberRegister} from "../tools/workbench/src/numbering.ts";
import {inspectProjectedNumberPublication,inspectProjectedPublicationNotes,readBranchImpactSnapshots,readImpactSnapshots,validateVaultPublication} from "./validate-vault-publication.mjs";

const requireCheck=(ok,message)=>{if(!ok)throw Error(message);};
const sha=s=>createHash("sha256").update(s).digest("hex");
const key=s=>s.normalize("NFKC").toUpperCase();
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const idPattern=/^([A-Z]+)-(\d{5})$/;
const meta=t=>{try{return MDSE.parse(t).meta;}catch{return null;}};
const uidIndex=notes=>new Map([...notes].flatMap(([p,t])=>{const m=meta(t);return m?.uid?[[m.uid,{path:p,text:t,meta:m}]]:[];}));
const replaceField=(text,k,v)=>{const result=MDSE.setFrontmatterField(text,k,v);requireCheck(result.changed&&!result.reason,"Unsupported identity field replacement");return result.text;};
// A single pass per incoming text/path, not per allocation. Delimiters match
// the tool's emitted ID, SysML package and escaped path forms.
const referencedIds=s=>[...key(s).matchAll(/\b([A-Z]+)(?:-|_|%2D)(\d{5})(?!\d)/g)].map(m=>m[1]+"-"+m[2]);
const pStem=p=>p.slice(p.lastIndexOf("/")+1,-3);
const isPnNamed=(p,m)=>m.type==="Object"&&m.subtype==="part"&&!!m.partNumber&&pStem(p)===m.partNumber;

// Only owned representation fields are changed. No search-and-replace of
// requirements, relationships, provenance or external identifiers.
function rewriteProvisional(p,text,newId){
 const m=meta(text),oldId=m.id,oldPkg=oldId.replaceAll("-","_"),newPkg=newId.replaceAll("-","_");
 requireCheck(idPattern.test(oldId)&&idPattern.test(newId)&&oldId!==newId,"Invalid numbered allocation");
 requireCheck(!/(^|\n)## Former ids(?:\r?\n|$)/.test(text),"New note has existing identity history");
 requireCheck(!text.startsWith("\uFEFF")&&!text.replaceAll("\r\n","").includes("\r"),"Unsupported note encoding");
 // Preserve exact uniform LF or CRLF; mixed newline representation is held.
 requireCheck(!text.includes("\r\n")||!text.replaceAll("\r\n","").includes("\n"),"Mixed newline representation");
 let after=replaceField(text,"id",newId);
 if(m.primarySymbol?.startsWith(oldPkg+"::")){
  const block=MDSE.extractSysml(text);
  requireCheck(block!==null&&MDSE.qualifiedNames(block).has(m.primarySymbol),"Unresolved primary symbol");
  const lines=block.split("\n").filter(l=>l.startsWith("package "+oldPkg+" {"));
  requireCheck(lines.length===1,"Unsupported provisional package declaration");
  const anchor="package "+oldPkg+" {";
  // Exactly one generated, unindented package declaration in the entire note,
  // verified to occur within the authoritative block.
  requireCheck(after.split(anchor).length===2,"Ambiguous provisional package declaration");
  after=after.replace(anchor,"package "+newPkg+" {");
  after=replaceField(after,"primarySymbol",newPkg+m.primarySymbol.slice(oldPkg.length));
  requireCheck(MDSE.qualifiedNames(MDSE.extractSysml(after)).has(meta(after).primarySymbol),"Rewritten primary symbol not declared");
 }
 const newPath=pStem(p)===oldId&&!isPnNamed(p,m)?p.slice(0,p.lastIndexOf("/")+1)+newId+".md":p;
 const n=meta(after);
 for(const k of ["uid","partNumber","revision","cl1","ecoNumber","type","subtype","status"])
  requireCheck(m[k]===n[k],"Business or traceability identity changed");
 return {path:newPath,text:after,oldSymbol:m.primarySymbol??null,newSymbol:n.primarySymbol??null};
}

// Match only source-branch work against the latest approved snapshot; no
// rewrites of target-side notes. Ambiguity is held rather than guessed.
export async function planOfflinePublication(repo,target,head,policy){
 const source=readBranchImpactSnapshots(repo,target,head),fork=source.base;
 const targetSnapshot=fork===target?null:readImpactSnapshots(repo,fork,target);
 const latest=targetSnapshot?.after??source.before;
 const sourceReview=await validateVaultPublication(repo,fork,head,policy);
 const targetReview=inspectProjectedPublicationNotes(latest,[]);
 const issues=[...sourceReview.problems.map(p=>({...p,side:"offline"})),...(targetSnapshot?.problems??[]).map(p=>({...p,side:"target"})),...targetReview.map(p=>({...p,side:"target"}))];
 const hold=(code,p,other)=>issues.push({code,path:p,...(other?{other}:{})});
 const oldUid=uidIndex(source.before),latestUid=uidIndex(latest),inventory=MDSE.identityInventory(latest);
 const registerChanged=source.changedPaths.includes(NUMBER_REGISTER_PATH);
 const highest=new Map(inventory.highest),incoming=[],edits=new Map(),remaps=[],previousRemaps=[],skips=[];
 const active=new Set([...latestUid.values()].map(v=>v.meta.id));
 // Source former reservations remain reserved, not fresh provisional numbers.
 const branchInventory=MDSE.identityInventory(source.after);
 for(const id of branchInventory.formerIds.keys())MDSE.observeNumberedId(highest,id);
 const targetHigh=new Map(highest);
 // All delta entries must be supported text. Non-Markdown (including canvases)
 // can carry ID-directed references, and have no safe rewrite contract here.
 for(const p of source.changedPaths){
  if(!/\.md$/i.test(p)){hold("UNSUPPORTED_OFFLINE_DELTA",p);continue;}
  if(p===NUMBER_REGISTER_PATH)continue;
  const before=source.before.get(p),after=source.after.get(p),current=latest.get(p);
  const m=after===undefined?null:meta(after);
  if(m?.uid&&!oldUid.has(m.uid)){
   const known=latestUid.get(m.uid);
   if(known){
    if(known.path===p&&known.text===after){skips.push({uid:m.uid,path:p});continue;}
    // In case the exact same source note was previously reconciled, verify
    // equivalence using only the narrow governed rewrite; never duplicate UID.
    try{
     const normalized=rewriteProvisional(p,after,known.meta.id);
     if(normalized.path===known.path&&normalized.text===known.text){skips.push({uid:m.uid,path:known.path});previousRemaps.push({uid:m.uid,oldId:m.id,newId:known.meta.id,oldPath:p,newPath:known.path});continue;}
    }catch{}
    hold("OFFLINE_UID_ALREADY_PRESENT_REQUIRES_REVIEW",p,known.path);continue;
   }
   if(inventory.formerUids.has(m.uid)){hold("FORMER_UID_REUSED",p);continue;}
   const match=idPattern.exec(m.id??"");
   if(!match||Number(match[2])>=99000){hold("UNSUPPORTED_PROVISIONAL_ID",p);continue;}
   if(before!==undefined){hold("NEW_UID_REPLACES_FORK_PATH",p);continue;}
   incoming.push({path:p,text:after,m,prefix:match[1],number:Number(match[2])});continue;
  }
  if(current===after)continue;
  if(current!==before){hold("CONCURRENT_PATH_EDIT",p);continue;}
  edits.set(p,after);
 }
 // Keep valid incoming claims above target high-water first, then allocate
 // clashes above those pending numbers. Assignment order: permanent UID.
 incoming.sort((a,b)=>cmp(a.m.uid,b.m.uid));
 for(const n of incoming){
  n.needs=active.has(n.m.id)||inventory.formerIds.has(n.m.id)||n.number<=(targetHigh.get(n.prefix)??0);
  if(!n.needs)MDSE.observeNumberedId(highest,n.m.id);
 }
 const additions=[];
 for(const n of incoming){
  let id=n.m.id,output={path:n.path,text:n.text,oldSymbol:n.m.primarySymbol??null,newSymbol:n.m.primarySymbol??null};
  if(n.needs){
   try{
    id=MDSE.reserveNextNumberedId(highest,n.prefix);
    output=rewriteProvisional(n.path,n.text,id);
   }catch(e){hold("UNSAFE_PROVISIONAL_RENUMBER",n.path,String(e.message));continue;}
   remaps.push({uid:n.m.uid,oldId:n.m.id,newId:id,oldPath:n.path,newPath:output.path,oldSymbol:output.oldSymbol,newSymbol:output.newSymbol});
  }
  additions.push({...output,uid:n.m.uid,sourcePath:n.path});
 }
 // Controlled business-number history is not auto-renumbered. Merge only
 // canonical append-only register tails; keep every target row byte-for-byte
 // in its existing order. The independent rule still rejects PN reuse and
 // allocation outside the approved monotonic range.
 if(registerChanged){
  try{
   const readRegister=text=>{
    const rows=parseNumberRegister(text);
    requireCheck(text===undefined||text===renderNumberRegister(rows),"Noncanonical register; preserve user content");
    return rows;
   };
   const baseRows=readRegister(source.before.get(NUMBER_REGISTER_PATH)),sourceRows=readRegister(source.after.get(NUMBER_REGISTER_PATH)),targetRows=readRegister(latest.get(NUMBER_REGISTER_PATH));
   requireCheck(source.after.has(NUMBER_REGISTER_PATH)&&sourceRows.length>=baseRows.length&&baseRows.every((r,i)=>JSON.stringify(r)===JSON.stringify(sourceRows[i])),"Offline register is not append-only");
   const merged=[...targetRows],claimed=new Map(targetRows.map(r=>[r.kind+":"+key(r.number),r]));
   const paths=new Map(additions.map(a=>[a.sourcePath,a.path]));
   for(const original of sourceRows.slice(baseRows.length)){
    const row=paths.has(original.path)?{...original,path:paths.get(original.path)}:original;
    const k=row.kind+":"+key(row.number),prior=claimed.get(k);
    if(prior){
     requireCheck(JSON.stringify(prior)===JSON.stringify(row),"Concrete business number already issued or reserved");
     continue;
    }
    claimed.set(k,row);merged.push(row);
   }
   const rendered=renderNumberRegister(merged);
   if(rendered!==latest.get(NUMBER_REGISTER_PATH))edits.set(NUMBER_REGISTER_PATH,rendered);
  }catch(e){hold("BUSINESS_NUMBER_REGISTER_REQUIRES_REVIEW",NUMBER_REGISTER_PATH,String(e.message));}
 }
 // Do not blindly replace references. The approved offline workflow does not
 // connect by provisional ID. Any literal residual reference in proposed
 // Markdown requires review (including new notes' body and source fields).
 const scan=[...edits].filter(([,t])=>t!==undefined).concat(additions.map(a=>[a.path,a.text]));
 const oldProvisional=new Set([...remaps,...previousRemaps].map(r=>r.oldId));
 const remapped=[...remaps,...previousRemaps];
 // The NEW flow state retains its original draft path as provenance. Its
 // runtime target is resolved by permanent UID; only the exact verified
 // historical field in canonical flow JSON is exempted from reference scan.
 // All other occurrences, source pointers and native relationships still hold.
 function scanNewFlowProvenance(p,t){
  if(!/^_ops\/Flows\/NEW-[^/]+\.md$/.test(p))return t;
  const blocks=[...t.matchAll(/```mdse-flow\r?\n([\s\S]*?)\r?\n```/g)];
  if(blocks.length!==1)return t;
  let state;try{state=JSON.parse(blocks[0][1]);}catch{return t;}
  if(state?.schema!==1||state.flow!=="NEW"||state.flowId+".md"!==pStem(p)+".md"||!state.vals)return t;
  const matching=remapped.filter(r=>r.uid===state.vals["new.draftUid"]&&r.oldPath===state.vals["new.draftPath"]);
  if(matching.length!==1)return t;
  const field='"new.draftPath": '+JSON.stringify(matching[0].oldPath);
  const raw=blocks[0][1],lines=raw.split(/\r?\n/);
  if(lines.filter(l=>l.trim()===field||l.trim()===field+",").length!==1)return t;
  const pos=blocks[0].index+blocks[0][0].indexOf(raw);
  const sanitized=raw.replace(field,'"new.draftPath": "(verified historical UID path)"');
  return t.slice(0,pos)+sanitized+t.slice(pos+raw.length);
 }

 for(const [p,t] of scan){
  // A concrete PN with the spelling of a model ID is not a provisional
  // reference. Exempt only its exact governed metadata line and PN basename.
  const m=meta(t),pn=m?.type==="Object"&&m?.subtype==="part"?m.partNumber:"";
  const content=pn?t.replace(/^partNumber:[^\r\n]*$/m,""):scanNewFlowProvenance(p,t);
  const refPath=pn&&isPnNamed(p,m)?p.slice(0,p.lastIndexOf("/")+1):p;
  const found=new Set([...referencedIds(content),...referencedIds(refPath)]);
  for(const id of found)if(oldProvisional.has(id))hold("PROVISIONAL_ID_REFERENCE_REQUIRES_REVIEW",p,id);
 }
 const projected=new Map(latest);
 for(const [p,t] of edits)if(t===undefined)projected.delete(p);else projected.set(p,t);
 const aliases=new Map([...projected.keys()].map(p=>[key(p),p]));
 for(const a of additions){
  if(aliases.has(key(a.path))){hold("RECONCILED_PATH_COLLISION",a.path,aliases.get(key(a.path)));continue;}
  aliases.set(key(a.path),a.path);projected.set(a.path,a.text);edits.set(a.path,a.text);
 }
 for(const [p] of edits)for(const problem of publicationPathProblems(p,policy))hold("RECONCILIATION_SCOPE",p,problem);
 issues.push(...inspectProjectedPublicationNotes(projected,[...edits.keys()]),...inspectProjectedNumberPublication(latest,projected));
 // Avoid dropping a non-Markdown or BOM-prefixed source blob via decoding.
 // Exact byte checks on original and target blobs are also done before object write.
 const changes=[...edits].sort(([a],[b])=>cmp(a,b)).map(([p,t])=>({path:p,before:latest.has(p)?sha(latest.get(p)):null,after:t===undefined?null:sha(t)}));
 const report={schema:1,status:issues.length?"held":changes.length?"ready-for-review":"already-current",fork,target,head,policy,remaps,previousRemaps,skips,changes,issues,authorizesMerge:false};
 return {report:{...report,planSha256:sha(JSON.stringify(report))},edits};
}

function plumbing(repo,index){
 const root=realpathSync(repo),env={...process.env};
 for(const k of Object.keys(env))if(/^GIT_/i.test(k))delete env[k];
 Object.assign(env,{GIT_CONFIG_NOSYSTEM:"1",GIT_CONFIG_GLOBAL:process.platform==="win32"?"NUL":"/dev/null",GIT_NO_REPLACE_OBJECTS:"1",GIT_NO_LAZY_FETCH:"1",GIT_TERMINAL_PROMPT:"0",GIT_OPTIONAL_LOCKS:"0",GIT_INDEX_FILE:index});
 const git=(args,input)=>execFileSync("git",["--no-replace-objects","--no-optional-locks","-c","core.fsmonitor=false","-c","protocol.ext.allow=never","-c","protocol.file.allow=never","-c","commit.gpgsign=false","-C",root,...args],{env,input,stdio:["pipe","pipe","pipe"],maxBuffer:32*1024*1024,timeout:60000,windowsHide:true});
 return {git,out:(args,input)=>git(args,input).toString("utf8").trim()};
}

// Explicit review digest required. Creates unreachable local Git objects only;
// never changes a worktree/index/ref, and returns a commit ONLY after the
// independent validator passes. A current-base lease is required at promotion.
export async function prepareOfflinePublication(repo,target,head,policy,approvedSha){
 const {report,edits}=await planOfflinePublication(repo,target,head,policy);
 requireCheck(report.status==="ready-for-review"&&report.planSha256===approvedSha,"Stale, held or unapproved reconciliation");
 const temp=mkdtempSync(path.join(tmpdir(),"mdse-offline-index-"));
 try{
  const {git,out}=plumbing(repo,path.join(temp,"index"));
  // Ensure all planned bytes match the actual pinned target and source
  // representations, including BOM handling. No checkout or clean filters.
  const source=readBranchImpactSnapshots(repo,target,head);
  for(const p of source.changedPaths){
   if(!source.after.has(p))continue;
   const bytes=git(["cat-file","blob",head+":"+p]);
   requireCheck(bytes.equals(Buffer.from(source.after.get(p),"utf8")),"Unsupported source byte representation");
  }
  for(const c of report.changes)if(c.before!==null){
   const bytes=git(["cat-file","blob",target+":"+c.path]);
   requireCheck(sha(bytes)===c.before,"Target byte representation differs");
  }
  git(["read-tree",target]);
  const entries=[];
  for(const [p,text] of edits){
   if(text===undefined){entries.push("0 "+"0".repeat(target.length)+"\t"+p+"\0");continue;}
   const blob=out(["hash-object","--no-filters","-w","--stdin"],Buffer.from(text,"utf8"));
   requireCheck(publicationOid(blob),"Invalid written blob identity");
   entries.push("100644 "+blob+"\t"+p+"\0");
  }
  git(["update-index","-z","--index-info"],Buffer.from(entries.join("")));
  const tree=out(["write-tree"]);requireCheck(publicationOid(tree),"Invalid prepared tree identity");
  const message=["MDSE: reconcile offline engineering proposal","","Source proposal: "+head,"Common fork: "+report.fork,"Target base: "+target,"Reconciliation SHA-256: "+approvedSha,...report.remaps.map(r=>"Provisional "+r.uid+" "+r.oldId+" -> "+r.newId)].join("\n")+"\n";
  const commit=out(["commit-tree",tree,"-p",target],Buffer.from(message));requireCheck(publicationOid(commit),"Invalid prepared commit identity");
  const check=await validateVaultPublication(repo,target,commit,policy);
  if(check.status!=="checks-pass")return {status:"held",check,authorizesMerge:false};
  return {status:"prepared-for-review",commit,report,check,authorizesMerge:false};
 }finally{rmSync(temp,{recursive:true,force:true});}
}

async function main(){
 const [repo,target,head,policyFile,approvedSha,...extra]=process.argv.slice(2);
 requireCheck(repo&&target&&head&&policyFile&&!extra.length,"Usage: node scripts/reconcile-vault-publication.mjs <private-vault-repo> <fresh-target-sha> <offline-head-sha> <independent-policy.json> [approved-plan-sha256]");
 const file=realpathSync(policyFile),root=realpathSync(repo),rel=path.relative(root,file);
 requireCheck(rel&&(path.isAbsolute(rel)||rel===".."||rel.startsWith(".."+path.sep))&&statSync(file).isFile()&&statSync(file).size<=65536,"Independent policy required outside vault");
 const policy=JSON.parse(readFileSync(file,"utf8"));
 const result=approvedSha?await prepareOfflinePublication(repo,target,head,policy,approvedSha):(await planOfflinePublication(repo,target,head,policy)).report;
 console.log(JSON.stringify(result,null,2));if(result.status==="held")process.exitCode=2;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href)main().catch(()=>{console.error("MDSE offline reconciliation held. Check pinned inputs, independent policy, byte representation and approved preview privately.");process.exitCode=1;});
