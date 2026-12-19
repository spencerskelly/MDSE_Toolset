/* Read-only collaboration review. Remote review is explicit; it may download
 * objects, never updates refs, index, or worktree. No apply action is exposed. */
import {gitReadAdapter} from "./git_read_adapter.ts";
import type {GitReadHost,GitTarget} from "./git_read_adapter.ts";
import {publicationOid,publicationPathProblems,publicationReader} from "./publication_scope.ts";
import type {PublicationPolicy,PublicationScope} from "./publication_scope.ts";
import {GIT_JOURNAL_ROOT,gitOperationJournal} from "./git_operation_journal.ts";
import type {GitJournalStore,GitJournalIntent,GitJournalOutcome,GitJournalResolution} from "./git_operation_journal.ts";
import type {SyncGate,SyncLocal} from "./sync_controller.ts";

export interface ReviewChange { path:string; index:string; worktree:string; conflict:boolean; problems:string[] }
export interface ReviewJournalRow {id:string;operation:string;actor:string;at:string;branch:string;state:string;detail:string;localHead:string|null;remoteHead:string|null;intendedHead:string|null}
export interface CollaborationReview {
  local:SyncLocal; changes:ReviewChange[]; localHistory:PublicationScope|null; remoteHistory:PublicationScope|null;
  journal:ReviewJournalRow[]; pending:string[]; issues:string[]; source:"cached"|"observed"|"unavailable";
  comparisonHead:string|null; checkedAt:string; policyConfigured:boolean; complete:boolean;
}
export function parseCollaborationPolicy(roots:string,extensions:string):PublicationPolicy|null{
  const policy={roots:[...new Set(roots.split(";").map(s=>s.trim()).filter(Boolean))],extensions:[...new Set(extensions.split(",").map(s=>s.trim().toLowerCase()).filter(Boolean))]};
  if(!policy.roots.length&&!policy.extensions.length)return null;
  if(!policy.roots.length||!policy.extensions.length||policy.extensions.some(x=>!/^\.[a-z0-9]+$/.test(x)))throw Error("Enter explicit vault-relative roots (semicolon separated) and extensions such as .md (comma separated)");
  for(const root of policy.roots){
    if(publicationPathProblems(root+"/example"+policy.extensions[0]!,{roots:[root],extensions:policy.extensions}).length)
      throw Error("Invalid or local-only publication root: "+root);
  }
  return policy;
}
export function parseReviewStatus(raw:string,policy:PublicationPolicy|null):ReviewChange[]{
  if(!raw)return [];
  if(!raw.endsWith("\0"))throw Error("Incomplete Git status");
  const rows:ReviewChange[]=[], seen=new Set<string>();
  for(const field of raw.slice(0,-1).split("\0")){
    if(field.length<4||field[2]!==" ")throw Error("Unexpected Git status record");
    const index=field[0]!,worktree=field[1]!,path=field.slice(3),xy=index+worktree;
    if(!/^[ MADTUC?]{2}$/.test(xy)||xy==="  "||xy.includes("C")||(xy.includes("?")&&xy!=="??"))throw Error("Unsupported Git status; refresh review");
    const key=path.normalize("NFKC").toLowerCase();
    const problems=policy?publicationPathProblems(path,policy):["Publication scope not configured"];
    if(seen.has(key))problems.push("Case or Unicode collision");seen.add(key);
    const conflict=xy.includes("U")||xy==="AA"||xy==="DD";
    if(conflict)problems.push("Unmerged change");
    if(xy.includes("T"))problems.push("File type change requires review");
    rows.push({path,index,worktree,conflict,problems});
  }
  return rows;
}
export async function collaborationJournalReview(store:GitJournalStore):Promise<{rows:ReviewJournalRow[];pending:string[]}>{
  const pending=await gitOperationJournal(store).pending(), names=await store.list(GIT_JOURNAL_ROOT);
  const rows:ReviewJournalRow[]=[];
  for(const name of names.filter(n=>n.endsWith(".intent.json")).sort()){
    const id=name.slice(0,-12);
    if(!/^[a-zA-Z0-9_-]{12,100}$/.test(id))throw Error("Invalid journal entry");
    const raw=await store.read(GIT_JOURNAL_ROOT+"/"+name);
    if(raw===null)throw Error("Journal changed during inspection");
    const i=JSON.parse(raw) as GitJournalIntent;
    const outcome=await store.read(GIT_JOURNAL_ROOT+"/"+id+".outcome.json");
    const o=outcome===null?null:JSON.parse(outcome) as GitJournalOutcome;
    if(i.schema!==1||i.id!==id||!["commit","publish","fast-forward"].includes(i.operation)||typeof i.actor!=="string"||typeof i.at!=="string"||typeof i.branch!=="string"||
      !publicationOid(i.localHead)||!publicationOid(i.intendedHead)||(i.remoteHead!==null&&!publicationOid(i.remoteHead))||
      (o&&(o.schema!==1||o.id!==id||!["verified","uncertain","not-applied"].includes(o.state)||typeof o.detail!=="string")))throw Error("Invalid journal record");
    const resolution=await store.read(GIT_JOURNAL_ROOT+"/"+id+".resolution.json");
    const z=resolution===null?null:JSON.parse(resolution) as GitJournalResolution;
    rows.push({id,operation:i.operation,actor:i.actor,at:i.at,branch:i.branch,state:z?"recovered":o?.state??"prepared",detail:z?"Intended state verified by "+z.actor+" at "+z.at+"; original outcome: "+(o?.state??"missing"):o?.detail??"No terminal outcome; inspect before retrying",localHead:i.localHead,remoteHead:i.remoteHead,intendedHead:i.intendedHead});
  }
  const pendingAgain=await gitOperationJournal(store).pending();
  if(JSON.stringify(pendingAgain)!==JSON.stringify(pending))throw Error("Journal changed during inspection");
  return {rows:rows.sort((a,b)=>b.at.localeCompare(a.at)||a.id.localeCompare(b.id)),pending};
}
export async function collaborationReview(host:GitReadHost,target:GitTarget,gate:SyncGate,policy:PublicationPolicy|null,store:GitJournalStore,observeRemote=false):Promise<CollaborationReview>{
  const release=gate.tryAcquire("sync");if(!release)throw Error("Another transaction or Git operation is active; retry review");
  try{
    const read=gitReadAdapter(host,target);
    const run=async(...args:string[])=>host.run(["--no-optional-locks","-c","core.fsmonitor=false","-c","protocol.ext.allow=never","-c","protocol.file.allow=never",...args]);
    const out=async(...args:string[])=>{const r=await run(...args);if(r.code!==0)throw Error("Git review failed: "+args[0]);return r.stdout;};
    const local=await read.inspect();
    const statusArgs=["status","--porcelain=v1","-z","--no-renames","--untracked-files=all","--ignore-submodules=none"];
    const raw=await out(...statusArgs), changes=parseReviewStatus(raw,policy);
    const issues=[...local.blockers];
    if(local.unmerged||local.operations.length)issues.push("Unmerged entries or Git operation in progress");
    if(!policy)issues.push("Configure explicit publication roots and extensions to review eligibility");
    else if(changes.some(c=>c.problems.length))issues.push("Local changes contain paths or states requiring review");
    let journal:ReviewJournalRow[]=[],pending:string[]=[];
    try{const j=await collaborationJournalReview(store);journal=j.rows;pending=j.pending;if(pending.length)issues.push("Unresolved operation journal; do not retry mutations");}
    catch{issues.push("Operation journal unreadable or inconsistent; inspect local records");}
    let source:CollaborationReview["source"]="cached",comparisonHead=local.upstreamHead,localHistory:PublicationScope|null=null,remoteHistory:PublicationScope|null=null;
    if(observeRemote){
      const remote=await read.observe(local);
      if(remote.kind!=="observed"){source="unavailable";comparisonHead=null;issues.push(remote.reason);}
      else{source="observed";comparisonHead=remote.head;}
      if(comparisonHead&&policy&&local.head&&comparisonHead!==local.head){
        const known=await run("cat-file","-e",comparisonHead+"^{commit}");
        if(known.code!==0){
          // Explicit remote review only. Never fetch into a branch or tracking ref.
          const fetched=await run("fetch","--no-tags","--no-write-fetch-head","--refmap=","--no-recurse-submodules","--no-auto-maintenance",target.remote,"refs/heads/"+target.branch);
          if(fetched.code!==0){issues.push("Remote commit objects unavailable");comparisonHead=null;source="unavailable";}
        }
        const again=await read.observe(local);
        if(comparisonHead&&(again.kind!=="observed"||again.head!==comparisonHead)){issues.push("Remote moved during inspection; refresh review");comparisonHead=null;source="unavailable";}
      }
    }
    if(policy&&local.head&&comparisonHead&&!local.blockers.length){
      try{
        const scope=publicationReader(host,policy), a=local.head,b=comparisonHead;
        const base=(await out("merge-base","--all",a,b)).trim().split(/\s+/);
        if(base.length!==1||!publicationOid(base[0]!))throw Error("No unique common ancestor");
        const common=base[0]!;
        if(common!==a&&common!==b)issues.push("Divergent history; both sides require review");
        localHistory=await scope.history(common,a);
        remoteHistory=await scope.history(common,b);
        if(localHistory?.problems.length||remoteHistory?.problems.length)issues.push("Committed history contains excluded paths or modes");
      }catch(e){issues.push(e instanceof Error?e.message:"History unavailable");}
    }
    const last=await read.inspect(), lastRaw=await out(...statusArgs);
    if(JSON.stringify(last)!==JSON.stringify(local)||lastRaw!==raw)throw Error("Local state changed during review; refresh");
    return {local,changes,localHistory,remoteHistory,journal,pending,issues,source,comparisonHead,checkedAt:new Date().toISOString(),policyConfigured:!!policy,complete:issues.length===0};
  }finally{release();}
}
