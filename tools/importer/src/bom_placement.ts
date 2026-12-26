/* Candidate folder placement is navigation only, not an identity change.
 * Fresh ZIP routing is in-memory only; existing relocation is a report, never a writer.
 */
import { BOM_PLACEMENT_ROUTES } from "../../core/src/bom_placement_routes.ts";
import MDSE from "../../core/src/mdse_core.js";
import {documentSafeRelative} from "../../core/src/document_identity.ts";
import {importSnapshotPath} from "../../core/src/import_package.ts";
import {bomOwnedHash} from "../../core/src/bom_own.ts";
import {buildIndex, type ModelIndex, type BuildOptions} from "../../workbench/src/index.ts";
import {sha256Text} from "./sha256.ts";
import {bomRowAuditSection,type BomRowAudit} from "./bom.ts";
import type {compileFreshBomEnhancements} from "./bom_enhancement_compile.ts";
import type {AbstractReviewRegistry, Row} from "./enhancement_contract.ts";
interface PlacementProfile {schemaVersion:string; engineeringFolders:Record<string,Record<string,string[]>>}
interface PlacementFile {path:string;content?:string}
type Compiled=ReturnType<typeof compileFreshBomEnhancements>;
export interface PlacementNote {uid:string;cl1:string;sourcePath:string;targetPath:string;sha256:string}
export interface PlacementGroup {pn:string;abstractUid:string|null;targetFolder:string|null;status:"candidate"|"already-placed"|"held"|"unclassified";reasons:string[];notes:PlacementNote[]}
const base=(p:string)=>p.split("/").at(-1)!;
const norm=(p:string)=>p.normalize("NFKC").toLowerCase();
const stem=(p:string)=>base(p).replace(/\.md$/i,"");
const uidOK=(s:string)=>/^\d{17}[a-z-]{13}$/.test(s);
const hashOK=(s:string)=>/^[a-f0-9]{64}$/.test(s);

function profileFolders(p:PlacementProfile){
 if(p.schemaVersion!=="mdse-workspace-profile/0.2")throw Error("Unsupported placement profile");
 const roots=p.engineeringFolders?.["1_Structures"];if(!roots)throw Error("Missing structure profile");
 const folders=new Set<string>();
 for(const [parent,children] of Object.entries(roots)){
  if(!Array.isArray(children))throw Error("Invalid structure folder profile");
  folders.add("1_Structures/"+parent);for(const child of children)folders.add("1_Structures/"+parent+"/"+child);
 }
 for(const dest of Object.values(BOM_PLACEMENT_ROUTES))if(!folders.has("1_Structures/"+dest))throw Error("Placement crosswalk differs from shipped profile");
 return folders;
}
interface FreshAudit {path:string;rows:readonly BomRowAudit[]}
interface PlacementInput {mode:"fresh"|"existing";profile:PlacementProfile;registry:AbstractReviewRegistry;compiled:Compiled;files:readonly PlacementFile[];freshPaths?:ReadonlySet<string>;directoryPaths?:ReadonlySet<string>;generatedAudit?:FreshAudit;reviewedInput:unknown;bomSha256:string;namespace:string;options?:BuildOptions}
function checkedAudit(files:readonly PlacementFile[],audit:FreshAudit){
 const hits=files.filter(f=>f.path===audit.path),before=hits[0]?.content,suffix=bomRowAuditSection(audit.rows);
 if(hits.length!==1||!audit.path.startsWith("99_System/11_Import/BOM Findings ")||!before?.endsWith(suffix))throw Error("Generated BOM audit baseline differs; placement held");
 return {before,prefix:before.slice(0,-suffix.length)};
}
/** Only the exact freshly generated structured audit is rewritten. No existing
 * report or arbitrarily matched text is edited. Row dispositions are unchanged. */
