/* Synthetic independent lineage witness. Two separately provisioned SQLite
 * stores, not a distributed atomic transaction. An interruption between
 * commits intentionally blocks the workspace. Never auto-advance a witness.
 * No protection against coordinated rollback of BOTH stores. */
import {DatabaseSync} from "node:sqlite";
import {mkdtempSync,writeFileSync,readFileSync,lstatSync,realpathSync,openSync,closeSync} from "node:fs";
import {dirname,basename,join} from "node:path";
import {tmpdir} from "node:os";
import {openSyntheticJournal,provisionSyntheticJournal} from "./native-journal.mjs";
import {recoveryHash} from "./recovery-ledger.mjs";
import {openContentFixture,provisionContentFixture} from "./content-store.mjs";
const marker="MDSE independent lineage witness v1";
const schema=[
 "CREATE TABLE binding (vault TEXT PRIMARY KEY, lineage TEXT NOT NULL, rootIdentity TEXT NOT NULL) STRICT",
 "CREATE TABLE checkpoints (ordinal INTEGER PRIMARY KEY CHECK(ordinal>=0), head TEXT NOT NULL) STRICT",
 ...["binding","checkpoints"].flatMap(t=>["UPDATE","DELETE"].map(a=>"CREATE TRIGGER "+t+"_"+a.toLowerCase()+" BEFORE "+a+" ON "+t+" BEGIN SELECT RAISE(ABORT,'immutable witness'); END"))
];
function tempRoot(root,prefix){
 const dir=realpathSync.native(root),parent=realpathSync.native(tmpdir()),st=lstatSync(root,{bigint:true});
 if(dirname(dir)!==parent||!basename(dir).startsWith(prefix)||!st.isDirectory()||st.isSymbolicLink()||st.ino===0n)throw Error("Synthetic fixture identity required");
 return {dir,identity:JSON.stringify([dir,String(st.dev),String(st.ino)])};
}
function witnessFile(root){
 const {dir}=tempRoot(root,"mdse-lineage-witness-");
 const m=join(dir,"witness.marker"),s=lstatSync(m);
 if(!s.isFile()||s.isSymbolicLink()||readFileSync(m,"utf8")!==marker)throw Error("Independent witness marker required");
 const p=join(dir,"witness.sqlite"),st=lstatSync(p);
 if(!st.isFile()||st.isSymbolicLink()||st.nlink!==1)throw Error("Pre-provisioned witness required");
 return p;
}
function configure(db){
 db.exec("PRAGMA busy_timeout=0; PRAGMA synchronous=EXTRA;");
 if(db.prepare("PRAGMA journal_mode").get().journal_mode!=="delete"||db.prepare("PRAGMA synchronous").get().synchronous!==3)throw Error("Unsupported witness configuration");
}
function chain(s,rootIdentity){
 const heads=[recoveryHash(JSON.stringify(["genesis",s.vaultId,s.lineage,rootIdentity,s.contentStoreId,s.serviceRequired]))];
 for(const event of s.events)heads.push(recoveryHash(JSON.stringify([heads.at(-1),event])));
 return heads;
}
export async function provisionLineageFixture(vaultId,{withContent=false,serviceRequired=false}={}){
 const content=withContent?provisionContentFixture():null;
 let contentId=null;
 if(content){const store=openContentFixture(content);try{contentId=store.identity();}finally{store.close();}}
 const root=provisionSyntheticJournal(vaultId,contentId,serviceRequired),j=openSyntheticJournal(root,vaultId);
 let s;try{s=await j.lineageSnapshot();}finally{j.close();}
 const witness=mkdtempSync(join(tmpdir(),"mdse-lineage-witness-")),id=tempRoot(root,"mdse-native-ledger-").identity;
 writeFileSync(join(witness,"witness.marker"),marker,{flag:"wx"});
 const p=join(witness,"witness.sqlite");closeSync(openSync(p,"wx",0o600));
 const db=new DatabaseSync(p);
 try{
  configure(db);db.exec("BEGIN IMMEDIATE");
  for(const sql of schema)db.exec(sql);
  db.prepare("INSERT INTO binding VALUES(?,?,?)").run(vaultId,s.lineage,id);
  db.prepare("INSERT INTO checkpoints VALUES(0,?)").run(chain(s,id)[0]);
  db.exec("COMMIT");
 }finally{db.close();}
 return {root,witness,vaultId,...(content?{content}:{})};
}
export function openLineageFixture({root,witness,vaultId,content=null}){
 const identity=tempRoot(root,"mdse-native-ledger-").identity;
 const db=new DatabaseSync(witnessFile(witness)),j=openSyntheticJournal(root,vaultId);
 let active=false,closed=false;
 function binding(){
  const actual=db.prepare("SELECT sql FROM sqlite_schema WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%'").all().map(r=>r.sql).sort();
  if(JSON.stringify(actual)!==JSON.stringify(schema.slice().sort())||db.prepare("PRAGMA integrity_check").all().some(r=>r.integrity_check!=="ok"))throw Error("Witness schema or integrity mismatch");
  const rows=db.prepare("SELECT * FROM binding").all();
  if(rows.length!==1||rows[0].vault!==vaultId||rows[0].rootIdentity!==identity||tempRoot(root,"mdse-native-ledger-").identity!==identity)throw Error("Workspace identity mismatch");
  return rows[0];
 }
 async function transaction(mode,fn){
  if(active||closed)throw Error("Witness busy or closed");
  active=true;let begun=false;
  try{db.exec("BEGIN "+mode);begun=true;const r=await fn();db.exec("COMMIT");begun=false;return r;}
  catch(e){if(begun)try{db.exec("ROLLBACK");}catch{closed=true;try{db.close();}finally{j.close();}}throw e;}
  finally{active=false;}
 }
 try{configure(db);binding();}catch(e){j.close();db.close();throw e;}
 function withStore(s,fn){
  if(s.contentStoreId===null){if(content!==null)throw Error("Unexpected content store");return;}
  if(!content)throw Error("Bound content store missing");
  const store=openContentFixture(content);
  try{
   if(store.identity()!==s.contentStoreId)throw Error("Content store identity mismatch");
   return fn(store);
  }finally{store.close();}
 }
 function verifyContent(s){
  withStore(s,store=>{
   for(const ref of s.refs)if(store.inspect(ref).state!=="verified")throw Error("Missing or corrupt retained content: "+ref.hash);
  });
 }
 function retain(s,images,trace){
  withStore(s,store=>{
   for(const value of images){
    if(value===null)continue;
    if(!(value instanceof Uint8Array))throw Error("Invalid retained image");
    const b=Buffer.from(value),ref={hash:recoveryHash(b),size:b.length};
    store.put(ref,[b],point=>trace?.("content-"+point));
   }
  });
 }
 async function compare(){
  const b=binding(),s=await j.lineageSnapshot();
  if(s.vaultId!==b.vault||s.lineage!==b.lineage)throw Error("Journal lineage identity mismatch");
  const heads=chain(s,identity),rows=db.prepare("SELECT ordinal,head FROM checkpoints ORDER BY ordinal").all();
  if(rows.length!==heads.length||rows.some((r,i)=>r.ordinal!==i||r.head!==heads[i]))throw Error("Journal and independent witness diverge; preserve both");
  verifyContent(s);
  return {s,heads};
 }
 async function inspect(read){
  try{return await transaction("DEFERRED",async()=>{
   const before=await compare(),r=await j.inspect(read),after=await compare();
   if(before.heads.at(-1)!==after.heads.at(-1))throw Error("Lineage changed during inspection");
   return r;
  });}catch(e){return {state:"blocked",issues:[String(e.message??e)],pending:null,targets:[]};}
 }
 async function advance(fn,interrupt,events=1,images=[],expectedHead=null,trace){
  const result=await transaction("IMMEDIATE",async()=>{
   const before=await compare();
   if(expectedHead!==null&&before.heads.at(-1)!==expectedHead)throw Error("Reviewed lineage changed");
   // Commit immutable images first. An interruption can leave unreferenced
   // content, never a journal reference to an uncommitted image.
   retain(before.s,images,trace);
   trace?.("content-retained");
   const value=await fn(before.heads.at(-1));
   trace?.("journal-committed");
   // Deliberately model a crash after journal commit, before witness commit.
   interrupt?.("journal-committed");
   const s=await j.lineageSnapshot(),heads=chain(s,identity);
   if(s.lineage!==before.s.lineage||heads.length!==before.heads.length+events||before.heads.some((h,i)=>h!==heads[i]))throw Error("Unexpected lineage advance");
   for(let i=before.heads.length;i<heads.length;i++)db.prepare("INSERT INTO checkpoints VALUES(?,?)").run(i,heads[i]);
   await compare();
   trace?.("witness-before-commit");
   return value;
  });
  trace?.("witness-committed");
  // Grant or receipt is returned only after both commits and readback.
  await transaction("DEFERRED",compare);
  return result;
 }
 async function head(){return transaction("DEFERRED",async()=>(await compare()).heads.at(-1));}
 async function workspaceState(){return transaction("DEFERRED",async()=>{
  const {s,heads}=await compare();
  return {vaultId:s.vaultId,head:heads.at(-1),serviceRequired:s.serviceRequired,contentBound:s.contentStoreId!==null,baseline:s.baseline,pending:s.pending,latest:s.latest};
 });}
 return {inspect,head,workspaceState,enrollBaseline:(request,read,scan,interrupt)=>{
  const r=structuredClone(request);return advance(h=>j.enrollBaseline(r,read,scan,h),interrupt,1,r.images.map(t=>t.content));
 },reconcile:(request,read,interrupt)=>{
  const r=structuredClone(request);return advance(h=>j.reconcile(r,read,h),interrupt,2,r.images.flatMap(t=>[t.before,t.after]));
 },prepare:(plan,read,interrupt,expectedHead=null,trace)=>{
  const p=structuredClone(plan);return advance(()=>j.prepare(p,read),interrupt,1,p.targets.flatMap(t=>[t.before,t.after]),expectedHead,trace);
 },finish:(grant,read,interrupt,trace)=>advance(()=>j.finish(grant,read),interrupt,1,[],null,trace),close(){
  if(active)throw Error("Witness busy");
  if(!closed){closed=true;try{j.close();}finally{db.close();}}
 }};
}
