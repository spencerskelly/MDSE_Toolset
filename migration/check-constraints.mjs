#!/usr/bin/env node
/** Temporary rebaseline coverage gate. Not a test of semantic equivalence or release acceptance. */
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {pathToFileURL} from "node:url";

const root=new URL("../",import.meta.url);
const sha=s=>createHash("sha256").update(s,"utf8").digest("hex");
const sourcePin="7428563311d4078d33fb79f0e8aabe0e2faac7da";
const inventoryPath="governance/RULESET.md";
const documentPattern=/^docs\/product-definition\/0[1-8]_[A-Za-z_]+\.md$/;
const allowed=new Set(["mapped","superseded","review"]);

export function validateDispositions(inventoryText,sourceInventory,register,readDocument){
 const issues=[],counts={total:0,mapped:0,superseded:0,review:0,unreviewed:0};
 const idList=[...inventoryText.matchAll(/^- \*\*([A-Z]{3}-\d{3})\*\* · /gm)].map(m=>m[1]);
 const ids=new Set(idList);
 counts.total=ids.size;
 if(ids.size!==idList.length||!ids.size)issues.push("Duplicate or empty source constraint inventory");
 if(!Number.isSafeInteger(sourceInventory?.legacyActiveCheckCount)||ids.size!==sourceInventory.legacyActiveCheckCount)issues.push("Source constraint count differs from imported inventory");
 const pinned=sourceInventory?.derived?.find(r=>r.path===inventoryPath)?.sha256;
 if(!/^[a-f0-9]{64}$/.test(pinned??"")||sha(inventoryText)!==pinned||register?.inventorySha256!==pinned)issues.push("Original compatibility inventory changed");
 if(register?.schema!==1||register?.sourceSnapshot!==sourcePin||!Array.isArray(register?.rows)){
   issues.push("Malformed disposition register or wrong source pin");
   return {counts,issues,complete:false};
 }
 const seen=new Set(),docs=new Map();
 for(const row of register.rows){
   const id=row?.id;
   if(!ids.has(id)){issues.push("Disposition has unknown constraint ID");continue;}
   if(seen.has(id)){issues.push("Duplicate disposition: "+id);continue;}
   seen.add(id);
   if(!allowed.has(row.status)){issues.push("Invalid disposition: "+id);continue;}
   counts[row.status]++;
   if(!documentPattern.test(row.document??"")||typeof row.heading!=="string"||!row.heading.trim()||/[\r\n]/.test(row.heading)){
     issues.push("Invalid target document or heading: "+id);continue;
   }
   if(row.status!=="mapped"&&(typeof row.note!=="string"||!row.note.trim()))issues.push("Review or supersession needs rationale: "+id);
   try{
     if(!docs.has(row.document))docs.set(row.document,readDocument(row.document));
     if(!docs.get(row.document).split(/\r?\n/).includes("## "+row.heading))issues.push("Target heading not found: "+id);
   }catch{issues.push("Target document unreadable: "+id);}
 }
 counts.unreviewed=ids.size-seen.size;
 return {counts,issues,complete:issues.length===0&&counts.review===0&&counts.unreviewed===0&&counts.mapped+counts.superseded===counts.total};
}

function main(){
 const args=process.argv.slice(2);
 if(args.some(x=>x!=="--require-complete")){console.error("Usage: node migration/check-constraints.mjs [--require-complete]");return 2;}
 const read=p=>readFileSync(new URL(p,root),"utf8");
 const result=validateDispositions(read(inventoryPath),JSON.parse(read("migration/source-inventory.json")),JSON.parse(read("migration/constraint-disposition.json")),read);
 console.log(JSON.stringify({...result,qualification:"Mapping coverage only; not semantic equivalence or implementation acceptance"}));
 return result.issues.length||args.includes("--require-complete")&&!result.complete?1:0;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 try{process.exitCode=main();}catch{console.error("Constraint reconciliation check failed to read or parse required evidence.");process.exitCode=1;}
}
