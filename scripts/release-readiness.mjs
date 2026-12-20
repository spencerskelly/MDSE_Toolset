// Private coordinated release review. The report cannot grant release authority.
// The pre-merge concurrency observation is deliberately not manufactured from
// a post-merge request list. All local checks re-read exact trusted Git objects.
import {createHash} from "node:crypto";
import {readReleaseDisposition,prepareReleaseDisposition} from "./release-disposition.mjs";
import {validateVaultPublication,readImpactSnapshots} from "./validate-vault-publication.mjs";
import {analyzeImpactSnapshots} from "./release-impact-review.mjs";
import {reviewEcoScopeSnapshots} from "./release-eco-scope.mjs";
import {reviewEcoAssignments} from "./release-eco-accountability.mjs";
import {readReleaseIdentityRegistry} from "./release-post-merge.mjs";
import {reviewFlowContinuitySnapshots} from "./release-flow-continuity.mjs";
import {prepareErpHandoffReview} from "./release-erp-review.mjs";
import {readPreMergeConcurrency} from "./release-concurrency-evidence.mjs";
import {readPostMergeEvidence} from "./release-post-merge.mjs";

const ensure=(ok,msg)=>{if(!ok)throw Error(msg);};
const canonical=x=>JSON.stringify(x,null,2)+"\n";
const digest=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const hash=(domain,text)=>createHash("sha256").update(domain+"\0").update(text).digest("hex");
const maxBytes=16*1024*1024;
const timestamp=s=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s;
const requiredHolds=[
 ["effective-host-policy","Independent effective host policy and exact approved change not established"],
 ["concurrency-coverage","Unsubmitted work, invisible requests, post-observation races and cross-branch flow continuity not qualified"],
 ["aoe-completeness","Selective model traversal is not complete engineering impact qualification"],
 ["live-accountability","Current host membership and completed work not attested"],
 ["external-documents","External files and affected engineering evidence not qualified"],
 ["erp-applicability-and-mapping","ERP applicability, import mapping and reconciliation not established"],
 ["production-qualification","Native platform, security and live-provider acceptance outstanding"]
];
function policyCopy(p){
 ensure(p&&Object.keys(p).sort().join(",")==="extensions,roots,schema"&&p.schema===1&&Array.isArray(p.roots)&&p.roots.length>0&&p.roots.length<=100&&p.roots.every(x=>typeof x==="string"&&x.length<=200)&&Array.isArray(p.extensions)&&p.extensions.length>0&&p.extensions.length<=30&&p.extensions.every(x=>typeof x==="string"&&x.length<=30),"Independent publication policy required");
 return {schema:1,roots:[...p.roots],extensions:[...p.extensions]};
}
/** Re-run local checks. Invalid foundational evidence throws rather than
 * producing a report for the wrong change. Failed individual inspections
 * remain visible and independent checks continue. No raw exception strings,
 * credentials, private drafts, file writes or live network calls. */
