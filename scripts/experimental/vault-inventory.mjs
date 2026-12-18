/* Synthetic read-only inventory. Metadata reuse is discovery ONLY.
 * No snapshot, journal enrollment, authorization or mutation is provided. */
import {mkdtempSync,writeFileSync,readFileSync,lstatSync,fstatSync,realpathSync,readdirSync,openSync,readSync,closeSync,mkdirSync} from "node:fs";
import {join,dirname,basename} from "node:path";
import {tmpdir} from "node:os";
import {createHash} from "node:crypto";
import {pathKey,recoveryHash} from "./recovery-ledger.mjs";
import {publicationPathProblems} from "../../tools/core/src/publication_scope.ts";
const marker="MDSE synthetic inventory v1",cmp=(a,b)=>a<b?-1:a>b?1:0;
const chunkSize=256*1024,maxFiles=200000,maxFileBytes=1024n*1024n*1024n;
const stat=p=>lstatSync(p,{bigint:true});
const identity=s=>JSON.stringify([String(s.dev),String(s.ino)]);
const stamp=s=>JSON.stringify([identity(s),String(s.size),String(s.mtimeNs),String(s.ctimeNs)]);
const safeDir=s=>s.isDirectory()&&!s.isSymbolicLink()&&s.ino!==0n;
const safeFile=s=>s.isFile()&&!s.isSymbolicLink()&&s.ino!==0n&&s.nlink===1n&&s.size<=maxFileBytes;
export function provisionInventoryFixture(){
 const root=mkdtempSync(join(tmpdir(),"mdse-inventory-"));
 writeFileSync(join(root,"fixture.marker"),marker,{flag:"wx"});
 mkdirSync(join(root,"vault"));return root;
}
function fixture(root){
 const real=realpathSync.native(root),temp=realpathSync.native(tmpdir()),s=stat(root);
 if(dirname(real)!==temp||!basename(real).startsWith("mdse-inventory-")||!safeDir(s))throw Error("Synthetic inventory fixture required");
 const m=join(real,"fixture.marker"),ms=stat(m);
 if(!safeFile(ms)||readFileSync(m,"utf8")!==marker)throw Error("Invalid fixture marker");
 const vault=join(real,"vault"),v=stat(vault);
 if(!safeDir(v))throw Error("Unsafe fixture vault");
 return {vault,id:JSON.stringify([real,identity(s),identity(v)])};
}
function policyFor(policy){
 if(!policy||!Array.isArray(policy.roots)||!policy.roots.length||!Array.isArray(policy.extensions)||!policy.extensions.length)throw Error("Explicit inventory scope required");
 const p={roots:[...policy.roots].sort(cmp),extensions:[...policy.extensions].sort(cmp)},keys=p.roots.map(pathKey);
 for(const [i,k] of keys.entries())for(const [j,v] of keys.entries()){
  if(i!==j&&(k===v||k.startsWith(v+"/")||v.startsWith(k+"/")))throw Error("Overlapping or aliased roots");
 }
 if(p.extensions.some(x=>typeof x!=="string"||!/^\.[a-z0-9]+$/.test(x)))throw Error("Invalid inventory extension");
 return p;
}
function hashFile(p,expected,buffer,metrics){
 if(!safeFile(expected))throw Error("Unsafe or oversized file");
 const fd=openSync(p,"r");
 try{
  const start=fstatSync(fd,{bigint:true});if(!safeFile(start)||stamp(start)!==stamp(expected))throw Error("File changed before hashing");
  const h=createHash("sha256");let size=0;
  for(;;){const n=readSync(fd,buffer,0,buffer.length,null);if(!n)break;size+=n;if(BigInt(size)>maxFileBytes)throw Error("File grew beyond limit");h.update(buffer.subarray(0,n));}
  const end=fstatSync(fd,{bigint:true}),now=stat(p);
  if(!safeFile(end)||!safeFile(now)||stamp(start)!==stamp(end)||stamp(start)!==stamp(now)||BigInt(size)!==start.size)throw Error("File changed during hashing");
  metrics.hashed++;metrics.bytesRead+=size;return h.digest("hex");
 }finally{closeSync(fd);}
}
function enumerate(vault,policy,visit){
 const seen=new Set(),dirs=[];
 function walk(abs,rel){
  const initial=stat(abs);if(!safeDir(initial))throw Error("Unsafe directory: "+rel);
  for(const name of readdirSync(abs).sort(cmp)){
   const path=rel+"/"+name,k=pathKey(path);
   if(seen.has(k))throw Error("Path alias: "+path);seen.add(k);
   const p=join(abs,name),s=stat(p);
   if(s.isSymbolicLink())throw Error("Linked target: "+path);
   if(s.isDirectory())walk(p,path);
   else{
    if(!safeFile(s))throw Error("Unsafe file: "+path);
    if(publicationPathProblems(path,policy).length)throw Error("Unexpected scoped file: "+path);
    visit(path,p,s);
   }
  }
  if(stamp(initial)!==stamp(stat(abs)))throw Error("Directory changed during scan: "+rel);
  dirs.push([rel,stamp(initial)]);
 }
 for(const root of policy.roots){
  let p=vault;
  for(const part of root.split("/")){
   const candidates=readdirSync(p).filter(n=>n.normalize("NFKC").toLowerCase()===part.normalize("NFKC").toLowerCase());
   if(candidates.length!==1||candidates[0]!==part)throw Error("Missing or aliased scope root");
   p=join(p,part);if(!safeDir(stat(p)))throw Error("Unsafe scope ancestor");
  }
  walk(p,root);
 }
 return dirs;
}
export function inventoryScan(root,policy,{mode="audit",cache=null,dirtyPaths=[]}={}){
 const metrics={enumerated:0,hashed:0,reused:0,bytesRead:0,deleted:0,elapsedMs:0},start=performance.now();
 try{
  if(!["audit","discovery"].includes(mode)||!Array.isArray(dirtyPaths))throw Error("Invalid scan mode");
  const f=fixture(root),p=policyFor(policy),scopeHash=recoveryHash(JSON.stringify(p)),dirty=new Set(dirtyPaths.map(pathKey));
  const usable=mode==="discovery"&&cache?.workspace===f.id&&cache?.scopeHash===scopeHash&&Array.isArray(cache.rows);
  const previous=new Map();
  if(usable)for(const row of cache.rows){
   if(previous.has(row.path)||typeof row.stamp!=="string"||!/^[a-f0-9]{64}$/.test(row.hash))throw Error("Invalid discovery cache");
   previous.set(row.path,row);
  }
  const buffer=Buffer.allocUnsafe(chunkSize),rows=[];
  const dirs=enumerate(f.vault,p,(path,abs,s)=>{
   if(++metrics.enumerated>maxFiles)throw Error("Inventory limit exceeded");
   const metadata=stamp(s),old=previous.get(path);let hash;
   if(usable&&old?.stamp===metadata&&!dirty.has(pathKey(path))){hash=old.hash;metrics.reused++;}
   else hash=hashFile(abs,s,buffer,metrics);
   rows.push({path,hash,stamp:metadata,size:Number(s.size)});previous.delete(path);
  });
  metrics.deleted=previous.size;
  // A second metadata traversal detects ordinary races, not an atomic snapshot.
  const byPath=new Map(rows.map(r=>[r.path,r.stamp]));let checked=0;
  const dirs2=enumerate(f.vault,p,(path,abs,s)=>{if(byPath.get(path)!==stamp(s))throw Error("Inventory changed during scan");checked++;});
  if(checked!==rows.length||JSON.stringify(dirs)!==JSON.stringify(dirs2)||fixture(root).id!==f.id)throw Error("Inventory identity or scope changed");
  rows.sort((a,b)=>cmp(a.path,b.path));
  const h=createHash("sha256");h.update(JSON.stringify([1,scopeHash])+"\n");
  for(const row of rows)h.update(JSON.stringify([row.path,row.hash,row.size])+"\n");
  metrics.elapsedMs=performance.now()-start;
  return {state:"observed",mode,workspace:f.id,scopeHash,manifestHash:h.digest("hex"),rows,metrics,authorizesWrite:false};
 }catch(e){metrics.elapsedMs=performance.now()-start;return {state:"blocked",mode,issues:[String(e.message??e)],rows:[],metrics,authorizesWrite:false};}
}
/* Fresh affected-path verification. Dependency scope must be established by
 * the host; this is not a production write gate. */
