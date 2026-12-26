/* Explicit private-vault publication scope. Path and mode guards are not a
 * secret scanner. Every introduced commit is reviewed, not just the final diff. */
import type { GitReadHost } from "./git_read_adapter.ts";
export interface PublicationPolicy { roots: readonly string[]; extensions: readonly string[] }
export interface PublicationChange { status:string; path:string; oldMode:string; newMode:string; oldOid:string; newOid:string; problems:string[] }
export interface PublicationCommit { oid:string; parent:string; changes:PublicationChange[] }
export interface PublicationScope { base:string; head:string; commits:PublicationCommit[]; problems:string[] }
export const publicationOid=(s:string):boolean=>/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(s);
function publicationPathParts(path:string):string[] {
  if(!path||path.startsWith("/")||path.includes("\\")||/[\x00-\x1f\x7f<>:"|?*]/.test(path))throw Error("Unsafe publication path");
  const p=path.split("/");
  if(p.some(x=>!x||x==="."||x===".."||x.endsWith(".")||x.endsWith(" ")))throw Error("Unsafe publication path");
  return p;
}
export function publicationPathProblems(path:string, policy:PublicationPolicy):string[]{
  let parts:string[];
  try{parts=publicationPathParts(path);}catch{return ["Unsafe publication path"];}
  const low=parts.map(x=>x.normalize("NFKC").toLowerCase()), file=low[low.length-1]!, key=low.join("/");
  if(low.some(x=>x.startsWith(".")||["node_modules","tmp","temp","scratch","private","credentials","secrets","__pycache__","_mdse_ai","mdse-ai-operations","mdse-ai-evidence","mdse-ai-work"].includes(x))||
     key.startsWith("_ops/importreceipts/")||key.startsWith("_ops/transactions/")||key.startsWith("_ops/sync/")||key.startsWith("99_system/22_views/")||
     /(^|[._ -])(credential[s]?|secret[s]?|password[s]?|token[s]?|private[_ -]?key)([._ -]|$)/i.test(file)||
     /\.(pem|key|pfx|p12|kdbx|log|bak|tmp|swp)$/i.test(file))return ["Local-only or sensitive-looking path"];
  const roots=policy.roots.map(r=>publicationPathParts(r).join("/"));
  if(!roots.some(r=>path.startsWith(r+"/")))return ["Path outside approved publication roots"];
  if(!policy.extensions.some(ext=>/^\.[a-z0-9]+$/.test(ext)&&file.endsWith(ext)))return ["File type outside approved publication scope"];
  return [];
}
export const publicationPathAllowed=(path:string,policy:PublicationPolicy)=>publicationPathProblems(path,policy).length===0;
export function parsePublicationRaw(raw:string,policy:PublicationPolicy):PublicationChange[]{
  if(raw==="")return [];
  if(!raw.endsWith("\0"))throw Error("Incomplete raw Git diff");
  const fields=raw.slice(0,-1).split("\0");
  if(fields.length%2)throw Error("Unexpected raw Git diff fields");
  const seen=new Set<string>(), result:PublicationChange[]=[];
  for(let i=0;i<fields.length;i+=2){
    const m=/^:([0-7]{6}) ([0-7]{6}) ([0-9a-f]{40}|[0-9a-f]{64}) ([0-9a-f]{40}|[0-9a-f]{64}) ([ADM T])$/.exec(fields[i]!);
    if(!m)throw Error("Unsupported raw Git change; no rename inference allowed");
    const path=fields[i+1]!, oldMode=m[1]!,newMode=m[2]!,oldOid=m[3]!,newOid=m[4]!,status=m[5]!;
    const problems=publicationPathProblems(path,policy), normalized=path.normalize("NFKC").toLowerCase();
    if(seen.has(normalized))problems.push("Case or Unicode collision");seen.add(normalized);
    if(!["000000","100644"].includes(oldMode)||!["000000","100644"].includes(newMode))problems.push("Non-regular or executable file mode");
    if(status==="T")problems.push("File type change requires review");
    result.push({status,path,oldMode,newMode,oldOid,newOid,problems});
  }
  return result;
}
export function publicationReader(host:GitReadHost,policy:PublicationPolicy){
  // Snapshot configuration; mutable arrays must not change an approved plan.
  const allowed={roots:[...policy.roots],extensions:[...policy.extensions]};
  if(!allowed.roots.length||!allowed.extensions.length)throw Error("Explicit publication roots and extensions required");
  allowed.roots.forEach(publicationPathParts);
  if(allowed.extensions.some(x=>!/^\.[a-z0-9]+$/.test(x)))throw Error("Invalid publication extension");
  const run=async(...args:string[])=>host.run(["--no-optional-locks","-c","core.fsmonitor=false",...args]);
  const read=async(...args:string[])=>{const r=await run(...args);if(r.code!==0)throw Error("Publication inspection failed: "+args[0]);return r.stdout;};
  const diff=async(base:string,head:string)=>parsePublicationRaw(await read("diff-tree","--no-commit-id","-r","--raw","--no-abbrev","--no-renames","-z",base,head),allowed);
  const validate=(oid:string)=>{if(!publicationOid(oid))throw Error("Invalid Git object identity");};
  async function history(base:string,head:string):Promise<PublicationScope>{
    validate(base);validate(head);
    if((await run("merge-base","--is-ancestor",base,head)).code!==0)throw Error("Publication is not a fast-forward");
    const ids=(await read("rev-list","--reverse","--max-count=501",base+".."+head)).trim().split(/\s+/).filter(Boolean);
    if(ids.length>500)throw Error("Publication exceeds 500 commits; split review");
    const commits:PublicationCommit[]=[],problems:string[]=[];
    let parent=base;
    for(const oid of ids){
      validate(oid);
      const line=(await read("rev-list","--parents","-n","1",oid)).trim().split(/\s+/);
      if(line.length!==2||line[0]!==oid||line[1]!==parent)throw Error("Non-linear publication history requires separate review");
      const changes=await diff(parent,oid);
      for(const c of changes)for(const p of c.problems)problems.push(oid.slice(0,12)+": "+c.path+": "+p);
      commits.push({oid,parent,changes});parent=oid;
    }
    if(parent!==head)throw Error("Incomplete publication history");
    return {base,head,commits,problems};
  }
  async function staged(base:string):Promise<PublicationChange[]>{
    validate(base);
    return parsePublicationRaw(await read("diff","--cached","--raw","--no-abbrev","--no-renames","-z",base),allowed);
  }
  async function tree(base:string,treeOid:string):Promise<PublicationChange[]>{
    validate(base);validate(treeOid);return diff(base,treeOid);
  }
  return {history,staged,tree};
}
