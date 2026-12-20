// Administrative host boundary for the private release-review workflow.
// No Git/provider mutation or report import as release authority.
import fs from "node:fs";
import path from "node:path";
import {pathToFileURL} from "node:url";
import {openReleaseArchive} from "./release-archive.mjs";
import {prepareReleaseReadiness} from "./release-readiness.mjs";
const ensure=(ok,msg)=>{if(!ok)throw Error(msg);};
const digest=s=>typeof s==="string"&&/^[a-f0-9]{64}$/.test(s);
const required=["schema","expected","preDigest","postDigest","dispositionDigest","scope","policy","publicationPolicy","assessedAt"];
const allowed=new Set([...required,"concurrencyDigest"]);
const own=(x,k)=>Object.hasOwn(x,k);
const maxRequest=2*1024*1024,maxRows=250;
function descriptor(r){
 ensure(r&&typeof r==="object"&&!Array.isArray(r)&&required.every(k=>own(r,k))&&Object.keys(r).every(k=>allowed.has(k))&&r.schema===1,"Invalid independent release-review request");
 ensure([r.preDigest,r.postDigest,r.dispositionDigest].every(digest)&&(!own(r,"concurrencyDigest")||digest(r.concurrencyDigest)),"Independent retained digest references required");
 ensure(Buffer.byteLength(JSON.stringify(r))<=maxRequest,"Review request exceeds supported size");
 return structuredClone(r);
}
// A summary is a presentation of a freshly computed review, never a
// replacement for the full pinned assessment. No active path or URL action
// is inferred from evidence; UI hosts must resolve the current vault identity.
function project(body,sha256,retention){
 const rows=[];let total=0;
 function row(check,code,p="",uid=null){
  total++;if(rows.length>=maxRows)return;
  rows.push({check,code:String(code??"REVIEW_REQUIRED").slice(0,200),path:typeof p==="string"?p.slice(0,1024):"",uid:typeof uid==="string"?uid:null});
 }
 const details=body.details;
 for(const x of details["publication-integrity"]?.problems??[])row("publication-integrity",x.code,x.path);
 for(const x of details["area-of-effect"]?.diagnostics??[])row("area-of-effect",x.code,x.path);
 for(const x of details["area-of-effect"]?.unclassified??[])row("area-of-effect",x.reason,x.path);
 const scope=details["eco-scope"];
 for(const x of scope?.findings??[])row("eco-scope",x.code,x.path);
 for(const x of scope?.changed??[])if(x.review!=="driven")row("eco-scope",x.review,x.after?.path??x.before?.path,x.uid);
 for(const x of scope?.extraTargets??[])row("eco-scope","EXTRA_DRIVE",x.path,x.uid);
 for(const x of scope?.overlaps??[])row("eco-scope","COMPETING_ECO",x.ecoPath,x.ecoUid);
 for(const p of scope?.unclassified??[])row("eco-scope","UNCLASSIFIED_CHANGE",p);
 // Assignment diagnostic detail can be a user-entered link or code; do not
 // present it as a navigable path. Full private report remains available.
 for(const x of details["eco-accountability"]?.findings??[])row("eco-accountability",x.code);
 for(const x of details["flow-continuity"]?.findings??[])row("flow-continuity",x.code,x.path);
 for(const x of details["flow-continuity"]?.rows??[])for(const issue of x.issues)row("flow-continuity",issue,x.afterPath??x.beforePath,null);
 for(const x of details["erp-handoff"]?.rows??[])if(!["eco-tracking-review","erp-part-review"].includes(x.review))row("erp-handoff",x.review,x.path);
 const checks=body.checks.map(x=>({...x}));
 // Counts may include inventory findings or omitted details not represented
 // as rows. Never present the row list as a complete check result.
 return {schema:1,kind:"release-review-summary",binding:body.binding,ecoNumber:body.ecoNumber,ecoUid:body.ecoUid,releasedCommit:body.releasedCommit,assessedAt:body.assessedAt,assessmentSha256:sha256,retention,checks,findings:rows,projectedFindingCount:total,findingsTruncated:total>rows.length,findingsExhaustive:false,status:"held-for-release-authority",complete:false,authorizesWrite:false,authorizesMerge:false,authorizesRelease:false,authorizesEcoClosure:false,authorizesErpHandoff:false};
}
export async function reviewArchivedRelease({repository,archiveRoot,request}){
 const r=descriptor(request),archive=openReleaseArchive({root:archiveRoot,repository});
 const {expected,preDigest,postDigest,dispositionDigest,scope,policy,publicationPolicy,assessedAt}=r;
 // Read the independently referenced retained records, not an arbitrary
 // report supplied by the candidate or the current working tree.
 const pre=archive.read({kind:"pre",sha256:preDigest,expected});
 const post=archive.read({kind:"post",sha256:postDigest,expected,preDigest});
 const disposition=archive.read({kind:"disposition",sha256:dispositionDigest,expected,preDigest,postDigest,scope,policy});
 const options={publicationPolicy,assessedAt};
 let concurrencyState="not-supplied";
 if(r.concurrencyDigest){
  const ref={kind:"concurrency",sha256:r.concurrencyDigest,expected,preDigest};
  // Missing or interrupted evidence must not be downgraded to optional.
  const concurrency=archive.read(ref);
  options.concurrency={text:concurrency.text,sha256:r.concurrencyDigest};
  concurrencyState="retained-and-read";
 }
 const assessment=await prepareReleaseReadiness({expected,preText:pre.text,preDigest,postText:post.text,postDigest,scope,policy,repo:repository},disposition.text,dispositionDigest,options);
 const body=JSON.parse(assessment.text).body;
 return {summary:project(body,assessment.sha256,{pre:"retained-and-read",post:"retained-and-read",disposition:"retained-and-read",concurrency:concurrencyState,assessment:"computed-not-retained"}),assessment};
}
// CLI accepts only an explicit private request file directly in the selected
// archive directory. It is not discovered inside the vault or loaded from a
// report. The administrator must provision the descriptor independently.
function readRequest(root,file){
 ensure(process.platform==="linux"||process.platform==="darwin","Private archive review unavailable on this platform");
 ensure(path.isAbsolute(root)&&path.isAbsolute(file)&&path.dirname(file)===root&&fs.realpathSync(root)===root&&fs.realpathSync(file)===file,"Explicit canonical request file inside private archive required");
 const dir=fs.lstatSync(root),before=fs.lstatSync(file);
 ensure(dir.isDirectory()&&!dir.isSymbolicLink()&&dir.uid===process.getuid()&&(dir.mode&0o7777)===0o700,"Private archive directory required");
 const valid=s=>s.isFile()&&!s.isSymbolicLink()&&s.uid===process.getuid()&&[0o400,0o600].includes(s.mode&0o7777)&&s.nlink===1&&s.size>0&&s.size<=maxRequest;
 ensure(valid(before),"Unsafe or oversized private request");
 const fd=fs.openSync(file,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
 try{
  const s=fs.fstatSync(fd);ensure(valid(s)&&s.dev===before.dev&&s.ino===before.ino,"Private request changed");
  const bytes=Buffer.alloc(s.size+1);let n=0;
  while(n<bytes.length){const k=fs.readSync(fd,bytes,n,bytes.length-n,null);if(!k)break;n+=k;}
  const after=fs.fstatSync(fd),named=fs.lstatSync(file);
  ensure(n===s.size&&valid(after)&&valid(named)&&after.dev===s.dev&&after.ino===s.ino&&named.dev===s.dev&&named.ino===s.ino&&after.size===s.size&&after.mtimeMs===s.mtimeMs&&after.ctimeMs===s.ctimeMs,"Private request changed during read");
  return descriptor(JSON.parse(new TextDecoder("utf-8",{fatal:true,ignoreBOM:true}).decode(bytes.subarray(0,n))));
 }finally{fs.closeSync(fd);}
}
async function main(args){
 ensure(args.length===3&&args.every(p=>path.isAbsolute(p)),"Usage: node scripts/release-review-host.mjs <absolute-vault-repo> <absolute-private-archive> <absolute-private-request.json>");
 const [repository,archiveRoot,file]=args,request=readRequest(archiveRoot,file);
 const result=await reviewArchivedRelease({repository,archiveRoot,request});
 // All valid summaries remain held. No successful process code implying
 // authorization. Output is private; do not redirect into a toolset checkout.
 console.log(JSON.stringify(result.summary,null,2));process.exitCode=2;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href)main(process.argv.slice(2)).catch(()=>{console.error("Release review unavailable: check independent request, retained references, platform and pinned repository; do not release.");process.exitCode=1;});