export function verifyAffected(root,policy,expected){
 const metrics={hashed:0,bytesRead:0},buffer=Buffer.allocUnsafe(chunkSize);
 try{
  if(!Array.isArray(expected)||!expected.length||expected.length>25000)throw Error("Explicit affected targets required");
  const f=fixture(root),p=policyFor(policy),seen=new Set();
  for(const t of expected){
   const k=pathKey(t.path);
   if(seen.has(k)||publicationPathProblems(t.path,p).length||t.hash!==null&&!/^[a-f0-9]{64}$/.test(t.hash))throw Error("Invalid affected target");seen.add(k);
   let abs=f.vault;const parts=t.path.split("/");
   for(const [i,part] of parts.entries()){
    const names=readdirSync(abs).filter(n=>n.normalize("NFKC").toLowerCase()===part.normalize("NFKC").toLowerCase());
    if(names.length===0&&i===parts.length-1&&t.hash===null){abs=null;break;}
    if(names.length!==1||names[0]!==part)throw Error("Missing or aliased target: "+t.path);
    abs=join(abs,part);if(i<parts.length-1&&!safeDir(stat(abs)))throw Error("Unsafe affected ancestor");
   }
   if(abs===null)continue;
   if(t.hash===null||hashFile(abs,stat(abs),buffer,metrics)!==t.hash)throw Error("Affected target changed: "+t.path);
  }
  if(fixture(root).id!==f.id)throw Error("Workspace identity changed");
  return {state:"observed",metrics,authorizesWrite:false};
 }catch(e){return {state:"blocked",issues:[String(e.message??e)],metrics,authorizesWrite:false};}
}
