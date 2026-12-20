/* Prepare an isolated Git index from an approved engineering resolution.
 * Never installs the index, edits the working tree, commits or pushes.
 * The adapter must use a separate GIT_INDEX_FILE and exclusive local storage. */
import {gitScopeFingerprint} from "./git_operation_journal.ts";
import {publicationOid,publicationPathProblems} from "./publication_scope.ts";
import type {PublicationPolicy} from "./publication_scope.ts";
import type {ResolutionPlan} from "./engineering_resolution.ts";
import {engineeringNoteReview} from "./engineering_conflict.ts";
import {withWorkspaceLease} from "./workspace_lease.ts";
import type {WorkspaceLeaseRecord,WorkspaceLeaseStore} from "./workspace_lease.ts";
export interface StageSnapshot {head:string;branch:string;mergeHeads:string[];index:string;worktreeText:string;workspaceFingerprint:string}
export interface PreparedStage {schema:1|2;id:string;actor:string;at:string;path:string;planFingerprint:string;before:StageSnapshot;candidateOid:string;candidateText?:string}
export interface StageOutcome {schema:1;id:string;state:"prepared-index"|"uncertain";detail:string;indexFingerprint:string|null}
export interface IsolatedStageHost {
 lease:WorkspaceLeaseStore;
 /** Bound desktop staging retains exact candidate source before Git writes. */
 retainCandidateSource?:boolean;
 /** Check all workspace journals while the staging lease is held. */
 assertWorkspaceReady():Promise<void>;
 snapshot(path:string):Promise<StageSnapshot>;
 /** Revalidate engineering plan against the exact current workspace. */
 validate(plan:ResolutionPlan):Promise<string>;
 readPlan():Promise<ResolutionPlan|null>;
 hashBlob(text:string):Promise<string>;
 prepare(intent:PreparedStage):Promise<void>;
 readIntent(id:string):Promise<PreparedStage|null>;
 /** Materialize candidate in a private index, not the live index. */
 buildPrivateIndex(id:string,before:StageSnapshot,path:string,oid:string,text:string):Promise<string>;
 finish(outcome:StageOutcome):Promise<void>;
 readOutcome(id:string):Promise<StageOutcome|null>;
}
import {parseStageEntries,verifyPreparedIndex} from "./private_stage_index.ts";
export {parseStageEntries,verifyPreparedIndex} from "./private_stage_index.ts";
export type {StageEntry} from "./private_stage_index.ts";
export async function prepareIsolatedStage(host:IsolatedStageHost,plan:ResolutionPlan,policy:PublicationPolicy,lease:WorkspaceLeaseRecord):Promise<StageOutcome>{
 if(lease.actor!==plan.actor||lease.operation!=="prepare-stage"||publicationPathProblems(plan.path,policy).length||!plan.path.toLowerCase().endsWith(".md"))throw Error("Resolution identity or scope invalid");
 return withWorkspaceLease(host.lease,lease,async assertOwned=>{
  await host.assertWorkspaceReady();
  const archived=await host.readPlan();
  if(JSON.stringify(archived)!==JSON.stringify(plan))throw Error("Resolution archive missing or modified");
  const {fingerprint,...unsigned}=plan;
  if(await gitScopeFingerprint(unsigned)!==fingerprint)throw Error("Resolution fingerprint invalid");
  if(plan.schema!==1||plan.versions.length!==3||plan.expectedOids.length!==3||plan.versions.some((v,i)=>v.mode!=="100644"||v.oid!==plan.expectedOids[i]||!publicationOid(v.oid)))throw Error("Invalid archived stage identities");
  for(const v of plan.versions)if(await host.hashBlob(v.text)!==v.oid)throw Error("Archived source does not match reviewed Git object");
  const [a,b,c]=plan.versions;
  const preliminary=engineeringNoteReview(a!.text,b!.text,c!.text);
  if(!preliminary.rows.length||preliminary.rows.some(x=>x.protected||x.category!=="Property"||!Object.hasOwn(plan.choices,x.key))||Object.keys(plan.choices).length!==preliminary.rows.length)throw Error("Resolution choices incomplete or protected");
  const proposed=engineeringNoteReview(a!.text,b!.text,c!.text,plan.choices);
  if(proposed.issues.length||proposed.candidate===null||proposed.candidate!==plan.candidate)throw Error("Archived candidate does not match supported engineering choices");
  const before=await host.snapshot(plan.path);
  if(!publicationOid(before.head)||!before.branch||/^(main|master|trunk|release|production)(\/|$)/i.test(before.branch)||before.mergeHeads.length!==1||!before.mergeHeads.every(publicationOid))throw Error("Only an existing merge conflict on a non-protected branch is supported");
  if(before.workspaceFingerprint!==plan.validationFingerprint||await host.validate(plan)!==plan.validationFingerprint)throw Error("Workspace validation changed; refresh proposal");
  const oid=await host.hashBlob(plan.candidate);
  if(!publicationOid(oid))throw Error("Invalid candidate blob identity");
  const original=parseStageEntries(before.index).filter(e=>e.path===plan.path).sort((a,b)=>a.stage-b.stage);
  if(original.length!==3||original.some((e,i)=>e.stage!==i+1||e.mode!=="100644"||e.oid!==plan.expectedOids[i]))throw Error("Reviewed index stages changed");
  if(host.retainCandidateSource&&new TextEncoder().encode(plan.candidate).length>1024*1024)throw Error("Candidate source exceeds retained staging limit");
  const intent:PreparedStage={schema:host.retainCandidateSource?2:1,id:lease.id,actor:lease.actor,at:lease.at,path:plan.path,planFingerprint:plan.fingerprint,before,candidateOid:oid,...(host.retainCandidateSource?{candidateText:plan.candidate}:{})};
  await assertOwned();
  await host.assertWorkspaceReady();
  await host.prepare(intent);
  if(JSON.stringify(await host.readIntent(lease.id))!==JSON.stringify(intent))throw Error("Staging intent readback failed");
  try{
   await assertOwned();
   if(JSON.stringify(await host.snapshot(plan.path))!==JSON.stringify(before))throw Error("Workspace changed after staging intent");
   const privateIndex=await host.buildPrivateIndex(lease.id,before,plan.path,oid,plan.candidate);
   verifyPreparedIndex(before.index,privateIndex,plan.path,plan.expectedOids,oid);
   await assertOwned();
   if(JSON.stringify(await host.snapshot(plan.path))!==JSON.stringify(before))throw Error("Live workspace changed during private preparation");
   const outcome:StageOutcome={schema:1,id:lease.id,state:"prepared-index",detail:"Private index verified; live index and working tree unchanged",indexFingerprint:await gitScopeFingerprint(privateIndex)};
   await host.finish(outcome);
   if(JSON.stringify(await host.readOutcome(lease.id))!==JSON.stringify(outcome))throw Error("Staging outcome readback failed");
   return outcome;
  }catch(e){
   const outcome:StageOutcome={schema:1,id:lease.id,state:"uncertain",detail:"Private preparation incomplete; preserve intent and inspect before retrying",indexFingerprint:null};
   try{if(await host.readOutcome(lease.id)===null)await host.finish(outcome);}catch{/* preserve intent */}
   throw Error("Private stage "+lease.id+" requires review: "+(e instanceof Error?e.message:String(e)));
  }
 });
}
