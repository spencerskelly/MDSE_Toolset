/* Source-row witness and reconciliation shared by Importer and Workbench.
 * Coverage is limited to generated relationship and required note identities;
 * it is not a certification of every source cell or engineering approval. */
import MDSE from "./mdse_core.js";
import {bomSplitSysml} from "./bom_own.ts";
export type ImportRowStatus="present"|"missing"|"differs"|"held"|"by-rule";
export interface ImportRowIdentity {path:string;id:string;uid:string}
export interface ImportRowWitness {row:number;disposition:string;reason:string;target:string;proposals:string[];evidence:string;required:ImportRowIdentity[];member:{key:string;body:string}|null;held:boolean}
export interface ImportProposalDecision {id:string;path:string;category:string;decision:"approved"|"dependency"|"denied"|"pending"}
export interface ImportFactWitness {path:string;key:string;expected:string}
export interface ImportFactResult extends ImportFactWitness {actual:string|null;status:"present"|"missing"|"differs"}
export interface ImportRowEvidence {rows:ImportRowWitness[];decisions:ImportProposalDecision[];facts?:ImportFactWitness[]}
export interface ImportRowResult {row:number;status:ImportRowStatus;reason:string;target:string;relatedDecisions:string[];changedTargets:string[]}
const rowByRule=new Set(["blank","header","preamble","marker","duplicate","removed"]);
const rowRetained=new Set(["revision-history","historical-structure","alternate","root"]);
const rowDispositions=new Set([...rowByRule,"alternate","root","rejected","revision-history","historical-structure","held","existing-review","generated-part","generated-document","review"]);
export const importMemberBody=(lines:string[])=>lines.map((l,i)=>i===0?l.replace(/^( {8}(?:part|ref item) )\w+/,"$1_"):l).join("\n");
function evidencePath(p:unknown):p is string{return typeof p==="string"&&p.length>0&&!p.startsWith("/")&&!p.includes("\\")&&!/[\x00-\x1f\x7f<>:"|?*]/.test(p)&&p.split("/").every(x=>!!x&&!x.startsWith(".")&&!x.endsWith(" ")&&!x.endsWith("."));}
export function validateImportRowEvidence(e:ImportRowEvidence){
 if(!e||!Array.isArray(e.rows)||!e.rows.length||e.rows.length>500000||!Array.isArray(e.decisions)||e.decisions.length>500000)throw Error("Invalid source row evidence");
 if(e.facts!==undefined){if(!Array.isArray(e.facts)||e.facts.length>500000)throw Error("Invalid BOM fact witnesses");const seen=new Set<string>();for(const f of e.facts){if(!f||!evidencePath(f.path)||typeof f.key!=="string"||!/^(description|partNumber|revision)$/.test(f.key)||typeof f.expected!=="string"||seen.has(f.path+"\0"+f.key))throw Error("Invalid BOM fact witness");seen.add(f.path+"\0"+f.key);}}
 const ids=new Set<string>();
 for(const d of e.decisions){if(!d||typeof d.id!=="string"||!d.id||ids.has(d.id)||!evidencePath(d.path)||typeof d.category!=="string"||!["approved","dependency","denied","pending"].includes(d.decision))throw Error("Invalid BOM proposal decision");ids.add(d.id);}
 for(const [i,r] of e.rows.entries()){
  if(!r||r.row!==i+1||!rowDispositions.has(r.disposition)||typeof r.reason!=="string"||typeof r.evidence!=="string"||typeof r.held!=="boolean"||(r.target!==""&&!evidencePath(r.target))||!Array.isArray(r.proposals)||new Set(r.proposals).size!==r.proposals.length||r.proposals.some(p=>!ids.has(p))||!Array.isArray(r.required)||r.required.length>4)throw Error("Invalid or incomplete source row "+(i+1));
  const paths=new Set<string>();
  for(const n of r.required){if(!n||!evidencePath(n.path)||paths.has(n.path)||typeof n.id!=="string"||!n.id||typeof n.uid!=="string"||!/^\d{17}[a-z-]{13}$/.test(n.uid))throw Error("Invalid row identity witness");paths.add(n.path);}
  if(r.member!==null&&(!r.member||typeof r.member.key!=="string"||!r.member.key||typeof r.member.body!=="string"||!r.member.body||!paths.has(r.target)))throw Error("Invalid relationship witness");
 }
}
export function reconcileImportEvidence(e:ImportRowEvidence,files:ReadonlyMap<string,string>,written:ReadonlySet<string>=new Set()):ImportRowResult[]{
 validateImportRowEvidence(e);
 const decisions=new Map(e.decisions.map(d=>[d.id,d.decision])),meta=new Map<string,{id?:string;uid?:string}|null>(),members=new Map<string,ReturnType<typeof bomSplitSysml>>();
 const identity=(path:string)=>{if(!meta.has(path)){try{const t=files.get(path);meta.set(path,t===undefined?null:MDSE.parse(t).meta);}catch{meta.set(path,null);}}return meta.get(path);};
 const parts=(path:string)=>{if(!members.has(path)){try{members.set(path,bomSplitSysml(MDSE.extractSysml(files.get(path)??"")??""));}catch{members.set(path,null);}}return members.get(path);};
 return e.rows.map(r=>{
  const relatedDecisions=r.proposals.map(p=>decisions.get(p)!),changedTargets=r.required.map(n=>n.path).filter(p=>written.has(p));
  const row=(status:ImportRowStatus,reason:string):ImportRowResult=>({row:r.row,status,reason,target:r.target,relatedDecisions,changedTargets});
  if(rowByRule.has(r.disposition))return row("by-rule",r.reason);
  // D-0205: rows the import keeps on purpose as source history in the note (earlier revisions, alternate pins,
  // manufacturer alternates, a redline root) are accounted for; a missing target note still counts as missing
  if(rowRetained.has(r.disposition))return r.target&&!files.has(r.target)?row("missing","Missing note holding the retained source row: "+r.target):row("by-rule",r.reason);
  if(!["generated-part","generated-document"].includes(r.disposition))return row("held",r.reason);
  if(!r.member||!r.required.length)return row("held","Missing generated identity or relationship witness");
  const absent=r.required.filter(n=>!files.has(n.path));if(absent.length)return row("missing","Missing required note(s): "+absent.map(n=>n.path).join("; "));
  if(r.required.some(n=>{const m=identity(n.path);return !m||m.id!==n.id||m.uid!==n.uid;}))return row("differs","Required note identity differs");
  const matches=parts(r.target)?.members.filter(m=>m.key===r.member!.key)??[];
  if(!matches.length)return row("missing","Source relationship absent: "+r.member.key);
  if(matches.length!==1||importMemberBody(matches[0]!.lines)!==r.member.body)return row("differs","Source relationship differs: "+r.member.key);
  if(r.held)return row("held","Relationship matches; related scan hold remains for review");
  return row("present","Required identities and generated relationship match; other source fields not certified");
 });
}
export function importRowCounts(rows:readonly ImportRowResult[]):Record<ImportRowStatus,number>{
 const counts:Record<ImportRowStatus,number>={present:0,missing:0,differs:0,held:0,"by-rule":0};for(const row of rows)counts[row.status]++;return counts;
}

/** Compare only explicitly witnessed scalar facts. Indexed manufacturer pairs,
 * dates, CL2, alternate groups and historical fields are not certified here. */
export function reconcileImportFacts(e:ImportRowEvidence,files:ReadonlyMap<string,string>):ImportFactResult[]{
 validateImportRowEvidence(e);
 const cache=new Map<string,Record<string,string>|null>();
 return (e.facts??[]).map(f=>{
  if(!cache.has(f.path)){try{const text=files.get(f.path);cache.set(f.path,text===undefined?null:MDSE.parse(text).meta);}catch{cache.set(f.path,null);}}
  const actual=cache.get(f.path)?.[f.key]??null;
  return {...f,actual,status:actual===null?"missing":actual===f.expected?"present":"differs"};
 });
}
