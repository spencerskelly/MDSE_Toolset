/* Fresh BOM and additive existing-vault candidate compiler. Never writes a vault, creates a UID,
 * changes BOM facts/structure, moves a note or assigns unapproved values.
 * Native scalar redefinitions use the catalog's provisional review units. */
import { reviewEnhancementForBom, type Contract, type AbstractReviewRegistry, type Row, type Finding } from "./enhancement_contract.ts";
import { bomOwnedHash, bomSplitSysml } from "../../core/src/bom_own.ts";
import { documentSafeRelative } from "../../core/src/document_identity.ts";
import { sha256Text } from "./sha256.ts";
import {importSnapshotPath} from "../../core/src/import_package.ts";
import MDSE from "../../core/src/mdse_core.js";
import { scanSysml } from "../../workbench/src/sysml_scan.ts";
type Note=[string,string];
interface CompileRow {partRow:number;pn:string;cl1:string;uid:string;path:string;abstractUid:string;abstractSymbol:string;parentAdded:boolean;values:{field:string;value:string|number;unit:string;evidenceId:string;declaredBy:string;statement:string}[];beforeSha256:string;afterSha256:string}
interface CompileInput {input:unknown;contract:Contract;registry:AbstractReviewRegistry;shipped:Record<string,string>;notes:readonly Note[];freshPaths:ReadonlySet<string>;bomSha256:string;inventory:ReadonlyMap<string,ReadonlySet<string>>;author:string;namespace:string}
interface CompileResult {schema:"mdse-fresh-bom-enhancement/1"|"mdse-existing-bom-enhancement/1";authorizesWrite:false;findings:Finding[];rows:CompileRow[];changes:{path:string;before:string;after:string}[];report:{path:string;content:string}|null;deferred:Record<string,number>}
const isRow=(r:unknown):r is Row=>!!r&&typeof r==="object"&&!Array.isArray(r);
const key=(pn:string,cl1:string)=>JSON.stringify([pn,cl1]);
const uidOK=(s:string)=>/^\d{17}[a-z-]{13}$/.test(s);
const hash=(s:unknown):s is string=>typeof s==="string"&&/^[a-f0-9]{64}$/.test(s);
const safeToken=(s:unknown):s is string=>typeof s==="string"&&s.length>0&&s.length<=2000&&s.trim()===s&&!/[\x00-\x1f\x7f]/.test(s);
function meta(text:string,k:string):string|null{
 const fm=/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text)?.[1]??"";
 const vals=[...fm.matchAll(new RegExp("^"+k+":[ \\t]*(.*)$","gm"))];
 if(vals.length>1)return null;
 const raw=vals[0]?.[1]?.trim()??"";
 if(raw.startsWith('"')){try{const v=JSON.parse(raw);return typeof v==="string"?v:null;}catch{return null;}}
 return raw;
}
const fence=(text:string)=>/^## SysML v2[ \t]*\n\n(?:> [^\n]*\n\n)?```sysml\n([\s\S]*?)\n```[ \t]*$/m.exec(text);
const role=(path:string)=>path.startsWith("0_Concepts/01_Products")?["Product"]:path.startsWith("0_Concepts/02_Modules")?["Part","Assembly"]:path.startsWith("0_Concepts/03_Assemblies")?["Assembly"]:path.startsWith("0_Concepts/04_Components")?["Part"]:[];
const safeLiteral=(v:unknown):string|null=>{
 if(typeof v==="number"&&Number.isFinite(v)&&(!Number.isInteger(v)||Number.isSafeInteger(v))&&!/e/i.test(String(v)))return String(v);
 if(typeof v==="string"&&safeToken(v)&&v.length<=500&&!/["\\{};`]/.test(v)&&!v.includes("//")&&!v.includes("/*")&&!v.includes("*/"))return JSON.stringify(v);
 return null;
};
function qualifierFits(q:unknown,field:string):boolean{
 if(q===undefined||q==="")return true;
 if(typeof q!=="string")return false;
 const v=q.toLowerCase(),f=field.toLowerCase();
 return v==="exact"||(v==="nominal"&&f.includes("nominal"))||(v==="typical"&&f.includes("typical"))||(["min","minimum"].includes(v)&&(/min(?:imum)?$/.test(f)||f.startsWith("minimum")))||(["max","maximum"].includes(v)&&(/max(?:imum)?$/.test(f)||f.startsWith("maximum")));
}
export function compileFreshBomEnhancements(o:CompileInput):CompileResult{return compileEnhancements(o);}
export function reconcileExistingBomEnhancements(o:Omit<CompileInput,"freshPaths">&{enhancementFileSha256:string}):CompileResult{
 return compileEnhancements({...o,freshPaths:new Set()},o.enhancementFileSha256);
}
function compileEnhancements(o:CompileInput,existingDigest?:string):CompileResult{
 const existing=existingDigest!==undefined;
 const result:CompileResult={schema:existing?"mdse-existing-bom-enhancement/1":"mdse-fresh-bom-enhancement/1",authorizesWrite:false,findings:[],rows:[],changes:[],report:null,deferred:{}};
 const issue=(table:string,row:number,code:string,detail:string)=>result.findings.push({table,row,code,detail});
 const pre=reviewEnhancementForBom(o.input,o.contract,o.registry,o.shipped,o.notes as Note[],o.bomSha256,o.inventory);
 result.findings.push(...pre.findings);
 if(existing&&!hash(existingDigest))issue("manifest",0,"ENHANCEMENT_HASH","Exact reviewed enhancement file digest required");
 if(!isRow(o.input))return result;
 const input=o.input;
 if(input.author!==o.author||!safeToken(o.namespace)||!uidOK("00000000000000000"+o.author))issue("manifest",0,"REVIEW_SCOPE","Reviewing author code and explicit single namespace required");
 const parts=(Array.isArray(input.parts)?input.parts:[]).filter(isRow), props=(Array.isArray(input.properties)?input.properties:[]).filter(isRow);
 if(!parts.length||parts.length>10000||props.length>50000)issue("manifest",0,"LIMIT","Select reviewed part rows within candidate limits");
 // Uncompiled tables are explicitly counted and retained in original private input;
 // they do not become values, manufacturer approvals, document links or relationships.
 for(const t of o.contract.requiredTables)if(!["parts","properties","evidence"].includes(t)&&Array.isArray(input[t]))result.deferred[t]=(input[t] as unknown[]).length;
 for(const field of ["canonicalName","bomType","bomCategory","requestedFolder","controlMethod"])result.deferred["parts."+field]=parts.filter(p=>p[field]!==undefined&&p[field]!=="").length;
 if(result.findings.length)return result;
 const byIdentity=new Map<string,Note[]>(),byPn=new Map<string,Note[]>(),nativeParents=new Map<string,Note[]>(),nativeSymbols=new Map<string,number>(),notesByUid=new Map<string,Note[]>(),uids=new Map<string,number>(),ids=new Map<string,number>(),symbols=new Map<string,number>(),paths=new Set<string>();
 for(const n of o.notes){
  const [path,text]=n,low=path.normalize("NFKC").toLowerCase();
  if(paths.has(low)){issue("vault",0,"PATH_COLLISION","Duplicate output note path");return result;}paths.add(low);
  for(const [field,counts] of [["uid",uids],["id",ids],["primarySymbol",symbols]] as const){const v=meta(text,field);if(v)counts.set(v,(counts.get(v)??0)+1);}
  const noteUid=meta(text,"uid");if(noteUid){const a=notesByUid.get(noteUid)??[];a.push(n);notesByUid.set(noteUid,a);}
  const pn=meta(text,"partNumber"),rev=meta(text,"revision");
  if(pn&&rev!==null){const k=key(pn,rev),list=byIdentity.get(k)??[];list.push(n);byIdentity.set(k,list);const siblings=byPn.get(pn)??[];siblings.push(n);byPn.set(pn,siblings);}
  if(existing)for(const m of text.replace(/\r\n/g,"\n").matchAll(/^\x60\x60\x60sysml[ \t]*\n([\s\S]*?)\n\x60\x60\x60[ \t]*$/gm))for(const d of scanSysml(m[1]!).defs){
   nativeSymbols.set(d.symbol,(nativeSymbols.get(d.symbol)??0)+1);
   for(const parent of d.specializes){const a=nativeParents.get(parent)??[];a.push(n);nativeParents.set(parent,a);}
  }
 }
 const concepts=new Map(o.registry.concepts.map(c=>[c.uid,c]));
 const declared=new Map<string,Row>();
 const ownShape=(text:string)=>{
  if([...text.matchAll(/^## SysML v2[ \t]*$/gm)].length!==1||[...text.replace(/\r\n/g,"\n").matchAll(/^```sysml[ \t]*$/gm)].length!==1)return null;
  const f=fence(text),split=f&&bomSplitSysml(f[1]!),scan=f&&scanSysml(f[1]!);
  return f&&split&&split.head.length===2&&split.tail.join("\n")==="    }\n}"&&scan&&scan.defs.length===1&&scan.defs[0]!.symbol===meta(text,"primarySymbol")?{f,split,scan,def:scan.defs[0]!}:null;
 };
 const stableTarget=(path:string,text:string)=> {
  const uid=meta(text,"uid"),id=meta(text,"id"),sym=meta(text,"primarySymbol"),ns=meta(text,"companyNamespace");
  const parsed=MDSE.parse(text),critical=["uid","id","type","subtype","partNumber","revision","primarySymbol","companyNamespace","status","eaType","sourceRole","objectType","importHash","partLifecycle"];
  if(new Set(parsed.keys).size!==parsed.keys.length||critical.some(k=>String(parsed.meta[k]??"")!==meta(text,k)))return false;
  return importSnapshotPath(path)&&documentSafeRelative(path)&&!!uid&&uidOK(uid)&&!!id&&/^OBJ-\d{5,}$/.test(id)&&uids.get(uid)===1&&ids.get(id)===1&&!!sym&&symbols.get(sym)===1&&nativeSymbols.get(sym)===1&&
   meta(text,"type")==="Object"&&meta(text,"subtype")==="part"&&meta(text,"eaType")==="BOM"&&meta(text,"sourceRole")==="authoritative-model"&&["draft","development"].includes((meta(text,"status")??"").toLowerCase())&&
   ns!==null&&(!ns||ns===o.namespace)&&["","proposed","current"].includes(meta(text,"partLifecycle")??"INVALID")&&!text.includes("\r")&&/^importHash: [a-f0-9]{16}$/m.test(text)&&meta(text,"importHash")===bomOwnedHash(text);
 };
 const ancestorCache=new Map<string,boolean>();
 const ancestorsOK=(concept:typeof o.registry.concepts[number],seen=new Set<string>()):boolean=>{
  if(seen.has(concept.uid))return false;
  if(ancestorCache.has(concept.uid))return ancestorCache.get(concept.uid)!;
  const expected=o.shipped[concept.path],hit=notesByUid.get(concept.uid)??[];
  if(!expected||hit.length!==1||!importSnapshotPath(hit[0]![0])||hit[0]![1]!==expected||nativeSymbols.get(concept.symbol)!==1||symbols.get(concept.symbol)!==1||ids.get(concept.id)!==1)return false;
  const f=fence(expected),def=f&&scanSysml(f[1]!).defs[0];if(!def)return false;
  for(const parent of def.specializes){const p=o.registry.concepts.find(c=>c.symbol===parent);if(!p||!ancestorsOK(p,new Set([...seen,concept.uid])))return false;}
  ancestorCache.set(concept.uid,true);return true;
 };
 // Existing models are intentionally additive only. Unknown local members are
 // not inferred to be safe; recognize ordinary scalar attributes and exact
 // candidate redefinitions, and hold all other non-BOM member shapes.
 const localFields=(text:string):Map<string,string>|null=>{
  const shape=ownShape(text);if(!shape||shape.scan.warnings.length)return null;
  const fields=new Map<string,string>();
  for(const m of shape.split.members){
   if(m.owned)continue;
   const line=m.lines.join("\n"), match=/^ {8}attribute (?:(:>> )?)([A-Za-z_]\w*) (?:[:=]).*;(?:(?: \/\/ ).*)?$/.exec(line);
   if(!match||m.lines.length!==1||fields.has(match[2]!))return null;
   fields.set(match[2]!,line.trim());
  }
  return fields;
 };
 for(const [i,r] of parts.entries()){
  const k=key(String(r.partNumber),String(r.cl1??""));
  if(r.companyNamespace!==o.namespace||r.elementKind!=="Object"||declared.has(k)){issue("parts",i+1,"SCOPE","Only one approved Object identity in confirmed namespace may be compiled");continue;}
  declared.set(k,r);
 }
 const evidence=new Map((input.evidence as unknown[]).filter(isRow).map(e=>[e.evidenceId,e]));
 const fieldsByKey=new Map<string,Row[]>();
 for(const [i,p] of props.entries()){
  const k=key(String(p.partNumber),String(p.cl1??"")),r=declared.get(k);
  if(!r||r.companyNamespace!==p.companyNamespace||r.scope!==p.scope){issue("properties",i+1,"PROPERTY_SCOPE","Property has no matching approved object scope");continue;}
  const list=fieldsByKey.get(k)??[];
  if(list.some(x=>x.fieldKey===p.fieldKey)){issue("properties",i+1,"DUPLICATE_FIELD","Duplicate value for exact part/revision/field");continue;}
  list.push(p);fieldsByKey.set(k,list);
 }
 if(result.findings.length)return result;
 const reportPath="99_System/11_Import/AI Enhancement "+sha256Text(JSON.stringify(input)).slice(0,16)+".json";
 for(const [i,r] of parts.entries()){
  const pn=String(r.partNumber),cl1=String(r.cl1??""),k=key(pn,cl1),matches=byIdentity.get(k)??[],masterHits=byIdentity.get(key(pn,""))??[];
  const block=(code:string,detail:string)=>issue("parts",i+1,code,detail);
  if(matches.length!==1||masterHits.length!==1){block("TARGET","Exact generated PN and CL1/master required; no fallback");continue;}
  const [path,before]=matches[0]!,[masterPath,master]=masterHits[0]!,c=concepts.get(String(r.abstractUid));
  const id=meta(before,"id"),uid=meta(before,"uid"),sym=meta(before,"primarySymbol"),masterSym=meta(master,"primarySymbol"),objectType=meta(master,"objectType");
  if(!c||!objectType||objectType!==r.objectType||!role(c.path).includes(objectType)||!c.symbol.match(/^[A-Za-z_]\w*::[A-Za-z_]\w*$/)||symbols.get(c.symbol)!==1){block("CLASSIFICATION_ROLE","Approved abstract role must agree with generated BOM master role; review-only concepts held");continue;}
  if((existing?(!stableTarget(path,before)||!stableTarget(masterPath,master)||!ancestorsOK(c)):(!o.freshPaths.has(path)||!o.freshPaths.has(masterPath)))||!documentSafeRelative(path)||!uid||!uidOK(uid)||!id||uids.get(uid)!==1||ids.get(id)!==1||!sym||symbols.get(sym)!==1||!masterSym||meta(before,"eaType")!=="BOM"||meta(before,"type")!=="Object"||meta(before,"sourceRole")!=="authoritative-model"||!/^importHash: [a-f0-9]{16}$/m.test(before)||meta(before,"importHash")!==bomOwnedHash(before)){block("TARGET_BOUNDARY","Only uniquely identified, unchanged BOM-owned authoritative Object notes are supported; existing targets must be draft/development with intact catalog ancestry");continue;}
  const source=before.split(/^## Source: EA[ \t]*$/m);
  if(source.length!==2||!source[1]!.split(/^## SysML v2[ \t]*$/m)[0]!.split("\n").some(l=>l.startsWith("- BOM source: ")&&l.endsWith("(SHA-256 "+o.bomSha256+")"))){block("SOURCE_WITNESS","Exact selected BOM witness not present");continue;}
  const f=fence(before),split=f&&bomSplitSysml(f[1]!),scan=f&&scanSysml(f[1]!);
  if(!f||!split||split.head.length!==2||split.tail.join("\n")!=="    }\n}"||!scan||scan.defs.length!==1||scan.defs[0]!.symbol!==sym){block("MODEL_SHAPE","Unexpected native generated definition shape");continue;}
  const def=scan.defs[0]!;
  const masterShape=existing?ownShape(master):null, masterParents=masterShape?.def.specializes??[];
  const masterHas=existing&&masterParents.length===1&&masterParents[0]===c.symbol;
  const hasDirect=existing&&def.specializes.includes(c.symbol);
  const allowedParents=cl1?[masterSym,...(hasDirect?[c.symbol]:[])]:hasDirect?[c.symbol]:[];
  if(existing?(!masterShape||masterParents.some(p=>p!==c.symbol)||masterParents.length>1||JSON.stringify(def.specializes)!==JSON.stringify(allowedParents)||(cl1&&masterHas&&hasDirect)):(cl1?def.specializes.length!==1||def.specializes[0]!==masterSym:def.specializes.length!==0)){block("MODEL_PARENTS","Existing specialization is different or ambiguous; classification is never replaced");continue;}
  const masterProposal=declared.get(key(pn,""));
  if(cl1&&masterProposal&&masterProposal.abstractUid!==r.abstractUid){block("INHERITANCE_CONFLICT","Master and revision choose different abstracts; explicit review needed");continue;}
  const names=new Set(split.members.map(m=>/^\s*(?:ref\s+)?(?:part|port|attribute|item|action|state)\s+([A-Za-z_]\w*)\b/.exec(m.lines[0]!)?.[1]).filter(Boolean));
  if(cl1){const mf=fence(master),ms=mf&&bomSplitSysml(mf[1]!);if(!ms){block("MASTER_SHAPE","Cannot inspect master members");continue;}
   for(const member of ms.members){const name=/^\s*(?:ref\s+)?(?:part|port|attribute|item|action|state)\s+([A-Za-z_]\w*)\b/.exec(member.lines[0]!)?.[1];if(name)names.add(name);}
  }
  const local=existing?localFields(before):null, masterLocal=existing?localFields(master):null;
  if(existing&&(!local||!masterLocal)){block("LOCAL_MODEL","Unsupported existing local model; preserve for manual review");continue;}
  for(const field of c.features){
   const l=local?.get(field.name),m=cl1?masterLocal?.get(field.name):undefined;
   if(existing&&[...split.members,...(cl1?masterShape!.split.members:[])].some(member=>member.owned&&new RegExp("^ {8}(?:ref )?(?:part|item|attribute) "+field.name+"\\b").test(member.lines[0]!)))block("FEATURE_COLLISION","Owned member collides with inherited field "+field.name);
   if(names.has(field.name)||l||m){
    // An exact existing redefinition is reusable only with the same abstract
    // already inherited/directly specialized; ordinary attributes collide.
    if(!existing||(!hasDirect&&!masterHas)||[l,m].some(v=>v&&!v.startsWith("attribute :>> "+field.name+" = "))||(!l&&!m))block("FEATURE_COLLISION","Local or master feature collides with inherited field "+field.name);
   }
  }
  if(result.findings.length)continue;
  const values:CompileRow["values"]=[], masterFields=new Set((fieldsByKey.get(key(pn,""))??[]).map(x=>x.fieldKey));
  for(const p of fieldsByKey.get(k)??[]){
   const field=String(p.fieldKey),feat=c.features.find(f=>f.name===field&&f.kind==="attribute") as (typeof c.features[number]&{declaredBy?:string})|undefined,e=evidence.get(p.evidenceId),literal=safeLiteral(p.value);
   if(!feat||!literal||!safeToken(feat.declaredBy)||!e||!hash(e.sha256)||!safeToken(e.sourceName)||!([e.cellOrRow,e.pageOrSection].some(safeToken))||e.verificationStatus!=="verified"||!qualifierFits(p.qualifier,field)||(p.conditions!==undefined&&p.conditions!=="")||(cl1&&masterFields.has(p.fieldKey))){block("VALUE_EVIDENCE","Hold "+field+": exact verified source locator, supported scalar, matching qualifier and unconditional applicability required; master/revision duplicate held");continue;}
   values.push({field,value:p.value as string|number,unit:String(p.unit??""),evidenceId:String(p.evidenceId),declaredBy:feat.declaredBy,statement:"attribute :>> "+field+" = "+literal+";"+(feat.unit?" // review unit: "+feat.unit:"")});
  }
  if(result.findings.length)continue;
  const add=existing?!hasDirect&&!(cl1&&(masterHas||masterProposal)):!(cl1&&masterProposal),prefix=split.head[1]!;
  const pendingValues=values.filter(v=>{
   if(!existing)return true;
   const same=local!.get(v.field),ancestor=cl1?masterLocal!.get(v.field):undefined;
   if(ancestor){block("INHERITED_VALUE","Master already defines "+v.field+"; revision override requires separate review");return false;}
   if(same&&same!==v.statement){block("VALUE_CONFLICT","Existing value differs for "+v.field+"; never overwrite");return false;}
   return !same;
  });
  if(result.findings.length)continue;
  if(existing&&(add||pendingValues.length)){
   // Master additions affect all extant revisions, not just those in this BOM.
   // Reject unknown descendants and any released/ambiguous/colliding revision.
   const children=[...(nativeParents.get(sym)??[]),...(nativeParents.get(sym.split("::").at(-1)!)??[])];
   if(cl1&&children.length){block("DESCENDANT","Revision has further specializations; manual impact review required");continue;}
   if(!cl1){
    const siblings=(byPn.get(pn)??[]).filter(n=>meta(n[1],"revision")!=="");
    const members=new Set(siblings.map(n=>n[0]));
    if(children.some(n=>!members.has(n[0]))||siblings.some(n=>{
     const [p,t]=n,d=ownShape(t),fields=localFields(t),rs=meta(t,"primarySymbol")??"";
     return !stableTarget(p,t)||!d||!fields||!meta(t,"revision")||byIdentity.get(key(pn,meta(t,"revision")!))?.length!==1||
      JSON.stringify(d.def.specializes)!==JSON.stringify([sym])||((nativeParents.get(rs)?.length??0)+(nativeParents.get(rs.split("::").at(-1)!)?.length??0))>0||
      c.features.some(f=>(fields.has(f.name)||d.split.members.some(m=>m.owned&&new RegExp("^ {8}(?:ref )?(?:part|item|attribute) "+f.name+"\\b").test(m.lines[0]!)))&&(add||pendingValues.some(v=>v.field===f.name)));
    })){block("DESCENDANT","Master changes affect existing revisions or other specializations with unresolved lifecycle, features or lineage; review all descendants");continue;}
   }
  }
  const changedHead=add?prefix.replace(/ \{$/,(def.specializes.length?", ":" :> ")+c.symbol+" {"):prefix;
  const blockText=[split.head[0],changedHead,...f[1]!.split("\n").slice(2,-2),...pendingValues.map(v=>"        "+v.statement),...split.tail].join("\n");
  const afterScan=scanSysml(blockText);
  if(afterScan.defs.length!==1||afterScan.defs[0]!.symbol!==sym||JSON.stringify(afterScan.defs[0]!.specializes)!==JSON.stringify([...def.specializes,...(add?[c.symbol]:[])])||afterScan.warnings.some(w=>!scan.warnings.includes(w))){block("SCAN","Candidate native form failed local recognition");continue;}
  const modelUpdated=before.slice(0,f.index)+f[0].replace(f[1]!,()=>blockText)+before.slice(f.index+f[0].length);
  if(existing&&(add||pendingValues.length)&&before.includes("## Reviewed BOM enhancement "+existingDigest!.slice(0,16))){block("EVIDENCE_COLLISION","Prior evidence exists for this input but model is incomplete; manual reconciliation required");continue;}
  const evidenceRecord={schema:"mdse-existing-enhancement-evidence/1",enhancementFileSha256:existingDigest,bomSha256:o.bomSha256,author:o.author,namespace:o.namespace,runId:input.runId,uid,pn,cl1,abstractUid:c.uid,catalogVersion:o.registry.catalogVersion,dictionaryVersion:o.registry.schemaVersion,parentAdded:add,values:pendingValues,evidence:[...new Set([r.evidenceId,...pendingValues.map(v=>v.evidenceId)])].map(id=>{const e=evidence.get(id)!;return {evidenceId:id,sourceName:e.sourceName,sha256:e.sha256,sourceRevision:e.sourceRevision,worksheet:e.worksheet,cellOrRow:e.cellOrRow,pageOrSection:e.pageOrSection,verificationStatus:e.verificationStatus};})};
  const evidenceText=JSON.stringify(evidenceRecord,null,2).replace(/`/g,"\\u0060");
  const after=existing?(!add&&!pendingValues.length?before:modelUpdated.replace(/^## Source: EA[ \t]*$/m,()=> "## Reviewed BOM enhancement "+existingDigest!.slice(0,16)+"\n\n```json\n"+evidenceText+"\n```\n\n## Source: EA")):modelUpdated.replace(/^## Source: EA[ \t]*$/m,()=> "## Enhancement evidence\n\nReviewed candidate: [["+reportPath+"]]. Numeric values follow inherited review-unit conventions.\n\n## Source: EA");
  // BOM-owned bytes and import stamp are unchanged, including every pinned usage.
  if(bomOwnedHash(after)!==bomOwnedHash(before)){block("BOM_INVARIANT","BOM-owned content changed");continue;}
  result.rows.push({partRow:i+1,pn,cl1,uid,path,abstractUid:c.uid,abstractSymbol:c.symbol,parentAdded:add,values,beforeSha256:sha256Text(before),afterSha256:sha256Text(after)});
  if(after!==before)result.changes.push({path,before,after});
 }
 if(result.findings.length){result.rows=[];result.changes=[];return result;}
 const evidenceIds=new Set([...parts.map(r=>r.evidenceId),...props.map(r=>r.evidenceId)]);
 const report={schema:existing?"mdse-existing-bom-enhancement-evidence/1":"mdse-fresh-bom-enhancement-evidence/1",enhancementFileSha256:existingDigest,status:"candidate-not-independent-parser-qualified",bomSha256:o.bomSha256,namespace:o.namespace,reviewingAuthor:o.author,runId:input.runId,enhancementSha256:sha256Text(JSON.stringify(input)),catalogVersion:o.registry.catalogVersion,dictionaryVersion:o.registry.schemaVersion,rows:result.rows,deferred:result.deferred,evidence:[...evidenceIds].map(id=>{const e=evidence.get(id)!;return {evidenceId:id,sourceName:e.sourceName,sha256:e.sha256,sourceRevision:e.sourceRevision,worksheet:e.worksheet,cellOrRow:e.cellOrRow,pageOrSection:e.pageOrSection,verificationStatus:e.verificationStatus};})};
 result.report={path:reportPath,content:JSON.stringify(report,null,2)+"\n"};return result;
}
