import { auditAbstractCatalog } from "./abstract_catalog_review.ts";
/** Candidate read-only enhancement preflight. Not connected to the production importer.
 * Identity uses governed fields, not fabricated BOM body provenance. Never writes files.
 * Native SysML, property dictionary, author approvals and transaction validation remain apply gates. */
export type Row = Record<string, unknown>;
export interface Contract { schemaVersion: string; requiredTables: string[]; tables: Record<string, string[]> }
export interface ExistingPart { companyNamespace: string; partNumber: string; elementKind: string; scope: "master" | "revision"; cl1: string; uid: string; path: string }
export interface Finding { table: string; row: number; code: string; detail: string }
export interface Preflight { findings: Finding[]; candidates: { row: number; action: "create" | "reuse" | "hold"; uid?: string; path?: string }[] }
const obj = (x: unknown): x is Row => x !== null && typeof x === "object" && !Array.isArray(x);
const str = (x: unknown): x is string => typeof x === "string" && x.length > 0 && x.trim() === x;
const safePath = (x: unknown): x is string => str(x) && !/^[~/]|[\\:\x00-\x1f]/.test(x) && x.split("/").every(s => !!s && s !== "." && s !== ".." && !/[. ]$/.test(s));
export function enhancementIdentity(ns: string, pn: string, kind: string, scope: string, cl1: string): string {
  return JSON.stringify([ns, pn, kind, scope, cl1]);
}
export function preflightEnhancement(input: unknown, contract: Contract, existing: readonly ExistingPart[] = []): Preflight {
  const findings: Finding[] = [], candidates: Preflight["candidates"] = [];
  const issue = (table: string, row: number, code: string, detail: string): void => { findings.push({table,row,code,detail}); };
  if (!obj(input) || input.schemaVersion !== contract.schemaVersion) {
    issue("manifest",0,"SCHEMA","Unsupported enhancement schema"); return {findings,candidates};
  }
  for (const k of ["dictionaryVersion","taxonomyVersion","author","runId"]) if (!str(input[k])) issue("manifest",0,"REQUIRED",k);
  if (!str(input.createdAtUtc) || !/^\d{4}-\d\d-\d\dT.*Z$/.test(input.createdAtUtc) || !Number.isFinite(Date.parse(input.createdAtUtc))) issue("manifest",0,"TIME","UTC timestamp required");
  const tables = new Map<string,Row[]>();
  for (const name of contract.requiredTables) {
    const t = input[name];
    if (!Array.isArray(t)) { issue(name,0,"TABLE","Required array missing"); continue; }
    const rows: Row[] = [];
    for (let i=0;i<t.length;i++) {
      const r: unknown = t[i];
      if (!obj(r)) { issue(name,i+1,"ROW","Expected object"); rows.push({}); continue; }
      for (const k of Object.keys(r)) if (!contract.tables[name]?.includes(k)) issue(name,i+1,"UNKNOWN_COLUMN",k);
      rows.push(r);
    }
    tables.set(name,rows);
  }
  const evidence = new Set<string>();
  for (const [i,r] of (tables.get("evidence") ?? []).entries()) {
    if (!str(r.evidenceId) || evidence.has(r.evidenceId)) issue("evidence",i+1,"EVIDENCE_ID","Missing or duplicate evidence ID");
    else evidence.add(r.evidenceId);
    if (!str(r.sourceName)) issue("evidence",i+1,"SOURCE","Source name required");
    if (r.sha256 && (typeof r.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(r.sha256))) issue("evidence",i+1,"HASH","Invalid SHA-256");
    if (r.relativePath && !safePath(r.relativePath)) issue("evidence",i+1,"PATH","Unsafe relative path");
  }
  const ix = new Map<string,ExistingPart[]>();
  for (const p of existing) { const k=enhancementIdentity(p.companyNamespace,p.partNumber,p.elementKind,p.scope,p.cl1); const a=ix.get(k)??[];a.push(p);ix.set(k,a); }
  const seen = new Set<string>(), partKeys = new Set<string>();
  for (const [i,r] of (tables.get("parts")??[]).entries()) {
    const start=findings.length;
    const ns=r.companyNamespace,pn=r.partNumber,kind=r.elementKind,scope=r.scope,cl1=r.cl1??"";
    if (!str(ns)||!str(pn)||!str(kind)||!["Object","Document"].includes(kind)||!(scope==="master"||scope==="revision")||(scope==="master"&&cl1!=="")||(scope==="revision"&&!str(cl1))) {
      issue("parts",i+1,"IDENTITY","Exact text namespace, PN, kind and scope required"); candidates.push({row:i+1,action:"hold"});continue;
    }
    const key=enhancementIdentity(ns,pn,kind,scope,cl1 as string);
    if(seen.has(key)) issue("parts",i+1,"DUPLICATE","Duplicate identity");seen.add(key);
    partKeys.add(JSON.stringify([ns,pn,scope,cl1]));
    if(!str(r.evidenceId)||!evidence.has(r.evidenceId)) issue("parts",i+1,"EVIDENCE","Missing referenced evidence");
    if(r.reviewStatus!=="approved") issue("parts",i+1,"REVIEW","Not approved");
    if(r.requestedFolder && !safePath(r.requestedFolder)) issue("parts",i+1,"PATH","Unsafe requested folder");
    if(kind==="Object" && !["Product","Assembly","Part"].includes(String(r.objectType))) issue("parts",i+1,"TYPE","Governed object type required");
    if(kind==="Object" && !str(r.abstractUid)) issue("parts",i+1,"ABSTRACT","Approved abstract UID required");
    const matches=ix.get(key)??[];
    if(matches.length>1) issue("parts",i+1,"AMBIGUOUS","Multiple existing identities");
    if(findings.length!==start || matches.length>1) candidates.push({row:i+1,action:"hold"});
    else if(matches.length===1) candidates.push({row:i+1,action:"reuse",uid:matches[0]!.uid,path:matches[0]!.path});
    else candidates.push({row:i+1,action:"create"});
  }
  // Mark the first occurrence too, not merely subsequent duplicates.
  const parts=tables.get("parts")??[];
  const counts=new Map<string,number>();
  for(const r of parts){const k=JSON.stringify([r.companyNamespace,r.partNumber,r.elementKind,r.scope,r.cl1??""]);counts.set(k,(counts.get(k)??0)+1);}
  for(const c of candidates){const r=parts[c.row-1]!;if((counts.get(JSON.stringify([r.companyNamespace,r.partNumber,r.elementKind,r.scope,r.cl1??""]))??0)>1)c.action="hold";}
  for (const [name,rows] of tables) {
    if(name==="evidence"||name==="parts")continue;
    for(const [i,r] of rows.entries()){
      if(!str(r.evidenceId)||!evidence.has(r.evidenceId)) issue(name,i+1,"EVIDENCE","Missing referenced evidence");
      if(name==="properties"){
        const k=JSON.stringify([r.companyNamespace,r.partNumber,r.scope,r.cl1??""]);
        if(!partKeys.has(k)) issue(name,i+1,"PART_REFERENCE","No declared part identity");
        if(!str(r.fieldKey)) issue(name,i+1,"FIELD","Missing property key");
        if(!["string","number","boolean","date","enum"].includes(String(r.valueType))) issue(name,i+1,"VALUE_TYPE","Unknown value type");
        if(r.value===null||r.value===undefined||r.value==="") issue(name,i+1,"VALUE","Blank is not a write");
        if(r.valueType==="number" && (typeof r.value!=="number"||!Number.isFinite(r.value))) issue(name,i+1,"NUMBER","Expected finite JSON number");
        if(r.valueType==="boolean" && typeof r.value!=="boolean") issue(name,i+1,"BOOLEAN","Expected JSON boolean");
      }
    }
  }
  // This is only a structural preview. All findings must be resolved before apply;
  // even an empty findings list requires registry, dictionary, native model and transaction checks.
  return {findings,candidates};
}

