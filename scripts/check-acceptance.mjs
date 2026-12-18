/* Acceptance register validation, not a substitute for performing acceptance.
 * No private vault evidence is read or persisted here. */
import {readFileSync,existsSync} from "node:fs";
import {fileURLToPath} from "node:url";
const root=new URL("../",import.meta.url);
export function validateAcceptanceRegister(reg,decisionText,exists=()=>true){
 const issues=[];
 if(reg?.schema!==1||!Array.isArray(reg.rows)||!reg.rows.length||!/^[a-f0-9]{40}$/.test(reg.reviewedSource??"")||!/^\d+\.\d+\.\d+$/.test(reg.candidate??""))return ["Invalid register metadata"];
 const ids=new Set(),decisions=new Set([...decisionText.matchAll(/^## (D-\d+)\b/gm)].map(m=>m[1]));
 for(const r of reg.rows){
  if(!r||!/^AC-\d{3}$/.test(r.id??"")||ids.has(r.id)){issues.push("Invalid or duplicate gate ID");continue;}
  ids.add(r.id);
  if(!["pilot","production"].includes(r.level)||!["partial","gap","pending"].includes(r.implementation)||!["pending","blocked","passed","failed"].includes(r.acceptance))issues.push(r.id+": invalid classification");
  if(!Array.isArray(r.decisions)||!r.decisions.length||r.decisions.some(d=>!decisions.has(d)))issues.push(r.id+": invalid decision trace");
  if(["area","procedure","expected"].some(k=>typeof r[k]!=="string"||!r[k].trim()))issues.push(r.id+": missing procedure or expected result");
  if(!Array.isArray(r.evidence)||r.evidence.some(p=>typeof p!=="string"||p.startsWith("/")||p.includes("\\")||p.split("/").some(s=>!s||s===".."||s===".")||!exists(p)))issues.push(r.id+": missing or unsafe source reference");
  if(r.acceptance==="passed"){
   const e=r.acceptanceEvidence;
   if(r.implementation==="gap"||!e||!/^[a-f0-9]{40}$/.test(e.source??"")||e.source!==reg.reviewedSource||typeof e.reviewer!=="string"||!e.reviewer.trim()||typeof e.record!=="string"||!e.record.trim()||!Number.isFinite(Date.parse(e.at)))issues.push(r.id+": pass has no matching reviewed-source evidence or implementation remains a gap");
  }
 }
 for(const d of ["D-0174","D-0175","D-0176","D-0177","D-0178","D-0179","D-0180","D-0181","D-0182","D-0183","D-0184","D-0185","D-0186","D-0187","D-0188","D-0189","D-0190"])if(!reg.rows.some(r=>r?.decisions?.includes(d)))issues.push("Unmapped decision "+d);
 return issues;
}
export function acceptanceSummary(reg){
 const pilot=reg.rows.filter(r=>r.level==="pilot"),production=reg.rows.filter(r=>r.level==="production");
 const count=(rows)=>({total:rows.length,passed:rows.filter(r=>r.acceptance==="passed").length,open:rows.filter(r=>r.acceptance!=="passed").length,gaps:rows.filter(r=>r.implementation==="gap").length});
 return {pilot:count(pilot),production:count(production),readyForPilot:pilot.length>0&&pilot.every(r=>r.acceptance==="passed"),readyForProduction:pilot.length>0&&production.length>0&&reg.rows.every(r=>r.acceptance==="passed")};
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
 const reg=JSON.parse(readFileSync(new URL("testing/acceptance/register.json",root),"utf8"));
 const issues=validateAcceptanceRegister(reg,readFileSync(new URL("governance/DECISIONS.md",root),"utf8"),p=>existsSync(new URL(p,root)));
 if(issues.length){console.error(issues.join("\n"));process.exit(1);}
 const summary=acceptanceSummary(reg);console.log(JSON.stringify(summary,null,2));
 if(process.argv.includes("--require-pilot")&&!summary.readyForPilot||process.argv.includes("--require-production")&&!summary.readyForProduction)process.exitCode=1;
}
