// Review-only signed workstation binding policy. No filesystem, CLI launch,
// token handling, trust-anchor discovery, signing or write authority here.
import {createHash,verify} from "node:crypto";
const assert=(ok,code)=>{if(!ok)throw Object.assign(Error(code),{diagnosticCode:code});};
const keys=(obj,names)=>obj&&typeof obj==="object"&&!Array.isArray(obj)&&Object.keys(obj).sort().join(",")===names;
const numeric=n=>Number.isSafeInteger(n)&&n>0;
const digest=b=>createHash("sha256").update(b).digest("hex");
const hex=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const uid=v=>typeof v==="string"&&/^\d{17}[a-z-]{13}$/.test(v);
const author=v=>typeof v==="string"&&/^[a-z][a-z-]{12}$/.test(v);
const enrollment=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{12,100}$/.test(v);
const host=v=>typeof v==="string"&&v.includes(".")&&v.split(".").every(x=>/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(x));
const repo=v=>typeof v==="string"&&v.split("/").length===2&&v.split("/").every(x=>/^[A-Za-z0-9_.-]+$/.test(x)&&x!=="."&&x!=="..");
const date=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
const rootIdentity=v=>typeof v==="string"&&/^\d+:[1-9]\d*$/.test(v);
const providerValid=p=>p?.provider==="github"?keys(p,"host,provider,repository,repositoryId,schema")&&p.schema===1&&host(p.host)&&repo(p.repository)&&numeric(p.repositoryId):p?.provider==="gitlab"&&keys(p,"host,projectId,provider,schema")&&p.schema===1&&host(p.host)&&numeric(p.projectId);
const expectedValid=e=>keys(e,"authorCode,enrollmentId,schema,userId,vaultUid")&&e.schema===1&&uid(e.vaultUid)&&author(e.authorCode)&&enrollment(e.enrollmentId)&&numeric(e.userId);
const project=p=>p.provider==="github"?p.repositoryId:p.projectId;
/** Independent reviewer supplies public key, exact manifest digest and pins,
 * plus a fresh binding observation obtained in the current review process.
 * A caller-supplied key/time/observation is not independent IT trust. */
export function reviewSignedWorkspaceBinding({manifestBytes,signature,policy,observation,now}){
 const result={schema:"mdse-signed-workstation-review/1",status:"held",signatureVerified:false,bindingMatches:false,installationTrustVerified:false,authorizesWrite:false,authorizesMerge:false,productionQualified:false,holds:[]};
 try{
  assert(policy?.purpose==="candidate-review-only"&&policy.publicKey?.type==="public"&&policy.publicKey.asymmetricKeyType==="ed25519"&&hex(policy.manifestSha256)&&rootIdentity(policy.rootIdentity)&&hex(policy.policyHash)&&hex(policy.markerHash),"independent-review-pins-required");
  assert(now instanceof Date&&Number.isFinite(now.getTime()),"explicit-review-clock-required");
  assert(Buffer.isBuffer(manifestBytes)&&manifestBytes.length>0&&manifestBytes.length<=16384&&Buffer.isBuffer(signature)&&signature.length===64,"invalid-signature-input");
  assert(digest(manifestBytes)===policy.manifestSha256,"manifest-digest-mismatch");
  assert(verify(null,manifestBytes,policy.publicKey,signature),"signature-invalid");
  let m;try{m=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(manifestBytes));}catch{assert(false,"invalid-manifest-json");}
  assert(keys(m,"expiresAt,issuedAt,markerHash,policyHash,provider,purpose,rootIdentity,schema,expected".split(",").sort().join(",")),"invalid-manifest-fields");
  assert(Buffer.from(JSON.stringify(m)).equals(manifestBytes),"noncanonical-manifest-bytes");
  assert(m.schema==="mdse-workstation-binding-candidate/1"&&m.purpose==="candidate-review-only"&&providerValid(m.provider)&&expectedValid(m.expected),"invalid-manifest-scope");
  assert(rootIdentity(m.rootIdentity)&&hex(m.policyHash)&&hex(m.markerHash)&&m.rootIdentity===policy.rootIdentity&&m.policyHash===policy.policyHash&&m.markerHash===policy.markerHash,"independent-pin-mismatch");
  assert(date(m.issuedAt)&&date(m.expiresAt)&&Date.parse(m.expiresAt)>Date.parse(m.issuedAt)&&Date.parse(m.expiresAt)-Date.parse(m.issuedAt)<=30*86400000&&now.getTime()>=Date.parse(m.issuedAt)&&now.getTime()<Date.parse(m.expiresAt),"expired-or-invalid-review-window");
  result.signatureVerified=true;
  const o=observation,e=m.expected,p=m.provider;
  assert(o?.schema===1&&o.status==="binding-observed"&&o.authorizesWrite===false&&o.authorizesMerge===false&&o.productionQualified===false,"read-only-binding-observation-required");
  assert(o.provider===p.provider&&o.host===p.host&&o.projectId===project(p)&&o.userId===e.userId&&o.authorCode===e.authorCode&&o.vaultUid===e.vaultUid&&o.enrollmentId===e.enrollmentId&&o.rootIdentity===m.rootIdentity&&o.policyHash===m.policyHash&&o.markerHash===m.markerHash,"observed-binding-mismatch");
  assert(typeof o.baseline==="string"&&/^[a-f0-9]{40}$/.test(o.baseline)&&typeof o.head==="string"&&/^[a-f0-9]{40}$/.test(o.head),"missing-observed-commit-pins");
  result.bindingMatches=true;result.status="binding-matches-review-required";
  result.manifestSha256=policy.manifestSha256;
  result.holds.push("Actual IT signing-key provenance, installation ACLs, trusted clock, live provider authentication and fresh observation must be qualified","No desktop activation or permission to publish");
 }catch(e){result.holds.push(e?.diagnosticCode??"binding-review-failed");}
 return result;
}
