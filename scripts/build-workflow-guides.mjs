// Static copies for offline users, generated from the same definitions as Workbench help.
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {flowDefs} from "../tools/workbench/src/flows.ts";
import {renderGuide} from "../tools/workbench/src/flow_guide.ts";
const dir=fileURLToPath(new URL("../docs/distribution/Workflow_Guides/", import.meta.url));
const check=process.argv.includes("--check");
if(!check)fs.mkdirSync(dir,{recursive:true});
for(const def of flowDefs()){
 const name=def.id+"_"+def.name.replace(/[^a-zA-Z0-9]+/g,"_")+".md";
 // Use portable plain section titles in the offline copy instead of Obsidian wiki anchors.
 const text=renderGuide(def).replace(/\[\[#\d+\. .*?\\\|([^\]]+)\]\]/g,"$1");
 const dest=path.join(dir,name);
 if(check){if(!fs.existsSync(dest)||fs.readFileSync(dest,"utf8")!==text)throw Error("Stale user guide: "+name);}
 else fs.writeFileSync(dest,text);
}
console.log((check?"Verified ":"Generated ")+flowDefs().length+" user form guides.");
