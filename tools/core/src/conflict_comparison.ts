/* Read-only comparison of immutable Git blobs. Never checks out either side.
 * Index stage labels deliberately avoid "mine/theirs" (rebase reverses them). */
import type {GitReadHost,GitTarget} from "./git_read_adapter.ts";
import {gitReadAdapter} from "./git_read_adapter.ts";
import type {SyncGate} from "./sync_controller.ts";
import {publicationOid,publicationPathProblems} from "./publication_scope.ts";
export interface ConflictVersion {label:string;oid:string|null;mode:string|null;size:number|null;text:string|null;reason:string|null}
export interface ConflictComparison {path:string;kind:"index"|"history";versions:ConflictVersion[];classification:string;checkedAt:string}
interface ConflictEntry {mode:string;oid:string}
const conflictPath=(p:string)=>{if(!p||p.startsWith("/")||p.includes("\\")||/[\x00-\x1f\x7f]/.test(p)||p.split("/").some(x=>!x||x==="."||x===".."))throw Error("Invalid conflict path");};
export function conflictClassification(base:string|null,left:string|null,right:string|null):string{
 if(left===right)return "Same content";
 if(left===base)return "Only second side changed";
 if(right===base)return "Only first side changed";
 if(base===null)return "Competing additions";
 if(left===null||right===null)return "Deletion versus modification";
 return "Both sides changed";
}
export async function compareConflict(host:GitReadHost,target:GitTarget,gate:SyncGate,path:string,kind:"index"|"history",heads?:{local:string;comparison:string}):Promise<ConflictComparison>{
 conflictPath(path);
 const release=gate.tryAcquire("sync");if(!release)throw Error("Another transaction or Git operation is active");
 try{
  const reader=gitReadAdapter(host,target), initial=await reader.inspect();
  if(initial.blockers.length)throw Error("Repository target requires review");
  const run=async(...args:string[])=>host.run(["--no-optional-locks","--literal-pathspecs","-c","core.fsmonitor=false",...args]);
  const out=async(...args:string[])=>{const r=await run(...args);if(r.code!==0)throw Error("Conflict inspection failed: "+args[0]);return r.stdout;};
  const parseTree=async(oid:string):Promise<ConflictEntry|null>=>{
   const raw=await out("ls-tree","-z",oid,"--",path);
   if(!raw)return null;
   const m=/^([0-7]{6}) (?:blob|tree|commit) ([0-9a-f]{40}|[0-9a-f]{64})\t([^\0]+)\0$/.exec(raw);
   if(!m||m[3]!==path)throw Error("Unexpected tree entry");
   return {mode:m[1]!,oid:m[2]!};
  };
  const stageRaw=async()=>out("ls-files","--unmerged","-z","--",path);
  let entries:(ConflictEntry|null)[],labels:string[],baseline:string|null=null;
  if(kind==="index"){
   baseline=await stageRaw();if(!baseline)throw Error("No unresolved index conflict for this path");
   if(!baseline.endsWith("\0"))throw Error("Incomplete conflict index");
   entries=[null,null,null];labels=["Stage 1 — common ancestor","Stage 2 — first side","Stage 3 — second side"];
   for(const line of baseline.slice(0,-1).split("\0")){
    const m=/^([0-7]{6}) ([0-9a-f]{40}|[0-9a-f]{64}) ([123])\t([^\0]+)$/.exec(line);
    if(!m||m[4]!==path||entries[Number(m[3])-1])throw Error("Invalid conflict index entry");
    entries[Number(m[3])-1]={mode:m[1]!,oid:m[2]!};
   }
  }else{
   if(!heads||!publicationOid(heads.local)||!publicationOid(heads.comparison)||initial.head!==heads.local)throw Error("History comparison is stale");
   const bases=(await out("merge-base","--all",heads.local,heads.comparison)).trim().split(/\s+/);
   if(bases.length!==1||!publicationOid(bases[0]!))throw Error("No unique common ancestor");
   entries=await Promise.all([bases[0]!,heads.local,heads.comparison].map(parseTree));
   labels=["Common ancestor","Local commit","Comparison commit (snapshot)"];
  }
  const versions:ConflictVersion[]=[];
  for(const [i,e] of entries.entries()){
   const label=labels[i]!;
   if(!e){versions.push({label,oid:null,mode:null,size:null,text:null,reason:"Path absent"});continue;}
   const v:ConflictVersion={label,oid:e.oid,mode:e.mode,size:null,text:null,reason:null};
   if(e.mode!=="100644"){v.reason="Non-regular or executable file; no text preview";}
   else{
    const size=Number((await out("cat-file","-s",e.oid)).trim());
    if(!Number.isSafeInteger(size)||size<0)throw Error("Invalid blob size");
    v.size=size;
    const root=path.includes("/")?path.slice(0,path.lastIndexOf("/")):"";
    if(!root||publicationPathProblems(path,{roots:[root],extensions:[".md",".txt",".sysml"]}).length)v.reason="Preview restricted to ordinary engineering text paths";
    else if(size>128*1024)v.reason="Blob exceeds 128 KiB preview limit";
    else{
     const text=await out("cat-file","blob",e.oid);
     if(text.includes("\0")||text.includes("\uFFFD")||new TextEncoder().encode(text).length!==size)v.reason="Binary or unsupported text encoding";
     else v.text=text;
    }
   }
   versions.push(v);
  }
  const final=await reader.inspect();
  if(JSON.stringify(final)!==JSON.stringify(initial)||(kind==="index"&&await stageRaw()!==baseline))throw Error("Conflict state changed; refresh comparison");
  return {path,kind,versions,classification:conflictClassification(entries[0]?.oid??null,entries[1]?.oid??null,entries[2]?.oid??null),checkedAt:new Date().toISOString()};
 }finally{release();}
}
