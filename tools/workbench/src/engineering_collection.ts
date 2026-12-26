/* Scope and association planning for optional engineering enrichment. No model
 * or source writes; identity and document bytes must be rechecked by the host. */
import MDSE from "../../core/src/mdse_core.js";
import type {ModelIndex,Note} from "./index.ts";
import type {ImportPackage} from "../../core/src/import_package.ts";
import {importSnapshotPath} from "../../core/src/import_package.ts";
import {documentSafeRelative} from "../../core/src/document_identity.ts";
import {portableDocumentRootAllowed} from "../../core/src/portable_locations.ts";
import {sha256Text} from "../../importer/src/sha256.ts";
import {buildEffectiveParameterIndex,epIsAbstract,epRefreshPackage} from "./effective_parameters.ts";
import type {EPRow} from "./effective_parameters.ts";
import {extRefsOf,extTargetOf,matchDocumentToPart,isRedlineName,EXT_FILE_TYPES,planAddExtRefs,manufacturerPartsOf,manufacturerPartKey} from "./ext_files.ts";
import type {ExtEntry,ExtKind,ExtRef,ManufacturerPart} from "./ext_files.ts";
import {validatePartRefreshRequest,refreshReferenceIssue} from "../../importer/src/part_refresh_bundle.ts";

export interface CollectionIdentity {path:string;uid:string;id:string}
export interface CollectionTarget extends CollectionIdentity {pn:string;revision:string;sha256:string;title:string}
export type CollectionScope = {mode:"vault"}|{mode:"part"|"structure";path:string}|{mode:"import";identities:CollectionIdentity[]};
export interface CollectionRow {target:CollectionTarget;parameters:EPRow|null;refs:ExtRef[]}
export interface CollectionInventoryEntry extends ExtEntry {kind:ExtKind}
export interface CollectionDocumentCandidate {target:CollectionTarget;root:string;file:string;kind:ExtKind;revision:string;basis:string;matchedPn:string;manufacturerParts?:ManufacturerPart[]}
export interface CollectionFingerprint {sha256:string;size:number;mtime:number;rootBinding:string}
const ecNorm=(s:string)=>s.normalize("NFKC").toLowerCase();
const ecIdentityKey=(n:Note)=>JSON.stringify([ecNorm(n.meta.partNumber??""),ecNorm(n.meta.revision??"")]);
const ecCandidateKey=(c:CollectionDocumentCandidate)=>JSON.stringify([c.target.path,ecNorm(c.root),ecNorm(c.file)]);
export function collectionConcretePart(n:Note|undefined):n is Note{
 return !!n&&n.type==="Object"&&n.def?.keyword==="part def"&&!epIsAbstract(n)&&!!n.meta.partNumber&&!!n.id&&/^\d{17}[a-z-]{13}$/.test(n.uid)&&n.meta.sourceRole==="authoritative-model"&&n.meta.primarySymbol===n.def.symbol&&importSnapshotPath(n.path)&&documentSafeRelative(n.path);
}
export function collectionTargets(ix:ModelIndex,files:ReadonlyMap<string,string>){
 const candidates=[...ix.notes.values()].filter(collectionConcretePart);
 const uids=new Map<string,number>(),ids=new Map<string,number>(),symbols=new Map<string,number>(),pns=new Map<string,number>();
 for(const n of ix.notes.values()){
  for(const [map,k] of [[uids,n.uid],[ids,n.id],[symbols,n.def?.symbol],[pns,n.meta.partNumber?ecIdentityKey(n):""]] as const)if(k)map.set(k,(map.get(k)??0)+1);
 }
 const targets=new Map<string,CollectionTarget>(),held=new Map<string,string>();
 for(const n of candidates){const raw=files.get(n.path);
  if(raw===undefined||uids.get(n.uid)!==1||ids.get(n.id)!==1||symbols.get(n.def!.symbol)!==1||pns.get(ecIdentityKey(n))!==1||ix.duplicates.includes(n.path)||n.warnings.length){held.set(n.path,"Ambiguous or unsupported model identity");continue;}
  targets.set(n.path,{path:n.path,uid:n.uid,id:n.id,pn:n.meta.partNumber!,revision:n.meta.revision??"",sha256:sha256Text(raw),title:n.title});
 }
 return {targets,held};
}
export function collectionSeedOfPackage(pack:ImportPackage):CollectionIdentity[]{
 const identities=new Map<string,CollectionIdentity>(),conflicts=new Set<string>();
 const add=(n:CollectionIdentity)=>{const prev=identities.get(n.path);if(prev&&(prev.uid!==n.uid||prev.id!==n.id))conflicts.add(n.path);else identities.set(n.path,n);};
 for(const w of pack.writes){const n=MDSE.parse(w.after).meta;if(n.type==="Object"&&n.partNumber)add({path:w.path,uid:n.uid,id:n.id});}
 for(const row of pack.rowEvidence?.rows??[])for(const n of row.required)add(n);
 return [...identities.values()].filter(i=>!conflicts.has(i.path));
}
/** Use only actual direct relationships on the exact selected definition.
 * Do not use BOM report's convenience latest-revision fallback. */
