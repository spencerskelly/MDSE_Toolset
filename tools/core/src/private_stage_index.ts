/* Pure Git index entry comparison. No filesystem, Git mutation or authority. */
export interface StageEntry {mode:string;oid:string;stage:number;path:string}
export function parseStageEntries(raw:string):StageEntry[]{
 if(!raw)return [];
 if(raw.includes("\uFFFD"))throw Error("Unsupported index path encoding");
 if(!raw.endsWith("\0"))throw Error("Incomplete index snapshot");
 const seen=new Set<string>();
 return raw.slice(0,-1).split("\0").map(line=>{
  const m=/^([0-7]{6}) ([0-9a-f]{40}|[0-9a-f]{64}) ([0-3])\t([^\0]+)$/.exec(line);
  if(!m)throw Error("Malformed index entry");
  const key=m[4]+"\0"+m[3];if(seen.has(key))throw Error("Duplicate index entry");seen.add(key);
  return {mode:m[1]!,oid:m[2]!,stage:Number(m[3]),path:m[4]!};
 });
}
const stageOrder=(entries:StageEntry[])=>JSON.stringify([...entries].sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:a.stage-b.stage));
export function verifyPreparedIndex(before:string,after:string,path:string,oids:readonly string[],candidateOid:string):void{
 const old=parseStageEntries(before),next=parseStageEntries(after),stages=old.filter(e=>e.path===path).sort((a,b)=>a.stage-b.stage);
 if(stages.length!==3||stages.some((e,i)=>e.stage!==i+1||e.mode!=="100644"||e.oid!==oids[i]))throw Error("Exact reviewed index stages not established");
 const expected=[...old.filter(e=>e.path!==path),{mode:"100644",oid:candidateOid,stage:0,path}];
 if(stageOrder(expected)!==stageOrder(next))throw Error("Private index differs outside the approved resolution");
}
