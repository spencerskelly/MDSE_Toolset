// Candidate private pre-merge observation records, not release authority.
// Pure serialization and validation only: no network, file writes or merge actions.
import {createHash} from "node:crypto";

const ensure=(ok,msg)=>{if(!ok)throw Error(msg);};
const id=n=>Number.isSafeInteger(n)&&n>0;
const oid=s=>typeof s==="string"&&/^[a-f0-9]{40}$/.test(s);
const digest=s=>typeof s==="string"&&/^[a-f0-9]{64}$/.test(s);
const hostname=s=>typeof s==="string"&&s.length<=253&&s.includes(".")&&s.split(".").every(x=>x.length<=63&&/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(x));
const timestamp=s=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s;
const branch=s=>typeof s==="string"&&/^[A-Za-z0-9][A-Za-z0-9._/-]{0,180}$/.test(s)&&!s.includes("..")&&!s.includes("//")&&!s.endsWith("/")&&!s.split("/").some(x=>x.startsWith(".")||x.endsWith(".lock")||x.endsWith("."))&&!/^(main|master|trunk|release|production)(\/|$)/i.test(s);
const name=s=>typeof s==="string"&&s.length>0&&s.length<=200&&!/[\x00-\x1f\x7f]/.test(s);
const list=x=>Array.isArray(x)&&x.length>0&&x.length<=100;
const unique=x=>new Set(x).size===x.length;
const sorted=x=>[...x].sort((a,b)=>a-b);
const shape=(x,keys)=>x!==null&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const canonical=x=>JSON.stringify(x,null,2)+"\n";
const hash=body=>createHash("sha256").update("MDSE private pre-merge evidence v1\0","utf8").update(canonical(body),"utf8").digest("hex");
const MAX_BYTES=256*1024;
const bindingKeys=["provider","host","projectId","observerId","requestId","baseline","sourceHead"];
function binding(x){
 ensure(shape(x,bindingKeys)&&["github","gitlab"].includes(x.provider)&&hostname(x.host)&&id(x.projectId)&&id(x.observerId)&&id(x.requestId)&&oid(x.baseline)&&oid(x.sourceHead)&&x.baseline!==x.sourceHead,"Invalid expected observation binding");
 return Object.fromEntries(bindingKeys.map(k=>[k,x[k]]));
}
function normalizedDetails(provider,x,sourceHead,authorId){
 if(provider==="github"){
  ensure(shape(x,["reviews","checks"])&&list(x.reviews)&&list(x.checks),"Invalid GitHub evidence details");
  ensure(x.reviews.every(r=>shape(r,["id","userId","commit"])&&id(r.id)&&id(r.userId)&&r.userId!==authorId&&r.commit===sourceHead),"Invalid exact-head review observation");
  ensure(unique(x.reviews.map(r=>r.id))&&unique(x.reviews.map(r=>r.userId)),"Duplicate review observation");
  ensure(x.checks.every(c=>shape(c,["name","id","appId"])&&name(c.name)&&id(c.id)&&id(c.appId))&&unique(x.checks.map(c=>c.id))&&unique(x.checks.map(c=>c.name+"\0"+c.appId)),"Invalid or duplicate check observation");
  return {reviews:x.reviews.map(r=>({id:r.id,userId:r.userId,commit:r.commit})).sort((a,b)=>a.id-b.id),checks:x.checks.map(c=>({name:c.name,id:c.id,appId:c.appId})).sort((a,b)=>a.id-b.id)};
 }
 ensure(shape(x,["pipelineId","rules"])&&id(x.pipelineId)&&list(x.rules),"Invalid GitLab evidence details");
 ensure(x.rules.every(r=>shape(r,["id","required","approvers"])&&id(r.id)&&id(r.required)&&list(r.approvers)&&r.approvers.every(u=>id(u)&&u!==authorId)&&unique(r.approvers)&&r.approvers.length>=r.required)&&unique(x.rules.map(r=>r.id)),"Invalid or duplicate approval rule observation");
 return {pipelineId:x.pipelineId,rules:x.rules.map(r=>({id:r.id,required:r.required,approvers:sorted(r.approvers)})).sort((a,b)=>a.id-b.id)};
}
const bodyKeys=["schema","kind","binding","targetBranch","sourceBranch","authorId","observedAt","details","reviewCommitIdsObserved","exactApprovedShaAttested","authorizesWrite","authorizesMerge","authorizesRelease"];
function normalizeBody(x){
 ensure(shape(x,bodyKeys)&&x.schema===1&&x.kind==="pre-merge-observation"&&x.targetBranch==="main"&&branch(x.sourceBranch)&&id(x.authorId)&&timestamp(x.observedAt),"Invalid pre-merge observation record");
 const b=binding(x.binding);
 ensure(x.reviewCommitIdsObserved===(b.provider==="github")&&x.exactApprovedShaAttested===false&&x.authorizesWrite===false&&x.authorizesMerge===false&&x.authorizesRelease===false,"Evidence cannot grant or attest authority");
 return {schema:1,kind:"pre-merge-observation",binding:b,targetBranch:"main",sourceBranch:x.sourceBranch,authorId:x.authorId,observedAt:x.observedAt,details:normalizedDetails(b.provider,x.details,b.sourceHead,x.authorId),reviewCommitIdsObserved:b.provider==="github",exactApprovedShaAttested:false,authorizesWrite:false,authorizesMerge:false,authorizesRelease:false};
}
/** Expected binding must come from the independently configured host and the
 * explicit review request, not from the observed response. observedAt is the
 * host's observation-completion UTC time, not a provider-certified timestamp. */