export async function prepareReleaseReadiness(input,dispositionText,dispositionDigest,{publicationPolicy,assessedAt,concurrency}={}){
 ensure(digest(dispositionDigest),"Independent disposition digest required");
 const d=readReleaseDisposition(dispositionText,dispositionDigest,input);
 const verified=prepareReleaseDisposition({...input,preparedAt:d.preparedAt});
 ensure(verified.text===dispositionText&&verified.sha256===dispositionDigest,"Disposition differs from inspected release");
 ensure(timestamp(assessedAt)&&Date.parse(assessedAt)>=Date.parse(d.preparedAt),"Invalid assessment time");
 const policy=policyCopy(publicationPolicy),checks=[],details={};
 const add=(name,state,findings,summary)=>checks.push({name,state,findings,summary});
 async function evaluate(name,run,summary){
  try{
   const value=await run(),result=summary(value);
   ensure(Number.isSafeInteger(result.findings)&&result.findings>=0,"Invalid review summary");
   // Explicitly prevent a newly introduced helper from changing authority.
   ensure(value.authorizesRelease!==true&&value.authorizesMerge!==true&&value.authorizesEcoClosure!==true&&value.authorizesErpWrite!==true&&value.authorizesErpHandoff!==true,"Unexpected authority claim");
   details[name]=value;add(name,result.findings?"findings":"no-findings-in-scope",result.findings,result.summary);
   return value;
  }catch{add(name,"unable-to-assess",null,"Inspection unavailable or invalid; resolve and repeat.");return null;}
 }
 add("retained-record-consistency","no-findings-in-scope",0,"Disposition and both linked evidence records revalidated against pinned Git objects; archive retention and authenticity not established here.");
 await evaluate("publication-integrity",()=>validateVaultPublication(input.repo,d.binding.baseline,d.binding.sourceHead,policy),r=>({findings:r.problemCount,summary:r.status==="checks-pass"?"Introduced source commits checked against independent publication scope.":"Publication or governed identity findings require review."}));
 let snapshots;
 try{snapshots=readImpactSnapshots(input.repo,d.binding.baseline,d.releasedCommit);}
 catch{add("snapshot-inventory","unable-to-assess",null,"Pinned model snapshot inspection unavailable.");}
 if(snapshots){
  add("snapshot-inventory",snapshots.problems.length?"findings":"no-findings-in-scope",snapshots.problems.length,"Exact endpoint tree and Markdown inventory read.");
  const impact=await evaluate("area-of-effect",()=>analyzeImpactSnapshots(snapshots),r=>({findings:r.diagnostics.length+r.unclassified.length,summary:r.affected.length+" affected governed identities; selective traversal only."}));
  const scope=await evaluate("eco-scope",()=>reviewEcoScopeSnapshots(snapshots,{ecoUid:d.ecoUid,ecoNumber:d.ecoNumber,ecoPath:d.ecoPath}),r=>({findings:r.findings.length+r.overlaps.length+r.extraTargets.length+r.unclassified.length+r.changed.filter(x=>x.review!=="driven").length,summary:r.changed.length+" changed governed identities; "+r.targets.length+" driven targets."}));
  if(scope){
   await evaluate("eco-accountability",()=>{
    const reg=readReleaseIdentityRegistry(input.repo,d.binding.baseline,d.binding.provider);
    return {...reviewEcoAssignments(snapshots.after.get(d.ecoPath),scope,reg.text,d.binding),registryBlob:reg.blob};
   },r=>({findings:r.findings.length,summary:r.rows.length+" responsible-person assignments checked against pinned registry."}));
  }else add("eco-accountability","not-assessed",null,"Requires ECO scope review.");
  await evaluate("flow-continuity",()=>reviewFlowContinuitySnapshots(snapshots),r=>({findings:r.findings.length+r.rows.reduce((n,x)=>n+x.issues.length,0),summary:r.rows.length+" saved flow records reviewed; private drafts excluded."}));
 }else for(const name of ["area-of-effect","eco-scope","eco-accountability","flow-continuity"])add(name,"not-assessed",null,"Requires pinned snapshot inventory.");
 await evaluate("erp-handoff",()=>{
  const r=prepareErpHandoffReview(input,dispositionText,dispositionDigest);
  return {...JSON.parse(r.text).body,inventorySha256:r.sha256};
 },r=>({findings:r.rows.filter(x=>!["eco-tracking-review","erp-part-review"].includes(x.review)).length,summary:r.rows.length+" endpoint changes classified; ERP applicability not assessed."}));
 if(concurrency===undefined)add("pre-merge-concurrency","not-assessed",null,"Independently retained pre-merge concurrency evidence not supplied.");
 else await evaluate("pre-merge-concurrency",()=>{
  const r=readPreMergeConcurrency(concurrency.text,concurrency.sha256,input);
  const post=readPostMergeEvidence(input.postText,input.postDigest,input.expected,input.preText,input.preDigest);
  ensure(Date.parse(r.observedAt)<Date.parse(post.mergedAt),"Concurrency observation is not before merge");
  return {...r,concurrencySha256:concurrency.sha256};
 },r=>({findings:r.counts.overlaps+r.counts.ecoCollisions+r.counts.branchFindings+r.counts.unclassifiedPaths+r.counts.staleBaselines+r.counts.comparisonFindings,summary:r.counts.requests+" visible requests replayed from retained pre-merge evidence; incomplete remote coverage."}));
 for(const [name,summary] of requiredHolds)add(name,"not-assessed",null,summary);
 const body={schema:1,kind:"release-readiness-review",binding:d.binding,ecoNumber:d.ecoNumber,ecoUid:d.ecoUid,releasedCommit:d.releasedCommit,preMergeSha256:d.preMergeSha256,postMergeSha256:d.postMergeSha256,dispositionSha256:dispositionDigest,scopeSha256:d.scopeSha256,policy:d.policy,publicationPolicySha256:hash("MDSE independent publication policy v1",canonical(policy)),assessedAt,checks,details,status:"held-for-release-authority",complete:false,authorizesWrite:false,authorizesMerge:false,authorizesRelease:false,authorizesEcoClosure:false,authorizesErpHandoff:false,authorizesErpWrite:false};
 const sha256=hash("MDSE private release readiness review v1",canonical(body)),text=canonical({body,sha256});
 ensure(Buffer.byteLength(text)<=maxBytes,"Release review exceeds supported size; split evaluation");
 return {text,sha256};
}
/** Rebuild the report instead of accepting caller-supplied check results. */
export async function verifyReleaseReadiness(text,expectedDigest,input,dispositionText,dispositionDigest,options){
 ensure(typeof text==="string"&&Buffer.byteLength(text)<=maxBytes&&digest(expectedDigest),"Invalid release review bytes or digest");
 const r=await prepareReleaseReadiness(input,dispositionText,dispositionDigest,options);
 ensure(r.sha256===expectedDigest&&r.text===text,"Release review differs from independently inspected evidence");
 return JSON.parse(r.text).body;
}
