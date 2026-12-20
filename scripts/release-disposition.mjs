// Candidate disposition preparation; not an approval or closure operation.
// An independently reviewed scope must account for every endpoint tree change.
// ERP handoff and external authorization remain explicit holds.
import {createHash} from "node:crypto";
import MDSE from "../tools/core/src/mdse_core.js";
import {readPreMergeEvidence} from "./release-evidence.mjs";
import {readPostMergeEvidence,reconcileMergeCommit,inspectReleasedDelta} from "./release-post-merge.mjs";

const ensure=(ok,msg)=>{if(!ok)throw Error(msg);};
const oid=s=>typeof s==="string"&&/^[a-f0-9]{40}$/.test(s);
const digest=s=>typeof s==="string"&&/^[a-f0-9]{64}$/.test(s);
const zero="0".repeat(40);
const shape=(x,keys)=>x!==null&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const canonical=x=>JSON.stringify(x,null,2)+"\n";
const hash=(domain,x)=>createHash("sha256").update(domain+"\0").update(canonical(x)).digest("hex");
const maxBytes=1024*1024;
const safePath=s=>typeof s==="string"&&s.length<=1024&&(/^_ops\/Flows\/[A-Z0-9]+-\d{4}-\d{4,8}\.md$/.test(s)||(s.length>0&&s.length<=1024&&s.split("/").every(p=>p&&p!=="."&&p!==".."&&!/[\\<>:"|?*\x00-\x1f\x7f\ufffd]/.test(p)&&!/[. ]$/.test(p)&&!/^(\.git|\.obsidian|_ops)$/i.test(p)&&!/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(p))));
const timestamp=s=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s;
const token=s=>typeof s==="string"&&/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(s);
function ecoNumber(s){
 if(typeof s!=="string")return false;
 const m=/^ECO-(\d{2})(\d{2})(\d{2})(?:-(0[2-9]|[1-9]\d{1,3}))?$/.exec(s);
 if(!m)return false;
 const d=new Date(Date.UTC(2000+Number(m[1]),Number(m[2])-1,Number(m[3])));
 return d.getUTCFullYear()===2000+Number(m[1])&&d.getUTCMonth()===Number(m[2])-1&&d.getUTCDate()===Number(m[3]);
}
function normalizeChanges(rows){
 ensure(Array.isArray(rows)&&rows.length>0&&rows.length<=1000,"Invalid scope inventory");
 const seen=new Set(),aliases=new Map();
 const out=rows.map(x=>{
  ensure(shape(x,["path","status","oldMode","newMode","oldOid","newOid"])&&safePath(x.path)&&["A","M","D"].includes(x.status)&&oid(x.oldOid)&&oid(x.newOid),"Invalid scope entry");
  ensure(!seen.has(x.path),"Duplicate scope path");seen.add(x.path);
  const parts=x.path.split("/");
  for(let i=1;i<=parts.length;i++){
   const p=parts.slice(0,i).join("/"),k=p.normalize("NFKC").toUpperCase();
   ensure(!aliases.has(k)||aliases.get(k)===p,"Aliased scope path");aliases.set(k,p);
  }
  const old=x.oldMode==="100644"&&x.oldOid!==zero,newer=x.newMode==="100644"&&x.newOid!==zero;
  const absentOld=x.oldMode==="000000"&&x.oldOid===zero,absentNew=x.newMode==="000000"&&x.newOid===zero;
  ensure(x.status==="A"?absentOld&&newer:x.status==="D"?old&&absentNew:old&&newer&&x.oldOid!==x.newOid,"Unsupported scope change or file mode");
  return {path:x.path,status:x.status,oldMode:x.oldMode,newMode:x.newMode,oldOid:x.oldOid,newOid:x.newOid};
 });
 return out.sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
}
function normalizeScope(s){
 ensure(shape(s,["schema","ecoNumber","ecoUid","ecoPath","changes"])&&s.schema===1&&ecoNumber(s.ecoNumber)&&typeof s.ecoUid==="string"&&/^\d{17}[a-z-]{13}$/.test(s.ecoUid)&&safePath(s.ecoPath)&&s.ecoPath==="ECO/"+s.ecoNumber+".md","Invalid independent ECO scope");
 const changes=normalizeChanges(s.changes);
 ensure(changes.some(c=>c.path===s.ecoPath&&c.status!=="D"),"ECO note missing from reviewed scope");
 return {schema:1,ecoNumber:s.ecoNumber,ecoUid:s.ecoUid,ecoPath:s.ecoPath,changes};
}
function policyRef(p){
 ensure(shape(p,["id","version","sha256"])&&token(p.id)&&token(p.version)&&digest(p.sha256),"Independent policy reference required");
 return {id:p.id,version:p.version,sha256:p.sha256};
}
function validateEco(text,scope,sourceBranch){
 const fm=/^\uFEFF?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text);
 ensure(fm,"ECO frontmatter missing");
 for(const key of ["type","subtype","uid","id","ecoNumber","branch"]){
  const hits=fm[1].split(/\r?\n/).filter(x=>new RegExp("^\\s*[\"']?"+key+"[\"']?\\s*:","i").test(x));
  ensure(hits.length===1&&hits[0].startsWith(key+":"),"Ambiguous or missing ECO identity/branch");
 }
 const m=MDSE.parse(text).meta;
 ensure(m.type==="Info"&&m.subtype==="change"&&m.uid===scope.ecoUid&&/^ECO-\d{5}$/.test(m.id)&&m.ecoNumber===scope.ecoNumber&&m.branch===sourceBranch,"Released ECO identity or branch differs from reviewed scope");
}
function evidence(input){
 const {expected,preText,preDigest,postText,postDigest}=input;
 const pre=readPreMergeEvidence(preText,preDigest,expected),post=readPostMergeEvidence(postText,postDigest,expected,preText,preDigest);
 return {pre,post};
}
function bodyFor(input,preparedAt){
 const {post}=evidence(input),scope=normalizeScope(input.scope),policy=policyRef(input.policy);
 ensure(timestamp(preparedAt)&&Date.parse(preparedAt)>=Date.parse(post.observedAt),"Invalid disposition preparation time");
 return {schema:1,kind:"release-disposition-candidate",binding:post.binding,preMergeSha256:input.preDigest,postMergeSha256:input.postDigest,releasedCommit:post.mergeCommit,reviewedTree:post.proof.reviewedTree,ecoNumber:scope.ecoNumber,ecoUid:scope.ecoUid,ecoPath:scope.ecoPath,scopeSha256:hash("MDSE independent ECO scope v1",scope),policy,changeCount:scope.changes.length,preparedAt,disposition:"held-for-authority",erpHandoff:"not-assessed",exactApprovedShaAttested:false,authorizesWrite:false,authorizesMerge:false,authorizesRelease:false,authorizesEcoClosure:false,authorizesErpHandoff:false};
}
/** Scope and policy must be independently obtained by a trusted host. This
 * function does not establish their authenticity, inspect all ECO drives,
 * approve the change, close an ECO, or certify an ERP handoff. */
export function prepareReleaseDisposition(input){
 const {post}=evidence(input),scope=normalizeScope(input.scope);
 const proof=reconcileMergeCommit(input.repo,post.binding.baseline,post.binding.sourceHead,post.mergeCommit,post.protectedTip);
 ensure(canonical(proof)===canonical(post.proof),"Current trusted Git objects differ from retained merge proof");
 const actual=inspectReleasedDelta(input.repo,post.binding.baseline,post.mergeCommit,scope.ecoPath);
 ensure(canonical(normalizeChanges(actual.changes))===canonical(scope.changes),"Released delta differs from independently reviewed scope");
 validateEco(actual.ecoText,scope,post.sourceBranch);
 const body=bodyFor(input,input.preparedAt),sha256=hash("MDSE release disposition candidate v1",body);
 return {text:canonical({body,sha256}),sha256};
}
/** Read-only record consistency check. Does not re-observe Git or confer trust. */
export function readReleaseDisposition(text,expectedDigest,input){
 ensure(typeof text==="string"&&Buffer.byteLength(text)<=maxBytes&&digest(expectedDigest),"Invalid disposition bytes or reference");
 let raw;try{raw=JSON.parse(text);}catch{throw Error("Invalid disposition JSON");}
 const body=bodyFor(input,raw?.body?.preparedAt);
 ensure(raw?.sha256===expectedDigest&&hash("MDSE release disposition candidate v1",body)===expectedDigest&&canonical({body,sha256:expectedDigest})===text,"Disposition bytes, references or authority flags differ");
 return body;
}
