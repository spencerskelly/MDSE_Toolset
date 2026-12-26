import { Sha256 } from "./sha256.ts";
/* Local, read-only collection preview and ZIP staging. Never fetch URLs, write a live
 * root, change a vault note or confer document ownership. AI evidence is untrusted. */
export const BOM_DOCUMENT_ROOTS = {
 datasheet: {root:"datasheets", folder:"Datasheets", kind:"datasheet"},
 manual: {root:"documents", folder:"Documents", kind:"document"},
 application_note: {root:"documents", folder:"Documents", kind:"document"},
 document: {root:"documents", folder:"Documents", kind:"document"},
 drawing: {root:"drawings", folder:"Drawings", kind:"drawing"},
 design_file: {root:"design-files", folder:"Design Files", kind:"document"},
 validation: {root:"validation", folder:"Validation", kind:"document"},
 regulation: {root:"regulations", folder:"Regulations", kind:"document"},
} as const;
type Row=Record<string,unknown>;
export interface CollectedFile {name:string;sha256:string;size:number;bytes:Uint8Array}
export interface CollectionFinding {row:number;code:string;detail:string}
export interface CollectionReference {
 documentKey:string; companyNamespace:string; internalPN:string; internalCL1:string;
 manufacturerKey:string;manufacturerPN:string;documentKind:string;documentRevision:string;
 sourceUrl:string;sourceName:string;evidenceId:string;sha256:string;size:number|null;
 root:string;file:string;kind:string;disposition:"stage-copy"|"link-only"; reviewer:string;
}
export interface DocumentCollectionPlan {
 schema:"mdse-bom-document-collection/1";bomSha256:string;authorizesWrite:false;
 findings:CollectionFinding[];references:CollectionReference[];
 copies:{path:string;sha256:string;size:number;fileIndex:number}[];
}
const record=(v:unknown):v is Row=>!!v&&typeof v==="object"&&!Array.isArray(v);
const txt=(v:unknown):v is string=>typeof v==="string"&&v.length>0&&v.length<=2000&&v.trim()===v&&!/[\x00-\x1f]/.test(v);
const hash=(v:unknown):v is string=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const opt=(v:unknown)=>v===undefined||v===""||txt(v);
const pathSafe=(v:unknown):v is string=>txt(v)&&v.length<=512&&!/[\\:*?"<>|]/.test(v)&&v.split("/").every(s=>!!s&&s!=="."&&s!==".."&&!/[. ]$/.test(s)&&!/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(s));
function webUrl(v:unknown):boolean {
 if(!txt(v))return false;
 try {const u=new URL(v);return u.protocol==="https:"&&!u.username&&!u.password&&!u.search&&!u.hash&&!!u.hostname;}catch{return false;}
}
function signature(f:CollectedFile):string|null {
 const b=f.bytes, ext=/\.([A-Za-z0-9]+)$/.exec(f.name)?.[1]?.toLowerCase();
 if(ext==="pdf"&&b.length>=5&&String.fromCharCode(...b.slice(0,5))==="%PDF-")return "pdf";
 if(ext==="png"&&b.length>=8&&[137,80,78,71,13,10,26,10].every((x,i)=>b[i]===x))return "png";
 if((ext==="jpg"||ext==="jpeg")&&b.length>=3&&b[0]===255&&b[1]===216&&b[2]===255)return "jpg";
 if(ext==="txt"&&b.length>0&&!b.includes(0)){try{new TextDecoder("utf-8",{fatal:true}).decode(b);return "txt";}catch{return null;}}
 return null;
}
export function planBomDocuments(input:unknown,bomSha256:string,inventory:ReadonlyMap<string,ReadonlySet<string>>,files:readonly CollectedFile[],reviewer:string):DocumentCollectionPlan{
 const p:DocumentCollectionPlan={schema:"mdse-bom-document-collection/1",bomSha256,authorizesWrite:false,findings:[],references:[],copies:[]};
 const issue=(row:number,code:string,detail:string)=>p.findings.push({row,code,detail});
 if(!record(input)||input.schemaVersion!=="mdse-enhancement/0.1"||!hash(bomSha256)||!txt(reviewer)||input.author!==reviewer||!Array.isArray(input.documents)||!Array.isArray(input.evidence)||!Array.isArray(input.parts)){issue(0,"MANIFEST","Exact enhancement schema, selected BOM and reviewing author required");return p;}
 if(!input.documents.length){issue(0,"EMPTY","No documents proposed");return p;}
 if(files.length>200||input.documents.length>5000||files.reduce((n,f)=>n+f.size,0)>200*1024*1024){issue(0,"LIMIT","Collection exceeds supported batch limits");return p;}
 for(const f of files)if(!txt(f.name)||!hash(f.sha256)||f.size!==f.bytes.byteLength||f.size<=0||f.size>25*1024*1024||new Sha256().update(f.bytes).hex()!==f.sha256){issue(0,"FILE_INTEGRITY","Selected file fingerprint or size invalid");return p;}
 const manufacturerMap=Array.isArray(input.manufacturer_map)?input.manufacturer_map.filter(record):[];
 const evidence=new Map<string,Row>(), ambiguous=new Set<string>();
 for(const e of input.evidence)if(record(e)&&txt(e.evidenceId)){if(evidence.has(e.evidenceId))ambiguous.add(e.evidenceId);evidence.set(e.evidenceId,e);}
 const parts=input.parts.filter(record), used=new Set<number>(), links=new Set<string>(), docKeys=new Map<string,string>(), copyByHash=new Map<string,DocumentCollectionPlan["copies"][number]>();
 for(const [i,d] of input.documents.entries()){
  const row=i+1;
  if(!record(d)||!txt(d.documentKey)||!txt(d.companyNamespace)||!txt(d.internalPN)||!opt(d.internalCL1)||!opt(d.manufacturerKey)||!opt(d.manufacturerPN)||!opt(d.documentRevision)||!txt(d.documentKind)||!Object.hasOwn(BOM_DOCUMENT_ROOTS,d.documentKind)||!txt(d.evidenceId)){issue(row,"DOCUMENT","Missing or unsupported document identity or kind");continue;}
  const cl1=String(d.internalCL1??""), revisions=inventory.get(d.internalPN);
  if(!revisions||(cl1&&!revisions.has(cl1))){issue(row,"PART_REVISION","Part or exact CL1 not in selected BOM");continue;}
  // Master/revision evidence must come from the selected source. No invented manufacturer association.
  const matches=parts.filter(x=>x.partNumber===d.internalPN&&x.companyNamespace===d.companyNamespace&&x.scope===(cl1?"revision":"master")&&String(x.cl1??"")===cl1&&x.reviewStatus==="approved"&&txt(x.evidenceId)&&!ambiguous.has(x.evidenceId)&&evidence.get(x.evidenceId)?.sha256===bomSha256);
  if(matches.length!==1){issue(row,"PART_EVIDENCE","One approved part identity scoped to selected BOM required");continue;}
  const e=evidence.get(d.evidenceId);
  if(d.reviewStatus!=="approved"||!e||ambiguous.has(d.evidenceId)){issue(row,"REVIEW","Document approval and unique evidence required");continue;}
  if(!hash(e.sha256)||!txt(e.sourceName)){issue(row,"FILE_EVIDENCE","Exact document SHA-256 and filename required");continue;}
  const target=BOM_DOCUMENT_ROOTS[d.documentKind as keyof typeof BOM_DOCUMENT_ROOTS];
  const linkKey=JSON.stringify([d.documentKey,d.companyNamespace,d.internalPN,cl1,d.documentRevision??""]);
  if(links.has(linkKey)){issue(row,"DUPLICATE_LINK","Duplicate document association");continue;}
  // Document key is logical identity, revision separately distinguishes content versions.
  const versionKey=JSON.stringify([d.documentKey,d.documentRevision??""]), previous=docKeys.get(versionKey);
  if(previous&&previous!==e.sha256){issue(row,"DOCUMENT_CONFLICT","Same document identity/revision has different bytes");continue;}
  const common={documentKey:d.documentKey,companyNamespace:d.companyNamespace,internalPN:d.internalPN,internalCL1:cl1,manufacturerKey:String(d.manufacturerKey??""),manufacturerPN:String(d.manufacturerPN??""),documentKind:d.documentKind,documentRevision:String(d.documentRevision??""),sourceUrl:"",sourceName:e.sourceName,evidenceId:d.evidenceId,sha256:e.sha256,reviewer};
  if(d.copyPolicy==="link-existing"){
   // Link-only is a proposal, not a verified installed target.
   if(e.namedFolder!==target.root||!pathSafe(e.relativePath)){issue(row,"LINK_LOCATION","Approved named root and safe relative path required");continue;}
   p.references.push({...common,size:null,root:target.root,file:e.relativePath,kind:target.kind,disposition:"link-only"});
  }else if(d.copyPolicy==="copy-reference"){
   if(!["datasheet","manual","application_note","document"].includes(d.documentKind)||e.sourceKind!=="public-manufacturer-reference"||!webUrl(e.sourceUrl)){issue(row,"COPY_POLICY","Only approved public manufacturer reference copies; controlled originals are link-only");continue;}
   if(d.documentKind==="datasheet"&&(!txt(d.manufacturerKey)||!txt(d.manufacturerPN))){issue(row,"MANUFACTURER_ID","Datasheet requires exact manufacturer and manufacturer PN");continue;}
   if(d.documentKind==="datasheet"&&!manufacturerMap.some(m=>m.companyNamespace===d.companyNamespace&&m.internalPN===d.internalPN&&String(m.internalCL1??"")===cl1&&m.manufacturerKey===d.manufacturerKey&&m.manufacturerPN===d.manufacturerPN&&m.reviewStatus==="approved"&&txt(m.evidenceId)&&!ambiguous.has(m.evidenceId)&&evidence.has(m.evidenceId))){issue(row,"MANUFACTURER_MAPPING","Approved exact part/manufacturer mapping with evidence required");continue;}
   const candidates=files.map((f,j)=>({f,j})).filter(({f})=>f.sha256===e.sha256&&f.name===e.sourceName);
   if(candidates.length!==1){issue(row,"FILE_MATCH","Select the exact downloaded filename and fingerprint once");continue;}
   const {f,j}=candidates[0]!,ext=signature(f);
   if(!ext||f.size!==f.bytes.byteLength||f.size<=0||f.size>25*1024*1024){issue(row,"FILE_FORMAT","Unsupported, malformed or oversized file");continue;}
   const rel="Collected/"+e.sha256+"."+ext,path=target.folder+"/"+rel;
   const prior=copyByHash.get(e.sha256);
   if(prior&&prior.path!==path){issue(row,"CANONICAL_ROOT","Identical bytes proposed for different roots or formats; choose one canonical reference");continue;}
   if(!prior){const copy={path,sha256:e.sha256,size:f.size,fileIndex:j};copyByHash.set(e.sha256,copy);p.copies.push(copy);}
   used.add(j);
   p.references.push({...common,size:f.size,sourceUrl:String(e.sourceUrl),root:target.root,file:rel,kind:target.kind,disposition:"stage-copy"});
  }else {issue(row,"COPY_POLICY","Unknown or unavailable policy; keep for review");continue;}
  links.add(linkKey);docKeys.set(versionKey,e.sha256);
 }
 for(const [j,f] of files.entries())if(!used.has(j))issue(0,"UNASSIGNED_FILE","Selected file not attached to an approved document: "+f.name);
 // All or nothing package; no cherry-picking a conflicted batch silently.
 return p;
}
