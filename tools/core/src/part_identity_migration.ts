/* Qualification-only, UID-bound migration. No filesystem access, no production
 * schema activation, no approval or write method. Exact bytes stay in memory;
 * the review export contains only witnesses and proposed mapping. */
import MDSE from "./mdse_core.js";
import { sha256Text } from "../../importer/src/sha256.ts";
import { noteReferences } from "./note_refs.ts";

type MigrationRow = {path:string;uid:string;oldId:string;newId:string|null;identifier:string;
  primarySymbol:string;baselineSha256:string;candidateSha256:string|null;referencedBy:string[];
  status:"ready-for-review"|"already-canonical"|"hold";reasons:string[]};
type Change = {path:string;uid:string;before:string;after:string};

function physicalReplacement(text:string, oldId:string, newId:string):string {
  // Only change the ID line and append one existing-governance Former ids
  // bullet. Mixed newlines are held, not silently normalized.
  const nl = text.includes("\r\n") ? "\r\n" : "\n";
  if (nl === "\r\n" && /(?<!\r)\n/.test(text) || /\r(?!\n)/.test(text)) throw Error("Mixed or unsupported line endings");
  const n = MDSE.parse(text);
  const originalOffset=(off:number)=>off+(nl==="\r\n"?(n.text.slice(0,off).match(/\n/g)||[]).length:0);
  const former=n.h2.filter(([,h]:[number,string])=>h==="## Former ids");
  const managed=n.h2.find(([,h]:[number,string])=>h===MDSE.SOURCE_HEADING||h===MDSE.SYSML_HEADING)?.[0]??n.text.length;
  if(former.length>1 || former.some(([off]:[number,string])=>off>=managed))throw Error("Former ids section is ambiguous");
  const cut=originalOffset(former.length?former[0][0]:managed);
  let out:string;
  if (former.length) {
    const lineEnd=text.indexOf(nl,cut)+nl.length;
    if(lineEnd<nl.length)throw Error("Invalid Former ids section");
    out=text.slice(0,lineEnd)+nl+"- "+oldId+nl+text.slice(lineEnd);
  } else {
    const lead=text.slice(0,cut);
    out=lead+(lead.endsWith(nl)?nl:nl+nl)+"## Former ids"+nl+nl+"- "+oldId+nl+nl+text.slice(cut);
  }
  const end=originalOffset(n.fmBlockEnd);
  const fm=out.slice(0,end), replacement=fm.replace(/^id:[ \t]*[^\r\n]+/m,"id: "+newId);
  if(replacement===fm)throw Error("No exact ID field to replace");
  return replacement+out.slice(end);
}

