/** Non-authoritative concept migration inventory. No write/apply authority. */
import { sha256Text } from "./sha256.ts";
import { scanSysml } from "../../workbench/src/sysml_scan.ts";
import type { AbstractReviewRegistry } from "./enhancement_contract.ts";

type ACFeature = { key:string; name:string; kind:"attribute"|"action"; type:string; unit:string };
type ACNote = {path:string; uid:string; id:string; revision:string; partNumber:string; symbol:string; nativeSymbols:string[]; parents:string[]; abstract:boolean; text:string; model:string|null; issues:string[]};
const acNorm=(s:string)=>s.replace(/\r\n/g,"\n");
const acField=(fm:string,k:string):string=>{
 const hits=[...fm.matchAll(new RegExp("^"+k+":[ \\t]*(.*?)[ \\t]*$","gm"))];
 if(hits.length!==1)return "";
 const v=hits[0]![1]!;
 if(v.startsWith('"')){try{const x=JSON.parse(v);return typeof x==="string"?x:"";}catch{return "";}}
 return v;
};
function acRead(path:string,raw:string):ACNote{
 const text=acNorm(raw),fm=/^---\n([\s\S]*?)\n---(?:\n|$)/.exec(text)?.[1]??"";
 const blocks=[...text.matchAll(/^\x60\x60\x60sysml[ \t]*\n([\s\S]*?)\n\x60\x60\x60[ \t]*$/gm)];
 const scanned=blocks.flatMap(b=>scanSysml(b[1]!).defs),d=scanned.length===1?scanned[0]:null;
 const issues:string[]=[];
 for(const k of ["uid","id","primarySymbol","abstract"])if([...fm.matchAll(new RegExp("^"+k+":","gm"))].length>1)issues.push("Duplicate metadata "+k);
 const symbol=acField(fm,"primarySymbol");
 if(symbol&&d&&symbol!==d.symbol)issues.push("Primary symbol does not match model definition");
 if(blocks.length!==1||scanned.length!==1)issues.push("Expected exactly one model block and definition");
 const model=blocks.length===1?blocks[0]![1]!:null;
 return {path,uid:acField(fm,"uid"),id:acField(fm,"id"),revision:acField(fm,"revision"),partNumber:acField(fm,"partNumber"),symbol:d?.symbol??symbol,nativeSymbols:scanned.map(d=>d.symbol),parents:d?.specializes??[],abstract:acField(fm,"abstract")==="true"||/^\s*abstract part def\b/m.test(model??""),text,model,issues};
}
function acFeatures(n:ACNote):{features:ACFeature[];issue:string|null}{
 const lines=n.model?.trim().split("\n")??[],features:ACFeature[]=[],names=new Set<string>();
 if(!/^package [A-Za-z_]\w* \{$/.test(lines[0]?.trim()??"")||!/^abstract part def [A-Za-z_]\w*(?: :> [\w:, ]+)? \{$/.test(lines[1]?.trim()??"")||lines.at(-1)?.trim()!=="}"||lines.at(-2)?.trim()!=="}")return {features,issue:"Noncanonical abstract layout"};
 for(const line of lines.slice(2,-2)){
  const t=line.trim();
  if(!t||t.startsWith("//"))continue;
  const a=/^attribute ([A-Za-z_]\w*) : (ScalarValues::(?:Real|Integer|String|Boolean)) \[0\.\.1\];(?: \/\/ review unit: (.+))?$/.exec(t);
  const b=/^action ([A-Za-z_]\w*) \[0\.\.1\];$/.exec(t);
  if(!a&&!b)return {features:[],issue:"Unsupported direct feature; review original model"};
  const name=(a??b)![1]!,type=a?.[2]??"",unit=a?.[3]?.trim()??"";
  if(names.has(name)||(/Real|Integer/.test(type)?!unit:!!unit))return {features:[],issue:"Duplicate feature or missing/incompatible review unit"};
  names.add(name);features.push({key:JSON.stringify([n.uid,name]),name,kind:a?"attribute":"action",type,unit});
 }
 return {features,issue:null};
}
export function auditAbstractCatalog(registry:AbstractReviewRegistry,shipped:Record<string,string>,notes:readonly [string,string][]) {
 const records=notes.filter(([p])=>/\.md$/i.test(p)).map(([p,t])=>acRead(p,t));
 const uidMap=new Map<string,ACNote[]>(),idMap=new Map<string,ACNote[]>(),symbolMap=new Map<string,ACNote[]>(),pathMap=new Map<string,ACNote[]>();
 const add=(m:Map<string,ACNote[]>,k:string,n:ACNote)=>{if(!k)return;const a=m.get(k)??[];a.push(n);m.set(k,a);};
 for(const n of records){add(uidMap,n.uid,n);add(idMap,n.id,n);for(const symbol of n.nativeSymbols)add(symbolMap,symbol,n);if(!n.nativeSymbols.includes(n.symbol))add(symbolMap,n.symbol,n);add(pathMap,n.path.normalize("NFKC").toLowerCase(),n);}
 const shippedBySymbol=new Map(registry.concepts.map(c=>[c.symbol,c.uid])),shippedUids=new Set(registry.concepts.map(c=>c.uid));
 const rows=registry.concepts.map(c=>{
  const expected=shipped[c.path]===undefined?null:acRead(c.path,shipped[c.path]!);
  const hits=uidMap.get(c.uid)??[],n=hits.length===1?hits[0]!:null;
  const problems:string[]=[];
  if(!expected||expected.uid!==c.uid||expected.id!==c.id||expected.symbol!==c.symbol)problems.push("Shipped identity invalid");
  if(!n)problems.push(hits.length?"Duplicate UID":"Missing UID");
  else {
   if(n.id!==c.id||idMap.get(c.id)?.length!==1)problems.push("Model ID changed or ambiguous");
   if(n.symbol!==c.symbol||symbolMap.get(c.symbol)?.length!==1)problems.push("Native symbol changed or ambiguous");
   if(pathMap.get(n.path.normalize("NFKC").toLowerCase())?.length!==1)problems.push("Path collision");
   if(!n.abstract||n.partNumber||n.revision)problems.push("Not an abstract-only note");
   problems.push(...n.issues);
  }
  if(!n&&pathMap.has(c.path.normalize("NFKC").toLowerCase()))problems.push("Expected path occupied by another identity");
  const old=expected?acFeatures(expected):null,live=n?acFeatures(n):null;
  if(old?.issue)problems.push("Shipped feature layout unsupported");
  if(live?.issue)problems.push(live.issue);
  const diff:Array<{change:"added"|"removed"|"changed";before:ACFeature|null;after:ACFeature|null}>=[];
  if(old&&!old.issue&&live&&!live.issue){
   const b=new Map(old.features.map(f=>[f.name,f])),a=new Map(live.features.map(f=>[f.name,f]));
   for(const key of new Set([...b.keys(),...a.keys()])){
    const before=b.get(key)??null,after=a.get(key)??null;
    if(JSON.stringify(before)!==JSON.stringify(after))diff.push({change:!before?"added":!after?"removed":"changed",before,after});
   }
  }
  const status=problems.length?"hold":n!.text===expected!.text?"exact":"modified";
  return {uid:c.uid,key:c.key,id:c.id,symbol:c.symbol,shippedPath:c.path,livePath:n?.path??null,liveSymbol:n?.symbol??null,relocated:!!n&&n.path!==c.path,status,problems,
   shippedSha256:expected?sha256Text(expected.text):null,liveSha256:n?sha256Text(n.text):null,modelUnchanged:!!expected?.model&&expected.model===n?.model,shippedParents:expected?.parents??[],liveParents:n?.parents??[],changes:diff,liveFeatures:live&&!live.issue?live.features:[],blockedBy:[] as string[]};
 });
 const byUid=new Map(rows.map(r=>[r.uid,r]));
 // The shipped ancestry, not a modified child's claims, controls the strict compiler gate.
 for(const row of rows){
  const visited=new Set<string>(),active=new Set<string>(),holds=new Set<string>();
  const visit=(uid:string)=>{
   if(active.has(uid)){holds.add(uid);return;}
   if(visited.has(uid))return;visited.add(uid);active.add(uid);
   const r=byUid.get(uid);
   if(!r||r.status!=="exact")holds.add(uid);
   for(const parent of r?.shippedParents??[]){const p=shippedBySymbol.get(parent);if(p)visit(p);else holds.add("unresolved:"+parent);}
   active.delete(uid);
  };
  visit(row.uid);row.blockedBy=[...holds].sort();
 }
 // Union live and shipped parent edges identifies potentially impacted descendants,
 // including a removed parent link. Report candidate impact, never infer reclassification.
 const children=new Map<string,Set<string>>();
 const edge=(p:string,c:string)=>{if(!p||!c)return;const a=children.get(p)??new Set();a.add(c);children.set(p,a);};
 for(const n of records)for(const p of n.parents)edge(p,n.symbol);
 for(const r of rows)for(const p of r.shippedParents)edge(p,r.symbol);
 const changed=rows.filter(r=>r.status!=="exact").map(r=>({uid:r.uid,symbols:[r.symbol,r.liveSymbol??""]}));
 for(const n of records)if(n.abstract&&!shippedUids.has(n.uid))changed.push({uid:n.uid||"unresolved-local:"+n.path,symbols:[n.symbol]});
 const impacted=new Map<string,Set<string>>();
 for(const r of changed){
  const pending=r.symbols.filter(Boolean),seen=new Set<string>();
  while(pending.length){const s=pending.pop()!;if(seen.has(s))continue;seen.add(s);for(const n of symbolMap.get(s)??[])if(!n.abstract&&n.partNumber){const a=impacted.get(n.path)??new Set();a.add(r.uid);impacted.set(n.path,a);}for(const child of children.get(s)??[])pending.push(child);}
 }
 const localAbstracts=records.filter(n=>n.abstract&&!shippedUids.has(n.uid)).map(n=>({uid:n.uid,id:n.id,path:n.path,symbol:n.symbol,parents:n.parents,sha256:sha256Text(n.text),...acFeatures(n),issues:n.issues}));
 const affectedParts=records.filter(n=>impacted.has(n.path)).map(n=>({uid:n.uid,id:n.id,path:n.path,partNumber:n.partNumber,revision:n.revision,sha256:sha256Text(n.text),affectedBy:[...impacted.get(n.path)!].sort()}));
 const eligibleConceptUids=rows.filter(r=>r.blockedBy.length===0).map(r=>r.uid);
 const catalogSha256=sha256Text(JSON.stringify([rows.map(r=>[r.uid,r.shippedSha256,r.livePath,r.liveSha256,r.blockedBy]).sort((a,b)=>String(a[0]).localeCompare(String(b[0]))),localAbstracts.map(n=>[n.uid,n.path,n.sha256]).sort((a,b)=>String(a[1]).localeCompare(String(b[1])))]));
 const snapshotSha256=sha256Text(JSON.stringify([catalogSha256,affectedParts.map(n=>[n.uid,n.path,n.sha256,n.affectedBy]).sort((a,b)=>String(a[1]).localeCompare(String(b[1])))]));
 return {schema:"mdse-abstract-catalog-reconciliation/1",authorizesWrite:false,catalogVersion:registry.catalogVersion,dictionaryVersion:registry.schemaVersion,snapshotSha256,catalogSha256,
  summary:{shipped:rows.length,exact:rows.filter(r=>r.status==="exact").length,modified:rows.filter(r=>r.status==="modified").length,hold:rows.filter(r=>r.status==="hold").length,eligible:eligibleConceptUids.length,localAbstracts:localAbstracts.length,affectedParts:affectedParts.length},
  eligibleConceptUids,rows,localAbstracts,affectedParts,limitations:["Hashes normalize CRLF to LF, and cover entire notes.","Feature keys bind declaring UID and current name; renames are removal/addition pending explicit mapping.","Canonical scalar/action subset only; no semantic or native parser approval.","Local and modified definitions remain ineligible for automated enhancement until reviewed migration."]};
}

export interface AdditiveCatalogApproval {
 schema:"mdse-additive-catalog-review/1"; vaultUid:string; reviewer:string; catalogSha256:string; snapshotSha256:string; selectedUids:string[];
}
type ACAudit=ReturnType<typeof auditAbstractCatalog>;
const acSafeUnit=(u:string)=>u.length<=80&&!/[\x00-\x1f\x7f{};`]/.test(u)&&!u.includes("//")&&!u.includes("/*")&&!u.includes("*/");
function acAdditiveCandidate(r:ACAudit["rows"][number],shipped:Record<string,string>,notes:Map<string,string>):string|null{
 if(r.status!=="modified"||!r.livePath||!r.changes.length||r.changes.some(c=>c.change!=="added"||c.after?.kind!=="attribute"||!["ScalarValues::String","ScalarValues::Real","ScalarValues::Integer"].includes(c.after.type)||!acSafeUnit(c.after.unit)))return "Only new optional scalar declarations supported";
 if(JSON.stringify(r.shippedParents)!==JSON.stringify(r.liveParents))return "Inheritance changed";
 const live=notes.get(r.livePath),original=shipped[r.shippedPath];
 if(live===undefined||original===undefined)return "Missing note";
 const names=new Set(r.changes.map(c=>c.after!.name));
 if([...names].some(n=>["partNumber","revision","source","drawingLocation","uid","id","status"].includes(n)))return "Reserved field";
 // The entire note must be identical after removing exactly the newly added lines.
 // No metadata, description, unit, existing model, or parent edits are authorized.
 let removed=0;
 const stripped=acNorm(live).split("\n").filter(l=>{const found=names.has(/^\s*attribute ([A-Za-z_]\w*) : ScalarValues::(?:Real|Integer|String) \[0\.\.1\];(?: \/\/ review unit: .+)?$/.exec(l)?.[1]??"");if(found)removed++;return !found;}).join("\n");
 if(removed!==names.size||stripped!==acNorm(original))return "Changes outside new declaration lines";
 return null;
}
export function additiveCatalogCandidates(registry:AbstractReviewRegistry,shipped:Record<string,string>,notes:readonly [string,string][],audit=auditAbstractCatalog(registry,shipped,notes)){
 const map=new Map(notes);
 return audit.rows.filter(r=>r.status!=="exact").map(r=>({uid:r.uid,key:r.key,changes:r.changes,hold:acAdditiveCandidate(r,shipped,map)}));
}
/** Recompute from current notes; the supplied artifact contains no replacement
 * definitions, only an operator's local review assertion of exact selected UIDs. */
export function resolveAdditiveCatalog(registry:AbstractReviewRegistry,shipped:Record<string,string>,notes:readonly [string,string][],approval:unknown,vaultUid:string,reviewer:string){
 const valid=(a:unknown):a is AdditiveCatalogApproval=>!!a&&typeof a==="object"&&!Array.isArray(a)&&Object.keys(a).sort().join(",")==="catalogSha256,reviewer,schema,selectedUids,snapshotSha256,vaultUid"&&
  (a as AdditiveCatalogApproval).schema==="mdse-additive-catalog-review/1"&&Array.isArray((a as AdditiveCatalogApproval).selectedUids);
 if(!valid(approval)||!vaultUid||approval.vaultUid!==vaultUid||!/^[a-z][a-z-]{12}$/.test(reviewer)||approval.reviewer!==reviewer)throw Error("Catalog review scope, schema or reviewing author mismatch");
 const ids=approval.selectedUids;
 if(!ids.length||ids.length>registry.concepts.length||ids.some(x=>typeof x!=="string")||new Set(ids).size!==ids.length)throw Error("Select unique shipped abstract UIDs");
 const audit=auditAbstractCatalog(registry,shipped,notes);
 if(approval.catalogSha256!==audit.catalogSha256||!/^([a-f0-9]{64})$/.test(approval.snapshotSha256))throw Error("Catalog snapshot changed; review again");
 const map=new Map(notes),rows=new Map(audit.rows.map(r=>[r.uid,r])),bySymbol=new Map(audit.rows.map(r=>[r.symbol,r.uid]));
 const selected=new Set(ids),additions=new Map<string,ACFeature[]>();
 for(const uid of ids){
  const r=rows.get(uid);if(!r)throw Error("Unknown selected abstract UID");
  const hold=acAdditiveCandidate(r,shipped,map);if(hold)throw Error(r.key+": "+hold);
  if(r.blockedBy.some(u=>!selected.has(u)))throw Error(r.key+": changed or missing ancestor not selected");
  additions.set(uid,r.changes.map(c=>c.after!));
 }
 // Resolve all shipped descendants of the selected declarations; test collisions
 // even on families that are not the current import target.
 const ancestors=(uid:string,seen=new Set<string>()):Set<string>=>{
  if(seen.has(uid))throw Error("Shipped inheritance cycle");
  const r=rows.get(uid);if(!r)throw Error("Unknown concept");
  const all=new Set([uid]);
  for(const p of r.shippedParents){const id=bySymbol.get(p);if(!id)throw Error("Unknown shipped parent");for(const a of ancestors(id,new Set([...seen,uid])))all.add(a);}
  return all;
 };
 const affectedSymbols=new Set<string>(), affectedUids=new Set<string>();
 const effective=registry.concepts.map(c=>{
  const closure=ancestors(c.uid),added=[...closure].flatMap(uid=>(additions.get(uid)??[]).map(f=>({name:f.name,kind:f.kind,type:f.type,...(f.unit?{unit:f.unit}:{}),declaredBy:rows.get(uid)!.key,multiplicity:"0..1"})));
  if(!added.length)return c;
  affectedSymbols.add(c.symbol);affectedUids.add(c.uid);
  const names=new Set(c.features.map(f=>f.name));
  for(const f of added){if(names.has(f.name))throw Error(c.key+": inherited feature collision "+f.name);names.add(f.name);}
  const r=rows.get(c.uid)!;
  if(r.status!=="exact"&&!selected.has(c.uid))throw Error(c.key+": affected descendant has unresolved drift");
  return {...c,features:[...c.features,...added]};
 });
 // Do not assume the meanings of local descendant models. Existing specific
 // notes that already mention a newly inherited name require individual review.
 for(const n of audit.localAbstracts)if(n.parents.some(p=>affectedSymbols.has(p)))throw Error("Local abstract descendant needs explicit collision review: "+n.path);
 for(const p of audit.affectedParts){
  const changed=p.affectedBy.filter(uid=>selected.has(uid));if(!changed.length)continue;
  const n=acRead(p.path,map.get(p.path)!);
  if(n.issues.length||!n.model)throw Error("Affected specific part model is ambiguous: "+p.path);
  const scan=scanSysml(n.model);
  if(scan.warnings.length||scan.defs.length!==1)throw Error("Affected part syntax requires review: "+p.path);
  for(const uid of changed)for(const f of additions.get(uid)??[]){
   const word=new RegExp("\\b"+f.name+"\\b","g"),hits=[...n.model.matchAll(word)];
   if(!hits.length)continue;
   const line=n.model.split("\n").find(l=>l.includes("attribute :>> "+f.name+" = "));
   const m=line&&new RegExp("^ {8}attribute :>> "+f.name+" = (.+?);(?: // review unit: (.+))?$").exec(line);
   const literal=m?.[1]??"",unit=m?.[2]??"";
   const numeric=/^-?\d+(?:\.\d+)?$/.test(literal)&&Number.isFinite(Number(literal))&&(f.type!=="ScalarValues::Integer"||Number.isSafeInteger(Number(literal)));
   let string=false;try{string=typeof JSON.parse(literal)==="string";}catch{/* not a string */}
   if(hits.length!==1||!m||unit!==f.unit||(f.type==="ScalarValues::String"?!string:!numeric))throw Error("Affected part already mentions "+f.name+" incompatibly: "+p.path);
  }
 }
 const approvedShipped={...shipped};
 for(const uid of ids){const r=rows.get(uid)!;approvedShipped[r.shippedPath]=map.get(r.livePath!)!;}
 const fingerprint=sha256Text(JSON.stringify([approval.schema,vaultUid,reviewer,audit.catalogSha256,approval.snapshotSha256,[...ids].sort()]));
 const approvedRegistry={...registry,schemaVersion:registry.schemaVersion+"+local."+fingerprint,concepts:effective};
 return {registry:approvedRegistry,shipped:approvedShipped,fingerprint,affectedUids:[...affectedUids].sort(),selectedUids:[...ids].sort(),authorizesWrite:false as const};
}
