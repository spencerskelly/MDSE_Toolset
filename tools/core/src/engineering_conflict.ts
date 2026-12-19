/* Three-way engineering review, never a source write. Preserve raw property
 * chunks; do not claim YAML or SysML parser conformance. */
import {propertyValidate,PROPERTY_RULES} from "./property_fields.ts";
export type EngineeringDeltaState="first-only"|"second-only"|"same-change"|"competing";
export interface EngineeringDelta {category:string;key:string;base:string|null;first:string|null;second:string|null;state:EngineeringDeltaState;protected:boolean;reason:string}
export interface EngineeringNoteReview {rows:EngineeringDelta[];issues:string[];candidate:string|null}
interface EngineeringNoteParts {fields:Map<string,string>;order:string[];body:string;eol:string}
const engProtected=(k:string)=>/^(uid|id|guid|eaGuid|sourceUid|type|subtype|name|primarySymbol|sourceRole|partNumber|revision|cl1|cl2|ecoNumber|numberingStatus|partLifecycle|controlMethod|status|branch|jiraKey|jiraUrl|manufacturer\d*|mfgPn\d*|manufacturerPartNumber|bomOwns|importHash|importSource|importedOn|.*approver|.*approvedOn|issuedDate|openedOn)$/i.test(k);
const engSafeFields=new Set(["description","businessLine"]);
function engNoteParts(text:string):EngineeringNoteParts{
 const eol=text.includes("\r\n")?"\r\n":"\n";
 if(text.includes("\r")&&text.replace(/\r\n/g,"").includes("\r"))throw Error("Unsupported line endings");
 if(eol==="\r\n"&&text.replace(/\r\n/g,"").includes("\n"))throw Error("Mixed line endings");
 const m=/^---\n([\s\S]*?)\n---(?:\n|$)/.exec(text.replace(/\r\n/g,"\n"));
 if(!m||!m[0].endsWith("\n"))throw Error("Missing conventional YAML frontmatter with closed delimiter line");
 const fields=new Map<string,string>(),order:string[]=[];
 let key:string|null=null;
 for(const line of m[1]!.split("\n")){
  const p=/^([A-Za-z][\w-]*):(?:.*)$/.exec(line);
  if(p){key=p[1]!;if(fields.has(key))throw Error("Duplicate YAML property: "+key);fields.set(key,line);order.push(key);}
  else if(key!==null&&/^\s/.test(line)){fields.set(key,fields.get(key)+"\n"+line);}
  else throw Error("Unsupported YAML layout (comments, blank lines or nonstandard keys)");
 }
 return {fields,order,body:text.replace(/\r\n/g,"\n").slice(m[0].length),eol};
}
function engScalar(chunk:string|null):string|null{
 if(chunk===null||chunk.includes("\n"))return null;
 const v=chunk.slice(chunk.indexOf(":")+1).trim();
 if(!v||/[\x00-\x1f]/.test(v)||/^[>|\[\]{&*!'"]/.test(v)||/\s#|:\s/.test(v)||/^(?:true|false|null|~|yes|no|on|off|[-+]?\d+(?:\.\d+)?)$/i.test(v))return null;
 return v;
}
export function engineeringDelta(category:string,key:string,base:string|null,first:string|null,second:string|null,protectedField=false,reason=""):EngineeringDelta|null{
 if(base===first&&base===second)return null;
 const state=first===second?"same-change":first===base?"second-only":second===base?"first-only":"competing";
 return {category,key,base,first,second,state,protected:protectedField,reason};
}
export function engineeringNoteReview(base:string,first:string,second:string,choices:Readonly<Record<string,"first"|"second"|"ancestor">>={}):EngineeringNoteReview{
 const rows:EngineeringDelta[]=[],issues:string[]=[];
 let b:EngineeringNoteParts,l:EngineeringNoteParts,r:EngineeringNoteParts;
 try{b=engNoteParts(base);l=engNoteParts(first);r=engNoteParts(second);}catch(e){return {rows,issues:[e instanceof Error?e.message:"Unsupported note"],candidate:null};}
 const all=new Set([...b.order,...l.order,...r.order]), selected=new Map(b.fields);
 let can=true;
 for(const key of all){
  const values=[b,l,r].map(n=>n.fields.get(key)??null) as [string|null,string|null,string|null];
  const protectedField=engProtected(key), scalar=values.every(v=>engScalar(v)!==null);
  const candidateAllowed=engSafeFields.has(key)&&scalar&&!protectedField;
  const row=engineeringDelta("Property",key,...values,protectedField,protectedField?"Identity, revision, lifecycle or approval workflow required":candidateAllowed?"Explicitly supported scalar; eligible for draft proposal only":"Complex or governed property; review source");
  if(!row)continue;
  rows.push(row);
  const choice=Object.hasOwn(choices,key)?choices[key]:undefined;
  if(!candidateAllowed||(row.state==="competing"&&!choice)){can=false;continue;}
  const chosen=choice==="ancestor"?values[0]:choice==="first"?values[1]:choice==="second"?values[2]:row.state==="second-only"?values[2]:values[1];
  const val=engScalar(chosen);
  if(val===null||(Object.hasOwn(PROPERTY_RULES,key)&&values.some(v=>propertyValidate(key,engScalar(v))))){can=false;issues.push("Property validation failed: "+key);continue;}
  selected.set(key,chosen!);
 }
 for(const key of Object.keys(choices))if(!rows.some(r=>r.category==="Property"&&r.key===key&&engSafeFields.has(key))||!["first","second","ancestor"].includes(choices[key]!)){can=false;issues.push("Unsupported resolution choice: "+key);}
 const identity=b.fields.get("uid");
 if(!identity||!/^\d{17}[a-z-]{13}$/.test(engScalar(identity)??"")||l.fields.get("uid")!==identity||r.fields.get("uid")!==identity){can=false;issues.push("Stable MDSE UID not established across all versions");}
 if([l,r].some(n=>n.eol!==b.eol||JSON.stringify(n.order)!==JSON.stringify(b.order))){can=false;issues.push("Property order, structure or line endings changed");}
 const body=engineeringDelta("Body","Markdown / SysML source",b.body,l.body,r.body,true,"Preserve authoritative source; compare separately");
 if(body){rows.push(body);can=false;}
 if(!rows.length)can=false;
 // Only same-order, existing descriptive scalar changes; preserve all other bytes.
 const candidate=can?["---",...b.order.map(k=>selected.get(k)!),"---",b.body].join("\n").replace(/\n/g,b.eol):null;
 return {rows,issues,candidate};
}