export function planPartIdentityMigration(entries:Iterable<readonly [string,string]>, classes:Record<string,unknown>) {
  const supplied=[...entries], snapshot=new Map(supplied);
  const scope=supplied.filter(([p])=>/\.md$/i.test(p)&&!p.split("/").some(s=>s.startsWith("."))&&!/^(99_System|_ops)\//i.test(p));
  const inv=MDSE.identityInventory(scope);
  const direct=MDSE.partIdentifierInventory(scope) as Array<{path:string;conflicts:string[]}>;
  const conflictingPaths=new Map(direct.map(r=>[r.path,r.conflicts]));
  const records=inv.records as Map<string,{uid:string;modelId:string;identifier:string;kind:string;key:string;canonicalId:string|null;primarySymbol:string;ambiguous:boolean;legacyJoinedRevision:boolean;legacyMerged:boolean}>;
  const groups = new Map<string,string[]>(), pathGroups=new Map<string,string[]>();
  const add=(map:Map<string,string[]>,key:string,p:string)=>{const a=map.get(key)??[];a.push(p);map.set(key,a);};
  for(const [path,text] of scope){
    if(!/\.md$/i.test(path))continue;
    add(pathGroups,path.normalize("NFKC").toLowerCase(),path);
    try{const m=MDSE.parse(text).meta;
      for(const k of ["uid","id","primarySymbol"])if(m[k])add(groups,k+"\0"+m[k],path);
    }catch{}
  }
  const refs=noteReferences(scope.map(([path,text])=>({path,text})));
  const inbound=new Map<string,string[]>();
  for(const [p,targets] of refs)for(const target of targets)add(inbound,target,p);
  const rows:MigrationRow[]=[],changes:Change[]=[];
  const duplicatePath=[...pathGroups.values()].some(paths=>paths.length>1);
  const globalHolds:string[]=[];
  if(duplicatePath)globalHolds.push("Duplicate or case-equivalent paths in the snapshot");
  for(const [key,paths] of groups)if(paths.length>1)globalHolds.push("Duplicate "+key.split("\0")[0]+" at "+paths.join(", "));
  for(const [path,text] of scope){
    try{const m=MDSE.parse(text).meta;
      if(m.type==="Object"&&m.subtype==="part"&&m.eaType==="BOM"&&m.abstract!=="true"&&(!records.has(path)||records.get(path)?.kind==="model"))
        globalHolds.push("Physical record missing governed identity or PN: "+path);
    }catch{}
  }
  for(const [path,r] of records){
    if(r.kind==="model")continue;
    const before=snapshot.get(path)!,reasons:string[]=[];
    const row:MigrationRow={path,uid:r.uid,oldId:r.modelId,newId:r.canonicalId,identifier:r.identifier,primarySymbol:r.primarySymbol,
      baselineSha256:sha256Text(before),candidateSha256:null,referencedBy:(inbound.get(path)??[]).sort(),status:"hold",reasons};
    rows.push(row);
    if(r.ambiguous||!r.canonicalId)reasons.push("Ambiguous or invalid PN/CL1 evidence");
    if(r.legacyMerged)reasons.push("Legacy merged EA/BOM record requires explicit physical-identity reconciliation");
    if(r.legacyJoinedRevision)reasons.push("Reconcile the joined legacy revision metadata before identity migration");
    for(const [k,v] of [["uid",r.uid],["id",r.modelId],["primarySymbol",r.primarySymbol]])if(v&&(groups.get(k+"\0"+v)?.length??0)>1)reasons.push("Duplicate "+k);
    if((conflictingPaths.get(path)??[]).length)reasons.push("Identifier, display or UID conflict with another note");
    if(r.canonicalId&&(groups.get("id\0"+r.canonicalId)??[]).some(p=>p!==path))reasons.push("Canonical ID is already in use");
    if([...(inv.formerIds.get(r.modelId)??[])].some(p=>p!==path))reasons.push("Legacy ID is claimed as former by another note");
    if(!r.primarySymbol||!MDSE.qualifiedNames(MDSE.extractSysml(before)??"").has(r.primarySymbol))reasons.push("No verified native primary symbol");
    if(MDSE.validate(before,classes).length)reasons.push("Existing note fails format validation");
    if(reasons.length)continue;
    if(r.modelId===r.canonicalId){row.status="already-canonical";row.candidateSha256=row.baselineSha256;continue;}
    if(!/^OBJ-\d{5}$/.test(r.modelId)){reasons.push("Unrecognized legacy physical ID");continue;}
    try{
      const after=physicalReplacement(before,r.modelId,r.canonicalId!);
      const a=MDSE.noteIdentity(after),reserved=MDSE.identityInventory([[path,after]]);
      if(MDSE.validate(after,classes).length||!a||a.ambiguous||a.uid!==r.uid||a.key!==r.key||a.primarySymbol!==r.primarySymbol||
         MDSE.extractSysml(before)!==MDSE.extractSysml(after)||!reserved.formerIds.get(r.modelId)?.has(path))throw Error("Candidate does not preserve identity, native block or former allocation");
      row.candidateSha256=sha256Text(after);row.status="ready-for-review";
      changes.push({path,uid:r.uid,before,after});
    }catch(e){reasons.push((e as Error).message);}
  }
  rows.sort((a,b)=>a.path.localeCompare(b.path));
  // Bind all scanned files, not just the targets; any changed dependency or
  // new collision makes the review stale. A ready row never grants write access.
  const snapshotSha256=sha256Text(JSON.stringify([...snapshot].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([p,t])=>[p,sha256Text(t)])));
  const report={schema:"mdse-part-identity-plan/1",targetSchema:"mdse-vault/0.2",targetSchemaQualified:false,snapshotSha256,authorizesWrite:false as const,
    status:globalHolds.length||rows.some(r=>r.status==="hold")?"held":"ready-for-review",globalHolds,rows};
  return {report,changes};
}
