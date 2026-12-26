/** A refresh handoff is untrusted input. Recompile from captured bytes and live
 * notes, never execute supplied postimages. No filesystem writer in this module. */
import {sha256Text,Sha256} from "../../importer/src/sha256.ts";
import {validatePartRefreshRequest,makePartRefreshManifest} from "../../importer/src/part_refresh_bundle.ts";
import {compileReviewedPartRefresh,reviewPartRefreshProposals} from "../../importer/src/part_refresh_review.ts";
import {vaultSchemaOf,CURRENT_VAULT_SCHEMA} from "../../core/src/vault_migrations.ts";
import {workspaceVaultUid} from "../../core/src/workspace_coordination.ts";
import {documentSafeRelative} from "../../core/src/document_identity.ts";
import {importSnapshotPath} from "../../core/src/import_package.ts";
export const PART_REFRESH_HANDOFF_LIMIT=64*1024*1024;
const paObj=(x:unknown):x is Record<string,any>=>!!x&&typeof x==="object"&&!Array.isArray(x);
const paCanon=(v:unknown):string=>Array.isArray(v)?"["+v.map(paCanon).join(",")+"]":paObj(v)?"{"+Object.keys(v).sort().map(k=>JSON.stringify(k)+":"+paCanon(v[k])).join(",")+"}":JSON.stringify(v)??"null";
const paHash=(x:unknown)=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
export interface PartRefreshSource {name:string;size:number;arrayBuffer():Promise<ArrayBuffer>}
export interface PartRefreshHandoff {schema:"mdse-part-refresh-handoff/1";requestText:string;manifestText:string;proposalText:string;vaultMarkerSha256:string;candidate:ReturnType<typeof compileReviewedPartRefresh>}
export function parsePartRefreshHandoff(text:string):PartRefreshHandoff{
 if(new TextEncoder().encode(text).length>PART_REFRESH_HANDOFF_LIMIT)throw Error("Refresh handoff exceeds 64 MiB");
 const h=JSON.parse(text);
 if(!paObj(h)||h.schema!=="mdse-part-refresh-handoff/1"||Object.keys(h).sort().join(",")!=="candidate,manifestText,proposalText,requestText,schema,vaultMarkerSha256"||
 !["requestText","manifestText","proposalText"].every(k=>typeof h[k]==="string"&&new TextEncoder().encode(h[k]).length<=16*1024*1024)||!paHash(h.vaultMarkerSha256)||!paObj(h.candidate)||h.candidate.schema!=="mdse-part-refresh-change-candidate/1"||h.candidate.authorizesWrite!==false||!Array.isArray(h.candidate.approvedRows)||h.candidate.approvedRows.length<1||h.candidate.approvedRows.length>500)throw Error("Use a current reviewed part refresh handoff; legacy candidate is not applicable");
 return h as PartRefreshHandoff;
}
export interface PartRefreshCollectionInput {requestText:string;manifestText:string;proposalText:string}
async function partRefreshCollectionContext(input:PartRefreshCollectionInput,sources:readonly PartRefreshSource[],live:readonly [string,string][],marker:string,actor:string){
 for(const raw of [input.requestText,input.manifestText,input.proposalText])if(typeof raw!=="string"||new TextEncoder().encode(raw).length>16*1024*1024)throw Error("Select original evidence request/manifest and AI proposals, maximum 16 MiB each");
 const manifest=JSON.parse(input.manifestText),proposals=JSON.parse(input.proposalText),uid=workspaceVaultUid(marker);
 if(!uid||vaultSchemaOf(marker)!==CURRENT_VAULT_SCHEMA||!paObj(manifest)||manifest.vaultUid!==uid||manifest.reviewer!==actor||!(/^[a-z][a-z-]{12}$/).test(actor))throw Error("Vault marker, identity/schema or reviewing author changed");
 if(sha256Text(input.requestText)!==manifest.requestFileSha256||!paHash(manifest.locationMapSha256))throw Error("Original request or location map fingerprint missing or changed");
 const selection=validatePartRefreshRequest(JSON.parse(input.requestText),live);
 if(!selection.references.length||sources.length<1||sources.length>100)throw Error("Select the original extracted Evidence files (1–100)");
 const expected=new Map<string,{path:string;sha256:string;size:number}>(),sourcePaths=new Set<string>();
 const associations=selection.references.map(({ownerUid,ownerPath,ownerRevision,ref})=>{
  const ext=ref.file.slice(ref.file.lastIndexOf(".")+1).toLowerCase(),path="Evidence/"+ref.sha256+"."+ext;
  const prior=expected.get(path);if(prior&&prior.size!==ref.size)throw Error("Conflicting evidence sizes");
  expected.set(path,{path,sha256:ref.sha256,size:ref.size});sourcePaths.add(JSON.stringify([ref.root,ref.file]));
  return {ownerUid,ownerPath,ownerRevision,kind:ref.kind,root:ref.root,file:ref.file,documentRevision:ref.rev,sha256:ref.sha256,size:ref.size,packagePath:path};
 });
 if(sources.length!==expected.size)throw Error("Select exactly the original unique Evidence files");
 let total=0;const seen=new Set<string>(),files=[];
 for(const f of sources){
  const path="Evidence/"+f.name,w=expected.get(path);
  if(!w||seen.has(path)||f.size!==w.size||f.size<=0||f.size>25*1024*1024||(total+=f.size)>200*1024*1024)throw Error("Missing, duplicate, unrelated or oversized evidence: "+f.name);
  const bytes=new Uint8Array(await f.arrayBuffer());
  if(bytes.length!==w.size||new Sha256().update(bytes).hex()!==w.sha256)throw Error("Evidence bytes differ: "+f.name);
  seen.add(path);files.push({...w,bytes});
 }
 files.sort((a,b)=>a.path.localeCompare(b.path));
 const rebuilt=makePartRefreshManifest(selection,{files,associations,summary:{selectedParts:(selection.request as any).parts.length,associations:associations.length,distinctSourcePaths:sourcePaths.size,uniqueFiles:files.length,uniqueBytes:total}},{vaultUid:uid,reviewer:actor,locationMapSha256:manifest.locationMapSha256,requestFileSha256:sha256Text(input.requestText)});
 const review=reviewPartRefreshProposals(proposals,selection,rebuilt,manifest,live);
 const fingerprint=sha256Text(JSON.stringify([input.requestText,input.manifestText,input.proposalText,sha256Text(marker),actor,review]));
 return {review,fingerprint,selection,rebuilt,manifest,proposals};
}
/** Preview returned AI proposals against the same captured evidence and exact model
 * reconstruction as the existing Importer handoff; does not prepare any write. */
