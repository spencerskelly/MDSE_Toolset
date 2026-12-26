import fs from "node:fs";
import {stripTypeScriptTypes} from "node:module";
const root=new URL("../",import.meta.url);
const read=p=>fs.readFileSync(new URL(p,root),"utf8");
const version=JSON.parse(read("package.json")).version;
const shared=stripTypeScriptTypes(read("tools/core/src/portable_locations.ts").replace(/^export /gm,""),{mode:"strip"});
const html=read("docs/distribution/Workspace Location Manager.template.html").replace("/*@@PORTABLE_LOCATIONS@@*/",()=>shared).replace("@@VERSION@@",version);
const target=new URL("docs/distribution/Workspace Location Manager.html",root);
if(process.argv.includes("--check")){
 if(fs.readFileSync(target,"utf8")!==html)throw Error("Location manager output stale");
 console.log("Location manager output is current");
}else fs.writeFileSync(target,html);
