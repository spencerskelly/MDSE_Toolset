// Read-only competing ECO review using the selected host and pinned Git
// objects. No remote fetches, local branch discovery, or release authority.
import {workspaceProvider} from "./git-workspace-provider.mjs";
import {readBranchImpactSnapshots} from "./validate-vault-publication.mjs";
import {branchEcoFootprint} from "./release-eco-scope.mjs";
const ensure=(ok,msg)=>{if(!ok)throw Error(msg);};
const oid=s=>typeof s==="string"&&/^[a-f0-9]{40}$/.test(s);
const id=n=>Number.isSafeInteger(n)&&n>0;
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const key=s=>String(s).normalize("NFKC").toUpperCase();
const branch=s=>typeof s==="string"&&s.length>0&&s.length<=256&&!/[\x00-\x20\x7f]/.test(s)&&s!=="main";
const canon=x=>JSON.stringify(x);
const sameIdentity=(a,b)=>["provider","host","projectId","userId","authorCode","baseline","projectUrl"].every(k=>a[k]===b[k])&&canon(a.previousCodes)===canon(b.previousCodes)&&canon(a.remoteUrls)===canon(b.remoteUrls);
const maxRequests=100,maxItems=20000,maxMatches=5000;
function normalize(row,provider,projectId){
 const g=provider==="github";
 const requestId=g?row?.number:row?.iid,sourceBranch=g?row?.head?.ref:row?.source_branch,head=g?row?.head?.sha:row?.sha;
 const sameProject=g?row?.head?.repo?.id===projectId&&row?.base?.repo?.id===projectId:row?.source_project_id===projectId&&row?.target_project_id===projectId;
 ensure(id(requestId)&&branch(sourceBranch)&&oid(head)&&sameProject&&(g?row.state==="open"&&row.base.ref==="main":row.state==="opened"&&row.target_branch==="main"),"Unsupported, cross-project or incomplete open request");
 return {requestId,sourceBranch,head};
}
async function list(api,config,projectId){
 const g=config.provider==="github",prefix=g?"repos/"+config.repository:"projects/"+projectId;
 // Existing transport returns parsed arrays, not pagination headers. Use
 // explicit pages and stop only at a short page; a full limit is a hold.
 const all=[],seen=new Set();
 for(let page=1;page<=5;page++){
  const query=g?"state=open&base=main":"scope=all&state=opened&target_branch=main";
  const result=await api(prefix+(g?"/pulls?":"/merge_requests?")+query+"&per_page=25&page="+page);
  ensure(Array.isArray(result)&&result.length<=25,"Invalid open request page");
  for(const row of result){
   const n=normalize(row,config.provider,projectId);
   ensure(!seen.has(n.requestId),"Duplicate or shifting open request pages");seen.add(n.requestId);all.push(n);
   ensure(all.length<=maxRequests,"Open request inventory exceeds evaluation limit");
  }
  if(result.length<25)return all.sort((a,b)=>a.requestId-b.requestId);
 }
 throw Error("Open request inventory did not terminate");
}
/** Compare exact UID and PN/CL1 identities, separately marking a master
 * versus revision collision. Distinct revisions are not conflated. */
