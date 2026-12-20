/* Acceptance register validation, not a substitute for performing acceptance.
 * No private vault evidence is read or persisted here. */
import {readFileSync,existsSync} from "node:fs";
import {fileURLToPath} from "node:url";
const root=new URL("../",import.meta.url);
export function validateAcceptanceRegister(reg,requirementText,exists=()=>true){
 const issues=[];
 if(reg?.schema!==1||!Array.isArray(reg.rows)||!reg.rows.length||!/^[a-f0-9]{40}$/.test(reg.reviewedSource??"")||!/^\d+\.\d+\.\d+$/.test(reg.candidate??""))return ["Invalid register metadata"];
 const ids=new Set(),requirements=new Set([...requirementText.matchAll(/^\| (MDSE-[A-Z]+-\d{3}) \|/gm)].map(m=>m[1]));
 for(const r of reg.rows){
  if(!r||!/^AC-\d{3}$/.test(r.id??"")||ids.has(r.id)){issues.push("Invalid or duplicate gate ID");continue;}
  ids.add(r.id);
  if(!["pilot","production"].includes(r.level)||!["partial","gap","pending"].includes(r.implementation)||!["pending","blocked","passed","failed"].includes(r.acceptance))issues.push(r.id+": invalid classification");
  if(!Array.isArray(r.requirements)||!r.requirements.length||new Set(r.requirements).size!==r.requirements.length||r.requirements.some(d=>!requirements.has(d)))issues.push(r.id+": invalid requirement trace");
  if(["area","procedure","expected"].some(k=>typeof r[k]!=="string"||!r[k].trim()))issues.push(r.id+": missing procedure or expected result");
  if(!Array.isArray(r.evidence)||r.evidence.some(p=>typeof p!=="string"||p.startsWith("/")||p.includes("\\")||p.split("/").some(s=>!s||s===".."||s===".")||!exists(p)))issues.push(r.id+": missing or unsafe source reference");
  if(r.acceptance==="passed"){
   const e=r.acceptanceEvidence;
   if(r.implementation==="gap"||!e||!/^[a-f0-9]{40}$/.test(e.source??"")||e.source!==reg.reviewedSource||typeof e.reviewer!=="string"||!e.reviewer.trim()||typeof e.record!=="string"||!e.record.trim()||!Number.isFinite(Date.parse(e.at)))issues.push(r.id+": pass has no matching reviewed-source evidence or implementation remains a gap");
  }
 }
 for(let i=1;i<=26;i++){const id="AC-"+String(i).padStart(3,"0");if(!ids.has(id))issues.push("Missing baseline acceptance gate "+id);}
 for(const id of requirements)if(!reg.rows.some(r=>r?.requirements?.includes(id)))issues.push("Unmapped requirement "+id);
 return issues;
}
export function acceptanceSummary(reg){
 const pilot=reg.rows.filter(r=>r.level==="pilot"),production=reg.rows.filter(r=>r.level==="production");
 const count=(rows)=>({total:rows.length,passed:rows.filter(r=>r.acceptance==="passed").length,open:rows.filter(r=>r.acceptance!=="passed").length,gaps:rows.filter(r=>r.implementation==="gap").length});
 return {pilot:count(pilot),production:count(production),readyForPilot:pilot.length>0&&pilot.every(r=>r.acceptance==="passed"),readyForProduction:pilot.length>0&&production.length>0&&reg.rows.every(r=>r.acceptance==="passed")};
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
 const reg=JSON.parse(readFileSync(new URL("testing/acceptance/register.json",root),"utf8"));
 const issues=validateAcceptanceRegister(reg,readFileSync(new URL("docs/product-definition/03_Requirements.md",root),"utf8"),p=>existsSync(new URL(p,root)));
 if(issues.length){console.error(issues.join("\n"));process.exit(1);}
 const summary=acceptanceSummary(reg);console.log(JSON.stringify(summary,null,2));
 if(process.argv.includes("--require-pilot")&&!summary.readyForPilot||process.argv.includes("--require-production")&&!summary.readyForProduction)process.exitCode=1;
}
