// Candidate read-only post-merge reconciliation. No release authority.
// The caller supplies an independently trusted API transport, repository and
// retained pre-merge evidence. Never fetch, checkout, execute candidate code,
// mutate refs, or infer approval from a merge.
import {execFileSync} from "node:child_process";
import {realpathSync,lstatSync} from "node:fs";
import {createHash} from "node:crypto";
import {workspaceProvider} from "./git-workspace-provider.mjs";
import {githubTarget} from "./github-workspace.mjs";
import {gitlabTarget} from "./gitlab-workspace.mjs";
import {readPreMergeEvidence} from "./release-evidence.mjs";

const ensure=(ok,msg)=>{if(!ok)throw Error(msg);};
const oid=s=>typeof s==="string"&&/^[a-f0-9]{40}$/.test(s);
const id=n=>Number.isSafeInteger(n)&&n>0;
const timestamp=s=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s;
const canon=x=>JSON.stringify(x,null,2)+"\n";
const sha=body=>createHash("sha256").update("MDSE private post-merge evidence v1\0").update(canon(body)).digest("hex");
const same=(a,b)=>canon(a)===canon(b);
function providerTime(x){
 ensure(typeof x==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(x),"Invalid provider merge time");
 const s=x.includes(".")?x:x.replace("Z",".000Z");
 ensure(timestamp(s),"Invalid provider merge time");return s;
}
function readHost(repo){
 const root=realpathSync(repo),env={...process.env};
 for(const k of Object.keys(env))if(/^GIT_/i.test(k))delete env[k];
 Object.assign(env,{GIT_CONFIG_NOSYSTEM:"1",GIT_CONFIG_GLOBAL:process.platform==="win32"?"NUL":"/dev/null",GIT_NO_REPLACE_OBJECTS:"1",GIT_NO_LAZY_FETCH:"1",GIT_TERMINAL_PROMPT:"0",GIT_OPTIONAL_LOCKS:"0"});
 const run=(...args)=>{
  try{return execFileSync("git",["--no-replace-objects","--no-optional-locks","-c","core.fsmonitor=false","-c","protocol.ext.allow=never","-c","protocol.file.allow=never","-C",root,...args],{env,encoding:"utf8",stdio:["ignore","pipe","pipe"],timeout:30000,maxBuffer:4*1024*1024,windowsHide:true}).trim();}
  catch{throw Error("Trusted Git object inspection failed or history is incomplete");}
 };
 ensure(run("rev-parse","--is-shallow-repository")==="false","Complete Git history required");
 ensure(!run("for-each-ref","--format=%(refname)","refs/replace"),"Replacement refs refused");
 const graft=run("rev-parse","--path-format=absolute","--git-path","info/grafts");
 try{lstatSync(graft);throw Error("History grafts refused");}catch(e){if(e.code!=="ENOENT")throw e;}
 return run;
}
/** Only explicitly selected two-parent merges are implemented. The source must
 * descend from the observed base, and the resulting tree must be byte-identical
 * in Git object identity to the reviewed source tree. Later main commits may
 * exist, but the release must be on main's bounded first-parent chain. */