export function collectEngineeringScope(ix:ModelIndex,files:ReadonlyMap<string,string>,scope:CollectionScope){
 const {targets,held}=collectionTargets(ix,files),selected=new Set<string>(),findings:string[]=[],active=new Set<string>();
 const revisions=new Map<string,number>();for(const t of targets.values())if(t.revision)revisions.set(ecNorm(t.pn),(revisions.get(ecNorm(t.pn))??0)+1);
 const noteFinding=(text:string)=>{if(findings.length<2000)findings.push(text);else if(findings.length===2000)findings.push("Additional findings omitted; narrow the scope.");};
 const pick=(path:string)=>{if(targets.has(path)){selected.add(path);return true;}noteFinding(path+": "+(held.get(path)??"Not a unique authoritative concrete PN note"));return false;};
 const walk=(path:string,depth:number)=>{
  if(active.has(path)){noteFinding("Structure cycle at "+path);return;}
  if(selected.has(path))return;
  if(depth>64||selected.size>=25000){noteFinding("Scope limit reached; narrow the selection.");return;}
  if(!pick(path))return;
  active.add(path);
  const n=ix.notes.get(path)!;
  const direct=(ix.out.get(path)??[]).filter(e=>e.kind==="hasPart"&&!e.reverse);
  if(!n.meta.revision&&!direct.length&&n.meta.controlMethod!=="specification"){
   const revs=revisions.get(ecNorm(n.meta.partNumber??""))??0;
   if(revs)noteFinding(path+": no direct structure on this master; select an exact CL1, no latest revision inferred ("+revs+" available).");
  }
  for(const e of direct){
   if(!e.to){noteFinding(path+": unresolved member "+e.toSymbol);continue;}
   if(ix.notes.get(e.to)?.type==="Document")continue;
   walk(e.to,depth+1);
  }
  active.delete(path);
 };
 if(scope.mode==="vault"){for(const p of targets.keys())selected.add(p);for(const [p,r] of held)noteFinding(p+": "+r);}
 else if(scope.mode==="import"){for(const i of scope.identities){const t=targets.get(i.path);if(!t||t.uid!==i.uid||t.id!==i.id)noteFinding(i.path+": imported witness is absent, differs or is not a concrete part");else selected.add(i.path);}}
 else if(scope.mode==="part")pick(scope.path);else walk(scope.path,0);
 const effective=buildEffectiveParameterIndex(ix);
 const rows:CollectionRow[]=[...selected].map(path=>({target:targets.get(path)!,parameters:effective.all.get(path)??null,refs:extRefsOf(ix.notes.get(path)!.body).map(x=>x.ref)}));
 return {rows,findings};
}
function ecDocumentKindOK(e:CollectionInventoryEntry){
 return (e.root==="vault"||portableDocumentRootAllowed(e.root))&&documentSafeRelative(e.file)&&!e.file.split("/").some(p=>p.startsWith("~$")||p.startsWith("."))&&!isRedlineName(e.file)&&e.root!=="redlines"&&!!EXT_FILE_TYPES[e.kind]?.test(e.file);
}
function ecVendorMatch(file:string,mpn:string){
 // No appended designator guessing for vendor ordering codes: e.g. PART-A
 // is not evidence for PART. A separating space / underscore / dot is only
 // a filename candidate; the engineer must inspect the actual document.
 const stem=file.split("/").at(-1)!.replace(/\.[^.]+$/,"").toLowerCase(),key=mpn.toLowerCase();
 return !!key&&stem.startsWith(key)&&(stem.length===key.length||/[\s_.()[\]]/.test(stem.charAt(key.length)));
}
export function collectionMatchDocument(e:CollectionInventoryEntry,t:CollectionTarget,raw:string):Omit<CollectionDocumentCandidate,"target"|"root"|"file"|"kind">|null{
 if(!ecDocumentKindOK(e))return null;
 const meta=extTargetOf(t.path,raw);
 if(meta.pn!==t.pn||meta.rev!==t.revision)return null;
 const name=e.file.split("/").at(-1)!;
 if(e.kind==="datasheet"){
  const matches=meta.manufacturerPn.filter(p=>ecVendorMatch(name,p));
  if(matches.length===1)return {revision:"",basis:"manufacturer PN filename; vendor document version and applicability require review",matchedPn:matches[0]!};
  if(matches.length>1)return null;
 }
 const match=matchDocumentToPart(name,{pn:t.pn,rev:t.revision,manufacturerPn:[]});
 return match.matched?{revision:match.revision,basis:t.revision?"internal PN / revision filename":"internal PN family filename; not a specific CL1 assertion",matchedPn:t.pn}:null;
}
export function collectionDocumentCandidates(rows:readonly CollectionRow[],files:ReadonlyMap<string,string>,inventory:readonly CollectionInventoryEntry[],limit=20000){
 const byPrefix=new Map<string,CollectionInventoryEntry[]>(),pathCounts=new Map<string,number>();
 for(const e of inventory){const key=ecNorm(e.root)+":"+ecNorm(e.file);pathCounts.set(key,(pathCounts.get(key)??0)+1);}
 for(const e of inventory){if(!ecDocumentKindOK(e)||pathCounts.get(ecNorm(e.root)+":"+ecNorm(e.file))!==1)continue;
  const stem=e.file.split("/").at(-1)!.toLowerCase(),key=stem.slice(0,5);const list=byPrefix.get(key)??[];list.push(e);byPrefix.set(key,list);
 }
 const candidates:CollectionDocumentCandidate[]=[];let truncated=false;
 for(const row of rows){const t=row.target,raw=files.get(t.path);if(raw===undefined||sha256Text(raw)!==t.sha256)continue;
  const meta=extTargetOf(t.path,raw),hits=new Set<CollectionInventoryEntry>();
  for(const pn of [t.pn,...meta.manufacturerPn]){
   const prefix=pn.toLowerCase().slice(0,5);
   if(prefix.length<5){for(const [k,es] of byPrefix)if(k.startsWith(prefix))for(const e of es)hits.add(e);}
   else for(const e of byPrefix.get(prefix)??[])hits.add(e);
  }
  const existing=new Set(row.refs.map(r=>ecNorm(r.root)+":"+ecNorm(r.file)));
  for(const e of hits){if(existing.has(ecNorm(e.root)+":"+ecNorm(e.file)))continue;const match=collectionMatchDocument(e,t,raw);if(!match)continue;
   if(candidates.length>=limit){truncated=true;return {candidates,truncated};}
   candidates.push({target:t,root:e.root,file:e.file,kind:e.kind,...match});
  }
 }
 return {candidates,truncated};
}
export function collectionRefreshDocumentIssue(ref:ExtRef){return refreshReferenceIssue(ref);}
export function collectionRefreshRequest(ix:ModelIndex,files:ReadonlyMap<string,string>,rows:readonly CollectionRow[],selectedDocuments:Set<string>){
 if(!rows.length||rows.length>20||new Set(rows.map(r=>r.target.path)).size!==rows.length||rows.some(r=>!r.parameters||r.parameters.note.uid!==r.target.uid||sha256Text(files.get(r.target.path)??"")!==r.target.sha256))throw Error("Select 1–20 exact concrete parts with a current parameter model");
 const request=epRefreshPackage(rows.map(r=>r.parameters!),ix,selectedDocuments);
 const validated=validatePartRefreshRequest(request,[...files]);
 if(!validated.references.length||validated.references.length!==selectedDocuments.size)throw Error("Select at least one supported linked source; every selected association must be retained");
 if(rows.some(r=>!validated.references.some(x=>x.ownerPath===r.target.path)))throw Error("Select at least one document for every selected part");
 return request;
}
/** Exact selected source fingerprints and before/after bytes, using the same additive link planner. */
export async function prepareCollectionLinks(ix:ModelIndex,files:Map<string,string>,selected:readonly CollectionDocumentCandidate[],actor:string,at:string,read:(e:CollectionDocumentCandidate)=>Promise<CollectionFingerprint>){
 if(!/^[a-z][a-z-]{12}$/.test(actor)||!Number.isFinite(Date.parse(at))||!selected.length||selected.length>100||new Set(selected.map(ecCandidateKey)).size!==selected.length)throw Error("Select 1–100 unique document candidates and a registered author");
 const current=collectionTargets(ix,files).targets,associations:{candidate:CollectionDocumentCandidate;source:CollectionFingerprint;ref:ExtRef}[]=[],byPath=new Map<string,ExtRef[]>(),pinned=new Map<string,CollectionFingerprint>();
 for(const c of selected){
  const raw=files.get(c.target.path),t=current.get(c.target.path);
  if(!raw||!t||JSON.stringify(t)!==JSON.stringify(c.target))throw Error("Target note changed; rescan: "+c.target.path);
  const match=collectionMatchDocument({...c,size:0,mtime:0},t,raw);
  if(!match||match.revision!==c.revision||match.basis!==c.basis||match.matchedPn!==c.matchedPn)throw Error("Candidate no longer matches exact part evidence");
  if(extRefsOf(raw).some(({ref})=>ecNorm(ref.root)===ecNorm(c.root)&&ecNorm(ref.file)===ecNorm(c.file)))throw Error("Document already associated; preserve prior reference");
  const key=JSON.stringify([c.root,c.file]);let source=pinned.get(key);
  if(!source){source=await read(c);if(!/^[a-f0-9]{64}$/.test(source.sha256)||!Number.isSafeInteger(source.size)||source.size<=0||!Number.isFinite(source.mtime)||!/^[a-f0-9]{64}$/.test(source.rootBinding))throw Error("Invalid document fingerprint");pinned.set(key,source);}
  if(c.manufacturerParts?.length&&(c.kind==="drawing"||c.manufacturerParts.some(p=>!manufacturerPartsOf(raw).some(q=>manufacturerPartKey(p)===manufacturerPartKey(q)))))throw Error("Manufacturer applicability must match the selected target's existing exact pairs");
  const ref:ExtRef={kind:c.kind,root:c.root,file:c.file,rev:c.revision,sha256:source.sha256,size:source.size,mtime:source.mtime,added:at,by:actor,...(c.manufacturerParts?.length?{manufacturerParts:c.manufacturerParts}: {})};
  associations.push({candidate:c,source,ref});const refs=byPath.get(t.path)??[];refs.push(ref);byPath.set(t.path,refs);
 }
 const plan=planAddExtRefs(files,[...byPath].map(([path,refs])=>({path,refs})));
 if(plan.problems.length||!plan.writes.length||plan.writes.some(w=>w.before===null))throw Error(plan.problems[0]??"No additive link changes");
 const fingerprint=sha256Text(JSON.stringify({actor,at,associations,plan}));
 return {actor,at,associations,plan,fingerprint};
}
