/* Explicit local-only privacy audit. Read denylist from a PRIVATE file outside
 * the tool repository; never echo identifiers or matching content. */
import {execFileSync} from "node:child_process";
import {readFileSync,realpathSync,statSync} from "node:fs";
import {resolve,relative,isAbsolute} from "node:path";
const root=realpathSync(execFileSync("git",["rev-parse","--show-toplevel"],{encoding:"utf8"}).trim());
const arg=process.argv[2];if(!arg)throw Error("Supply a private newline-separated denylist outside the repository");
const file=realpathSync(resolve(arg)),rel=relative(root,file);
if(!rel||(!rel.startsWith("..")&&!isAbsolute(rel)))throw Error("Denylist must be outside repository");
const terms=readFileSync(file,"utf8").split(/\r?\n/).map(s=>s.trim().toLowerCase()).filter(s=>s&&!s.startsWith("#"));
if(!terms.length||terms.some(s=>s.length<4))throw Error("Provide nonempty identifiers of four or more characters");
const paths=execFileSync("git",["-C",root,"ls-files","-z"],{encoding:"utf8",maxBuffer:32*1024*1024}).split("\0").filter(Boolean);
let matches=0,held=0;
for(const p of paths){
 try{
  const actual=realpathSync(resolve(root,p)),r=relative(root,actual);
  if(r.startsWith("..")||isAbsolute(r)||!statSync(actual).isFile()||statSync(actual).size>64*1024*1024){held++;continue;}
  const bytes=readFileSync(actual);if(bytes.includes(0)){held++;continue;}
  const t=bytes.toString("utf8").toLowerCase(),name=p.toLowerCase();
  if(terms.some(s=>t.includes(s)||name.includes(s)))matches++;
 }catch{held++;}
}
console.log(JSON.stringify({trackedPaths:paths.length,matchingFiles:matches,uninspectedFiles:held,scope:"Current checkout only; no filenames, identifiers, or match text reported. Inspect locally before publication."},null,2));
if(matches||held)process.exitCode=1;
