/* Controlled local commit creation. Explicitly staged, reviewed tree only;
 * no git add, stash, reset, implicit publication or release. */
import {gitReadAdapter,assertGitMutationRepository} from "./git_read_adapter.ts";
import type {GitReadHost,GitTarget} from "./git_read_adapter.ts";
import {publicationReader,publicationOid} from "./publication_scope.ts";
import type {PublicationPolicy,PublicationChange} from "./publication_scope.ts";
import {gitScopeFingerprint} from "./git_operation_journal.ts";
import type {GitJournal} from "./git_operation_journal.ts";
import type {SyncGate} from "./sync_controller.ts";
export interface CommitActor {code:string;name:string;email:string}
export interface CommitHost extends GitReadHost {
  canUpdateWorktree():boolean;
  /** Required host preflight under exclusive/cooperative operation coordination. */
  assertWorkspaceReady():Promise<void>;
  operationId():string;
  now():Date;
}
export interface CommitPreview {
  branch:string;head:string;tree:string;actor:CommitActor;message:string;changes:PublicationChange[];fingerprint:string;
}
export function controlledCommit(host:CommitHost,target:GitTarget,gate:SyncGate,policy:PublicationPolicy,journal:GitJournal,actor:CommitActor){
  const expected={...target}, person={...actor}, read=gitReadAdapter(host,expected), scope=publicationReader(host,policy);
  if(!/^[A-Za-z0-9_-]{3,80}$/.test(person.code)||!person.name.trim()||/[\x00-\x1f<>]/.test(person.name)||!/^[^\s<>@]+@[^\s<>@]+$/.test(person.email))throw Error("Explicit user code and Git author identity required");
  if(/^(main|master|trunk|release|production)(\/|$)/i.test(expected.branch))throw Error("Protected branch cannot receive collaboration commits");
  const run=async(...args:string[])=>host.run(["--no-optional-locks","-c","core.fsmonitor=false","-c","commit.gpgsign=false",...args]);
  const out=async(...args:string[])=>{const r=await run(...args);if(r.code!==0)throw Error("Git commit operation failed: "+args[0]);return r.stdout.trimEnd();};
  const cleanMessage=(s:string)=>{if(!s.trim()||s.length>500||/[\x00-\x1f\x7f]/.test(s))throw Error("Supply a single-line commit message (1–500 characters)");return s.trim();};
  async function inspect(message:string):Promise<CommitPreview>{
    if(!host.canUpdateWorktree())throw Error("Commit creation requires a dedicated quiescent workspace");
    await assertGitMutationRepository(host);
    if((await journal.pending()).length)throw Error("Unresolved Git operation journal; review before committing");
    const s=await read.inspect();
    if(s.blockers.length||s.unmerged||s.operations.length||!s.head||!publicationOid(s.head))throw Error("Local repository state requires review");
    const h=s.head;
    for(const role of ["AUTHOR","COMMITTER"]){
      const ident=await out("var","GIT_"+role+"_IDENT");
      if(!ident.startsWith(person.name+" <"+person.email+"> "))throw Error("Git "+role.toLowerCase()+" does not match selected user identity");
    }
    if((await run("diff","--quiet","--no-ext-diff","--")).code!==0)throw Error("Unstaged changes must be reviewed before committing");
    if((await out("ls-files","--others","--exclude-standard","-z")).length)throw Error("Untracked changes must be reviewed before committing");
    const changes=await scope.staged(h);
    if(!changes.length)throw Error("No staged engineering changes");
    if(changes.some(c=>c.problems.length))throw Error("Staged paths or file modes outside approved scope");
    const tree=await out("write-tree");
    if(!publicationOid(tree)||JSON.stringify(await scope.tree(h,tree))!==JSON.stringify(changes))throw Error("Index changed during preview");
    const base={branch:expected.branch,head:h,tree,actor:{...person},message:cleanMessage(message),changes};
    return {...base,fingerprint:await gitScopeFingerprint(base)};
  }
  async function preview(message:string):Promise<CommitPreview>{
    const release=gate.tryAcquire("sync");if(!release)throw Error("Another operation is active");
    try{return await inspect(message);}finally{release();}
  }
  async function apply(approved:CommitPreview){
    const release=gate.tryAcquire("sync");if(!release)throw Error("Another operation is active");
    let id="",prepared=false,attempted=false,head:string|null=null;
    try{
      await host.assertWorkspaceReady();
      const fresh=await inspect(approved.message);
      if(JSON.stringify(fresh)!==JSON.stringify(approved))throw Error("Commit preview is stale or modified");
      const commit=await out("commit-tree",fresh.tree,"-p",fresh.head,"-m",fresh.message,"-m","MDSE-Actor: "+person.code);
      if(!publicationOid(commit))throw Error("Invalid created commit object");
      if(await out("rev-parse",commit+"^{tree}")!==fresh.tree||await out("rev-list","--parents","-n","1",commit)!==commit+" "+fresh.head)throw Error("Created commit object differs from reviewed tree");
      const author=await out("show","-s","--format=%an <%ae>%n%cn <%ce>",commit);
      const ident=person.name+" <"+person.email+">";
      if(author!==ident+"\n"+ident)throw Error("Created commit identity differs from reviewed identity");
      // Object creation alone does not update the branch or index.
      if(JSON.stringify(await inspect(fresh.message))!==JSON.stringify(fresh))throw Error("State changed before commit intent");
      await host.assertWorkspaceReady();
      id=host.operationId();
      await journal.prepare({schema:1,id,operation:"commit",actor:person.code,at:host.now().toISOString(),branch:expected.branch,localHead:fresh.head,remoteHead:null,intendedHead:commit,scopeFingerprint:fresh.fingerprint,endpointFingerprint:null});
      prepared=true;
      // Recheck without calling inspect(), which correctly blocks unresolved intents.
      await assertGitMutationRepository(host);
      const last=await read.inspect();
      if(!host.canUpdateWorktree()||last.head!==fresh.head||last.blockers.length||last.unmerged||last.operations.length||await out("write-tree")!==fresh.tree||(await run("diff","--quiet","--no-ext-diff","--")).code!==0||(await out("ls-files","--others","--exclude-standard","-z")).length)throw Error("State changed after commit intent");
      attempted=true;
      await out("update-ref","--no-deref","refs/heads/"+expected.branch,commit,fresh.head);
      const after=await read.inspect();head=after.head;
      if(after.head!==commit||after.blockers.length||after.dirty||after.unmerged||after.operations.length)throw Error("Commit outcome requires inspection");
      await journal.finish({schema:1,id,state:"verified",at:host.now().toISOString(),localHead:head,remoteHead:null,detail:"Reviewed tree committed locally; not published or released"});
      return {state:"verified" as const,id,head};
    }catch(e){
      if(prepared){
        try{await journal.finish({schema:1,id,state:attempted?"uncertain":"not-applied",at:host.now().toISOString(),localHead:head,remoteHead:null,detail:attempted?"Inspect repository before retrying":"Commit ref update not attempted"});}catch{/* intent remains; never overwrite evidence */}
      }
      if(attempted)throw Error("Commit ref update attempted; inspect journal and repository before retrying");
      throw e;
    }finally{release();}
  }
  return {preview,apply};
}
