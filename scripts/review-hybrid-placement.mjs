#!/usr/bin/env node
// Advisory, local-only candidate routing. Never moves files, changes identities,
// marks source authoritative or authorizes import or migration.
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {inspectVault} from "./review-bom-classification.mjs";

const PROFILE = new URL("../governance/schemas/workspace-layout.0.2.candidate.json", import.meta.url);
const PROFILE_SCHEMA = "mdse-workspace-profile/0.2";
function profilePaths(profile) {
 if(profile?.schemaVersion!==PROFILE_SCHEMA || !profile.engineeringFolders?.["1_Structures"]) throw Error("Unsupported hybrid profile");
 const paths=new Set();
 for(const [parent,children] of Object.entries(profile.engineeringFolders["1_Structures"])){
  if(!Array.isArray(children))throw Error("Invalid structure folder list");
  paths.add("1_Structures/"+parent);
  for(const leaf of children)paths.add("1_Structures/"+parent+"/"+leaf);
 }
 return paths;
}
const product = new Map([["charger","11_Charger"],["bmid","12_Battery_Monitor"],["kit","14_Kit"]]);
// Only explicit pairs of source classifications. In particular, do not guess
// interface vs electrical vs HMI, logical vs physical, or assembly vs module.
const leafRules = [
 ["Electronic Component", ["Resistor","Capacitor","IC","Diode Rectifier","Transistor Power Semiconductor","Optocoupler","Crystal Oscillator","Surge Protection","LED","Jumper Test Point"], "171_Electronic_Part"],
 ["Electrical Component", ["Transformer","Fuse","Fuse Holder","Busbar","Contactor","Circuit Breaker RCD"], "172_Electrical_Part"],
 ["Mechanical", ["Bracket Mount","Panel Plate","Gasket Seal","Heatsink"], "173_Mechanical_Part"],
 ["Standard Hardware", ["Screw","Nut","Bolt","Washer","Rivet","Standoff Spacer"], "173_Mechanical_Part"],
 ["Wire & Cable", ["Wire","Cable"], "175_Wire&Cable_Part"],
 ["Label & Packaging", ["Box Carton","Packaging Insert Tray","Pallet Crate","Bag Envelope Wrap"], "178_Shipped_Part"],
 ["Material Consumable", ["Adhesive Sealant Potting","Solder Flux","Lubricant Thermal Compound","Raw Stock","Chemical Fluid"], "179_Material"]
];
function suggestion(f){
 const type=f.recordedBomType, category=f.recordedBomCategory;
 if(f.candidate==="Product"){
  const dest=product.get((f.recordedPartCategory||category||"").toLowerCase());
  if(dest)return ["1_Structures/"+dest,"recorded product sales role and recognized family; confirm applicability"];
 }
 if(f.candidate==="Part"){
  for(const [t,cats,dest] of leafRules)
   if(type===t&&cats.includes(category))return ["1_Structures/17_Components/"+dest,"explicit recorded BOM type/subtype pair; verify source"];
 }
 // A physical PCBA may be a module, but BOM classification alone does not
 // establish controlled module identity. Leaves, parent groups and ambiguous
 // packaging, firmware and documentation likewise require owner review.
 return [null,"classification does not establish a unique hybrid destination; retain current path"];
}
export function projectHybridPlacement(review,profile){
 if(review?.schema!=="mdse-bom-classification-review/1"||review.authorizesWrite!==false)throw Error("Unsupported classification review");
 const available=profilePaths(profile);
 const allUnresolved=review.summary.unresolvedNotes>0;
 const groups=review.findings.map(f=>{
  let target=null,reason;
  if(f.candidate==="Review"||f.masterCount!==1){reason="identity or structural classification held";}
  else if(allUnresolved){reason="unresolved notes in scan; resolve before planning placement";}
  else if(f.review){reason="existing classification or folder conflict; review before suggesting placement";}
  else {[target,reason]=suggestion(f);}
  if(target&&!available.has(target))throw Error("Destination missing from candidate profile");
  return {partNumber:f.partNumber,targetFolder:target,status:target?"candidate":"hold",reason,notes:f.notes};
 });
 return {schema:"mdse-hybrid-placement-review/1",profile:PROFILE_SCHEMA,readOnly:true,authorizesWrite:false,
  scope:"Existing BOM/Parts notes only; no scan of other roots, no semantic validation or migration plan. All suggestions require owner review.",
  summary:{groups:groups.length,candidateGroups:groups.filter(g=>g.targetFolder).length,heldGroups:groups.filter(g=>!g.targetFolder).length,unresolvedNotes:review.summary.unresolvedNotes},
  groups,unresolved:review.unresolved};
}
export function inspectHybridPlacement(root){return projectHybridPlacement(inspectVault(root),JSON.parse(fs.readFileSync(PROFILE,"utf8")));}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 if(process.argv.length!==3)throw Error("Usage: node scripts/review-hybrid-placement.mjs <vault-root> (private JSON to stdout)");
 console.log(JSON.stringify(inspectHybridPlacement(process.argv[2]),null,2));
}