export function remapFreshPlacementAudit(files:readonly PlacementFile[],audit:FreshAudit,moves:readonly PlacementNote[]){
 const {before,prefix}=checkedAudit(files,audit),paths=new Map(moves.map(m=>[m.sourcePath,m.targetPath]));
 const rows=audit.rows.map(r=>{const next={...r};for(const key of ["target","parentMasterTarget","childTarget","childMasterTarget"] as const){const old=r[key];if(old&&paths.has(old))next[key]=paths.get(old)!;}return next;});
 return {path:audit.path,before,after:prefix+bomRowAuditSection(rows),rows};
}
function graphWitness(ix:ModelIndex,back:ReadonlyMap<string,string>=new Map()){
 const p=(path:string|null)=>path===null?null:back.get(path)??path;
 return JSON.stringify({
 notes:[...ix.notes].map(([path,n])=>[p(path),n.uid,n.id,n.def?.symbol??null]).sort(),
 edges:ix.edges.map(e=>[p(e.from),p(e.to),e.toSymbol,e.kind,e.via,e.label,e.detail,e.reverse??false,e.ref?[p(e.ref.owner),e.ref.kind,e.ref.key]:null]).map(e=>JSON.stringify(e)).sort(),
 byId:[...ix.byId].map(([k,v])=>[k,p(v)]).sort(),byName:[...ix.byName].map(([k,v])=>[k,p(v)]).sort(),bySymbol:[...ix.bySymbol].map(([k,v])=>[k,p(v)]).sort(),duplicates:ix.duplicates.slice().sort()
 });
}
export function planBomPlacement(o:PlacementInput){
 const folders=profileFolders(o.profile);
 if(o.compiled.findings.length||!o.compiled.report||!hashOK(o.bomSha256)||!o.namespace)throw Error("Clean source-bound enhancement compilation required");
 if(o.mode==="existing"&&o.compiled.changes.length)throw Error("Apply and re-review enhancement in Workbench before relocation planning");
 if(o.mode==="fresh"&&!o.freshPaths)throw Error("Fresh generated path set required");
 const notes=new Map<string,string>(),present=new Map<string,string>(),directories=new Map<string,string>(),names=new Map<string,number>(),globalHolds:string[]=[];
 for(const f of o.files){
  const k=norm(f.path);if(present.has(k))throw Error("Duplicate or case/Unicode-colliding inventory path");
  present.set(k,f.path);
  const bits=f.path.split("/");for(let i=1;i<bits.length;i++){const dir=bits.slice(0,i).join("/"),prior=directories.get(norm(dir));if(prior&&prior!==dir)throw Error("Case/Unicode folder collision");directories.set(norm(dir),dir);}
  if(/\.md$/i.test(f.path)){
   const nm=norm(stem(f.path));names.set(nm,(names.get(nm)??0)+1);
   if(f.content!==undefined)notes.set(f.path,f.content);
  }
 }
 for(const dir of o.directoryPaths??[]){const k=norm(dir),prior=directories.get(k);if(prior&&prior!==dir)throw Error("Case/Unicode folder collision");directories.set(k,dir);}
 for(const k of present.keys())if(directories.has(k))throw Error("File/directory collision in supplied inventory");
 const ix=buildIndex(notes,o.options??{}),byPn=new Map<string,typeof ix.notes extends Map<string,infer N>?N[]:never>();
 const rawByPn=new Map<string,string[]>();for(const [path,text] of notes){if(!importSnapshotPath(path))continue;let pn:string|undefined;try{pn=MDSE.parse(text).meta.partNumber;}catch{const fm=/^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1],raw=fm&&/^partNumber:[ \t]*(.*)$/m.exec(fm)?.[1];if(raw){try{pn=raw.startsWith('"')?JSON.parse(raw):raw.trim();}catch{/* unresolved malformed identity not a routing source */}}}if(pn){const a=rawByPn.get(pn)??[];a.push(path);rawByPn.set(pn,a);}}
 const uidCounts=new Map<string,number>(),idCounts=new Map<string,number>();
 for(const n of ix.notes.values()){
  uidCounts.set(n.uid,(uidCounts.get(n.uid)??0)+1);idCounts.set(n.id,(idCounts.get(n.id)??0)+1);
  const pn=n.meta.partNumber;if(pn){const a=byPn.get(pn)??[];a.push(n);byPn.set(pn,a);}
 }
 const rowsByPn=new Map<string,Compiled["rows"]>();for(const r of o.compiled.rows){const a=rowsByPn.get(r.pn)??[];a.push(r);rowsByPn.set(r.pn,a);}
 const wanted=new Set(rowsByPn.keys());if(o.mode==="fresh")for(const [pn,ns] of byPn)if(ns.some(n=>o.freshPaths!.has(n.path)&&n.type==="Object"&&n.eaType==="BOM"))wanted.add(pn);
 const input=o.reviewedInput as {parts?:Row[]},inputRows=Array.isArray(input?.parts)?input.parts:[];
 const requests=new Map<string,Row[]>();for(const row of inputRows){const pn=String(row.partNumber),a=requests.get(pn)??[];a.push(row);requests.set(pn,a);}
 // Path-sensitive links are held, not rewritten. Basename wiki links rely on
 // globally unique citation filenames, checked below and via index comparison.
 const checked=o.mode==="fresh"&&o.generatedAudit?checkedAudit(o.files,o.generatedAudit):null;
 const pathLinks=new Map<string,Set<string>>(),outbound=new Set<string>(),explicitPaths:string[]=[];
 const noteBound=(target:string,path:string)=>{let v=target.trim().replace(/^<|>$/g,"");try{v=decodeURIComponent(v);}catch{/* malformed links remain review evidence */}const k=norm(stem(v.split(/[?#]/)[0]!));if(!k)return;const s=pathLinks.get(k)??new Set();s.add(path);pathLinks.set(k,s);};
 for(const f of o.files){
  if(f.content===undefined||!(/\.(?:md|json|canvas|base|yaml|yml|csv|txt|sysml)$/i.test(f.path)))continue;
  // Known structured audit targets are remapped separately. Preserve every
  // other field (including arbitrary reason/evidence text) for reference scan.
  const text=checked&&f.path===o.generatedAudit!.path?checked.prefix+bomRowAuditSection(o.generatedAudit!.rows.map(r=>({...r,target:""}))):f.content;
  if(/BOM[\\/]Parts[\\/]|1_Structures[\\/]/i.test(text))explicitPaths.push(text.normalize("NFKC").toLowerCase().replace(/\\/g,"/"));
  if(!/\.md$/i.test(f.path))continue;
  for(const hit of text.matchAll(/\[\[([^\]\n|#]+)(?:[^\]\n]*)\]\]/g))if(/[\/\\]/.test(hit[1]!)){noteBound(hit[1]!,f.path);if(/^\.{1,2}[\/\\]/.test(hit[1]!))outbound.add(f.path);}
  for(const hit of text.matchAll(/\]\(([^\n)]+)\)/g)){outbound.add(f.path);noteBound(hit[1]!,f.path);}
 }
 const groups:PlacementGroup[]=[];
 const byUid=new Map(o.registry.concepts.map(c=>[c.uid,c]));
 for(const pn of [...wanted].sort()){
  const ns=byPn.get(pn)??[],rows=rowsByPn.get(pn)??[],masterRow=rows.find(r=>!r.cl1);
  const g:PlacementGroup={pn,abstractUid:masterRow?.abstractUid??null,targetFolder:null,status:"held",reasons:[],notes:[]};groups.push(g);
  const hold=(message:string)=>g.reasons.push(message);
  if(!masterRow){g.status=rows.length?"held":"unclassified";hold(rows.length?"Revision-only classification cannot route a whole part family":"No reviewed master classification; retain generated legacy location");continue;}
  const concept=byUid.get(masterRow.abstractUid),masters=ns.filter(n=>!n.meta.revision),master=masters[0];
  if(!concept||masters.length!==1||!master||master.uid!==masterRow.uid||master.path!==masterRow.path||sha256Text(notes.get(master.path)??"")!==masterRow.afterSha256||JSON.stringify(master.def?.specializes)!==JSON.stringify([concept.symbol])){hold("Exact reviewed master and native specialization required");continue;}
  const sub=concept.path.split("/").slice(1,-1).join("/"),dest=BOM_PLACEMENT_ROUTES[sub];
  if(!dest){hold("Generic or review-only concept has no approved leaf mapping");continue;}
  const folder="1_Structures/"+dest;g.targetFolder=folder;if(!folders.has(folder))throw Error("Destination missing from profile");
  const role=master.meta.objectType;
  if((dest.startsWith("17_")&&role!=="Part")||(dest.startsWith("16_")&&role!=="Assembly")||(dest.startsWith("15_")&&!["Part","Assembly"].includes(role??""))||(!dest.startsWith("15_")&&!dest.startsWith("16_")&&!dest.startsWith("17_")&&role!=="Product"))hold("Master role conflicts with abstract folder");
  if(dest.startsWith("15_")&&(!["revision","specification"].includes(master.meta.controlMethod??"")||!ns.some(n=>!!n.meta.revision)))hold("Module requires established control method and exact existing CL1; no logical/design grouping inferred");
  if((requests.get(pn)??[]).some(r=>r.requestedFolder&&r.requestedFolder!==folder))hold("Requested folder differs from approved abstract crosswalk");
  if(rows.some(r=>r.abstractUid!==concept.uid||!ns.some(n=>n.uid===r.uid&&n.path===r.path&&sha256Text(notes.get(n.path)??"")===r.afterSha256)))hold("Reviewed revision differs from current compiled family");
  if((rawByPn.get(pn)??[]).some(p=>!ns.some(n=>n.path===p)))hold("Part family contains non-indexed notes; resolve before placement");
  const seenRev=new Set<string>();
  for(const n of ns){
   const text=notes.get(n.path)!,rev=n.meta.revision??"",target=folder+"/"+base(n.path),move=n.path!==target;
   const sourceWitness=n.sourceLines.some(l=>l.endsWith("(SHA-256 "+o.bomSha256+")")&&l.includes("BOM source:"));
   const parsed=MDSE.parse(text);
   if(new Set(parsed.keys).size!==parsed.keys.length||seenRev.has(rev)||n.type!=="Object"||n.subtype!=="part"||n.eaType!=="BOM"||n.meta.sourceRole!=="authoritative-model"||!uidOK(n.uid)||uidCounts.get(n.uid)!==1||!n.id||idCounts.get(n.id)!==1||!n.def||n.def.symbol!==n.meta.primarySymbol||ix.bySymbol.get(n.def.symbol)!==n.path||!sourceWitness||n.meta.importHash!==bomOwnedHash(text)||(n.meta.companyNamespace&&n.meta.companyNamespace!==o.namespace)||!importSnapshotPath(n.path)||!(n.path.startsWith("BOM/Parts/")||n.path.startsWith("1_Structures/"))||!documentSafeRelative(n.path)||(o.mode==="fresh"&&!o.freshPaths!.has(n.path))||!["draft","development"].includes(n.status.toLowerCase())||n.meta.partLifecycle==="obsolete")hold("Family contains ambiguous, non-current-source, non-draft or non-BOM note: "+n.path);
   seenRev.add(rev);
   if(rev&&JSON.stringify(n.def?.specializes)!==JSON.stringify([master.def?.symbol]))hold("Revision has an unexpected master/abstract relationship: "+n.path);
   if(move){
    if(!documentSafeRelative(target)||new TextEncoder().encode(target).length>230||names.get(norm(stem(n.path)))!==1)hold("Unsafe target or nonunique citation filename: "+n.path);
    if(present.has(norm(target))||directories.has(norm(target)))hold("Destination already occupied: "+target);
    const bits=target.split("/");for(let i=1;i<bits.length;i++){const d=bits.slice(0,i).join("/"),prior=directories.get(norm(d));if(present.has(norm(d))||(prior&&prior!==d))hold("Destination parent collision: "+d);}
    if(pathLinks.has(norm(stem(n.path)))||outbound.has(n.path)||explicitPaths.some(t=>t.includes(norm(n.path.replace(/\.md$/i,"")))))hold("Path-sensitive reference needs reviewed relocation: "+n.path);
   }
   g.notes.push({uid:n.uid,cl1:rev,sourcePath:n.path,targetPath:target,sha256:sha256Text(text)});
  }
  if(!ns.length)hold("No complete part family");
  g.reasons=[...new Set(g.reasons)];g.status=g.reasons.length?"held":g.notes.some(n=>n.sourcePath!==n.targetPath)?"candidate":"already-placed";
 }
 // Cross-family destination collision: hold both, never choose the first.
 const destinations=new Map<string,PlacementGroup[]>();for(const g of groups)if(g.status==="candidate")for(const n of g.notes)if(n.sourcePath!==n.targetPath){const k=norm(n.targetPath),a=destinations.get(k)??[];a.push(g);destinations.set(k,a);}
 for(const gs of destinations.values())if(gs.length>1)for(const g of gs){g.status="held";g.reasons.push("Cross-family destination collision");}
 const routes=()=>groups.filter(g=>g.status==="candidate").flatMap(g=>g.notes.filter(n=>n.sourcePath!==n.targetPath));
 let moves=routes();
 if(o.mode==="fresh"&&moves.length){
  const forward=new Map(moves.map(n=>[n.sourcePath,n.targetPath])),back=new Map(moves.map(n=>[n.targetPath,n.sourcePath]));
  const moved=new Map([...notes].map(([p,t])=>[forward.get(p)??p,t]));
  if(moved.size!==notes.size||graphWitness(ix)!==graphWitness(buildIndex(moved,o.options??{}),back)){
   globalHolds.push("Native/YAML index witness changed; all fresh routing held");
   for(const g of groups)if(g.status==="candidate"){g.status="held";g.reasons.push(globalHolds[0]!);}moves=[];
  }
 }
 return {schema:"mdse-bom-placement-candidate/1",mode:o.mode,profile:o.profile.schemaVersion,catalog:o.registry.catalogVersion,bomSha256:o.bomSha256,namespace:o.namespace,authorizesWrite:false,existingMoveEnabled:false,referenceScope:o.mode==="fresh"?"Generated text and local index only; external references not checked":"Observed Markdown and path inventory only; canvases, external docs and other path consumers require separate review",globalHolds,groups,moves: o.mode==="fresh"?moves:[],summary:{candidate:groups.filter(g=>g.status==="candidate").length,held:groups.filter(g=>g.status==="held").length,unclassified:groups.filter(g=>g.status==="unclassified").length,alreadyPlaced:groups.filter(g=>g.status==="already-placed").length,notesToPlace:moves.length}};
}