export async function reviewPartRefreshCollection(input:PartRefreshCollectionInput,sources:readonly PartRefreshSource[],live:readonly [string,string][],marker:string,actor:string){
 const ctx=await partRefreshCollectionContext(input,sources,live,marker,actor);
 const rows=ctx.review.rows.map(r=>({...r,conditions:ctx.proposals.proposals[r.row-1]?.conditions??"",confidence:ctx.proposals.proposals[r.row-1]?.confidence??"",rationale:ctx.proposals.proposals[r.row-1]?.rationale??"",document:ctx.rebuilt.associations.find(a=>a.ownerPath===r.ownerPath&&a.packagePath===r.evidencePackagePath&&a.sha256===r.evidenceSha256)}));
 return {fingerprint:ctx.fingerprint,counts:ctx.review.counts,rows};
}
export async function preparePartRefreshCollection(input:PartRefreshCollectionInput,sources:readonly PartRefreshSource[],live:readonly [string,string][],marker:string,actor:string,selected:readonly number[],expected:string){
 const ctx=await partRefreshCollectionContext(input,sources,live,marker,actor);
 if(ctx.fingerprint!==expected)throw Error("Review changed; inspect returned proposals again");
 const candidate=compileReviewedPartRefresh(ctx.proposals,ctx.selection,ctx.rebuilt,ctx.manifest,live,selected,actor);
 const h:PartRefreshHandoff={schema:"mdse-part-refresh-handoff/1",requestText:input.requestText,manifestText:input.manifestText,proposalText:input.proposalText,vaultMarkerSha256:sha256Text(marker),candidate};
 const text=JSON.stringify(h),verified=await verifyPartRefreshHandoff(text,sources,live,marker,actor);
 return {text,fingerprint:verified.fingerprint,rows:verified.rows,writes:verified.writes};
}
export async function verifyPartRefreshHandoff(text:string,sources:readonly PartRefreshSource[],live:readonly [string,string][],marker:string,actor:string){
 const h=parsePartRefreshHandoff(text);
 if(sha256Text(marker)!==h.vaultMarkerSha256||h.candidate.reviewer!==actor)throw Error("Vault marker or reviewing author changed");
 const ctx=await partRefreshCollectionContext({requestText:h.requestText,manifestText:h.manifestText,proposalText:h.proposalText},sources,live,marker,actor);
 const candidate=compileReviewedPartRefresh(ctx.proposals,ctx.selection,ctx.rebuilt,ctx.manifest,live,h.candidate.approvedRows,actor);
 if(paCanon(candidate)!==paCanon(h.candidate))throw Error("Candidate differs from freshly reconstructed changes; prepare again");
 for(const c of candidate.changes)if(!documentSafeRelative(c.path)||!importSnapshotPath(c.path)||!/^\d{17}[a-z-]{13}$/.test(c.uid))throw Error("Unsafe target or ungoverned UID: "+c.path);
 const fingerprint=sha256Text(text);
 return {fingerprint,rows:candidate.review.rows.filter(r=>candidate.approvedRows.includes(r.row)),writes:candidate.changes.map(({path,before,after})=>({path,before,after})),snapshotSha256:candidate.review.modelSnapshotSha256};
}

/** Reverse only a complete exact reviewed postimage. Reconstruct the original
 * snapshot and rerun the same source/semantic review before allowing new writes. */
export async function verifyPartRefreshReversal(text:string,sources:readonly PartRefreshSource[],live:readonly [string,string][],marker:string,actor:string){
 const h=parsePartRefreshHandoff(text),current=new Map(live);
 if(!Array.isArray(h.candidate.changes)||h.candidate.changes.length<1||h.candidate.changes.length>20)throw Error("Invalid reversal targets");
 const seen=new Set<string>();
 for(const c of h.candidate.changes){
  if(!paObj(c)||typeof c.path!=="string"||typeof c.before!=="string"||typeof c.after!=="string"||seen.has(c.path)||current.get(c.path)!==c.after)throw Error("Undo held: current target differs from reviewed postimage");
  seen.add(c.path);current.set(c.path,c.before);
 }
 const result=await verifyPartRefreshHandoff(text,sources,[...current],marker,actor);
 return {...result,writes:[...result.writes].reverse().map(w=>({path:w.path,before:w.after,after:w.before}))};
}
