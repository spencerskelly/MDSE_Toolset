// Explicit provider selector for a future desktop host. API transport must be
// independently supplied by that host; no CLI discovery or credentials here.
// Observations cannot be converted into engineering write/merge authority.
import {githubTarget,githubIdentity,githubPolicy,githubReview,githubApprovalObservation,githubApi} from "./github-workspace.mjs";
import {gitlabTarget,gitlabIdentity,gitlabPolicy,gitlabReview,gitlabApprovalObservation,gitlabApi} from "./gitlab-workspace.mjs";
const ensure=(ok,message)=>{if(!ok)throw Error(message);};
const oid=s=>typeof s==="string"&&/^[a-f0-9]{40}$/.test(s);
const positive=n=>Number.isSafeInteger(n)&&n>0;
function select(config){
 ensure(config&&typeof config==="object"&&!Array.isArray(config)&&config.schema===1,"Explicit provider configuration required");
 const names=Object.keys(config).sort().join(",");
 if(config.provider==="github"){
  ensure(names==="host,provider,repository,repositoryId,schema","Invalid GitHub provider configuration");
  const t=githubTarget(config.host,config.repository,String(config.repositoryId));
  ensure(positive(config.repositoryId),"Numeric GitHub repository ID required");
  return {provider:"github",target:t,projectId:t.repositoryId,identity:githubIdentity,policy:githubPolicy,review:githubReview,approval:githubApprovalObservation};
 }
 if(config.provider==="gitlab"){
  ensure(names==="host,projectId,provider,schema","Invalid GitLab provider configuration");
  const t=gitlabTarget(config.host,String(config.projectId));
  ensure(positive(config.projectId),"Numeric GitLab project ID required");
  return {provider:"gitlab",target:t,projectId:t.projectId,identity:gitlabIdentity,policy:gitlabPolicy,review:gitlabReview,approval:gitlabApprovalObservation};
 }
 throw Error("Unsupported Git hosting provider; no automatic fallback");
}
export function workspaceProvider(config,api){
 const s=select(config);ensure(typeof api==="function","Explicit approved provider API transport required");
 const observe=()=>s.identity(api,s.target);
 function normalize(a){
  const projectId=s.provider==="github"?a.repositoryId:a.projectId;
  ensure(projectId===s.projectId&&a.host===s.target.host&&positive(a.userId)&&oid(a.baseline)&&typeof a.authorCode==="string","Provider identity observation differs from selected target");
  return {schema:1,provider:s.provider,host:a.host,projectId,userId:a.userId,username:a.username,authorCode:a.authorCode,previousCodes:[...a.previousCodes],remoteUrls:[...new Set(a.remoteUrls??[])].sort(),baseline:a.baseline,projectUrl:a.projectUrl,observedAt:a.observedAt,authorizesWrite:false,authorizesMerge:false};
 }
 const read=async()=>normalize(await observe());
 function same(a,b){
  return a?.schema===1&&["provider","host","projectId","userId","authorCode","baseline","projectUrl"].every(k=>a[k]===b[k])&&JSON.stringify(a.previousCodes)===JSON.stringify(b.previousCodes)&&JSON.stringify(a.remoteUrls)===JSON.stringify(b.remoteUrls);
 }
 async function inspect(kind,expected,args){
  const raw=await observe(),current=normalize(raw);
  ensure(same(expected,current),"Selected provider, identity or protected baseline changed; repeat identity inspection");
  const result=await s[kind](api,s.target,raw,...args);
  ensure(same(current,await read()),"Provider identity or protected baseline changed during observation");
  return {...result,provider:s.provider,host:s.target.host,projectId:s.projectId,baseline:current.baseline,authorizesWrite:false,authorizesMerge:false};
 }
 return Object.freeze({provider:s.provider,host:s.target.host,projectId:s.projectId,identity:read,
  policy:expected=>inspect("policy",expected,[]),
  review:(expected,local)=>inspect("review",expected,[local]),
  approval:(expected,number,sha)=>inspect("approval",expected,[number,sha])});
}

// Explicit transport for the standalone administrative host; not vault configuration.
export function cliWorkspaceProvider(config){const s=select(config);return workspaceProvider(config,s.provider==="github"?githubApi(s.target):gitlabApi(s.target));}
