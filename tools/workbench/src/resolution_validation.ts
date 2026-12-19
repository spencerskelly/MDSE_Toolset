/* Fresh workspace snapshot validation for the narrow scalar resolution pilot.
 * Uses the existing index, not a second model or a SysML conformance parser. */
import {buildIndex} from "./index.ts";
import type {BuildOptions} from "./index.ts";
import {gitScopeFingerprint} from "../../core/src/git_operation_journal.ts";
import type {ResolutionValidation} from "../../core/src/engineering_resolution.ts";
export async function validateResolutionWorkspace(files:Map<string,string>,path:string,candidate:string,options:BuildOptions={}):Promise<ResolutionValidation>{
 const issues:string[]=[];
 if(!files.has(path))return {issues:["Conflict path missing from workspace snapshot"],fingerprint:""};
 const next=new Map(files);next.set(path,candidate);
 const ix=buildIndex(next,options), note=ix.notes.get(path);
 if(!note)return {issues:["Resolved note is not a governed indexed record"],fingerprint:""};
 if(note.issues.length)issues.push(...note.issues.map(x=>"Note validation: "+x));
 if(note.warnings.length)issues.push(...note.warnings.map(x=>"Model review: "+x));
 for(const [p,n] of ix.notes){
  if(p===path)continue;
  if(n.uid===note.uid)issues.push("Duplicate UID: "+p);
  if(note.id&&n.id===note.id)issues.push("Duplicate ID: "+p);
  if(note.guid&&n.guid===note.guid)issues.push("Duplicate source GUID: "+p);
  const symbols=[note.def?.symbol,note.meta.primarySymbol].filter(Boolean);
  if(symbols.some(s=>s===n.def?.symbol||s===n.meta.primarySymbol))issues.push("Duplicate model symbol: "+p);
  if(n.name.toLowerCase()===note.name.toLowerCase())issues.push("Ambiguous note name: "+p);
 }
 for(const e of ix.edges)if((e.from===path||e.ref?.owner===path)&&!e.to)issues.push("Unresolved relationship: "+e.kind+" → "+e.toSymbol);
 // Bind every supplied file including the conflicted working copy, not only the candidate.
 const hashes:string[][]=[];
 for(const [p,t] of [...files].sort(([a],[b])=>a.localeCompare(b)))hashes.push([p,await gitScopeFingerprint(t)]);
 return {issues:[...new Set(issues)].sort(),fingerprint:await gitScopeFingerprint({hashes,path,candidate})};
}
