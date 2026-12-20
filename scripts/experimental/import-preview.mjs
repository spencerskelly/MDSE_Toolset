// The row-review CLI's read-only adapter to existing MDSE import functions.
// Deliberately never calls applyBomUpdate, applyRevisionUpdate or a vault writer.
import fs from "node:fs";
import path from "node:path";
import {createHash} from "node:crypto";
import {createRequire} from "node:module";
import {checkWorkbookContext} from "./vault-context.mjs";
import {boundedWorkbook} from "./review-workbook.mjs";
import MDSE from "../../tools/core/src/mdse_core.js";
import {enhancementIdentity,preflightEnhancement} from "../../tools/importer/src/enhancement_contract.ts";
import {bomSplitRev,BOM_DASH0_CL1,parseDelimited} from "../../tools/importer/src/bom.ts";
import {bomClassify,bomCategoryInTable,bomTypeOfCategory,parseCategoryRules,CATEGORY_RULES_PATH,DEFAULT_CATEGORY_RULES} from "../../tools/importer/src/bom_category.ts";
import {PROPERTY_RULES,propertyValidate,propertyRead,propertyFrontmatterError,propertyCategoryError} from "../../tools/core/src/property_fields.ts";
import {BOM_TYPES} from "../../tools/importer/src/bom_taxonomy.ts";
import {createImportPackage,importPackageHash,importSnapshotFingerprint,importSnapshotPath,verifyImportTarget} from "../../tools/core/src/import_package.ts";
import {scanRevisionUpdate,applyBomUpdate,closeApproval,bomPackageRowEvidence} from "../../tools/importer/src/bom_update.ts";
const {readXlsx}=createRequire(import.meta.url)("../../tools/importer/src/xlsx_reader.js");
const json=x=>JSON.stringify(x,null,2)+"\n";
const sha=x=>createHash("sha256").update(x).digest("hex");
const check=(ok,msg)=>{if(!ok)throw Error(msg);};
const str=x=>typeof x==="string"&&x.length>0&&x.trim()===x;
const obj=x=>x&&typeof x==="object"&&!Array.isArray(x);
const uid=x=>typeof x==="string"&&/^\d{17}[a-z-]{13}$/.test(x);
const digest=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const key=p=>enhancementIdentity(p.companyNamespace,p.partNumber,p.elementKind,p.scope,p.cl1);
const localSchema=JSON.parse(fs.readFileSync(new URL("../../governance/schemas/enhancement-contract.candidate.json",import.meta.url),"utf8"));
const classes=JSON.parse(fs.readFileSync(new URL("../../tools/core/src/classes.json",import.meta.url),"utf8"));
function bound(handoff){
 const {handoffSha256,...body}=handoff??{};
 check(body.schema==="mdse-row-proposal-handoff/0.1"&&handoffSha256===sha(json(body))&&body.authorizesVaultWrite===false&&body.authorizesRelease===false&&body.authorizesFileAction===false&&Array.isArray(body.proposals)&&Array.isArray(body.outcomes),"Invalid handoff binding");
 const seen=new Set(),outcomes=new Map(body.outcomes.map(o=>[o.rowId,o]));
 for(const p of body.proposals){const o=outcomes.get(p.row?.id);check(p.row?.status==="candidate"&&!seen.has(p.row.id)&&o?.status==="acceptedProposals"&&o.decision?.action==="accept-proposal"&&o.decision.receiptSha256===p.receiptSha256&&o.reviewer===p.reviewer&&digest(p.receiptSha256)&&Array.isArray(p.sourceAssertions)&&Array.isArray(p.row.sourceReferences)&&p.sourceAssertions.every(e=>e.type==="inventory"&&p.row.sourceReferences.includes(e.id)),"Unbound accepted proposal");seen.add(p.row.id);}
 check(seen.size===body.outcomes.filter(o=>o.status==="acceptedProposals").length,"Missing accepted proposal");
 return body;
}
export function mappingTemplate(handoff){
 const b=bound(handoff);
 return {schema:"mdse-intake-mapping-request/0.1",handoffSha256:handoff.handoffSha256,companyNamespace:"",dictionaryVersion:"",taxonomyVersion:"",parts:b.proposals.filter(p=>p.row.table==="Parts").map(({row:r})=>({rowId:r.id,canonicalName:"",objectType:"",abstractUid:"",bomType:"",bomCategory:"",controlMethod:""})),properties:b.proposals.filter(p=>p.row.table==="Properties").map(({row:r})=>({rowId:r.id,partRowId:"",existingUid:"",fieldKey:"",valueType:"",unit:"",value:null}))};
}
// A private read-only snapshot, no traversal of symlinks and no mutation. An incomplete snapshot blocks previews.
export function readLocalVault(root){
 const dir=fs.realpathSync(root),files=new Map(),allPaths=new Set(),hashes=[];
 const isRepo=path.relative(fs.realpathSync(path.resolve(import.meta.dirname,"../..")),dir);
 check(isRepo===".."||isRepo.startsWith(".."+path.sep)||path.isAbsolute(isRepo),"Select a vault outside the toolset repository");
 check(fs.lstatSync(path.join(dir,".vault.yaml")).isFile(),"Vault marker required");
 let total=0;
 function walk(folder,rel=""){
  for(const e of fs.readdirSync(folder,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))){
   const p=rel?rel+"/"+e.name:e.name,abs=path.join(folder,e.name);
   if(!rel&&[".git",".obsidian",".mdse","_ops"].includes(e.name))continue;
   check(!e.isSymbolicLink()&&(e.isDirectory()||e.isFile()),"Vault contains an unsupported link or entry");
   if(e.isDirectory()){walk(abs,p);continue;}
   allPaths.add(p);check(allPaths.size<=200000,"Vault path count limit");
   if(!/\.md$/i.test(p)&&p!==".vault.yaml")continue;
   const stat=fs.lstatSync(abs);check(stat.isFile()&&!stat.isSymbolicLink()&&stat.size<=8*1024*1024&&fs.realpathSync.native(abs)===abs,"Vault note alias or size limit");
   const bytes=fs.readFileSync(abs),after=fs.lstatSync(abs);check(after.isFile()&&stat.ino===after.ino&&stat.dev===after.dev&&stat.size===bytes.length&&stat.size===after.size&&stat.mtimeMs===after.mtimeMs&&stat.ctimeMs===after.ctimeMs&&fs.realpathSync.native(abs)===abs,"Vault note changed during read");total+=bytes.length;check(total<=512*1024*1024,"Vault snapshot size limit");
   const content=new TextDecoder("utf-8",{fatal:true}).decode(bytes);files.set(p,content);hashes.push([p,sha(bytes)]);
  }
 }
 walk(dir);return {root:dir,files,allPaths,noteHashes:new Map(hashes),fingerprint:sha(json([hashes.sort((a,b)=>a[0].localeCompare(b[0])),[...allPaths].sort()])),hasVault:true};
}
function inventory(vault,namespace){
 const existing=[],abstracts=new Map(),uidCounts=new Map(),issues=[],ambiguousPns=new Set();
 for(const [p,t] of vault.files){if(!/\.md$/i.test(p)||!t.startsWith("---"))continue;
  let n;try{n=MDSE.parse(t);}catch{issues.push({path:p,reason:"unreadable-frontmatter"});continue;}
  const m=n.meta;if(uid(m.uid))uidCounts.set(m.uid,(uidCounts.get(m.uid)??0)+1);
  if(m.type!=="Object"&&m.type!=="Document")continue;
  if(m.type==="Object"&&!m.partNumber&&uid(m.uid))abstracts.set(m.uid,p);
  if(!str(m.partNumber))continue;
  if(!uid(m.uid)||["uid","partNumber","revision","type"].some(k=>n.keys.filter(x=>x===k).length>1)||(m.revision&&!str(m.revision))){
   issues.push({path:p,reason:"ambiguous-part-identity"});ambiguousPns.add(m.partNumber);continue;
  }
  existing.push({companyNamespace:namespace,partNumber:m.partNumber,elementKind:m.type,scope:m.revision?"revision":"master",cl1:m.revision||"",uid:m.uid,path:p});
 }
 for(const p of existing)if(uidCounts.get(p.uid)!==1)ambiguousPns.add(p.partNumber);
 return {existing,abstracts,uidCounts,issues,ambiguousPns};
}
function indexMapping(values,allowed,fields){
 check(Array.isArray(values),"Mapping rows required");const m=new Map();
 for(const v of values){check(obj(v)&&Object.keys(v).every(k=>fields.includes(k))&&allowed.has(v.rowId)&&!m.has(v.rowId),"Unknown or duplicate mapping row");m.set(v.rowId,v);}
 return m;
}
export function previewEnhancement(handoff,mapping,vault,at,contextSession=null){
 const b=bound(handoff);
 if(b.contextBinding){check(vault.root,"Context-bound preview requires local vault identity");checkWorkbookContext(contextSession,b.contextBinding,vault.root);}else check(!contextSession,"Legacy handoff has no checked context");
 check(typeof at==="string"&&Number.isFinite(Date.parse(at))&&new Date(at).toISOString()===at,"UTC preview timestamp required");
 check(mapping?.schema==="mdse-intake-mapping-request/0.1"&&mapping.handoffSha256===handoff.handoffSha256&&str(mapping.companyNamespace)&&str(mapping.dictionaryVersion)&&str(mapping.taxonomyVersion),"Explicit namespace, dictionary and taxonomy versions required");
 const ix=inventory(vault,mapping.companyNamespace),pm=indexMapping(mapping.parts,new Set(b.proposals.filter(p=>p.row.table==="Parts").map(p=>p.row.id)),["rowId","canonicalName","objectType","abstractUid","bomType","bomCategory","controlMethod"]),qm=indexMapping(mapping.properties,new Set(b.proposals.filter(p=>p.row.table==="Properties").map(p=>p.row.id)),["rowId","partRowId","existingUid","fieldKey","valueType","unit","value"]);
 const rulesText=vault.files.get(CATEGORY_RULES_PATH),rulesResult=rulesText?parseCategoryRules(rulesText):null;
 const pkg={schemaVersion:localSchema.schemaVersion,dictionaryVersion:mapping.dictionaryVersion,taxonomyVersion:mapping.taxonomyVersion,author:"manual-preview",runId:handoff.handoffSha256,createdAtUtc:at,...Object.fromEntries(localSchema.requiredTables.map(k=>[k,[]]))};
 const outcomes=[],partRows=new Map(),rowBindings=[],existingPropertyUpdates=[];
 function evidence(p){
  const ev={evidenceId:p.row.id,sourceKind:"external-ai-report",sourceName:"Reviewed workbook row",cellOrRow:String(p.row.row),rawValue:JSON.stringify({values:p.row.values,sourceAssertions:p.sourceAssertions,receiptSha256:p.receiptSha256}),verificationStatus:"reported-only"};
  pkg.evidence.push(ev);return ev.evidenceId; // Never copy an asserted source hash into an observed-byte field.
 }
 for(const p of b.proposals.filter(p=>p.row.table==="Parts")){
  const r=p.row,m=pm.get(r.id),printed=r.values["Part number (as printed)"],revision=r.values["Revision (as printed)"],issues=[];
  if(!str(printed))issues.push("exact-text-pn-required");
  if(revision!==null&&revision!==undefined&&revision!==""&&!str(revision))issues.push("exact-text-revision-required");
  const split=str(revision)?bomSplitRev(revision):{cl1:"",cl2:""},cl1=split.cl1===BOM_DASH0_CL1?"":split.cl1;
  if(!m||!str(m.canonicalName)||!["Product","Assembly","Part"].includes(m.objectType)||!str(m.bomType)||!str(m.bomCategory)||!["specification","revision"].includes(m.controlMethod))issues.push("explicit-classification-required");
  if(!m||!uid(m.abstractUid)||!ix.abstracts.has(m.abstractUid)||ix.uidCounts.get(m.abstractUid)!==1)issues.push("unique-abstract-target-required");
  if(ix.ambiguousPns.has(printed))issues.push("ambiguous-vault-identity");
  if(rulesResult&&!rulesResult.rules)issues.push("vault-category-rules-invalid");
  if(m&&str(m.bomCategory)&&str(m.bomType)&&(!BOM_TYPES.includes(m.bomType)||!bomCategoryInTable(m.bomCategory,rulesResult?.rules??DEFAULT_CATEGORY_RULES)||(bomTypeOfCategory(m.bomCategory,rulesResult?.rules??undefined)&&bomTypeOfCategory(m.bomCategory,rulesResult?.rules??undefined)!==m.bomType)))issues.push("classification-not-in-existing-taxonomy");
  const identity={companyNamespace:mapping.companyNamespace,partNumber:printed,elementKind:"Object",scope:cl1?"revision":"master",cl1};
  const matches=ix.existing.filter(x=>key(x)===key(identity));
  if(matches.length>1)issues.push("multiple-exact-targets");
  // A legacy or opposite-kind master/revision is a lead, never a license to create or retarget.
  const other=ix.existing.filter(x=>x.partNumber===printed&&x.elementKind!=="Object");if(other.length)issues.push("cross-kind-identity");
  const result={rowId:r.id,table:r.table,identity,sourceRevision:revision??null,cl2:split.cl2,existingMatches:matches,classificationSuggestion: m?.canonicalName&&(!rulesResult||rulesResult.rules)?bomClassify(m.canonicalName,rulesResult?.rules??undefined):null,issues,route:"controlled-change-assessment",requiresApproval:true};
  outcomes.push(result);
  if(issues.length)continue;
  const part={...identity,canonicalName:m.canonicalName,objectType:m.objectType,bomType:m.bomType,bomCategory:m.bomCategory,abstractUid:m.abstractUid,controlMethod:m.controlMethod,reviewStatus:"proposed",evidenceId:evidence(p)};
  pkg.parts.push(part);partRows.set(r.id,part);rowBindings.push({rowId:r.id,table:"parts",contractRow:pkg.parts.length});
 }
 for(const p of b.proposals.filter(p=>p.row.table!=="Parts")){
  const r=p.row;
  if(r.table!=="Properties"){outcomes.push({rowId:r.id,table:r.table,route:r.table==="BOM Relationships"?"original-bom-scanner-required":p.route,issues:["not-enhancement-data"],requiresApproval:true});continue;}
  const m=qm.get(r.id),part=partRows.get(m?.partRowId),issues=[];
  // Direct updates to an existing Object are a separate review route. Never
  // manufacture a part row merely to satisfy the enhancement schema.
  if(m?.existingUid){
   const matches=ix.existing.filter(x=>x.uid===m.existingUid&&x.elementKind==="Object"),target=matches[0];
   if(m.partRowId||!b.contextBinding||r.contextComparison?.state!=="differs"||r.contextComparison?.noteUid!==m.existingUid||!target||matches.length!==1||ix.uidCounts.get(m.existingUid)!==1||ix.ambiguousPns.has(target?.partNumber)||(r.values.Subject!==target?.partNumber&&r.values.Subject!==target?.uid)||vault.noteHashes.get(target?.path)!==r.contextComparison?.noteSha256)issues.push("exact-context-existing-target-required");
   const rule=Object.hasOwn(PROPERTY_RULES,m.fieldKey)?PROPERTY_RULES[m.fieldKey]:null;
   if(!rule||rule.dedicated||rule.scope==="eco"||(rule.scope==="master"&&target?.scope!=="master")||m.unit||!["string","enum","date"].includes(m.valueType)||typeof m.value!=="string"||!m.value||propertyValidate(m.fieldKey,m.value))issues.push("existing-governed-property-mapping-required");
   if(String(m.value)!==String(r.values.Value))issues.push("value-differs-from-reviewed-source");
   if([...qm.values()].filter(q=>q.existingUid===m.existingUid&&q.fieldKey===m.fieldKey).length>1)issues.push("duplicate-existing-property-proposal");
   const content=target?vault.files.get(target.path):null,meta=content?MDSE.parse(content).meta:null;
   if(!content||propertyFrontmatterError(content,m.fieldKey))issues.push("existing-property-frontmatter-review-required");
   if(meta&&["objectType","partCategory"].includes(m.fieldKey)&&propertyCategoryError(m.fieldKey==="objectType"?m.value:meta.objectType,m.fieldKey==="partCategory"?m.value:meta.partCategory))issues.push("existing-category-compatibility-review-required");
   const prior=meta?propertyRead(m.fieldKey,meta[m.fieldKey]):null;
   if(prior?.state==="legacy")issues.push("existing-legacy-value-review-required");
   const alreadyCurrent=!issues.length&&prior?.raw===m.value;
   outcomes.push({rowId:r.id,table:r.table,issues,route:"existing-property-impact-review",alreadyCurrent,requiresApproval:true});
   if(!issues.length&&!alreadyCurrent)existingPropertyUpdates.push({rowId:r.id,uid:target.uid,path:target.path,partNumber:target.partNumber,cl1:target.cl1,fieldKey:m.fieldKey,currentValue:prior?.raw??null,proposedValue:m.value,baselineNoteSha256:vault.noteHashes.get(target.path),evidence:{row:r,sourceAssertions:p.sourceAssertions,receiptSha256:p.receiptSha256},route:"impact-review",reviewStatus:"proposed",authorizesVaultWrite:false});
   continue;
  }
  if(!part||r.values.Subject!==part.partNumber)issues.push("explicit-exact-subject-part-binding-required");
  if(!m||!str(m.fieldKey)||!["string","number","boolean","date","enum"].includes(m.valueType)||m.value===null||m.value===undefined||m.value==="")issues.push("explicit-property-mapping-required");
  // Mapping may normalize unit/type, but cannot silently substitute a different raw value.
  if(m&&String(m.value)!==String(r.values.Value))issues.push("value-differs-from-reviewed-source");
  outcomes.push({rowId:r.id,table:r.table,issues,route:"property-impact-and-dictionary-review",requiresApproval:true});
  if(issues.length)continue;
  pkg.properties.push({companyNamespace:part.companyNamespace,partNumber:part.partNumber,scope:part.scope,cl1:part.cl1,fieldKey:m.fieldKey,value:m.value,valueType:m.valueType,unit:m.unit??"",evidenceId:evidence(p),reviewStatus:"proposed"});rowBindings.push({rowId:r.id,table:"properties",contractRow:pkg.properties.length});
 }
 const preflight=preflightEnhancement(pkg,localSchema,ix.existing);
 return {schema:"mdse-intake-import-preview/0.1",handoffSha256:handoff.handoffSha256,vaultFingerprint:vault.fingerprint,namespaceAssumption:"operator-selected single namespace",vaultIdentityFindings:ix.issues,outcomes,rowBindings,existingPropertyUpdates,enhancementDraft:pkg,preflight,authorizesVaultWrite:false,authorizesFileAction:false,authorizesRelease:false};
}
// Only the original, exact byte-matched delimited BOM is passed to the existing revision-aware scanner.
async function scanOriginalBom(handoff,sourceId,bytes,vault,authorCode,at,sheetName=null,contextSession=null){
 const b=bound(handoff);
 if(b.contextBinding){check(vault.root,"Context-bound preview requires local vault identity");checkWorkbookContext(contextSession,b.contextBinding,vault.root);}else check(!contextSession,"Legacy handoff has no checked context");
 check(Buffer.isBuffer(bytes)&&bytes.length>0&&bytes.length<=32*1024*1024,"Invalid BOM bytes");
 check(/^[a-z-]{13}$/.test(authorCode)&&typeof at==="string"&&Number.isFinite(Date.parse(at))&&new Date(at).toISOString()===at,"Preview author code and date required");
 const claims=b.proposals.filter(p=>p.row.table==="BOM Relationships").flatMap(p=>p.sourceAssertions.filter(e=>e.id===sourceId));
 check(claims.length>0&&claims.every(e=>e.data.reportedAccess==="full"&&e.data.reportedSha256===sha(bytes)),"Original bytes do not match a full-read BOM source claim");
 const source=claims[0].data.relativePath;
 let grid,warnings=[];
 if(/\.xlsx$/i.test(source)){
  check(str(sheetName),"Choose the exact original worksheet name");
  const formulas=boundedWorkbook(bytes,true);check(formulas.has(sheetName)&&formulas.get(sheetName).size===0,"Unresolved worksheet or cached formula values; review in native importer");
  const book=await readXlsx(bytes),selected=book.sheets.filter(s=>s.name===sheetName);
  check(selected.length===1&&selected[0].rows.every(r=>!r.hidden&&!r.some(c=>c?.kind==="error")),"Worksheet contains hidden/error rows or ambiguous identity; use native review");
  grid=selected[0].rows;warnings=book.warnings;
 }else{
  check(/\.(csv|tsv)$/i.test(source)&&sheetName===null,"Select original XLSX, CSV or TSV; worksheet only for XLSX");
  grid=parseDelimited(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
 }
 const scan=scanRevisionUpdate(grid,{sourceName:source.split("/").at(-1),fingerprint:sha(bytes),runDate:at,authorCode,classes,existing:vault,pending:[],revisionNotes:true});
 const existingPns=new Set(),existingPaths=new Set([...vault.allPaths].map(p=>p.normalize("NFKC").toLowerCase()));
 for(const [p,t] of vault.files){if(!/\.md$/i.test(p)||!t.startsWith("---"))continue;const n=MDSE.parse(t);if(n.meta.partNumber)existingPns.add(n.meta.partNumber);}
 const eligibleIds=scan.items.filter(i=>{
  if(i.kind!=="add"||!["NEW_PART","NEW_REVISION"].includes(i.category)||existingPaths.has(i.path.normalize("NFKC").toLowerCase()))return false;
  const n=MDSE.parse(scan.generated.get(i.path)??"");return str(n.meta.partNumber)&&!existingPns.has(n.meta.partNumber);
 }).map(i=>i.id);
 const preview={schema:"mdse-intake-original-bom-preview/0.1",authorCode,at,sourceName:source.split("/").at(-1),nativeNewPartEligibleIds:eligibleIds,handoffSha256:handoff.handoffSha256,sourceAssertionId:sourceId,sourceSha256:sha(bytes),sheetName,warnings,vaultFingerprint:vault.fingerprint,scope:"entire original BOM; extracted rows are not approval or a complete BOM",items:scan.items,holds:scan.holds,rowAudit:scan.result.rowAudit??[],findings:scan.result.findings,problems:scan.result.problems,status:scan.result.status,authorizesVaultWrite:false,authorizesFileAction:false,authorizesRelease:false};
 return {scan,preview:{...preview,previewSha256:sha(json(preview))}};
}
export async function previewOriginalBom(...args){return (await scanOriginalBom(...args)).preview;}
export function nativeBomSelectionTemplate(preview){
 const {previewSha256,...body}=preview??{};
 check(body.schema==="mdse-intake-original-bom-preview/0.1"&&previewSha256===sha(json(body))&&Array.isArray(body.nativeNewPartEligibleIds),"Invalid BOM preview");
 return {schema:"mdse-intake-native-bom-selection/0.1",previewSha256,selectedIds:[],deniedIds:[]};
}
// Export the existing native Workbench package, NOT a parallel writer.
// Explicit selection is preparation only. Workbench must separately approve.
export async function prepareNativeBomPackage(handoff,sourceId,bytes,vault,authorCode,at,sheetName,contextSession,selection){
 check(handoff?.contextBinding&&contextSession&&vault.root,"Native intake handoff requires fresh context and local vault");
 const {scan,preview}=await scanOriginalBom(handoff,sourceId,bytes,vault,authorCode,at,sheetName,contextSession);
 check(selection?.schema==="mdse-intake-native-bom-selection/0.1"&&Object.keys(selection).every(k=>["schema","previewSha256","selectedIds","deniedIds"].includes(k))&&selection.previewSha256===preview.previewSha256,"BOM preview changed; regenerate and review selection");
 const validIds=x=>Array.isArray(x)&&x.every(y=>typeof y==="string")&&new Set(x).size===x.length;
 check(preview.status==="WRITE_READY"&&validIds(selection.selectedIds)&&selection.selectedIds.length>0&&validIds(selection.deniedIds),"Explicit nonempty native selection required");
 const selected=new Set(selection.selectedIds),denied=new Set(selection.deniedIds),eligible=new Set(preview.nativeNewPartEligibleIds);
 const {all}=closeApproval(scan,selected,denied);
 check([...all].every(id=>eligible.has(id)),"Only new part identities can be handed off automatically; existing parts and controlled changes require native redline/ECO review");
 const applied=applyBomUpdate(scan,{approved:selected,denied,sourceName:preview.sourceName,runDate:at});
 check(applied.writes.every(f=>importSnapshotPath(f.path)||/^99_System\/11_Import\/BOM Update [^/]+\.md$/.test(f.path)),"Unexpected native BOM planner output");
 const writes=applied.writes.filter(f=>importSnapshotPath(f.path)).map(f=>{check(!f.bytes&&!vault.files.has(f.path),"Existing or binary target held");return {path:f.path,before:null,after:f.content};});
 // Include actual source-byte identity and review provenance in the native report.
 const report=applied.report+"\n## Intake review provenance\n"+JSON.stringify({handoffSha256:handoff.handoffSha256,previewSha256:preview.previewSha256,contextSha256:handoff.contextBinding.contextSha256,sourceAssertionId:sourceId,selectedIds:[...selected],deniedIds:[...denied],scope:"new identities only; independent Workbench approval required"},null,2);
 const marker=vault.files.get(".vault.yaml");check(str(marker?.trim()),"Vault marker unavailable");
 const pack=await createImportPackage({actor:authorCode,createdAt:at,sources:[{kind:"BOM",name:preview.sourceName,sha256:preview.sourceSha256}],vaultFingerprint:await importPackageHash(marker),snapshotFingerprint:await importSnapshotFingerprint(vault.files),writes,proposalReport:report,rowEvidence:bomPackageRowEvidence(scan,selected,denied)});
 // Fresh full baseline + context recheck before exporting. Native Workbench
 // will independently check source bytes, scope, model, and exact target again.
 const current=readLocalVault(vault.root);check(current.fingerprint===vault.fingerprint,"Vault changed during native package preparation");checkWorkbookContext(contextSession,handoff.contextBinding,vault.root);
 await verifyImportTarget(pack,current.files.get(".vault.yaml"),current.files);
 return pack;
}

