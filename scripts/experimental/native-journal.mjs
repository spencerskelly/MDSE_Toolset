/* Experimental native SQLite journal: synthetic fixtures only.
 * Does not modify targets, authorize production writes, or recover by replay.
 * All callers must use the same journal; external writers are not excluded. */
import {DatabaseSync} from "node:sqlite";
import {randomBytes} from "node:crypto";
import {mkdtempSync,writeFileSync,readFileSync,lstatSync,realpathSync,openSync,closeSync} from "node:fs";
import {tmpdir} from "node:os";
import {join,dirname,basename} from "node:path";
import {inspectRecoveryLedger,recoveryIntentHash,recoveryHash,pathKey} from "./recovery-ledger.mjs";
import {publicationPathProblems} from "../../tools/core/src/publication_scope.ts";
import {classifyChanges,proposeReconciliation} from "./external-change-review.mjs";
const marker="MDSE native journal fixture v1";
const schema=[
 "CREATE TABLE enrollment (vault TEXT PRIMARY KEY, schema INTEGER NOT NULL CHECK(schema=1), lineage TEXT NOT NULL UNIQUE, contentStoreId TEXT, serviceRequired INTEGER NOT NULL CHECK(serviceRequired IN (0,1))) STRICT",
 "CREATE TABLE intents (seq INTEGER PRIMARY KEY CHECK(seq>0), id TEXT NOT NULL UNIQUE, payload TEXT NOT NULL, digest TEXT NOT NULL, owner TEXT NOT NULL, actor TEXT NOT NULL, context TEXT NOT NULL, at TEXT NOT NULL) STRICT",
 "CREATE TABLE images (seq INTEGER NOT NULL REFERENCES intents(seq), ordinal INTEGER NOT NULL, path TEXT NOT NULL, before BLOB, after BLOB, PRIMARY KEY(seq,ordinal)) STRICT",
 "CREATE TABLE receipts (seq INTEGER PRIMARY KEY REFERENCES intents(seq), payload TEXT NOT NULL, digest TEXT NOT NULL) STRICT",
 "CREATE TABLE reconciliations (seq INTEGER PRIMARY KEY REFERENCES receipts(seq), payload TEXT NOT NULL, digest TEXT NOT NULL) STRICT",
 "CREATE TABLE initial_baseline (singleton INTEGER PRIMARY KEY CHECK(singleton=1), payload TEXT NOT NULL, digest TEXT NOT NULL) STRICT",
 "CREATE TABLE baseline_images (singleton INTEGER NOT NULL REFERENCES initial_baseline(singleton), ordinal INTEGER NOT NULL, path TEXT NOT NULL UNIQUE, content BLOB, PRIMARY KEY(singleton,ordinal)) STRICT",
 ...["enrollment","intents","images","receipts","reconciliations","initial_baseline","baseline_images"].flatMap(table=>["UPDATE","DELETE"].map(action=>"CREATE TRIGGER "+table+"_"+action.toLowerCase()+" BEFORE "+action+" ON "+table+" BEGIN SELECT RAISE(ABORT,'immutable journal'); END"))
];
const maxBytes=64*1024*1024, maxTargets=25000, maxEntries=10000;
const bytes=v=>v===null?null:v instanceof Uint8Array?Buffer.from(v):(()=>{throw Error("Expected binary image or absence");})();
const hash=v=>v===null?null:recoveryHash(v);
const validId=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{8,128}$/.test(v);
function checkRoot(root){
 const dir=realpathSync.native(root),temp=realpathSync.native(tmpdir());
 if(dirname(dir)!==temp||!basename(dir).startsWith("mdse-native-ledger-")||lstatSync(root).isSymbolicLink())throw Error("Synthetic temporary fixture required");
 const p=join(dir,"fixture.marker"),st=lstatSync(p);
 if(!st.isFile()||st.isSymbolicLink()||readFileSync(p,"utf8")!==marker)throw Error("Synthetic marker required");
 return dir;
}
function configure(db){
 db.exec("PRAGMA foreign_keys=ON; PRAGMA busy_timeout=0; PRAGMA synchronous=EXTRA;");
 if(db.prepare("PRAGMA journal_mode").get().journal_mode!=="delete"||db.prepare("PRAGMA synchronous").get().synchronous!==3||db.prepare("PRAGMA foreign_keys").get().foreign_keys!==1)throw Error("Unsupported journal configuration");
}
export function provisionSyntheticJournal(vaultId,contentStoreId=null,serviceRequired=false){
 if(serviceRequired&&contentStoreId===null)throw Error("Service enrollment requires content storage");
 if(contentStoreId!==null&&!/^[a-f0-9]{64}$/.test(contentStoreId))throw Error("Invalid content store binding");
 if(!validId(vaultId))throw Error("Invalid vault identity");
 const root=mkdtempSync(join(tmpdir(),"mdse-native-ledger-"));
 writeFileSync(join(root,"fixture.marker"),marker,{flag:"wx"});
 const p=join(root,"journal.sqlite");closeSync(openSync(p,"wx",0o600));
 const db=new DatabaseSync(p);
 try{
  db.exec("PRAGMA journal_mode=DELETE;");configure(db);
  db.exec("BEGIN IMMEDIATE");
  for(const sql of schema)db.exec(sql);
  db.prepare("INSERT INTO enrollment VALUES(?,1,?,?,?)").run(vaultId,randomBytes(32).toString("hex"),contentStoreId,serviceRequired?1:0);
  db.exec("COMMIT");
 }finally{db.close();}
 return root;
}
function validateDb(db,vaultId){
 const actual=db.prepare("SELECT sql FROM sqlite_schema WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%'").all().map(x=>x.sql).sort();
 const expected=schema.slice().sort();
 if(JSON.stringify(actual)!==JSON.stringify(expected))throw Error("Unexpected journal schema");
 const rows=db.prepare("SELECT vault,schema,lineage,contentStoreId,serviceRequired FROM enrollment").all();
 if(rows.length!==1||rows[0].vault!==vaultId||rows[0].schema!==1||!/^[a-f0-9]{64}$/.test(rows[0].lineage)||(rows[0].contentStoreId!==null&&!/^[a-f0-9]{64}$/.test(rows[0].contentStoreId)))throw Error("Journal enrollment mismatch");
 if(db.prepare("PRAGMA integrity_check").all().some(r=>r.integrity_check!=="ok")||db.prepare("PRAGMA foreign_key_check").all().length)throw Error("Journal integrity check failed");
}
export function openSyntheticJournal(root,vaultId){
 if(!validId(vaultId))throw Error("Invalid vault identity");
 const p=join(checkRoot(root),"journal.sqlite"),st=lstatSync(p);
 if(!st.isFile()||st.isSymbolicLink())throw Error("Pre-provisioned journal required");
 const db=new DatabaseSync(p);
 try{configure(db);validateDb(db,vaultId);}catch(e){db.close();throw e;}
 let active=false,closed=false;
 async function transaction(mode,fn){
  if(closed||active)throw Error("Journal connection busy or closed");
  active=true;let begun=false;
  try{db.exec("BEGIN "+mode);begun=true;const result=await fn();db.exec("COMMIT");begun=false;return result;}
  catch(e){if(begun)try{db.exec("ROLLBACK");}catch{/* original failure retained; connection closed below */ try{db.close();}finally{closed=true;}}throw e;}
  finally{active=false;}
 }
 function enrolled(){
  const row=db.prepare("SELECT payload,digest FROM initial_baseline WHERE singleton=1").get();
  if(!row)return null;
  const e=JSON.parse(row.payload);
  if(recoveryHash(row.payload)!==row.digest||e.schema!==1||e.vaultId!==vaultId||e.kind!=="initial-observation"||!validId(e.id)||!Array.isArray(e.targets)||!e.targets.length||e.targets.length>maxTargets)throw Error("Invalid initial baseline evidence");
  const imgs=db.prepare("SELECT ordinal,path,content FROM baseline_images ORDER BY ordinal").all();
  if(imgs.length!==e.targets.length||imgs.some((v,i)=>v.ordinal!==i||v.path!==e.targets[i].path||hash(v.content)!==e.targets[i].hash))throw Error("Initial baseline image mismatch");
  return {e,digest:row.digest,targets:e.targets};
 }
 const initial=()=>enrolled()?.targets??[];
 function snapshot(){
  validateDb(db,vaultId);enrolled();
  const count=db.prepare("SELECT count(*) AS n FROM intents").get().n;
  if(count>maxEntries)throw Error("Prototype journal inspection limit exceeded");
  const rows=db.prepare("SELECT i.*,r.payload AS receipt,r.digest AS receiptDigest FROM intents i LEFT JOIN receipts r ON r.seq=i.seq ORDER BY i.seq").all();
  return rows.map(r=>{
   const i=JSON.parse(r.payload);
   if(i.seq!==r.seq||i.id!==r.id||i.vaultId!==vaultId||recoveryIntentHash(i)!==r.digest||!/^[a-f0-9]{64}$/.test(r.owner)||typeof r.actor!=="string"||!r.actor||typeof r.context!=="string"||!r.context||!Number.isFinite(Date.parse(r.at)))throw Error("Invalid persisted intent");
   const imgs=db.prepare("SELECT ordinal,path,before,after FROM images WHERE seq=? ORDER BY ordinal").all(r.seq);
   if(imgs.length!==i.targets.length||imgs.some((v,n)=>v.ordinal!==n||v.path!==i.targets[n].path||hash(v.before)!==i.targets[n].before||hash(v.after)!==i.targets[n].after))throw Error("Persisted image mismatch");
   if(r.receipt!==null&&recoveryHash(r.receipt)!==r.receiptDigest)throw Error("Persisted receipt mismatch");
   const reconciliation=db.prepare("SELECT payload,digest FROM reconciliations WHERE seq=?").get(r.seq);
   if(reconciliation){
    const e=JSON.parse(reconciliation.payload);
    if(recoveryHash(reconciliation.payload)!==reconciliation.digest||e.schema!==1||e.operationId!==i.id||e.intentHash!==r.digest||!r.receipt||e.proposal?.vaultId!==vaultId||e.proposal?.authorizesWrite!==false||e.proposal?.state!=="proposal-only"||e.proposal?.decisions?.length!==i.targets.length||e.proposal.decisions.some((x,n)=>x.path!==i.targets[n].path||x.choice!=="propose-accept")||JSON.parse(r.receipt).reconciliationHash!==reconciliation.digest)throw Error("Persisted reconciliation mismatch");
   }else if(r.receipt&&JSON.parse(r.receipt).reconciliationHash!==undefined)throw Error("Missing reconciliation evidence");
   return {intent:i,receipt:r.receipt===null?null:JSON.parse(r.receipt)};
  });
 }
 const observe=readBytes=>async path=>hash(bytes(await readBytes(path)));
 async function inspect(readBytes){
  try{return await transaction("DEFERRED",async()=>inspectRecoveryLedger({vaultId,initial:initial(),entries:snapshot(),readHash:observe(readBytes)}));}
  catch(e){return {state:"blocked",issues:[String(e.message??e)],pending:null,targets:[]};}
 }
 async function prepare({id,actor,context,targets},readBytes){
  if(!validId(id)||typeof actor!=="string"||!actor.trim()||actor.length>128||typeof context!=="string"||!context.trim()||context.length>2048||!Array.isArray(targets)||!targets.length||targets.length>maxTargets)throw Error("Invalid operation metadata");
  let total=0;const images=targets.map(t=>{
   const before=bytes(t.before),after=bytes(t.after);total+=(before?.length??0)+(after?.length??0);
   if(total>maxBytes)throw Error("Prototype image limit exceeded");
   return {path:t.path,before,after};
  });
  const owner=randomBytes(32).toString("hex");
  const prepared=await transaction("IMMEDIATE",async()=>{
   const entries=snapshot();
   const binding=db.prepare("SELECT serviceRequired FROM enrollment").get(),base=enrolled();
   if(binding.serviceRequired&&!base)throw Error("Mandatory initial enrollment required");
   if(binding.serviceRequired&&images.some(t=>publicationPathProblems(t.path,base.e.scope).length))throw Error("Target outside enrolled scope");
   const prior=await inspectRecoveryLedger({vaultId,initial:initial(),entries,readHash:observe(readBytes)});
   if(prior.state!=="consistent")throw Error("Prior recovery blocks preparation: "+prior.issues[0]);
   const intent={schema:1,vaultId,seq:entries.length+1,id,targets:images.map(t=>({path:t.path,before:hash(t.before),after:hash(t.after)}))};
   const digest=recoveryIntentHash(intent);
   // Validate continuity, duplicate identities and observed preimages with the shared contract.
   const review=await inspectRecoveryLedger({vaultId,initial:initial(),entries:[...entries,{intent,receipt:null}],readHash:observe(readBytes)});
   if(review.pending?.state!=="before"||review.issues.length!==1)throw Error("Stale or invalid preparation");
   db.prepare("INSERT INTO intents VALUES(?,?,?,?,?,?,?,?)").run(intent.seq,id,JSON.stringify(intent),digest,recoveryHash(owner),actor,context,new Date().toISOString());
   const insert=db.prepare("INSERT INTO images VALUES(?,?,?,?,?)");
   for(const [n,t] of images.entries())insert.run(intent.seq,n,t.path,t.before,t.after);
   const saved=snapshot().at(-1);if(!saved||recoveryIntentHash(saved.intent)!==digest||saved.receipt!==null)throw Error("Intent readback failed");
   return {id,seq:intent.seq,digest};
  });
  // No grant until SQLite COMMIT returned. Re-open a read transaction to verify persistence.
  await transaction("DEFERRED",async()=>{
   const saved=snapshot().at(-1);
   if(!saved||saved.intent.id!==prepared.id||recoveryIntentHash(saved.intent)!==prepared.digest||saved.receipt!==null)throw Error("Committed intent cannot be verified");
  });
  return {...prepared,owner};
 }
 async function finish(grant,readBytes){
  if(!grant||typeof grant.owner!=="string"||!/^[a-f0-9]{64}$/.test(grant.owner))throw Error("Explicit original writer grant required");
  const receipt=await transaction("IMMEDIATE",async()=>{
   const entries=snapshot(),last=entries.at(-1),i=last?.intent;
   if(!i||last.receipt!==null||i.id!==grant.id||i.seq!==grant.seq||recoveryIntentHash(i)!==grant.digest)throw Error("Grant does not match pending intent");
   if(db.prepare("SELECT owner FROM intents WHERE seq=?").get(i.seq).owner!==recoveryHash(grant.owner))throw Error("Writer grant mismatch");
   const review=await inspectRecoveryLedger({vaultId,initial:initial(),entries,readHash:observe(readBytes)});
   if(review.pending?.state!=="after"||review.issues.length!==1)throw Error("Target verification incomplete; preserve intent");
   const receipt={schema:1,id:i.id,intentHash:grant.digest,state:"completed",verified:i.targets.map(t=>({path:t.path,hash:t.after}))};
   const payload=JSON.stringify(receipt);
   db.prepare("INSERT INTO receipts VALUES(?,?,?)").run(i.seq,payload,recoveryHash(payload));
   if(JSON.stringify(snapshot().at(-1)?.receipt)!==payload)throw Error("Receipt readback failed");
   return receipt;
  });
  await transaction("DEFERRED",async()=>{
   const saved=snapshot().find(r=>r.intent.seq===grant.seq);
   if(JSON.stringify(saved?.receipt)!==JSON.stringify(receipt))throw Error("Committed receipt cannot be verified");
  });
  return receipt;
 }
 /* Synthetic adoption only: no target mutation. The prior baseline must be
  * witnessed by the journal, rather than asserted by the proposal. */
 async function reconcile({id,proposal,fresh,images,attestation},readBytes,expectedHead){
  if(!validId(id)||!Array.isArray(images)||!images.length||images.length>maxTargets||fresh?.lineageHead!==expectedHead||fresh?.vaultId!==vaultId)throw Error("Invalid reconciliation request");
  const input=structuredClone(fresh),p=structuredClone(proposal),proof=structuredClone(attestation);
  const classified=classifyChanges(input),rebuilt=proposeReconciliation(classified,input,p);
  if(JSON.stringify(rebuilt)!==JSON.stringify(p)||p.decisions.some(x=>x.choice!=="propose-accept"))throw Error("Every governed change must be explicitly proposed for acceptance");
  // Synthetic attestation contract, NOT real identity/authorization verification.
  if(proof?.scope!=="synthetic-reconciliation"||proof.proposalHash!==p.fingerprint||proof.validationFingerprint!==p.validationFingerprint||typeof proof.reviewer!=="string"||!proof.reviewer.trim()||typeof proof.sourceEvidenceHash!=="string"||!/^[a-f0-9]{64}$/.test(proof.sourceEvidenceHash))throw Error("Explicit bound synthetic attestation required");
  const rows=classified.rows.filter(x=>x.state==="review");
  let total=0;
  const retained=images.map(t=>{const before=bytes(t.before),after=bytes(t.after);total+=(before?.length??0)+(after?.length??0);if(total>maxBytes)throw Error("Image limit exceeded");return {path:t.path,before,after};});
  if(retained.length!==rows.length||retained.some((t,n)=>t.path!==rows[n].path||hash(t.before)!==rows[n].before||hash(t.after)!==rows[n].after))throw Error("Full images do not match reviewed change");
  return transaction("IMMEDIATE",async()=>{
   const entries=snapshot();
   if(entries.some(x=>x.receipt===null))throw Error("Unresolved intent blocks reconciliation");
   const enrolledBaseline=enrolled();
   if(db.prepare("SELECT serviceRequired FROM enrollment").get().serviceRequired&&!enrolledBaseline)throw Error("Mandatory initial enrollment required");
   if(enrolledBaseline&&retained.some(t=>publicationPathProblems(t.path,enrolledBaseline.e.scope).length))throw Error("Target outside enrolled scope");
   if(enrolledBaseline&&input.baselineId!==enrolledBaseline.digest)throw Error("Initial baseline identity mismatch");
   const latest=new Map(initial().map(t=>[t.path,t.hash]));
   for(const row of entries)for(const v of row.receipt.verified)latest.set(v.path,v.hash);
   // All governed observations must be anchored already. Initial enrollment
   // of untracked paths is a separate workflow, not implicit adoption.
   const baseline=new Map(input.baseline.map(x=>[x.path,x.hash]));
   if(retained.some(t=>!latest.has(t.path)||latest.get(t.path)!==hash(t.before)))throw Error("Unwitnessed or mismatched prior baseline");
   for(const [path,value] of latest)if(!baseline.has(path)||baseline.get(path)!==value)throw Error("Incomplete or mismatched journal baseline");
   // Verify the entire supplied current inventory against real callback bytes,
   // including unchanged paths; any inaccessible or unlisted witnessed path holds.
   for(const row of input.current)if(await observe(readBytes)(row.path)!==row.hash)throw Error("Current inventory changed: "+row.path);
   const intent={schema:1,vaultId,seq:entries.length+1,id,targets:retained.map(t=>({path:t.path,before:hash(t.before),after:hash(t.after)}))};
   const digest=recoveryIntentHash(intent);
   const pending=await inspectRecoveryLedger({vaultId,initial:initial(),entries:[...entries,{intent,receipt:null}],readHash:observe(readBytes)});
   if(pending.pending?.state!=="after"||pending.issues.length!==1)throw Error("Current targets or prior history cannot be reconciled");
   const evidence={schema:1,operationId:id,intentHash:digest,proposal:p,classification:classified,attestation:proof};
   const payload=JSON.stringify(evidence),evidenceHash=recoveryHash(payload);
   const receipt={schema:1,id,intentHash:digest,state:"completed",verified:intent.targets.map(t=>({path:t.path,hash:t.after})),reconciliationHash:evidenceHash};
   db.prepare("INSERT INTO intents VALUES(?,?,?,?,?,?,?,?)").run(intent.seq,id,JSON.stringify(intent),digest,recoveryHash(randomBytes(32)),p.actor,"External reconciliation; no target mutation",new Date().toISOString());
   const insert=db.prepare("INSERT INTO images VALUES(?,?,?,?,?)");
   for(const [index,t] of retained.entries())insert.run(intent.seq,index,t.path,t.before,t.after);
   const encoded=JSON.stringify(receipt);
   db.prepare("INSERT INTO receipts VALUES(?,?,?)").run(intent.seq,encoded,recoveryHash(encoded));
   db.prepare("INSERT INTO reconciliations VALUES(?,?,?)").run(intent.seq,payload,evidenceHash);
   const saved=snapshot();
   const result=await inspectRecoveryLedger({vaultId,initial:initial(),entries:saved,readHash:observe(readBytes)});
   if(result.state!=="consistent")throw Error("Reconciliation readback failed");
   return {state:"reconciled-synthetic",seq:intent.seq,id,evidenceHash,authorizesWrite:false,releasesProduct:false};
  });
 }
 // Capture an observed starting point, not a fabricated create transaction.
 // Synthetic caller supplies a complete scoped scan and independent byte reads.
 async function enrollBaseline({id,actor,reason,sourceFingerprint,policy,images,expectedLineageHead,attestation},readBytes,scanPaths,expectedHead){
  if(!validId(id)||typeof actor!=="string"||!actor.trim()||actor.length>128||typeof reason!=="string"||!reason.trim()||reason.length>1000||typeof sourceFingerprint!=="string"||!/^[a-f0-9]{64}$/.test(sourceFingerprint)||typeof expectedHead!=="string"||!/^[a-f0-9]{64}$/.test(expectedHead)||expectedLineageHead!==expectedHead||!Array.isArray(images)||!images.length||images.length>maxTargets||typeof scanPaths!=="function")throw Error("Invalid baseline enrollment request");
  if(!policy||!Array.isArray(policy.roots)||!policy.roots.length||!Array.isArray(policy.extensions)||!policy.extensions.length||policy.extensions.some(x=>typeof x!=="string"||!/^\.[a-z0-9]+$/.test(x)))throw Error("Explicit enrollment scope required");
  const scope={roots:[...policy.roots].sort(),extensions:[...policy.extensions].sort()};
  scope.roots.forEach(pathKey);
  let total=0;const seen=new Set();
  const retained=images.map(t=>{
   const k=pathKey(t.path);if(seen.has(k)||publicationPathProblems(t.path,scope).length)throw Error("Duplicate, unsafe or out-of-scope baseline path");seen.add(k);
   const content=bytes(t.content);total+=content?.length??0;if(total>maxBytes)throw Error("Baseline image limit exceeded");
   return {path:t.path,content};
  }).sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
  const data={schema:1,kind:"initial-observation",id,vaultId,actor,reason:reason.trim(),sourceFingerprint,lineageHead:expectedHead,scope,targets:retained.map(t=>({path:t.path,hash:hash(t.content)}))};
  const proposalHash=recoveryHash(JSON.stringify(data));
  // Synthetic attestation is explicitly not an authenticated human approval.
  if(attestation?.scope!=="synthetic-enrollment"||attestation.proposalHash!==proposalHash||typeof attestation.reviewer!=="string"||!attestation.reviewer.trim())throw Error("Bound synthetic enrollment attestation required");
  const evidence={...data,attestation:{scope:attestation.scope,proposalHash,reviewer:attestation.reviewer}};
  const payload=JSON.stringify(evidence),digest=recoveryHash(payload);
  const expectedPresent=retained.filter(t=>t.content!==null).map(t=>t.path);
  async function verify(){
   const paths=await scanPaths(scope);
   if(!Array.isArray(paths)||paths.length!==expectedPresent.length||JSON.stringify([...paths].sort())!==JSON.stringify(expectedPresent))throw Error("Incomplete or changed scoped inventory");
   for(const t of retained)if(await observe(readBytes)(t.path)!==hash(t.content))throw Error("Baseline content changed: "+t.path);
  }
  return transaction("IMMEDIATE",async()=>{
   const entries=snapshot();
   if(entries.length||enrolled())throw Error("Initial baseline already exists or journal has history");
   await verify();
   db.prepare("INSERT INTO initial_baseline VALUES(1,?,?)").run(payload,digest);
   const insert=db.prepare("INSERT INTO baseline_images VALUES(1,?,?,?)");
   for(const [i,t] of retained.entries())insert.run(i,t.path,t.content);
   if(enrolled()?.digest!==digest)throw Error("Baseline evidence readback failed");
   await verify();
   return {state:"enrolled-synthetic",baselineId:digest,targets:retained.length,authorizesWrite:false,releasesProduct:false};
  });
 }
 async function lineageSnapshot(){
  return transaction("DEFERRED",async()=>{
   const entries=snapshot(); // validate full images, schema, stored hashes and enrollment
   const {lineage,contentStoreId,serviceRequired}=db.prepare("SELECT lineage,contentStoreId,serviceRequired FROM enrollment").get();
   const events=[];
   const base=enrolled();if(base)events.push(recoveryHash(JSON.stringify(["initial-baseline",base.digest])));
   for(const r of db.prepare("SELECT * FROM intents ORDER BY seq").all()){
    events.push(recoveryHash(JSON.stringify(["intent",r.seq,r.id,r.payload,r.digest,r.owner,r.actor,r.context,r.at])));
    const receipt=db.prepare("SELECT payload,digest FROM receipts WHERE seq=?").get(r.seq);
    if(receipt)events.push(recoveryHash(JSON.stringify(["receipt",r.seq,receipt.payload,receipt.digest])));
   }
   // References derive from validated complete journal images. Their hashes
   // are already bound by intent/baseline digests in the witnessed chain.
   const refs=new Map();
   if(contentStoreId!==null){
    const add=value=>{if(value!==null){const hash=recoveryHash(value);refs.set(hash,{hash,size:value.length});}};
    for(const row of db.prepare("SELECT content FROM baseline_images").iterate())add(row.content);
    for(const row of db.prepare("SELECT before,after FROM images").iterate()){add(row.before);add(row.after);}
   }
   const latest=new Map((base?.targets??[]).map(t=>[t.path,t.hash]));
   for(const row of entries)if(row.receipt)for(const t of row.receipt.verified)latest.set(t.path,t.hash);
   return {vaultId,lineage,contentStoreId,serviceRequired,baseline:base?{id:base.digest,scope:base.e.scope,sourceFingerprint:base.e.sourceFingerprint}:null,pending:entries.some(r=>r.receipt===null),latest:[...latest].map(([path,hash])=>({path,hash})),events,refs:[...refs.values()].sort((a,b)=>a.hash.localeCompare(b.hash))};
  });
 }
 return {inspect,prepare,finish,reconcile,enrollBaseline,lineageSnapshot,close(){if(active)throw Error("Journal connection busy");if(!closed){db.close();closed=true;}}};
}
