/** Candidate review only. A refresh is not a BOM import or a model-write authorization.
 * Compile exact preimages/postimages only for selected missing inherited scalar values. */
import MDSE from "../../core/src/mdse_core.js";
import { buildIndex } from "../../workbench/src/index.ts";
import { buildEffectiveParameterIndex, epIsAbstract } from "../../workbench/src/effective_parameters.ts";
import { scanSysml } from "../../workbench/src/sysml_scan.ts";
import { bomOwnedHash } from "../../core/src/bom_own.ts";
import { importSnapshotPath } from "../../core/src/import_package.ts";
import { sha256Text } from "./sha256.ts";
import type { RefreshSelection, makePartRefreshManifest } from "./part_refresh_bundle.ts";

type RRObj=Record<string,unknown>;
type RRManifest=ReturnType<typeof makePartRefreshManifest>;
const rrObj=(x:unknown):x is RRObj=>!!x&&typeof x==="object"&&!Array.isArray(x);
const rrHash=(x:unknown):x is string=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const rrText=(x:unknown,max=500):x is string=>typeof x==="string"&&x.trim()===x&&x.length>0&&x.length<=max&&!/[\x00-\x1f\x7f]/.test(x);
const rrCanon=(v:unknown):string=>Array.isArray(v)?"["+v.map(rrCanon).join(",")+"]":rrObj(v)?"{"+Object.keys(v).sort().map(k=>JSON.stringify(k)+":"+rrCanon(v[k])).join(",")+"}":JSON.stringify(v)??"null";
const rrColumns=["ownerUid","ownerPath","ownerRevision","modelSha256","fieldName","operation","currentValue","proposedValue","valueType","unit","evidenceSha256","evidencePackagePath","locator","conditions","confidence","rationale"];
const rrOperations=new Set(["add-value","propose-correction","propose-local-field","hold"]);
type RRDisposition="eligible"|"manual-review"|"hold"|"invalid";
export interface RefreshReviewRow {row:number;ownerUid:string;ownerPath:string;ownerRevision:string;fieldName:string;operation:string;disposition:RRDisposition;reason:string;currentValue:unknown;proposedValue:unknown;unit:string;evidencePackagePath:string;evidenceSha256:string;locator:string;declaration?:string;statement?:string}
function rrLiteral(v:unknown,type:unknown,declared:string):string|null{
 if((declared==="ScalarValues::Real"||declared==="ScalarValues::Integer")&&type==="number"&&typeof v==="number"&&Number.isFinite(v)&&(!Number.isInteger(v)||Number.isSafeInteger(v))&&(declared!=="ScalarValues::Integer"||Number.isSafeInteger(v))&&!/e/i.test(String(v)))return String(v);
 if(declared==="ScalarValues::String"&&type==="string"&&rrText(v,500)&&!/["\\{};`]/.test(v)&&!v.includes("//")&&!v.includes("/*")&&!v.includes("*/"))return JSON.stringify(v);
 return null;
}
const rrBlock=(t:string)=>/^## SysML v2[ \t]*\n\n(?:> [^\n]*\n\n)?\x60\x60\x60sysml\n([\s\S]*?)\n\x60\x60\x60[ \t]*$/m.exec(t);
const rrShape=(t:string,block:string|null)=>!t.includes("\r")&&[...t.matchAll(/^## SysML v2[ \t]*$/gm)].length===1&&[...t.matchAll(/^\x60\x60\x60sysml[ \t]*$/gm)].length===1&&rrBlock(t)?.[1]+"\n"===block&&block?.endsWith("\n    }\n}\n");
export function reviewPartRefreshProposals(input:unknown,selection:RefreshSelection,currentManifest:RRManifest,archivedManifest:unknown,live:readonly [string,string][]){
 if(rrCanon(currentManifest)!==rrCanon(archivedManifest)||currentManifest.modelSelectionSha256!==selection.modelSelectionSha256)throw Error("Original evidence manifest differs from current verified selection; prepare a fresh evidence package");
 if(!rrObj(input)||Object.keys(input).sort().join(",")!=="modelSelectionSha256,proposals,schema"||input.schema!=="mdse-part-refresh-proposals/1"||input.modelSelectionSha256!==selection.modelSelectionSha256||!Array.isArray(input.proposals)||input.proposals.length<1||input.proposals.length>500)throw Error("Unsupported proposal schema, stale selection fingerprint or row count (1–500 required)");
 const files=new Map(live);
 if(files.size!==live.length||selection.notes.some(n=>files.get(n.path)===undefined||sha256Text(files.get(n.path)!)!==n.sha256))throw Error("Selected model notes changed");
 const ix=buildIndex(files),effective=buildEffectiveParameterIndex(ix);
 const targetPaths=new Set((selection.request as {parts:{path:string}[]}).parts.map(p=>p.path));
 const counts=new Map<string,number>();
 for(const p of input.proposals)if(rrObj(p)){const k=JSON.stringify([p.ownerPath,p.fieldName]);counts.set(k,(counts.get(k)??0)+1);}
 const rows:RefreshReviewRow[]=[];
 for(const [i,raw] of input.proposals.entries()){
  const p=rrObj(raw)?raw:{},str=(k:string)=>typeof p[k]==="string"?p[k] as string:"";
  const row:RefreshReviewRow={row:i+1,ownerUid:str("ownerUid"),ownerPath:str("ownerPath"),ownerRevision:str("ownerRevision"),fieldName:str("fieldName"),operation:str("operation"),disposition:"invalid",reason:"",currentValue:p.currentValue??null,proposedValue:p.proposedValue??null,unit:str("unit"),evidencePackagePath:str("evidencePackagePath"),evidenceSha256:str("evidenceSha256"),locator:str("locator")};
  const mark=(disposition:RRDisposition,reason:string)=>{row.disposition=disposition;row.reason=reason;rows.push(row);};
  if(Object.keys(p).length!==rrColumns.length||rrColumns.some(k=>!Object.prototype.hasOwnProperty.call(p,k))||!rrOperations.has(row.operation)||!rrText(p.ownerUid)||!rrText(p.ownerPath,2000)||typeof p.ownerRevision!=="string"||!rrHash(p.modelSha256)||!/^[A-Za-z_]\w*$/.test(row.fieldName)||typeof p.unit!=="string"||typeof p.conditions!=="string"||p.conditions.length>2000||!rrText(p.rationale,2000)||!(typeof p.confidence==="string"&&["high","medium","low"].includes(p.confidence)||typeof p.confidence==="number"&&Number.isFinite(p.confidence)&&p.confidence>=0&&p.confidence<=1)||!["number","string","boolean","unknown"].includes(str("valueType"))){mark("invalid","Invalid or incomplete proposal row");continue;}
  if((counts.get(JSON.stringify([p.ownerPath,p.fieldName]))??0)>1){mark("hold","Multiple proposals for same part/field; resolve conflicts first");continue;}
  const r=effective.all.get(row.ownerPath),n=r?.note;
  if(!targetPaths.has(row.ownerPath)||!n||n.uid!==row.ownerUid||(n.meta.revision??"")!==row.ownerRevision||!n.block||sha256Text(n.block)!==p.modelSha256){mark("invalid","Target outside exact selected identity, revision or model snapshot");continue;}
  const v=r?.values.get(row.fieldName);
  if(rrCanon(p.currentValue)!==rrCanon(v?.value??null)){mark("hold","Current value differs from live effective value");continue;}
  if(row.operation==="hold"){mark("hold","AI reported missing or conflicting evidence; investigate");continue;}
  const matches=currentManifest.associations.filter(a=>a.ownerUid===row.ownerUid&&a.ownerPath===row.ownerPath&&a.ownerRevision===row.ownerRevision&&a.packagePath===row.evidencePackagePath&&a.sha256===row.evidenceSha256);
  if(matches.length!==1||!rrHash(p.evidenceSha256)||!rrText(p.locator,1000)||!currentManifest.files.some(f=>f.path===row.evidencePackagePath&&f.sha256===row.evidenceSha256&&f.size===matches[0]!.size)){mark("hold","Missing, ambiguous or unrelated exact selected document evidence");continue;}
  if(row.operation==="propose-correction"){mark(v?.state==="assigned"?"manual-review":"hold",v?.state==="assigned"?"Correction requires independent change review; existing value retained":"Correction has no assigned value");continue;}
  if(row.operation==="propose-local-field"){mark(v?"hold":"manual-review",v?"Field already modeled":"New declaration requires explicit semantic review");continue;}
  if(!v||v.state!=="unassigned"||v.assignment||p.currentValue!==null){mark("hold","Not a uniquely unassigned parameter; existing or unknown values protected");continue;}
  if(p.conditions!==""||p.confidence==="low"||typeof p.confidence==="number"&&p.confidence<0.5){mark("manual-review","Conditional or low-confidence result; no scalar assignment proposed");continue;}
  const literal=rrLiteral(p.proposedValue,p.valueType,v.type);
  if(literal===null||p.unit!==v.unit||v.type!=="ScalarValues::String"&&!v.unit||v.type==="ScalarValues::String"&&!!v.unit||v.unit.length>80||/[\x00-\x1f\x7f{};`]/.test(v.unit)||v.unit.includes("//")||v.unit.includes("/*")||v.unit.includes("*/")){mark("hold","Incompatible scalar type, literal or exact review unit");continue;}
  const before=files.get(row.ownerPath)!,decl=ix.notes.get(v.declaration),parsed=MDSE.parse(before),sym=n.def?.symbol??"";
  if(!rrShape(before,n.block)||!rrText(n.uid)||!rrText(n.id)||!rrText(sym)||(n.meta.eaType==="BOM"&&n.meta.importHash!==bomOwnedHash(before))||!rrText(n.meta.partNumber)||!rrText(n.meta.revision)||!/^(draft|development)$/i.test(n.status)||n.meta.sourceRole!=="authoritative-model"||n.meta.primarySymbol!==sym||n.type!=="Object"||epIsAbstract(n)||r!.issues.length||[...r!.values.values()].some(f=>f.state==="conflict")||new Set(parsed.keys).size!==parsed.keys.length||
    [...ix.notes.values()].filter(x=>x.uid===n.uid||x.id===n.id||x.def?.symbol===sym||x.meta.partNumber===n.meta.partNumber&&x.meta.revision===n.meta.revision).length!==1||
    [...ix.notes.values()].some(x=>x.path!==n.path&&x.def?.specializes.some(s=>s===sym||s===sym.split("::").at(-1)))||
    !decl||!epIsAbstract(decl)||v.declaration===row.ownerPath||!r!.ancestors.has(v.declaration)||!decl.block||!selection.notes.some(p=>p.path===v.declaration)){
    mark("manual-review","Only unique authoritative draft/development leaf revisions with supported model and abstract ancestry qualify");continue;
  }
  const direct="attribute "+row.fieldName+" : "+v.type+" [0..1];"+(v.unit?" // review unit: "+v.unit:"");
  if(decl.block.split("\n").filter(l=>l.trim()===direct).length!==1||new RegExp("\\b"+row.fieldName+"\\b").test(n.block)){mark("manual-review","Declaration is not canonical optional abstract scalar, or target already mentions field");continue;}
  row.declaration=v.declaration;row.statement="attribute :>> "+row.fieldName+" = "+literal+";"+(v.unit?" // review unit: "+v.unit:"");
  mark("eligible","Exact unassigned inherited scalar; engineer must verify source locator and applicability");
 }
 const countsByDisposition={eligible:0,"manual-review":0,hold:0,invalid:0};for(const r of rows)countsByDisposition[r.disposition]++;
 return {schema:"mdse-part-refresh-review/1",authorizesWrite:false,modelSelectionSha256:selection.modelSelectionSha256,proposalSha256:sha256Text(rrCanon(input)),manifestSha256:sha256Text(rrCanon(currentManifest)),modelSnapshotSha256:sha256Text(rrCanon(live.filter(([p])=>importSnapshotPath(p)).map(([p,t])=>[p,sha256Text(t)]).sort(([a],[b])=>a!.localeCompare(b!)))),rows,counts:countsByDisposition};
}
export function compileReviewedPartRefresh(input:unknown,selection:RefreshSelection,currentManifest:RRManifest,archivedManifest:unknown,live:readonly [string,string][],selectedRows:readonly number[],reviewer:string){
 const review=reviewPartRefreshProposals(input,selection,currentManifest,archivedManifest,live);
 if(!/^[a-z][a-z-]{12}$/.test(reviewer)||reviewer!==currentManifest.reviewer)throw Error("Reviewing author must match the verified evidence package");
 if(!selectedRows.length||new Set(selectedRows).size!==selectedRows.length||selectedRows.some(i=>!Number.isSafeInteger(i)||review.rows[i-1]?.disposition!=="eligible"))throw Error("Select only individually eligible rows");
 const approved=review.rows.filter(r=>selectedRows.includes(r.row)),files=new Map(live),changes:{path:string;uid:string;before:string;after:string;beforeSha256:string;afterSha256:string;rows:number[]}[]=[];
 const byPath=new Map<string,RefreshReviewRow[]>();
 for(const row of approved){const a=byPath.get(row.ownerPath)??[];a.push(row);byPath.set(row.ownerPath,a);}
 for(const [path,rows] of byPath){
  const before=files.get(path)!,f=rrBlock(before)!;
  const suffix="\n    }\n}",block=f[1]!.slice(0,-suffix.length)+"\n"+rows.map(r=>"        "+r.statement).join("\n")+suffix;
  const prior=scanSysml(f[1]!),next=scanSysml(block);
  if(next.defs.length!==1||prior.defs.length!==1||next.defs[0]!.symbol!==prior.defs[0]!.symbol||rrCanon(next.defs[0]!.specializes)!==rrCanon(prior.defs[0]!.specializes)||next.warnings.some(w=>!prior.warnings.includes(w)))throw Error("Candidate SysML recognition changed unexpectedly: "+path);
  const proposalRows=(input as {proposals:unknown[]}).proposals;
  const evidence={schema:"mdse-reviewed-part-refresh-evidence/1",status:"candidate-human-reviewed-not-applied",reviewer,manifestSha256:review.manifestSha256,proposalSha256:review.proposalSha256,modelSelectionSha256:review.modelSelectionSha256,rows:rows.map(r=>({row:r.row,proposal:proposalRows[r.row-1],declaration:r.declaration,association:currentManifest.associations.find(a=>a.ownerPath===path&&a.packagePath===r.evidencePackagePath&&a.sha256===r.evidenceSha256)}))};
  const tag="## Reviewed parameter refresh "+review.proposalSha256.slice(0,16);
  if(before.includes(tag))throw Error("Prior refresh evidence already exists: "+path);
  const modelUpdated=before.slice(0,f.index)+f[0].replace(f[1]!,()=>block)+before.slice(f.index+f[0].length);
  const anchor=/^## Source: EA[ \t]*$/m.test(modelUpdated)?/^## Source: EA[ \t]*$/m:/^## SysML v2[ \t]*$/m;
  if(modelUpdated.match(new RegExp(anchor.source,"gm"))?.length!==1)throw Error("Ambiguous evidence insertion location: "+path);
  const after=modelUpdated.replace(anchor,m=>tag+"\n\n\x60\x60\x60json\n"+JSON.stringify(evidence,null,2).replace(/`/g,"\\u0060")+"\n\x60\x60\x60\n\n"+m);
  if(bomOwnedHash(before)!==bomOwnedHash(after))throw Error("BOM-owned bytes changed: "+path);
  changes.push({path,uid:rows[0]!.ownerUid,before,after,beforeSha256:sha256Text(before),afterSha256:sha256Text(after),rows:rows.map(r=>r.row)});
  files.set(path,after);
 }
 const projected=buildEffectiveParameterIndex(buildIndex(files)),original=buildEffectiveParameterIndex(buildIndex(new Map(live)));
 const allowed=new Map(approved.map(r=>[JSON.stringify([r.ownerPath,r.fieldName]),r]));
 for(const [path,before] of original.all){
  const after=projected.all.get(path);if(!after||rrCanon(before.issues)!==rrCanon(after.issues)||before.values.size!==after.values.size)throw Error("Projected model meaning changed outside selected assignments");
  for(const [name,v] of before.values){
   const w=after.values.get(name),row=allowed.get(JSON.stringify([path,name]));
   if(row){if(!w||w.state!=="assigned"||rrCanon(w.value)!==rrCanon(row.proposedValue)||w.assignment!==path||w.declaration!==v.declaration||w.type!==v.type||w.unit!==v.unit)throw Error("Projected selected value did not resolve as intended");}
   else if(rrCanon(w)!==rrCanon(v))throw Error("Projected unselected parameter changed: "+path+" / "+name);
  }
 }
 return {schema:"mdse-part-refresh-change-candidate/1",authorizesWrite:false,reviewer,review,approvedRows:approved.map(r=>r.row),changes,limitations:["Private exact before/after candidate, not a Workbench BOM import package or an application command.","Human evidence assertion only; no signed approval, independent parser validation, publication or automatic writes."]};
}
