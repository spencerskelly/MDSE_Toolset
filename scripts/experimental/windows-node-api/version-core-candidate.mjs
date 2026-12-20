// Only the clean detached candidate produced by prepare-core-candidate.mjs.
import fs from "node:fs";
import path from "node:path";
import {execFileSync} from "node:child_process";
const root=process.cwd();
if(!path.basename(root).startsWith("mdse-provider-core-candidate-")||
 !fs.statSync(path.join(root,".git")).isFile()||
 execFileSync("git",["branch","--show-current"],{encoding:"utf8"}).trim())
 throw Error("Detached candidate required");
const read=p=>fs.readFileSync(p,"utf8");
function exact(p,old,value){
 const s=read(p);if(s.split(old).length!==2)throw Error("Version/definition anchor changed: "+p);
 fs.writeFileSync(p,s.replace(old,value));
}
exact("tools/workbench/manifest.json",'"version": "0.17.53"','"version": "0.17.54"');
exact("tools/testbench/manifest.json",'"version": "0.2.26"','"version": "0.2.27"');
// Shared Core is included by both plugins even though their own source is unchanged.
exact("testing/acceptance/windows-durability-routes.json",
 '"anchor": "const syncDir=(p:string)=>assertDirectoryDurability(fs,p)"',
 '"anchor": "const syncDir=(p:string)=>assertDirectoryDurability(fs,p,provider)"');
fs.appendFileSync("docs/TOOLSET_UPDATE.md",
 "\n\n### Candidate 0.20.66 — explicit Core directory durability dependency\n\n"+
 "The shared evidence store accepts an optional host-owned root-bound provider. Existing callers still use their original filesystem path; no production native loader, Windows write enablement or recovery authority is included. "+
 "Test the native-backed writer only in disposable fixtures, including root mismatch, unavailable provider, exclusive record creation, retained evidence and replaced directory refusal. "+
 "Workbench 0.17.54 and Testbench 0.2.27 carry the changed shared Core code; rebuild Workbench, Testbench, then Importer and verify all generated artifacts. "+
 "All production and acceptance gates remain pending. No deployment or main merge authorization.\n");