export function compareBranchFootprints(selected,others){
 ensure(Array.isArray(selected?.items)&&Array.isArray(others),"Invalid branch footprints");
 const byUid=new Map(),byPart=new Map();
 function insert(map,k,n){const a=map.get(k)??[];a.push(n);map.set(k,a);}
 for(const n of selected.items){
  insert(byUid,key(n.uid),n);
  if(n.partNumber)insert(byPart,key(n.partNumber),n);
 }
 const overlaps=[],findings=[];let capped=false;
 for(const b of others){
  for(const n of b.items){
   const candidates=new Set([...(byUid.get(key(n.uid))??[]),...(n.partNumber?byPart.get(key(n.partNumber))??[]:[])]);
   for(const s of candidates){
    const reasons=[];
    if(key(s.uid)===key(n.uid))reasons.push("same-uid");
    if(s.partNumber&&n.partNumber&&key(s.partNumber)===key(n.partNumber)){
     if(key(s.revision)===key(n.revision))reasons.push(s.revision?"same-part-revision":"same-part-master");
     else if(!s.revision||!n.revision)reasons.push("master-revision-overlap");
    }
    if(!reasons.length)continue;
    if(overlaps.length>=maxMatches){capped=true;break;}
    overlaps.push({requestId:b.requestId,sourceBranch:b.sourceBranch,head:b.head,selected:s,competing:n,reasons});
   }
   if(capped)break;
  }
  if(capped)break;
 }
 if(capped)findings.push({code:"OVERLAP_LIMIT_REACHED"});
 const ecoCollisions=[];
 for(const b of others)for(const e of b.ecos??[])for(const own of selected.ecos??[]){
  const reasons=[];
  if(key(e.uid)===key(own.uid))reasons.push("same-eco-uid");
  if(e.number&&own.number&&key(e.number)===key(own.number))reasons.push("same-eco-number");
  if(!reasons.length)continue;
  if(ecoCollisions.length>=maxMatches){capped=true;break;}
  ecoCollisions.push({requestId:b.requestId,selected:own,competing:e,reasons});
 }
 if(capped&&!findings.some(f=>f.code==="OVERLAP_LIMIT_REACHED"))findings.push({code:"OVERLAP_LIMIT_REACHED"});
 return {overlaps:overlaps.sort((a,b)=>cmp(canon(a),canon(b))),ecoCollisions:ecoCollisions.sort((a,b)=>cmp(canon(a),canon(b))),findings};
}
/** The request list is observed twice under the same authenticated identity
 * and protected baseline. The caller provisions a trusted complete repository
 * and transport. No claim of all remote branches or unsubmitted work. */
export async function inspectCompetingEcoRequests({config,api,repo,expected}){
 ensure(expected&&id(expected.requestId)&&id(expected.observerId)&&id(expected.projectId)&&oid(expected.baseline)&&oid(expected.sourceHead),"Explicit selected request binding required");
 const host=workspaceProvider(config,api),first=await host.identity();
 ensure(first.provider===expected.provider&&first.host===expected.host&&first.projectId===expected.projectId&&first.userId===expected.observerId&&first.baseline===expected.baseline,"Selected request provider, identity or protected baseline differs");
 const requests=await list(api,config,first.projectId),selected=requests.find(r=>r.requestId===expected.requestId);
 ensure(selected&&selected.head===expected.sourceHead,"Selected open request missing or source changed");
 const branches=inspectPinnedRequestFootprints(repo,first.baseline,requests);
 const check=await list(api,config,first.projectId),last=await host.identity();
 ensure(canon(check)===canon(requests)&&sameIdentity(first,last),"Open requests, identity or protected baseline changed; repeat review");
 const own=branches.find(b=>b.requestId===expected.requestId),others=branches.filter(b=>b!==own),result=compareBranchFootprints(own,others);
 return {schema:1,kind:"competing-eco-request-review",binding:{provider:first.provider,host:first.host,projectId:first.projectId,observerId:first.userId,baseline:first.baseline,requestId:own.requestId,sourceHead:own.head},branches,...result,status:"held-for-concurrency-review",scope:"visible-open-requests-targeting-main",complete:false,allRemoteBranchesInspected:false,authorizesMerge:false,authorizesRelease:false,authorizesEcoClosure:false};
}

// Pure pinned-object replay; the supplied request inventory is not itself an
// authenticated observation. The evidence reader independently binds its bytes.
export function inspectPinnedRequestFootprints(repo,baseline,requests){
 ensure(oid(baseline)&&Array.isArray(requests)&&requests.length>0&&requests.length<=maxRequests,"Invalid pinned request inventory");
 const seen=new Set();for(const r of requests){ensure(id(r?.requestId)&&branch(r.sourceBranch)&&oid(r.head)&&!seen.has(r.requestId),"Invalid or duplicate pinned request");seen.add(r.requestId);}
 const first={baseline};
 const branches=[];let total=0;
 for(const request of requests){
  const snapshots=readBranchImpactSnapshots(repo,first.baseline,request.head),footprint=branchEcoFootprint(snapshots);
  total+=footprint.items.length;ensure(total<=maxItems,"Combined branch footprint exceeds evaluation limit");
  branches.push({...request,...footprint,baselineCurrent:snapshots.base===first.baseline});
 }
 return branches;
}
