// Review-only accountability checks. Registered codes are assignments,
// not proof that a person performed work, signed, or approved release.
import MDSE from "../tools/core/src/mdse_core.js";
import {parseGithubRegistry} from "./github-workspace.mjs";
import {parseGitlabRegistry} from "./gitlab-workspace.mjs";
import {readReleaseIdentityRegistry} from "./release-post-merge.mjs";
import {inspectEcoReleaseScope} from "./release-eco-scope.mjs";
import {readReleaseDisposition} from "./release-disposition.mjs";
import {readImpactSnapshots} from "./validate-vault-publication.mjs";
const ensure=(ok,msg)=>{if(!ok)throw Error(msg);};
const key=s=>String(s).normalize("NFKC").toUpperCase();
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const code=s=>typeof s==="string"&&/^[a-z][a-z-]{12}$/.test(s);
const header="| Item | Action | From | To | Responsible |";
const divider="|---|---|---|---|---|";
const actions=new Set(["Alter (CL1)","Alter (CL2)","Adjust usage"]);
function registry(raw,b){
 ensure(b&&["github","gitlab"].includes(b.provider)&&typeof b.host==="string"&&Number.isSafeInteger(b.projectId)&&b.projectId>0,"Independent provider binding required");
 return b.provider==="github"?parseGithubRegistry(raw,{host:b.host,repositoryId:b.projectId}):parseGitlabRegistry(raw,{host:b.host,projectId:b.projectId});
}
export function reviewEcoAssignments(ecoText,scope,registryText,binding){
 ensure(typeof ecoText==="string"&&scope?.eco&&Array.isArray(scope.targets)&&Array.isArray(scope.changed)&&typeof registryText==="string","Invalid assignment review input");
 const authors=registry(registryText,binding),byCode=new Map();
 for(const a of authors){
  byCode.set(a.code,{userId:a.userId,active:a.active,historical:false});
  for(const c of a.previousCodes)byCode.set(c,{userId:a.userId,active:a.active,historical:true});
 }
 const n=MDSE.parse(ecoText),findings=[],rows=[],seen=new Set();
 const add=(code,detail="")=>findings.push({code,detail});
 ensure(n.meta.type==="Info"&&n.meta.subtype==="change"&&n.meta.uid===scope.eco.uid&&n.meta.ecoNumber===scope.eco.number,"ECO assignment scope mismatch");
 const ownerKeys=n.text.slice(4,n.fmBlockEnd).split("\n").filter(l=>/^\s*["']?owner["']?\s*:/i.test(l));
 function assignment(value,context){
  if(!code(value)){add("INVALID_AUTHOR_CODE",context);return {code:typeof value==="string"?value:"",userId:null,state:"invalid"};}
  const a=byCode.get(value);
  if(!a){add("UNKNOWN_AUTHOR_CODE",context);return {code:value,userId:null,state:"unknown"};}
  const state=!a.active?"inactive":a.historical?"historical-code":"registered-active";
  if(state!=="registered-active")add(state==="inactive"?"INACTIVE_AUTHOR":"HISTORICAL_AUTHOR_CODE",context);
  return {code:value,userId:a.userId,state};
 }
 const owner=ownerKeys.length===1&&ownerKeys[0].startsWith("owner:")?assignment(n.meta.owner,"ECO owner"):(add("MISSING_OR_AMBIGUOUS_OWNER"),{code:"",userId:null,state:"invalid"});
 const sections=n.h2.filter(([,h])=>h==="## Items");
 const targets=new Map();
 for(const x of scope.targets){
  const k=key(x.path.split("/").pop().replace(/\.md$/i,"")),list=targets.get(k)??[];list.push(x);targets.set(k,list);
 }
 if(sections.length!==1)add("MISSING_OR_AMBIGUOUS_ITEMS_TABLE");
 else{
  const i=n.h2.findIndex(([offset])=>offset===sections[0][0]),end=n.h2[i+1]?.[0]??n.text.length;
  const lines=n.text.slice(sections[0][0],end).split("\n").slice(1).map(s=>s.trim()).filter(Boolean);
  if(lines[0]!==header||lines[1]!==divider||lines.length<3||lines.length>1002)add("UNSUPPORTED_ITEMS_TABLE");
  else for(const line of lines.slice(2)){
   // Only the current generated table representation. The link's alias pipe
   // is consumed as part of the first cell, not a separate table column.
   const m=/^\|\s*\[\[([^\[\]|#\r\n]+)(?:\|[^\[\]|\r\n]+)?\]\]\s*\|\s*([^|]*)\|\s*([^|]*)\|\s*([^|]*)\|\s*([^|]*)\|\s*$/.exec(line);
   if(!m){add("MALFORMED_ITEM_ROW");continue;}
   const [,target,action,from,to,person]=m.map(x=>x.trim()),matches=targets.get(key(target))??[];
   if(matches.length!==1){add(matches.length?"AMBIGUOUS_ITEM_TARGET":"ITEM_NOT_IN_DRIVES",target);continue;}
   const item=matches[0];
   if(seen.has(key(item.uid))){add("DUPLICATE_ITEM_ASSIGNMENT",item.path);continue;}
   seen.add(key(item.uid));
   if(!actions.has(action))add("UNSUPPORTED_ECO_ACTION",item.path);
   const responsible=assignment(person,item.path);
   rows.push({targetUid:item.uid,targetPath:item.path,partNumber:item.partNumber,revision:item.revision,action,from,to,responsible});
  }
 }
 for(const target of scope.targets)if(!seen.has(key(target.uid)))add("DRIVE_WITHOUT_RESPONSIBLE_ITEM",target.path);
 for(const item of scope.changed)if(item.requiredPartDrive&&!seen.has(key(item.uid)))add("CHANGED_PART_WITHOUT_ASSIGNMENT",item.after?.path??item.before?.path??item.uid);
 return {schema:1,kind:"eco-accountability-review",eco:scope.eco,owner,rows:rows.sort((a,b)=>cmp(a.targetUid,b.targetUid)),findings:findings.sort((a,b)=>cmp(JSON.stringify(a),JSON.stringify(b))),status:"held-for-accountability-review",liveMembershipVerified:false,authorizesRelease:false,authorizesEcoClosure:false};
}
export function inspectEcoAccountability(input,dispositionText,dispositionDigest){
 const d=readReleaseDisposition(dispositionText,dispositionDigest,input),scope=inspectEcoReleaseScope(input,dispositionText,dispositionDigest);
 const registry=readReleaseIdentityRegistry(input.repo,d.binding.baseline,d.binding.provider);
 const snapshots=readImpactSnapshots(input.repo,d.binding.baseline,d.releasedCommit);
 const result=reviewEcoAssignments(snapshots.after.get(d.ecoPath),scope,registry.text,d.binding);
 return {...result,base:d.binding.baseline,head:d.releasedCommit,registryBlob:registry.blob,dispositionSha256:dispositionDigest,scopeFindings:scope.findings};
}
