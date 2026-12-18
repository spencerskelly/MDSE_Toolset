/* Guarded collaboration on already committed work. Never creates commits, merges
 * divergent history, resolves conflicts, resets, stashes or approves releases.
 * Preview may fetch objects without updating tracking refs. Host must supply a
 * trusted Git runner, the shared gate, and explicit worktree capability. */
import {gitReadAdapter,assertGitMutationRepository} from "./git_read_adapter.ts";
import type { GitReadHost, GitTarget } from "./git_read_adapter.ts";
import type { SyncLocal, SyncGate } from "./sync_controller.ts";
import {publicationReader} from "./publication_scope.ts";
import type {PublicationPolicy,PublicationScope} from "./publication_scope.ts";
import {gitScopeFingerprint} from "./git_operation_journal.ts";
import type {GitJournal} from "./git_operation_journal.ts";

export type GitSyncAction = "none" | "publish" | "fast-forward" | "review";
export interface GitSyncPreview { action:GitSyncAction; reason:string; branch:string; remote:string; localHead:string|null; remoteHead:string|null; cachedHead:string|null; endpointFingerprint:string|null; scope:PublicationScope|null; scopeFingerprint:string|null }
export interface GitSyncReceipt { state:"current"|"review"|"deferred"|"uncertain"; detail:string; action:GitSyncAction; localHead:string|null; remoteHead:string|null }
export interface GitSyncHost extends GitReadHost {
  /** True only in a dedicated, quiescent workspace with independent writers excluded.
   * The Obsidian desktop host cannot yet supply this guarantee. */
  canUpdateWorktree(): boolean;
  /** Required host preflight for all governed mutations, including push. */
  assertWorkspaceReady():Promise<void>;
}
const gitSyncOid = (s:string|null):s is string=>!!s&&/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(s);
export interface GitSyncSafety { policy:PublicationPolicy; journal:GitJournal; actor:string; operationId():string; now():Date }
export function gitSyncOperations(host:GitSyncHost,target:GitTarget,gate:SyncGate,safety:GitSyncSafety) {
  if(!/^[A-Za-z0-9_-]{3,80}$/.test(safety.actor))throw Error("Explicit actor code required");
  const scopeReader=publicationReader(host,safety.policy), actor=safety.actor;
  const expected={...target}, read=gitReadAdapter(host,expected), ref="refs/heads/"+expected.branch;
  const run=async(...args:string[])=>host.run(["--no-optional-locks","-c","core.fsmonitor=false","-c","protocol.ext.allow=never","-c","protocol.file.allow=never","-c","push.followTags=false","-c","push.recurseSubmodules=no","-c","remote."+expected.remote+".mirror=false",...args]);
  const out=async(...args:string[])=>{const r=await run(...args);if(r.code!==0)throw Error("Git operation unavailable: "+args[0]);return r.stdout.trimEnd();};
  const blocked=(s:SyncLocal)=>s.blockers.length||s.dirty||s.unmerged||s.operations.length||!gitSyncOid(s.head)||!gitSyncOid(s.upstreamHead);
  const view=(s:SyncLocal|null,action:GitSyncAction,reason:string,remoteHead:string|null=null,endpointFingerprint:string|null=null,scope:PublicationScope|null=null,scopeFingerprint:string|null=null):GitSyncPreview=>({action,reason,branch:expected.branch,remote:expected.remote,localHead:s?.head??null,remoteHead,cachedHead:s?.upstreamHead??null,endpointFingerprint,scope,scopeFingerprint});
  const receipt=(p:GitSyncPreview,state:GitSyncReceipt["state"],detail:string,localHead=p.localHead,remoteHead=p.remoteHead):GitSyncReceipt=>({state,detail,action:p.action,localHead,remoteHead});
  async function endpoint():Promise<string>{
    if(/^(main|master|trunk|release|production)(\/|$)/i.test(expected.branch))throw Error("Protected branch is not a collaboration target");
    const fetch=await out("remote","get-url","--all",expected.remote), push=await out("remote","get-url","--push","--all",expected.remote);
    if(!fetch||/[\r\n]/.test(fetch)||fetch!==push)throw Error("One identical fetch and push endpoint is required");
    // Do not leak credentials or endpoint paths in previews or receipts.
    if(!/^(https:\/\/|ssh:\/\/|[^@\s]+@[^:\s]+:)/.test(fetch))throw Error("Unsupported collaboration remote transport");
    const sym=await out("ls-remote","--symref",expected.remote,"HEAD");
    const defaultRef=sym.split(/\r?\n/).map(s=>/^ref: (refs\/heads\/[^\t]+)\tHEAD$/.exec(s)?.[1]).filter(Boolean);
    if(defaultRef.length!==1||defaultRef[0]===ref)throw Error("Cannot establish non-default collaboration branch");
    return fetch;
  }
  async function endpointFingerprint(ep:string):Promise<string>{return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(ep))),b=>b.toString(16).padStart(2,"0")).join("");}
  async function ancestor(a:string,b:string):Promise<boolean>{
    const r=await run("merge-base","--is-ancestor",a,b);
    if(r.code===0)return true;if(r.code===1)return false;throw Error("Cannot establish commit ancestry");
  }
  async function classify():Promise<GitSyncPreview>{
    if((await safety.journal.pending()).length)return view(null,"review","Unresolved Git operation journal; inspect before synchronization");
    await assertGitMutationRepository(host);
    const s=await read.inspect();
    if(blocked(s))return view(s,"review","Local changes, operations or target identity require review");
    const h=s.head!, cached=s.upstreamHead!, ep=await endpoint(), fingerprint=await endpointFingerprint(ep);
    const r=await read.observe(s);
    if(r.kind!=="observed"||!gitSyncOid(r.head))return view(s,"review",r.kind==="observed"?"Invalid remote identity":r.reason);
    if(h===r.head)return view(s,"none","Local and observed remote commits match",r.head);
    // Download objects only, without writing tracking refs or FETCH_HEAD.
    await out("fetch","--no-tags","--no-write-fetch-head","--refmap=","--no-recurse-submodules","--no-auto-maintenance",expected.remote,ref);
    const again=await read.inspect(), observed=await read.observe(again);
    if(blocked(again)||again.head!==h||again.upstreamHead!==cached||observed.kind!=="observed"||observed.head!==r.head||await endpoint()!==ep)
      return view(again,"review","Repository changed during preview; check again");
    const action=await ancestor(r.head,h)?"publish":await ancestor(h,r.head)?"fast-forward":null;
    if(action){
      const scope=await scopeReader.history(action==="publish"?r.head:h,action==="publish"?h:r.head);
      return view(s,scope.problems.length?"review":action,scope.problems.length?"Commit history contains paths or modes outside approved scope":"Linear committed history is eligible for explicit review",r.head,fingerprint,scope,await gitScopeFingerprint(scope));
    }
    return view(s,"review","Divergent history; preserve both sides and review",r.head);
  }
  async function preview():Promise<GitSyncPreview>{
    const release=gate.tryAcquire("sync");if(!release)return view(null,"review","Another transaction or Git operation is active");
    try{return await classify();}catch(e){return view(null,"review",e instanceof Error?e.message:String(e));}finally{release();}
  }
  async function apply(approved:GitSyncPreview):Promise<GitSyncReceipt>{
    const release=gate.tryAcquire("sync");if(!release)return receipt(approved,"deferred","Another transaction or Git operation is active");
    let attempted=false, prepared=false, id="";
    let finalLocal:string|null=null, finalRemote:string|null=null;
    async function finish(state:"verified"|"uncertain"|"not-applied",detail:string){await safety.journal.finish({schema:1,id,state,at:safety.now().toISOString(),localHead:finalLocal,remoteHead:finalRemote,detail});}
    try{
      if(approved.action!=="publish"&&approved.action!=="fast-forward")return receipt(approved,"review","Only explicitly reviewed publish or fast-forward plans may be applied");
      await host.assertWorkspaceReady();
      const fresh=await classify();
      if(fresh.action!==approved.action||fresh.branch!==approved.branch||fresh.remote!==approved.remote||fresh.localHead!==approved.localHead||fresh.remoteHead!==approved.remoteHead||fresh.cachedHead!==approved.cachedHead||fresh.endpointFingerprint!==approved.endpointFingerprint||!fresh.scope||fresh.scopeFingerprint!==approved.scopeFingerprint||!approved.scope||await gitScopeFingerprint(approved.scope)!==fresh.scopeFingerprint)
        return receipt(fresh,"review","Preview is stale; review a new plan");
      const h=fresh.localHead!, r=fresh.remoteHead!, ep=await endpoint();
      if(await endpointFingerprint(ep)!==fresh.endpointFingerprint)return receipt(fresh,"review","Configured endpoint changed; review a new plan");
      const last=await read.inspect(), remote=await read.observe(last);
      if(blocked(last)||last.head!==h||last.upstreamHead!==fresh.cachedHead||remote.kind!=="observed"||remote.head!==r||await endpoint()!==ep)
        return receipt(fresh,"review","State changed before operation; no mutation attempted");
      if(fresh.action==="fast-forward"&&!host.canUpdateWorktree())return receipt(fresh,"review","Worktree update requires an independently quiescent workspace");
      if(!fresh.scopeFingerprint)return receipt(fresh,"review","Publication scope not verified");
      if(!await ancestor(fresh.action==="publish"?r:h,fresh.action==="publish"?h:r))return receipt(fresh,"review","Fast-forward ancestry no longer established");
      await host.assertWorkspaceReady();
      id=safety.operationId();
      await safety.journal.prepare({schema:1,id,operation:fresh.action,actor,at:safety.now().toISOString(),branch:expected.branch,localHead:h,remoteHead:r,intendedHead:fresh.action==="publish"?h:r,scopeFingerprint:fresh.scopeFingerprint,endpointFingerprint:fresh.endpointFingerprint});
      prepared=true;
      await assertGitMutationRepository(host);
      const finalCheck=await read.inspect(), finalObserved=await read.observe(finalCheck);
      if(blocked(finalCheck)||finalCheck.head!==h||finalCheck.upstreamHead!==fresh.cachedHead||finalObserved.kind!=="observed"||finalObserved.head!==r||await endpoint()!==ep||(fresh.action==="fast-forward"&&!host.canUpdateWorktree())){
        await finish("not-applied","State changed after durable intent; no mutation attempted");
        return receipt(fresh,"review","State changed after durable intent; no mutation attempted");
      }
      if(fresh.action==="publish"){
        // Explicit expected remote OID is a lease, not permission to rewrite history.
        // Pinned source OID + proven ancestor + exact lease prevent a non-fast-forward.
        attempted=true;
        await out("push","--porcelain","--force-with-lease="+ref+":"+r,"--",ep,h+":"+ref);
      }else{
        attempted=true;
        await out("merge","--ff-only","--no-autostash","--no-edit",r);
      }
      const after=await read.inspect(), actual=await read.observe(after);
      const wanted=fresh.action==="publish"?h:r;
      finalLocal=after.head;finalRemote=actual.kind==="observed"?actual.head:null;
      if(blocked(after)||after.head!==wanted||actual.kind!=="observed"||actual.head!==wanted){
        await finish("uncertain","Operation attempted; final state differs or is unavailable");
        return receipt(fresh,"uncertain","Operation attempted; final state differs or is unavailable. Inspect before retrying.",finalLocal,finalRemote);
      }
      await finish("verified","Local and remote commits verified at the same identity");
      return receipt(fresh,"current","Local and remote commits verified at the same identity",after.head,actual.head);
    }catch(e){
      if(prepared){try{await finish(attempted?"uncertain":"not-applied",attempted?"Inspect before retrying":"No Git mutation attempted");}catch{/* prepared intent preserved */}}
      return receipt(approved,attempted?"uncertain":"review",(attempted?"Operation attempted; inspect before retrying. ":"No mutation attempted. ")+(e instanceof Error?e.message:String(e)),null,null);
    }finally{release();}
  }
  return {preview,apply};
}
