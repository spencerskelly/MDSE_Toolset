/* Synthetic, local native SQLite content-addressed store. No journal
 * references, production permissions, automatic repair, or garbage collection.
 * The caller must verify the expected whole-file hash independently. */
import {DatabaseSync} from "node:sqlite";
import {createHash,randomBytes} from "node:crypto";
import {mkdtempSync,writeFileSync,readFileSync,lstatSync,realpathSync,openSync,closeSync} from "node:fs";
import {dirname,basename,join} from "node:path";
import {tmpdir} from "node:os";
import {recoveryHash as H} from "./recovery-ledger.mjs";
const marker="MDSE synthetic immutable content v1";
export const CHUNK_BYTES=256*1024;
const maxBytes=1024*1024*1024,maxChunks=maxBytes/CHUNK_BYTES;
const digest=s=>typeof s==="string"&&/^[a-f0-9]{64}$/.test(s);
const schema=[
 "CREATE TABLE identity (singleton INTEGER PRIMARY KEY CHECK(singleton=1), id TEXT NOT NULL UNIQUE) STRICT",
 "CREATE TABLE chunks (hash TEXT PRIMARY KEY, bytes BLOB NOT NULL, size INTEGER NOT NULL CHECK(size>0 AND size<=262144)) STRICT",
 "CREATE TABLE manifests (hash TEXT PRIMARY KEY, size INTEGER NOT NULL CHECK(size>=0), payload TEXT NOT NULL, digest TEXT NOT NULL) STRICT",
 ...["identity","chunks","manifests"].flatMap(t=>["UPDATE","DELETE"].map(a=>"CREATE TRIGGER "+t+"_"+a.toLowerCase()+" BEFORE "+a+" ON "+t+" BEGIN SELECT RAISE(ABORT,'immutable content'); END"))
];
function configure(db){
 db.exec("PRAGMA busy_timeout=0; PRAGMA synchronous=EXTRA;");
 if(db.prepare("PRAGMA journal_mode").get().journal_mode!=="delete"||db.prepare("PRAGMA synchronous").get().synchronous!==3)throw Error("Unsupported content storage configuration");
}
function storePath(root){
 const r=realpathSync.native(root),tmp=realpathSync.native(tmpdir()),s=lstatSync(root);
 if(dirname(r)!==tmp||!basename(r).startsWith("mdse-content-")||!s.isDirectory()||s.isSymbolicLink())throw Error("Synthetic content fixture required");
 const m=join(r,"fixture.marker"),ms=lstatSync(m);
 if(!ms.isFile()||ms.isSymbolicLink()||readFileSync(m,"utf8")!==marker)throw Error("Fixture marker mismatch");
 const p=join(r,"content.sqlite"),st=lstatSync(p);
 if(!st.isFile()||st.isSymbolicLink()||st.nlink!==1)throw Error("Pre-provisioned content store required");
 return p;
}
export function provisionContentFixture(){
 const root=mkdtempSync(join(tmpdir(),"mdse-content-"));
 writeFileSync(join(root,"fixture.marker"),marker,{flag:"wx"});
 const p=join(root,"content.sqlite");closeSync(openSync(p,"wx",0o600));
 const db=new DatabaseSync(p);
 try{configure(db);db.exec("BEGIN IMMEDIATE");for(const sql of schema)db.exec(sql);db.prepare("INSERT INTO identity VALUES(1,?)").run(randomBytes(32).toString("hex"));db.exec("COMMIT");}finally{db.close();}
 return root;
}
export function openContentFixture(root){
 const db=new DatabaseSync(storePath(root));
 let active=false,closed=false;
 function schemaCheck(){
  const sql=db.prepare("SELECT sql FROM sqlite_schema WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%'").all().map(r=>r.sql).sort();
  if(JSON.stringify(sql)!==JSON.stringify([...schema].sort()))throw Error("Content schema mismatch");
 }
 try{configure(db);schemaCheck();if(db.prepare("PRAGMA integrity_check").all().some(r=>r.integrity_check!=="ok"))throw Error("Content database integrity failure");}
 catch(e){db.close();throw e;}
 function tx(mode,fn){
  if(active||closed)throw Error("Content connection busy or closed");
  active=true;let begun=false;
  try{db.exec("BEGIN "+mode);begun=true;schemaCheck();const result=fn();db.exec("COMMIT");begun=false;return result;}
  catch(e){if(begun)try{db.exec("ROLLBACK");}catch{db.close();closed=true;}throw e;}
  finally{active=false;}
 }
 function chunk(hash,size){
  const r=db.prepare("SELECT bytes,size FROM chunks WHERE hash=?").get(hash);
  if(!r||r.size!==size||r.bytes.length!==size||H(r.bytes)!==hash)throw Error("Missing or corrupt content chunk");
  return Buffer.from(r.bytes);
 }
 function manifest(ref){
  if(!ref||!digest(ref.hash)||!Number.isSafeInteger(ref.size)||ref.size<0||ref.size>maxBytes)throw Error("Invalid content reference");
  const r=db.prepare("SELECT * FROM manifests WHERE hash=?").get(ref.hash);
  if(!r||r.size!==ref.size||H(r.payload)!==r.digest)throw Error("Missing or corrupt manifest");
  const m=JSON.parse(r.payload);
  if(m.schema!==1||m.hash!==ref.hash||m.size!==ref.size||!Array.isArray(m.chunks)||m.chunks.length!==Math.ceil(ref.size/CHUNK_BYTES)||m.chunks.length>maxChunks||m.chunks.some((c,i)=>!digest(c.hash)||c.size!==Math.min(CHUNK_BYTES,ref.size-i*CHUNK_BYTES)))throw Error("Invalid manifest structure");
  if(JSON.stringify(m)!==JSON.stringify({schema:1,hash:ref.hash,size:ref.size,chunks:m.chunks.map(c=>({hash:c.hash,size:c.size}))}))throw Error("Noncanonical manifest");
  return m;
 }
 function verify(ref,sink){
  const m=manifest(ref),whole=createHash("sha256");let size=0;
  for(const c of m.chunks){const b=chunk(c.hash,c.size);whole.update(b);size+=b.length;if(sink)sink(b);}
  if(size!==ref.size||whole.digest("hex")!==ref.hash)throw Error("Whole content verification failed");
  return {hash:ref.hash,size,verified:true,authorizesWrite:false};
 }
 function put(expected,source,interrupt=()=>{}){
  if(!expected||!digest(expected.hash)||!Number.isSafeInteger(expected.size)||expected.size<0||expected.size>maxBytes||!source||typeof source[Symbol.iterator]!=="function")throw Error("Explicit expected content and synchronous byte stream required");
  const ref={hash:expected.hash,size:expected.size};
  const result=tx("IMMEDIATE",()=>{
   const buffer=Buffer.allocUnsafe(CHUNK_BYTES),whole=createHash("sha256"),parts=[];let used=0,size=0,stored=0,reused=0;
   function flush(){
    if(!used)return;
    const b=buffer.subarray(0,used),hash=H(b),prior=db.prepare("SELECT size FROM chunks WHERE hash=?").get(hash);
    if(prior){if(!chunk(hash,used).equals(b))throw Error("Content collision");reused++;}
    else{db.prepare("INSERT INTO chunks VALUES(?,?,?)").run(hash,b,used);stored++;}
    parts.push({hash,size:used});used=0;interrupt("chunk-stored");
   }
   for(const part of source){
    if(!(part instanceof Uint8Array))throw Error("Nonbinary source");
    size+=part.length;if(size>ref.size||size>maxBytes)throw Error("Source exceeds expected size");
    whole.update(part);
    for(let off=0;off<part.length;){
     const n=Math.min(CHUNK_BYTES-used,part.length-off);buffer.set(part.subarray(off,off+n),used);off+=n;used+=n;if(used===CHUNK_BYTES)flush();
    }
   }
   flush();
   if(size!==ref.size||whole.digest("hex")!==ref.hash)throw Error("Source differs from expected content");
   const payload=JSON.stringify({schema:1,hash:ref.hash,size,chunks:parts});
   const old=db.prepare("SELECT payload,digest FROM manifests WHERE hash=?").get(ref.hash);
   if(old){if(old.payload!==payload||old.digest!==H(payload))throw Error("Existing manifest mismatch");}
   else db.prepare("INSERT INTO manifests VALUES(?,?,?,?)").run(ref.hash,size,payload,H(payload));
   verify(ref);interrupt("before-commit");
   return {...ref,stored,reused,authorizesWrite:false};
  });
  interrupt("after-commit");
  tx("DEFERRED",()=>verify(ref));return result;
 }
 function inspect(ref){try{return tx("DEFERRED",()=>({state:"verified",...verify(ref)}));}catch(e){return {state:"blocked",issues:[String(e.message??e)],authorizesWrite:false};}}
 // Verify every chunk and the full hash BEFORE invoking the consumer. Keep
 // the same SQLite read transaction through retrieval; caller output is not
 // an atomic file publish, and consumer failures cannot alter the store.
 function retrieve(ref,sink){
  if(typeof sink!=="function")throw Error("Explicit synthetic consumer required");
  return tx("DEFERRED",()=>{verify(ref);return verify(ref,sink);});
 }
 function stats(){return tx("DEFERRED",()=>db.prepare("SELECT (SELECT count(*) FROM manifests) AS manifests,(SELECT count(*) FROM chunks) AS chunks,(SELECT coalesce(sum(size),0) FROM chunks) AS bytes").get());}
 function identity(){return tx("DEFERRED",()=>{const rows=db.prepare("SELECT id FROM identity").all();if(rows.length!==1||!digest(rows[0].id))throw Error("Invalid content store identity");return rows[0].id;});}
 return {put,inspect,retrieve,stats,identity,close(){if(active)throw Error("Content connection busy");if(!closed){closed=true;db.close();}}};
}