export function reconcileMergeCommit(repo,base,source,merge,protectedTip){
 ensure([base,source,merge,protectedTip].every(oid)&&new Set([base,source,merge]).size===3,"Distinct pinned merge identities required");
 const git=readHost(repo);
 for(const x of new Set([base,source,merge,protectedTip]))ensure(git("cat-file","-t",x)==="commit","Expected pinned commit objects");
 const parents=git("rev-list","--parents","-n","1",merge).split(/\s+/);
 ensure(same(parents,[merge,base,source]),"Merge parents do not match the reviewed base and source");
 git("merge-base","--is-ancestor",base,source);
 const tree=git("rev-parse",source+"^{tree}");
 ensure(oid(tree)&&git("rev-parse",merge+"^{tree}")===tree,"Merged tree differs from reviewed source tree");
 ensure(git("rev-list","--first-parent","--max-count=501",protectedTip).split(/\s+/).includes(merge),"Merge not established on protected first-parent history within 500 advances");
 return {reviewedTree:tree,mergedTree:tree,firstParent:base,secondParent:source};
}
function mergedRequest(provider,p,b,pre){
 let mergeCommit,mergedBy,mergedAt;
 if(provider==="github"){
  ensure(p?.number===b.requestId&&p.state==="closed"&&p.merged===true&&p.head?.repo?.id===b.projectId&&p.base?.repo?.id===b.projectId&&p.base.ref==="main"&&p.head.ref===pre.sourceBranch&&p.head.sha===b.sourceHead&&p.user?.id===pre.authorId&&p.user.type==="User","Merged PR identity, source or target mismatch");
  ensure(p.merged_by?.type==="User","Human merge actor not observed");
  mergeCommit=p.merge_commit_sha;mergedBy=p.merged_by.id;mergedAt=p.merged_at;
 }else{
  ensure(p?.iid===b.requestId&&p.state==="merged"&&p.source_project_id===b.projectId&&p.target_project_id===b.projectId&&p.target_branch==="main"&&p.source_branch===pre.sourceBranch&&p.sha===b.sourceHead&&p.diff_refs?.head_sha===b.sourceHead&&p.diff_refs?.base_sha===b.baseline&&p.author?.id===pre.authorId,"Merged MR identity, source or target mismatch");
  ensure(p.squash===false&&p.squash_commit_sha==null,"Squash strategy is not supported");
  const u=p.merge_user??p.merged_by;
  ensure(u?.state==="active"&&u.bot===false,"Active human merge actor not observed");
  ensure(!p.merge_user||!p.merged_by||p.merge_user.id===p.merged_by.id,"Conflicting merge actor fields");
  mergeCommit=p.merge_commit_sha;mergedBy=u.id;mergedAt=p.merged_at;
 }
 ensure(oid(mergeCommit)&&id(mergedBy),"Merge result or merge actor unavailable");
 return {mergeCommit,mergedBy,mergedAt:providerTime(mergedAt)};
}
const identityFields=["provider","host","projectId","userId","authorCode","baseline","projectUrl"];
function identityMatches(i,b){return i.provider===b.provider&&i.host===b.host&&i.projectId===b.projectId&&i.userId===b.observerId;}
/** Strict candidate only; same active observer is required for both phases.
 * clock is a trusted host callback, sampled after the final observation. */
export async function observePostMerge({config,api,expected,preText,preDigest,repo,strategy,clock=()=>new Date().toISOString()}){
 ensure(strategy==="merge-commit","Explicit two-parent merge-commit strategy required; other strategies held");
 const pre=readPreMergeEvidence(preText,preDigest,expected),b=pre.binding;
 const provider=workspaceProvider(config,api);
 ensure(provider.provider===b.provider&&provider.host===b.host&&provider.projectId===b.projectId,"Configured provider differs from retained evidence");
 const target=b.provider==="github"?githubTarget(config.host,config.repository,String(config.repositoryId)):gitlabTarget(config.host,String(config.projectId));
 const endpoint=target.prefix+(b.provider==="github"?"/pulls/":"/merge_requests/")+b.requestId;
 const first=await provider.identity();
 ensure(identityMatches(first,b),"Post-merge observer differs from retained identity");
 const read=async()=>mergedRequest(b.provider,await api(endpoint),b,pre);
 const m=await read();
 const proof=reconcileMergeCommit(repo,b.baseline,b.sourceHead,m.mergeCommit,first.baseline);
 const second=await read(),last=await provider.identity();
 ensure(same(m,second)&&identityFields.every(k=>first[k]===last[k])&&same(first.previousCodes,last.previousCodes)&&same(first.remoteUrls,last.remoteUrls),"Merge or protected baseline changed during observation");
 const observedAt=clock();
 ensure(timestamp(observedAt)&&Date.parse(pre.observedAt)<Date.parse(m.mergedAt)&&Date.parse(m.mergedAt)<=Date.parse(observedAt),"Observation and provider merge timestamps are inconsistent");
 const body={schema:1,kind:"post-merge-observation",preMergeSha256:preDigest,binding:b,targetBranch:"main",strategy,sourceBranch:pre.sourceBranch,authorId:pre.authorId,mergeCommit:m.mergeCommit,mergedBy:m.mergedBy,mergedAt:m.mergedAt,protectedTip:first.baseline,observedAt,proof,exactApprovedShaAttested:false,authorizesWrite:false,authorizesMerge:false,authorizesRelease:false};
 const sha256=sha(body);
 return {text:canon({body,sha256}),sha256};
}
