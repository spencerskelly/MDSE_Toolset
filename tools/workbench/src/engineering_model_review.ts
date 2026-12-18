/* Advisory SysML projection, not a parser or a merge engine. */
import {scanSysml} from "./sysml_scan.ts";
import {engineeringDelta} from "../../core/src/engineering_conflict.ts";
import type {EngineeringDelta} from "../../core/src/engineering_conflict.ts";
interface EngineeringProjection {values:Map<string,string>;issues:string[]}
function engineeringProjection(text:string):EngineeringProjection{
 const values=new Map<string,string>(),issues:string[]=[];
 // Require a single explicitly closed authoritative block. Do not infer a model from prose.
 const hits=[...text.replace(/\r\n/g,"\n").matchAll(/^## SysML v2[ \t]*\n([\s\S]*?)^\x60\x60\x60sysml[ \t]*\n([\s\S]*?)^\x60\x60\x60[ \t]*(?:\n|$)/gm)];
 if(!hits.length){if(/^## SysML v2\b/m.test(text)||/^\x60\x60\x60sysml\b/m.test(text))issues.push("Authoritative block unavailable or incomplete");return {values,issues};}
 if(hits.length!==1||(text.match(/^## SysML v2[ \t]*$/gm)??[]).length!==1){issues.push("Ambiguous authoritative block");return {values,issues};}
 const scan=scanSysml(hits[0]![2]!);
 issues.push(...scan.warnings);
 const add=(key:string,value:unknown)=>{if(values.has(key)){issues.push("Ambiguous projected member: "+key);return;}values.set(key,JSON.stringify(value));};
 for(const d of scan.defs){
  add(d.symbol+" / definition",{keyword:d.keyword,specializes:d.specializes});
  if(d.doc!==undefined)add(d.symbol+" / documentation",d.doc);
  for(const u of d.usages)add(d.symbol+" / usage "+u.kind+" "+u.name,u);
  for(const s of d.stmts){
   const identity=s.name?"name "+s.name:"endpoints "+JSON.stringify([s.a??null,s.b??null]);
   add(d.symbol+" / "+(s.context?s.context+" / ":"")+s.kind+" "+identity,s);
  }
  for(const [key,value] of Object.entries(d.notes))add(d.symbol+" / helper "+key,value);
 }
 if(!scan.defs.length)issues.push("No recognized definitions");
 return {values,issues};
}
export function engineeringModelReview(base:string,first:string,second:string):{rows:EngineeringDelta[];issues:string[]}{
 const parts=[base,first,second].map(engineeringProjection),issues=parts.flatMap((p,i)=>p.issues.map(m=>["Ancestor","First","Second"][i]+": "+m));
 const rows:EngineeringDelta[]=[];
 const keys=new Set(parts.flatMap(p=>[...p.values.keys()]));
 for(const key of keys){
  const vals=parts.map(p=>p.values.get(key)??null) as [string|null,string|null,string|null];
  const row=engineeringDelta("SysML projection",key,...vals,true,"Advisory projection only; use full source and parser validation");
  if(row)rows.push(row);
 }
 return {rows,issues};
}
