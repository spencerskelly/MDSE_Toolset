#!/usr/bin/env node
// GitHub counterpart to the GitLab read-only workspace helper. No mutation,
// approval or authority to release. Live provider policy remains authoritative.
import {execFileSync} from "node:child_process";
import {homedir} from "node:os";
import path from "node:path";
import {pathToFileURL} from "node:url";
import {inspectLocalGit} from "./git-workspace-local.mjs";
const ensure=(ok,msg)=>{if(!ok)throw Error(msg);};
const id=n=>Number.isSafeInteger(n)&&n>0;
const oid=s=>typeof s==="string"&&/^[a-f0-9]{40}$/.test(s);
const code=s=>typeof s==="string"&&/^[a-z][a-z-]{12}$/.test(s);
const enc=encodeURIComponent;
export const GITHUB_REGISTRY=".mdse-github-identities.json";
export function githubTarget(host,repo,repositoryId){
 ensure(typeof host==="string"&&host.includes(".")&&host.split(".").every(x=>/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(x)),"Explicit lowercase HTTPS GitHub hostname required");
 ensure(typeof repo==="string"&&repo.split("/").length===2&&repo.split("/").every(x=>/^[A-Za-z0-9_.-]+$/.test(x)&&x!=="."&&x!==".."),"Explicit owner/repository required");
 ensure(typeof repositoryId==="string"&&/^[1-9][0-9]*$/.test(repositoryId)&&id(Number(repositoryId)),"Numeric repository ID required");
 return {host,repo,repositoryId:Number(repositoryId),prefix:"repos/"+repo,url:"https://"+host+"/"+repo};
}
export function parseGithubRegistry(raw,target){
 ensure(typeof raw==="string"&&raw.length<=1024*1024,"Missing or oversized identity registry");
 const r=JSON.parse(raw);
 ensure(r?.schema===1&&r.instance===target.host&&r.repositoryId===target.repositoryId&&Array.isArray(r.authors)&&r.authors.length>0,"Identity registry does not bind this GitHub repository");
 const users=new Set(),codes=new Set();
 for(const a of r.authors){
  ensure(id(a?.userId)&&typeof a.active==="boolean"&&code(a.code)&&Array.isArray(a.previousCodes)&&a.previousCodes.every(code),"Invalid author binding");
  ensure(!users.has(a.userId),"Duplicate GitHub user ID");users.add(a.userId);
  for(const c of [a.code,...a.previousCodes]){ensure(!codes.has(c),"Duplicate current or historical author code");codes.add(c);}
 }
 return r.authors;
}
async function project(api,t){
 const p=await api(t.prefix);
 ensure(p?.id===t.repositoryId&&p.full_name===t.repo&&p.html_url===t.url&&p.private===true&&p.visibility==="private"&&p.archived===false&&p.disabled===false&&p.default_branch==="main","Expected active private repository with main as default and pinned repository identity");
 return p;
}
async function mainHead(api,t){
 const b=await api(t.prefix+"/branches/main");
 ensure(b?.name==="main"&&b.protected===true&&oid(b.commit?.sha),"Protected main unavailable");
 return b.commit.sha;
}
async function registry(api,t,head){
 const raw=await api(t.prefix+"/contents/"+enc(GITHUB_REGISTRY)+"?ref="+head,true);
 return parseGithubRegistry(raw,t);
}
export async function githubIdentity(api,t){
 const p=await project(api,t),u=await api("user");
 ensure(id(u?.id)&&u.type==="User"&&typeof u.login==="string"&&u.login.length>0&&u.suspended_at==null&&p.permissions?.push===true,"Human GitHub account with repository write access required");
 const baseline=await mainHead(api,t),a=(await registry(api,t,baseline)).find(x=>x.userId===u.id);
 ensure(a?.active===true,"Current GitHub account has no active approved author binding");
 ensure(await mainHead(api,t)===baseline,"Protected baseline changed; repeat identity check");
 return {schema:1,provider:"github",host:t.host,repositoryId:t.repositoryId,repository:t.repo,projectUrl:t.url,userId:u.id,username:u.login,authorCode:a.code,previousCodes:[...a.previousCodes],remoteUrls:[p.clone_url,p.ssh_url].filter(x=>typeof x==="string"&&x.length),baseline,observedAt:new Date().toISOString(),authorizesWrite:false};
}
export async function githubPolicy(api,t,identity){
 await project(api,t);ensure(identity.repositoryId===t.repositoryId&&identity.projectUrl===t.url,"Repository identity changed");
 const findings=[];const check=(ok,msg)=>{if(!ok)findings.push(msg);};
 let p=null;
 try{p=await api(t.prefix+"/branches/main/protection");}catch{findings.push("Classic branch protection unavailable; ruleset-only or insufficient permission requires review");}
 let requiredChecks=[],reviewCount=0;
 if(p){
  const r=p.required_pull_request_reviews,s=p.required_status_checks;
  check(p.enforce_admins?.enabled===true,"Administrative bypass not disabled");
  check(p.allow_force_pushes?.enabled===false&&p.allow_deletions?.enabled===false,"Force-push and deletion denial not confirmed");
  check(p.required_conversation_resolution?.enabled===true,"Conversation resolution not required");
  check(r?.dismiss_stale_reviews===true&&r?.require_last_push_approval===true&&Number.isSafeInteger(r?.required_approving_review_count)&&r.required_approving_review_count>=1,"Independent current review requirement not confirmed");
  const bypass=r?.bypass_pull_request_allowances;
  check(bypass&&["users","teams","apps"].every(k=>Array.isArray(bypass[k])&&bypass[k].length===0),"PR bypass allowances not confirmed empty");
  reviewCount=r?.required_approving_review_count??0;
  check(s?.strict===true&&Array.isArray(s.checks)&&s.checks.length>0&&s.checks.every(c=>typeof c.context==="string"&&c.context.length>0&&id(c.app_id)),"Strict required checks from pinned GitHub Apps not confirmed");
  if(Array.isArray(s?.checks)){
   requiredChecks=s.checks.map(c=>({name:c.context,appId:c.app_id})).sort((a,b)=>String(a.name).localeCompare(String(b.name)));
   check(new Set(requiredChecks.map(c=>c.name)).size===requiredChecks.length,"Ambiguous required check names");
   check(Array.isArray(s.contexts)&&s.contexts.every(c=>requiredChecks.some(x=>x.name===c)),"Unpinned legacy status context");
  }
 }
 return {status:findings.length?"review-required":"observations-match",findings,reviewCount,requiredChecks,authorizesMerge:false,limitation:"Classic protection observations only. Rulesets, inherited policy, trusted app configuration, reviewer eligibility, admin controls and actual enforcement require IT verification."};
}
function branchValid(b){return typeof b==="string"&&/^[A-Za-z0-9][A-Za-z0-9._/-]{0,180}$/.test(b)&&!b.includes("..")&&!b.includes("//")&&!b.endsWith("/")&&!/^(main|master|trunk|release|production)(\/|$)/i.test(b);}
function sameIdentity(a,b){return a.userId===b.userId&&a.authorCode===b.authorCode&&a.baseline===b.baseline&&a.repositoryId===b.repositoryId&&a.projectUrl===b.projectUrl;}
async function source(api,t,b,sha){
 ensure(branchValid(b)&&oid(sha),"Invalid change branch or commit");
 const x=await api(t.prefix+"/branches/"+enc(b));
 ensure(x?.name===b&&x.protected===false&&x.commit?.sha===sha,"Published source branch does not match exact commit");
}
export async function githubReview(api,t,identity,local){
 const p=await project(api,t);
 ensure(local?.clean===true&&branchValid(local.branch)&&oid(local.head),"Clean local change branch required");
 const urls=[p.clone_url,p.ssh_url].filter(x=>typeof x==="string"&&x.length);
 ensure(local.fetchUrls?.length===1&&local.pushUrls?.length===1&&urls.includes(local.fetchUrls[0])&&urls.includes(local.pushUrls[0]),"Origin fetch/push does not match approved repository");
 await source(api,t,local.branch,local.head);
 const prs=await api(t.prefix+"/pulls?state=open&base=main&head="+enc(t.repo.split("/")[0]+":"+local.branch)+"&per_page=100");
 ensure(Array.isArray(prs)&&prs.length<100,"PR listing incomplete");
 const same=prs.filter(x=>x.head?.repo?.id===t.repositoryId&&x.base?.repo?.id===t.repositoryId&&x.head.ref===local.branch&&x.base.ref==="main");
 ensure(same.length<=1,"Multiple matching pull requests");
 const pr=same[0];if(pr)ensure(id(pr.number)&&pr.head.sha===local.head&&pr.state==="open","Existing PR head changed");
 ensure(sameIdentity(await githubIdentity(api,t),identity),"Identity or protected baseline changed");
 await source(api,t,local.branch,local.head);
 return {status:"review-link-only",provider:"github",authorCode:identity.authorCode,baseline:identity.baseline,sourceHead:local.head,pullRequest:pr?.number??null,url:pr?t.url+"/pull/"+pr.number:t.url+"/compare/main..."+enc(local.branch)+"?expand=1",authorizesMerge:false};
}
export async function githubApprovalObservation(api,t,identity,number,sha){
 ensure(id(number)&&oid(sha),"Numeric PR and reviewed exact SHA required");
 const policy=await githubPolicy(api,t,identity);ensure(policy.status==="observations-match","GitHub protection observations incomplete");
 const active=new Set((await registry(api,t,identity.baseline)).filter(a=>a.active).map(a=>a.userId));
 const endpoint=t.prefix+"/pulls/"+number;
 async function observe(){
  const p=await api(endpoint);
  ensure(p?.number===number&&p.state==="open"&&p.draft===false&&p.head?.repo?.id===t.repositoryId&&p.base?.repo?.id===t.repositoryId&&p.base.ref==="main"&&p.base.sha===identity.baseline&&p.head.sha===sha&&p.user?.type==="User"&&active.has(p.user.id),"PR identity, baseline, state or head differs");
  await source(api,t,p.head.ref,sha);
  const reviews=await api(endpoint+"/reviews?per_page=100");
  ensure(Array.isArray(reviews)&&reviews.length<100,"Review list unavailable or incomplete");
  const latest=new Map(),seen=new Set();
  for(const r of reviews){
   ensure(id(r?.id)&&!seen.has(r.id)&&id(r.user?.id)&&["APPROVED","CHANGES_REQUESTED","COMMENTED","DISMISSED","PENDING"].includes(r.state),"Unexpected review data");seen.add(r.id);
   if(r.state==="COMMENTED"||r.state==="PENDING")continue;
   ensure(typeof r.submitted_at==="string"&&Number.isFinite(Date.parse(r.submitted_at)),"Review submission time unavailable");
   const old=latest.get(r.user.id);
   if(!old||Date.parse(r.submitted_at)>Date.parse(old.submitted_at)||(r.submitted_at===old.submitted_at&&r.id>old.id))latest.set(r.user.id,r);
  }
  ensure(![...latest.values()].some(r=>r.state==="CHANGES_REQUESTED"),"Unresolved change-request review");
  const eligible=[...latest.values()].filter(r=>r.state==="APPROVED"&&r.commit_id===sha&&r.user.type==="User"&&r.user.id!==p.user.id&&active.has(r.user.id)&&["OWNER","MEMBER","COLLABORATOR"].includes(r.author_association));
  ensure(eligible.length>=policy.reviewCount,"Insufficient independent registered reviews on exact source commit");
  const c=await api(t.prefix+"/commits/"+sha+"/check-runs?filter=latest&per_page=100");
  ensure(Array.isArray(c?.check_runs)&&Number.isSafeInteger(c.total_count)&&c.total_count===c.check_runs.length&&c.total_count<100,"Check inventory unavailable or incomplete");
  const checks=[];
  for(const required of policy.requiredChecks){
   const matches=c.check_runs.filter(x=>x.name===required.name&&x.app?.id===required.appId&&x.head_sha===sha);
   ensure(matches.length===1&&id(matches[0].id)&&matches[0].status==="completed"&&matches[0].conclusion==="success","Required exact-head trusted-app check missing, ambiguous or unsuccessful");
   checks.push({name:required.name,id:matches[0].id,appId:required.appId});
  }
  return {number,sourceHead:sha,sourceBranch:p.head.ref,authorId:p.user.id,reviews:eligible.map(r=>({id:r.id,userId:r.user.id,commit:r.commit_id})).sort((a,b)=>a.id-b.id),checks};
 }
 const first=await observe(),current=await githubIdentity(api,t);
 ensure(sameIdentity(current,identity),"Identity or protected main changed");
 const currentPolicy=await githubPolicy(api,t,current);
 ensure(JSON.stringify(currentPolicy)===JSON.stringify(policy),"Protection policy changed");
 const second=await observe();ensure(JSON.stringify(first)===JSON.stringify(second),"Review/check evidence changed");
 ensure(await mainHead(api,t)===identity.baseline,"Protected baseline changed");
 return {schema:1,provider:"github",status:"observations-match",baseline:identity.baseline,...second,authorizesWrite:false,authorizesMerge:false,limitation:"Review commit IDs and checks are observations, not merge authorization. Effective rulesets, review eligibility, last pusher/committer independence, conversations, merge-result checks and app trust require live provider enforcement and IT qualification."};
}
export function githubApi(t){
 const env={...process.env};
 for(const k of Object.keys(env))if(/^(GH_TOKEN|GITHUB_TOKEN|GH_ENTERPRISE_TOKEN|GITHUB_ENTERPRISE_TOKEN|GH_CONFIG_DIR|GH_REPO|GH_HOST|GH_DEBUG|GH_PROMPT_DISABLED|GH_FORCE_TTY|GH_NO_UPDATE_NOTIFIER)$/i.test(k))delete env[k];
 Object.assign(env,{GH_HOST:t.host,GH_PROMPT_DISABLED:"1",GH_NO_UPDATE_NOTIFIER:"1"});
 return async(endpoint,raw=false)=>{
  let out;try{out=execFileSync("gh",["api","--hostname",t.host,"--method","GET","-H",raw?"Accept: application/vnd.github.raw+json":"Accept: application/vnd.github+json",endpoint],{cwd:homedir(),env,encoding:"utf8",timeout:30000,maxBuffer:2*1024*1024,stdio:["ignore","pipe","pipe"],windowsHide:true});}
  catch{throw Error("GitHub read failed; verify approved CLI, account, permissions, TLS and connectivity");}
  if(raw)return out;try{return JSON.parse(out);}catch{throw Error("Invalid GitHub API response");}
 };
}
async function main(args){
 const [command,host,repo,repoId,...extra]=args;
 ensure((["identity","policy"].includes(command)&&extra.length===0)||(command==="review"&&extra.length===1&&!!extra[0])||(command==="approval"&&extra.length===2&&/^[1-9][0-9]*$/.test(extra[0])&&id(Number(extra[0]))&&oid(extra[1])),"Usage: node scripts/github-workspace.mjs identity|policy <host> <owner/repo> <repository-id>; review <host> <owner/repo> <repository-id> <vault-root>; approval <host> <owner/repo> <repository-id> <pr-number> <reviewed-sha>");
 const t=githubTarget(host,repo,repoId),api=githubApi(t),identity=await githubIdentity(api,t);
 const r=command==="identity"?identity:command==="policy"?await githubPolicy(api,t,identity):command==="review"?await githubReview(api,t,identity,inspectLocalGit(extra[0])):await githubApprovalObservation(api,t,identity,Number(extra[0]),extra[1]);
 console.log(JSON.stringify(r,null,2));if(r.status==="review-required")process.exitCode=2;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href)main(process.argv.slice(2)).catch(e=>{console.error("MDSE GitHub: "+e.message);process.exitCode=1;});
