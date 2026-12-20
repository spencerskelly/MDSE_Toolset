// Private retained pre-merge concurrency observation. Historical request
// visibility is an observation, not a lock or a claim of all remote work.
import {createHash} from "node:crypto";
import {readPreMergeEvidence} from "./release-evidence.mjs";
import {inspectCompetingEcoRequests,inspectPinnedRequestFootprints,compareBranchFootprints} from "./release-eco-concurrency.mjs";
const ensure=(ok,msg)=>{if(!ok)throw Error(msg);};
const canonical=x=>JSON.stringify(x,null,2)+"\n";
const hash=(domain,x)=>createHash("sha256").update(domain+"\0").update(canonical(x)).digest("hex");
const digest=s=>typeof s==="string"&&/^[a-f0-9]{64}$/.test(s);
const timestamp=s=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s;
const maxBytes=256*1024;
function build({expected,preText,preDigest,repo},requests,observedAt){
 const pre=readPreMergeEvidence(preText,preDigest,expected);
 ensure(timestamp(observedAt)&&Date.parse(observedAt)>=Date.parse(pre.observedAt),"Concurrency observation precedes review evidence");
 ensure(Array.isArray(requests)&&requests.length>0&&requests.length<=100,"Invalid retained request inventory");
 const refs=requests.map(r=>({requestId:r.requestId,sourceBranch:r.sourceBranch,head:r.head})).sort((a,b)=>a.requestId-b.requestId);
 const own=refs.find(r=>r.requestId===pre.binding.requestId);
 ensure(own&&own.head===pre.binding.sourceHead&&own.sourceBranch===pre.sourceBranch,"Selected concurrency request differs from pre-merge evidence");
 const branches=inspectPinnedRequestFootprints(repo,pre.binding.baseline,refs);
 const selected=branches.find(r=>r.requestId===own.requestId);
 const compared=compareBranchFootprints(selected,branches.filter(r=>r!==selected));
 const counts={requests:branches.length,overlaps:compared.overlaps.length,ecoCollisions:compared.ecoCollisions.length,branchFindings:branches.reduce((n,b)=>n+b.findings.length,0),unclassifiedPaths:branches.reduce((n,b)=>n+b.unclassified.length,0),staleBaselines:branches.filter(b=>!b.baselineCurrent).length,comparisonFindings:compared.findings.length};
 const body={schema:1,kind:"pre-merge-concurrency-observation",binding:pre.binding,preMergeSha256:preDigest,observedAt,requests:refs,counts,footprintSha256:hash("MDSE pinned concurrency footprints v1",{branches,...compared}),scope:"visible-open-requests-targeting-main",complete:false,allRemoteBranchesInspected:false,authorizesWrite:false,authorizesMerge:false,authorizesRelease:false,authorizesEcoClosure:false};
 const sha256=hash("MDSE private pre-merge concurrency evidence v1",body),text=canonical({body,sha256});
 ensure(Buffer.byteLength(text)<=maxBytes,"Concurrency evidence exceeds supported size");
 return {text,sha256,body};
}
/** Only this capture path observes the host; the caller provisions the
 * independently approved transport and the protected-base evidence. */
export async function capturePreMergeConcurrency(input,{clock=()=>new Date().toISOString()}={}){
 readPreMergeEvidence(input.preText,input.preDigest,input.expected);
 const observation=await inspectCompetingEcoRequests(input),observedAt=clock();
 const r=build(input,observation.branches,observedAt);
 ensure(r.body.footprintSha256===hash("MDSE pinned concurrency footprints v1",{branches:observation.branches,overlaps:observation.overlaps,ecoCollisions:observation.ecoCollisions,findings:observation.findings}),"Pinned footprint replay differs from observation");
 return {text:r.text,sha256:r.sha256};
}
/** Replay historical refs using trusted Git objects. Requires independent
 * retained digest; cannot prove historical host visibility or observation time. */
export function readPreMergeConcurrency(text,expectedDigest,input){
 ensure(typeof text==="string"&&Buffer.byteLength(text)<=maxBytes&&digest(expectedDigest),"Invalid retained concurrency bytes or reference");
 let raw;try{raw=JSON.parse(text);}catch{throw Error("Invalid concurrency JSON");}
 const r=build(input,raw?.body?.requests,raw?.body?.observedAt);
 ensure(r.sha256===expectedDigest&&r.text===text,"Concurrency evidence differs from retained reference or pinned objects");
 return r.body;
}