/** Additional read-only evidence barrier. Shipped catalog describes generic feature keys;
 * compare the actual installed note bytes and exact UID across the scanned model.
 * A clean result is not authority to write or proof of the claimed evidence. */
export interface AbstractReviewFeature {name:string;kind:string;type?:string;unit?:string}
export interface AbstractReviewConcept {key:string;uid:string;id:string;path:string;symbol:string;features:AbstractReviewFeature[]}
export interface AbstractReviewRegistry {schemaVersion:string;catalogVersion:string;concepts:AbstractReviewConcept[]}
export function reviewEnhancementForBom(input:unknown,contract:Contract,registry:AbstractReviewRegistry,shipped:Record<string,string>,notes:readonly [string,string][],bomSha:string,inventory:ReadonlyMap<string,ReadonlySet<string>>):Preflight{
 const p=preflightEnhancement(input,contract), findings=p.findings;
 const flag=(table:string,row:number,code:string,detail:string)=>findings.push({table,row,code,detail});
 if(!obj(input))return p;
 if(input.dictionaryVersion!==registry.schemaVersion)flag("manifest",0,"DICTIONARY_VERSION","Use dictionary version from the review request");
 if(input.taxonomyVersion!==registry.catalogVersion)flag("manifest",0,"CATALOG_VERSION","Use the catalog version in the review request");
 if(!/^[a-f0-9]{64}$/.test(bomSha))flag("manifest",0,"BOM_SOURCE","Select the exact BOM first");
 const concepts=new Map(registry.concepts.map(c=>[c.uid,c]));
 const audit=auditAbstractCatalog(registry,shipped,notes), catalogRows=new Map(audit.rows.map(r=>[r.uid,r]));
 const evidence=new Map((Array.isArray(input.evidence)?input.evidence:[]).filter(obj).map(r=>[r.evidenceId,r]));
 const partConcept=new Map<string,AbstractReviewConcept>();
 const parts=Array.isArray(input.parts)?input.parts:[];
 for(const [i,r] of parts.entries()){
  if(!obj(r))continue;
  const pn=String(r.partNumber??""), revisions=inventory.get(pn);
  if(!revisions||(r.scope==="revision"&&!revisions.has(String(r.cl1??""))))flag("parts",i+1,"BOM_IDENTITY","Part or exact CL1 is not in selected BOM");
  if(evidence.get(r.evidenceId)?.sha256!==bomSha)flag("parts",i+1,"BOM_EVIDENCE","Part evidence must reference the selected BOM fingerprint");
  if(r.elementKind!=="Object")continue;
  const c=concepts.get(String(r.abstractUid??""));
  if(!c){flag("parts",i+1,"ABSTRACT_UNKNOWN","Abstract UID is not in shipped catalog");continue;}
  const review=catalogRows.get(c.uid);
  if(!review||review.blockedBy.length){
   flag("parts",i+1,"ABSTRACT_DRIFT","Abstract or shipped ancestor is missing, ambiguous or changed; reconcile catalog: "+(review?.blockedBy.join(", ")??c.uid));continue;
  }
  partConcept.set(JSON.stringify([r.companyNamespace,r.partNumber,r.scope,r.cl1??""]),c);
 }
 for(const [i,r] of (Array.isArray(input.properties)?input.properties:[]).entries()){
  if(!obj(r))continue;
  const c=partConcept.get(JSON.stringify([r.companyNamespace,r.partNumber,r.scope,r.cl1??""])),f=c?.features.find(f=>f.kind==="attribute"&&f.name===r.fieldKey);
  if(!f){flag("properties",i+1,"INHERITED_FIELD","Feature is not an applicable inherited attribute");continue;}
  if(r.reviewStatus!=="approved")flag("properties",i+1,"REVIEW","Property not approved");
  if(f.type==="ScalarValues::String"){
   if(r.valueType!=="string"||typeof r.value!=="string"||String(r.unit??"")!=="")flag("properties",i+1,"FEATURE_TYPE","Expected string without unit");
  }else if(r.valueType!=="number"||typeof r.value!=="number"||!Number.isFinite(r.value)||(f.type==="ScalarValues::Integer"&&!Number.isInteger(r.value))||r.unit!==f.unit)flag("properties",i+1,"FEATURE_TYPE_UNIT","Expected declared numeric type and exact review unit");
 }
 if(findings.length)for(const candidate of p.candidates)candidate.action="hold";
 return p;
}
