/* Narrow engineering resolution pilot. A plan archives all three pinned texts
 * and identifies decisions; staging requires an independently isolated host.
 * No automatic checkout, merge, commit, push, deletion or approval. */
import {engineeringNoteReview} from "./engineering_conflict.ts";
import {gitScopeFingerprint} from "./git_operation_journal.ts";
import {publicationOid,publicationPathProblems} from "./publication_scope.ts";
import type {PublicationPolicy} from "./publication_scope.ts";
import type {ConflictComparison} from "./conflict_comparison.ts";
import type {SyncGate} from "./sync_controller.ts";
export type ResolutionChoice="first"|"second"|"ancestor";
export interface ResolutionRequest {path:string;choices:Record<string,ResolutionChoice>;actor:string;reason:string;expectedOids:readonly string[]}
export interface ResolutionPlan {schema:1;path:string;actor:string;reason:string;choices:Record<string,ResolutionChoice>;expectedOids:readonly string[];versions:{oid:string;mode:string;text:string}[];candidate:string;validationFingerprint:string;fingerprint:string}
export interface ResolutionValidation {issues:string[];fingerprint:string}
export interface ResolutionHost {
  /** Must return a fresh index-conflict comparison. No nested gate acquisition. */
  compare(path:string):Promise<ConflictComparison>;
  /** Must validate the proposed source against a fresh complete workspace. */
  validate(path:string,candidate:string):Promise<ResolutionValidation>;
  /** Must create an exclusive durable archive of the entire plan; no replacement. */
  archive(id:string,plan:ResolutionPlan):Promise<void>;
  readArchive(id:string):Promise<ResolutionPlan|null>;
  operationId():string;
  /** Only an independently quiescent workspace may return true. */
  canStage():boolean;
  /** Only required for live staging, never for read-only proposal archival. */
  assertWorkspaceReady():Promise<void>;
  /** Adapter must guarantee CAS for index stages AND working text and validate
   * the resulting index and worktree. No fallback to git add or overwrite. */
  compareAndStage(plan:ResolutionPlan):Promise<void>;
}
export function engineeringResolution(host:ResolutionHost,gate:SyncGate,policy:PublicationPolicy){
 const allowed={roots:[...policy.roots],extensions:[...policy.extensions]};
 async function inspect(request:ResolutionRequest):Promise<ResolutionPlan>{
  if(!/^[A-Za-z0-9_-]{3,80}$/.test(request.actor)||!request.reason.trim()||request.reason.length>1000||/[\x00-\x1f\x7f]/.test(request.reason))throw Error("Explicit actor and single-line engineering reason required");
  if(!request.path.toLowerCase().endsWith(".md")||publicationPathProblems(request.path,allowed).length)throw Error("Resolution path outside approved scope");
  const cmp=await host.compare(request.path);
  if(cmp.kind!=="index"||cmp.path!==request.path||cmp.versions.length!==3||cmp.versions.some(v=>!v.oid||!publicationOid(v.oid)||v.mode!=="100644"||v.text===null))throw Error("Three complete regular Markdown index stages required");
  const versions=cmp.versions.map(v=>({oid:v.oid!,mode:v.mode!,text:v.text!}));
  if(JSON.stringify(versions.map(v=>v.oid))!==JSON.stringify(request.expectedOids))throw Error("Reviewed conflict versions changed; refresh comparison");
  const [base,first,second]=versions;
  const preliminary=engineeringNoteReview(base!.text,first!.text,second!.text);
  const keys=preliminary.rows.map(r=>r.key);
  if(!keys.length||preliminary.rows.some(r=>r.category!=="Property"||r.protected||!Object.hasOwn(request.choices,r.key))||Object.keys(request.choices).some(k=>!keys.includes(k)))throw Error("Explicit choices for every changed supported property required; protected fields use their existing workflow");
  const choices=Object.fromEntries(Object.entries(request.choices).sort(([a],[b])=>a.localeCompare(b))) as Record<string,ResolutionChoice>;
  const review=engineeringNoteReview(base!.text,first!.text,second!.text,choices);
  if(review.candidate===null||review.issues.length)throw Error("Engineering resolution unavailable: "+review.issues.join("; "));
  const validated=await host.validate(request.path,review.candidate);
  if(validated.issues.length||!validated.fingerprint)throw Error("Workspace validation failed: "+validated.issues.join("; "));
  const data={schema:1 as const,path:request.path,actor:request.actor,reason:request.reason.trim(),choices,expectedOids:[...request.expectedOids],versions,candidate:review.candidate,validationFingerprint:validated.fingerprint};
  return {...data,fingerprint:await gitScopeFingerprint(data)};
 }
 async function preview(request:ResolutionRequest){
  const release=gate.tryAcquire("sync");if(!release)throw Error("Another transaction or Git operation is active");
  try{return await inspect(request);}finally{release();}
 }
 async function confirm(approved:ResolutionPlan,stage=false){
  const release=gate.tryAcquire("sync");if(!release)throw Error("Another transaction or Git operation is active");
  try{
   if(stage&&!host.canStage())throw Error("Staging requires an independently quiescent workspace and compare-and-stage capability");
   if(stage)await host.assertWorkspaceReady();
   const fresh=await inspect(approved);
   if(JSON.stringify(fresh)!==JSON.stringify(approved))throw Error("Resolution plan is stale or modified");
   const id=host.operationId();
   if(!/^[A-Za-z0-9_-]{12,100}$/.test(id))throw Error("Invalid resolution ID");
   await host.archive(id,fresh);
   if(JSON.stringify(await host.readArchive(id))!==JSON.stringify(fresh))throw Error("Resolution archive readback failed");
   if(!stage)return {id,state:"recorded" as const};
   if(!host.canStage()||JSON.stringify(await inspect(approved))!==JSON.stringify(fresh))throw Error("Resolution archived but staging blocked by changed state");
   await host.assertWorkspaceReady();
   try{await host.compareAndStage(fresh);}catch{throw Error("Resolution "+id+" archived; staging outcome uncertain, inspect before retrying");}
   return {id,state:"staged" as const};
  }finally{release();}
 }
 return {preview,confirm};
}