export function buildPreMergeEvidence(expected,identity,observation,observedAt){
 const b=binding(expected),o=observation;
 ensure(identity?.schema===1&&identity.authorizesWrite===false&&identity.authorizesMerge===false&&["provider","host","projectId","baseline"].every(k=>identity[k]===b[k])&&identity.userId===b.observerId,"Observer identity or baseline mismatch");
 ensure(o?.schema===1&&o.status==="observations-match"&&o.authorizesWrite===false&&o.authorizesMerge===false&&(!Object.hasOwn(o,"authorizesRelease")||o.authorizesRelease===false)&&["provider","host","projectId","baseline","sourceHead"].every(k=>o[k]===b[k]),"Provider observation or exact head mismatch");
 ensure((b.provider==="github"?o.number:o.iid)===b.requestId,"Review request mismatch");
 if(b.provider==="gitlab")ensure(o.approvalBoundToExactSha===false,"GitLab exact-SHA limitation missing");
 const details=b.provider==="github"?{reviews:o.reviews,checks:o.checks}:{pipelineId:o.pipelineId,rules:o.rules};
 const body=normalizeBody({schema:1,kind:"pre-merge-observation",binding:b,targetBranch:"main",sourceBranch:o.sourceBranch,authorId:o.authorId,observedAt,details,reviewCommitIdsObserved:b.provider==="github",exactApprovedShaAttested:false,authorizesWrite:false,authorizesMerge:false,authorizesRelease:false});
 const sha256=hash(body),text=canonical({body,sha256});
 ensure(Buffer.byteLength(text)<=MAX_BYTES,"Evidence exceeds supported size");
 return {text,sha256};
}
/** Requires a separately retained expected digest and target binding.
 * Re-encoding rejects ambiguous JSON, duplicate keys and noncanonical bytes.
 * This proves integrity relative to that digest, never authenticity. */
export function readPreMergeEvidence(text,expectedDigest,expected){
 ensure(typeof text==="string"&&Buffer.byteLength(text)<=MAX_BYTES&&digest(expectedDigest),"Missing or invalid retained evidence digest or bytes");
 let raw;try{raw=JSON.parse(text);}catch{throw Error("Invalid evidence JSON");}
 ensure(shape(raw,["body","sha256"])&&raw.sha256===expectedDigest,"Evidence digest differs from retained reference");
 const body=normalizeBody(raw.body);
 ensure(canonical(body.binding)===canonical(binding(expected)),"Evidence target or review binding mismatch");
 ensure(hash(body)===expectedDigest&&canonical({body,sha256:expectedDigest})===text,"Evidence bytes or digest mismatch");
 return body;
}
