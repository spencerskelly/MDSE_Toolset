#!/usr/bin/env node
// Read-only local review of BOM placement. Output contains private engineering metadata.
// No note writes, folder moves, source authority or acceptance decisions.
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";

const levelNames=new Set(["Product","Assembly","Part"]);
const readFields=["type","uid","partNumber","revision","objectType","level","bomRole","bomCategory","bomType","partCategory","salesRole","controlMethod"];
const categories=new Set(["charger","bmid","kit"]);
function scalar(raw){
 const s=raw.trim();
 if(!s||s==="null"||s==="~")return "";
 if(s.startsWith('"')){try{const v=JSON.parse(s);return typeof v==="string"?v:null;}catch{return null;}}
 if(s.startsWith("'"))return s.endsWith("'")?s.slice(1,-1).replace(/''/g,"'"):null;
 if(/^[\[\]{|>!&*]/.test(s)||/\s#/.test(s))return null;
 return s;
}
export function parseReviewNote(rel,text){
 const normalized=text.replace(/^\uFEFF/,"").replace(/\r\n/g,"\n");
 const match=/^---\n([\s\S]*?)\n---(?:\n|$)/.exec(normalized);
 if(!match)return {path:rel,problem:"missing frontmatter"};
 const fields={},issues=[];
 for(const line of match[1].split("\n")){
  const p=/^([A-Za-z][A-Za-z0-9]*):\s*(.*)$/.exec(line);
  if(!p||!readFields.includes(p[1]))continue;
  const key=p[1],value=scalar(p[2]);
  if(Object.hasOwn(fields,key)||value===null){issues.push("ambiguous "+key);continue;}
  fields[key]=value;
 }
 if(fields.type!=="Object"||!fields.partNumber||!fields.uid)issues.push("missing or unsupported object identity");
 const level=rel.split("/")[2];
 if(!levelNames.has(level))issues.push("unexpected level folder");
 // Narrow recognition of generated BOM usage syntax only; not a SysML parser.
 const blocks=[...normalized.slice(match[0].length).matchAll(/^ *\x60\x60\x60sysml(?:v2)?[ \t]*\n([\s\S]*?)^ *\x60\x60\x60[ \t]*$/gm)];
 if(blocks.length!==1)issues.push("missing or multiple SysML blocks");
 const ownedUsageLines=blocks.length===1?(blocks[0][1].match(/^\s+part\s+[A-Za-z_]\w*\s*:\s*[A-Za-z_]\w*(?:::[A-Za-z_]\w*)+(?:\s*\[[^\]\n]+\])?\s*(?:\{|;)/gm)??[]).length:0;
 return {path:rel,level,fields,ownedUsageLines,problem:issues.length?issues.join("; "):null};
}
export function classifyReview(notes){
 const groups=new Map(),uids=new Map(),unresolved=[],findings=[],heldPns=new Set();
 for(const n of notes){
  // Even a malformed note can identify an existing PN or UID. Do not let
  // its omission make the remaining group appear unique or safe.
  const key=n.fields?.partNumber,uid=n.fields?.uid;
  if(uid){if(!uids.has(uid))uids.set(uid,[]);uids.get(uid).push(n);}
  if(n.problem||!key||!uid){unresolved.push({path:n.path,reason:n.problem||"identity missing"});if(key)heldPns.add(key);continue;}
  if(!groups.has(key))groups.set(key,[]);groups.get(key).push(n);
 }
 const duplicateUids=new Set([...uids].filter(([,v])=>v.length>1).map(([k])=>k));
 for(const [pn,members] of groups){
  const masters=members.filter(n=>!n.fields.revision),revs=members.filter(n=>n.fields.revision);
  const why=[],levels=[...new Set(members.map(n=>n.level))].sort();
  const revisionKeys=revs.map(n=>n.fields.revision);
  if(heldPns.has(pn))why.push("unresolved note with same part number");
  if(masters.length!==1)why.push("expected exactly one master");
  if(new Set(revisionKeys).size!==revisionKeys.length)why.push("duplicate CL1 identity");
  if(members.some(n=>duplicateUids.has(n.fields.uid)))why.push("duplicate UID");
  const blocked=why.length>0,m=masters[0],f=m?.fields??{};
  const structure=members.filter(n=>n.ownedUsageLines>0);
  const family=(f.partCategory||f.bomCategory||"").toLowerCase();
  const saleEvidence=f.salesRole==="product"&&categories.has(family);
  let candidate="Review";
  if(!blocked){
   if(saleEvidence){candidate="Product";why.push("recorded product sales role and recognized family; confirm source");}
   else if(structure.length){candidate="Assembly";why.push("recognized owned BOM usage on master or revision; no qualifying product sales role");}
   else if(["part","unused"].includes(f.bomRole)&&!["Product","Assembly"].includes(f.objectType)){candidate="Part";why.push("recorded leaf role; no recognized owned usages; incomplete source may change result");}
   else why.push("insufficient structural or sales evidence; do not infer leaf or product");
  }
  if(levels.length>1)why.push("master/revision folders differ");
  if(f.objectType&&candidate!=="Review"&&f.objectType!==candidate)why.push("objectType differs from candidate");
  if(candidate!=="Review"&&levels.some(l=>l!==candidate))why.push("folder differs from candidate");
  if(levels.includes("Product")&&!saleEvidence)why.push("Product folder lacks qualifying sales evidence");
  const review=blocked||candidate==="Review"||levels.length>1||levels.some(l=>l!==candidate)||!!(f.objectType&&f.objectType!==candidate);
  findings.push({partNumber:pn,candidate,review,reason:why,recordedType:f.objectType??"",recordedSalesRole:f.salesRole??"",recordedBomType:f.bomType??"",recordedBomCategory:f.bomCategory??"",recordedPartCategory:f.partCategory??"",folderLevels:levels,masterCount:masters.length,revisionCount:revs.length,usageBearingNotes:structure.length,notes:members.map(n=>({path:n.path,uid:n.fields.uid,revision:n.fields.revision??"",ownedUsageLines:n.ownedUsageLines})).sort((a,b)=>a.path.localeCompare(b.path))});
 }
 const counts={Product:0,Assembly:0,Part:0,Review:0};
 for(const f of findings)counts[f.candidate]++;
 return {schema:"mdse-bom-classification-review/1",readOnly:true,authorizesWrite:false,scope:"BOM/Parts only; generated usage recognition and recorded metadata, not complete source or semantic validation",summary:{notes:notes.length,groupedNotes:[...groups.values()].reduce((s,v)=>s+v.length,0),partNumbers:groups.size,unresolvedNotes:unresolved.length,candidates:counts,groupsForReview:findings.filter(f=>f.review).length},unresolved,findings:findings.sort((a,b)=>a.partNumber.localeCompare(b.partNumber))};
}
export function inspectVault(root){
 const canonical=fs.realpathSync(root),parts=path.join(canonical,"BOM","Parts");
 for(const p of [path.join(canonical,"BOM"),parts]){
  const st=fs.lstatSync(p);if(!st.isDirectory()||st.isSymbolicLink())throw Error("Unsafe BOM folder: "+p);
 }
 const rows=[];
 function walk(folder){
  for(const ent of fs.readdirSync(folder,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))){
   const p=path.join(folder,ent.name),rel=path.relative(canonical,p).split(path.sep).join("/");
   if(ent.isSymbolicLink()){rows.push({path:rel,problem:"symbolic link skipped"});continue;}
   if(ent.isDirectory()){walk(p);continue;}
   if(!ent.isFile()||!ent.name.toLowerCase().endsWith(".md"))continue;
   const st=fs.lstatSync(p);
   if(!st.isFile()||st.isSymbolicLink()||st.size>16*1024*1024){rows.push({path:rel,problem:"unsafe or oversized note"});continue;}
   rows.push(parseReviewNote(rel,fs.readFileSync(p,"utf8")));
  }
 }
 walk(parts);return classifyReview(rows);
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 if(process.argv.length!==3)throw Error("Usage: node scripts/review-bom-classification.mjs <vault-root> (private JSON to stdout)");
 console.log(JSON.stringify(inspectVault(process.argv[2]),null,2));
}
