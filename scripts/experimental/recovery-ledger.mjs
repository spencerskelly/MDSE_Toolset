/* Experimental read-only recovery contract. Node host, no vault or database writes.
 * A committed receipt is historical evidence, not proof of current target bytes.
 * Inputs are ordered records from an independently validated journal snapshot.
 * No production use until storage, identity, enrollment and concurrency are qualified. */
import {createHash} from "node:crypto";
export const recoveryHash=bytes=>createHash("sha256").update(bytes).digest("hex");
const hashOk=h=>h===null||typeof h==="string"&&/^[a-f0-9]{64}$/.test(h);
const idOk=id=>typeof id==="string"&&/^[A-Za-z0-9_-]{8,128}$/.test(id);
const fail=message=>{throw Error(message);};
export function pathKey(path){
 if(typeof path!=="string"||!path||path.length>1024||path!==path.normalize("NFC")||/[\\<>:"|?*\x00-\x1f\x7f]/.test(path))fail("Unsafe target path");
 const parts=path.split("/");
 if(parts.some(p=>!p||p==="."||p===".."||/[. ]$/.test(p)||/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(p)))fail("Unsafe target path");
 return path.normalize("NFKC").toLowerCase();
}
function validateIntent(intent,vaultId,seq){
 if(!intent||intent.schema!==1||intent.vaultId!==vaultId||intent.seq!==seq||!idOk(intent.id)||!Array.isArray(intent.targets)||!intent.targets.length||intent.targets.length>25000)fail("Invalid intent identity or sequence");
 const seen=new Set();
 const targets=intent.targets.map(t=>{
  if(!t||!hashOk(t.before)||!hashOk(t.after)||t.before===t.after)fail("Invalid target witnesses");
  const key=pathKey(t.path);if(seen.has(key))fail("Duplicate or aliased intent target");seen.add(key);
  return {path:t.path,before:t.before,after:t.after};
 });
 return {schema:1,vaultId,seq,id:intent.id,targets};
}
export function recoveryIntentHash(intent){
 if(!idOk(intent?.vaultId)||!Number.isSafeInteger(intent?.seq)||intent.seq<1)fail("Invalid intent identity or sequence");
 return recoveryHash(JSON.stringify(validateIntent(intent,intent.vaultId,intent.seq)));
}
function validateReceipt(receipt,intent){
 if(!receipt||receipt.schema!==1||receipt.id!==intent.id||receipt.intentHash!==recoveryIntentHash(intent)||!["completed","recovered"].includes(receipt.state)||!Array.isArray(receipt.verified))fail("Invalid or mismatched terminal receipt");
 const expected=intent.targets.map(t=>({path:t.path,hash:receipt.state==="completed"?t.after:t.before}));
 if(receipt.verified.length!==expected.length||receipt.verified.some((v,i)=>!v||v.path!==expected[i].path||v.hash!==expected[i].hash))fail("Incomplete or inconsistent terminal receipt");
 return expected;
}
/** Reconstruct only the latest witnessed state per target. Earlier committed
 * postimages may legitimately be superseded by later journaled operations.
 * A missing intent/receipt, discontinuity, alias, read failure or divergence
 * blocks; this function never writes or clears anything. */
export async function inspectRecoveryLedger({vaultId,entries,readHash,initial=[]}){
 const blocked=detail=>({state:"blocked",issues:[detail],pending:null,targets:[]});
 try{
  if(!idOk(vaultId)||!Array.isArray(entries)||entries.length>100000||typeof readHash!=="function")fail("Invalid recovery snapshot");
  const latest=new Map(),ids=new Set();let pending=null;
  if(!Array.isArray(initial)||initial.length>100000)fail("Invalid enrolled baseline");
  for(const t of initial){
   if(!t||!hashOk(t.hash))fail("Invalid enrolled witness");
   const key=pathKey(t.path);
   if(latest.has(key))fail("Duplicate or aliased enrolled target");
   latest.set(key,{path:t.path,hash:t.hash,seq:0,id:"initial-baseline"});
  }
  for(const [i,row] of entries.entries()){
   if(pending)fail("Operation follows unresolved intent");
   const intent=validateIntent(row?.intent,vaultId,i+1);
   if(ids.has(intent.id))fail("Duplicate operation identity");ids.add(intent.id);
   for(const t of intent.targets){
    const old=latest.get(pathKey(t.path));
    if(old&&(old.path!==t.path||old.hash!==t.before))fail("Discontinuous target history or path alias: "+t.path);
   }
   if(row.receipt===null){pending=intent;continue;}
   const expected=validateReceipt(row.receipt,intent);
   for(const t of expected)latest.set(pathKey(t.path),{path:t.path,hash:t.hash,seq:intent.seq,id:intent.id});
  }
  const issues=[],targets=[],pendingKeys=new Set(pending?.targets.map(t=>pathKey(t.path))??[]);
  const read=async path=>{
   try{const hash=await readHash(path);if(!hashOk(hash))fail("Invalid observed witness");return {ok:true,hash};}
   catch{return {ok:false};}
  };
  for(const [key,witness] of latest){
   if(pendingKeys.has(key))continue;
   const observed=await read(witness.path);
   const state=!observed.ok?"held":observed.hash===witness.hash?"matches":"unexpected";
   targets.push({path:witness.path,seq:witness.seq,id:witness.id,state});
   if(state!=="matches")issues.push("Latest completed witness "+state+": "+witness.path);
  }
  let pendingReview=null;
  if(pending){
   const rows=[];
   for(const t of pending.targets){
    const observed=await read(t.path);
    const state=!observed.ok?"held":observed.hash===t.before?"before":observed.hash===t.after?"after":"unexpected";
    rows.push({path:t.path,state});
   }
   const state=rows.some(t=>t.state==="held"||t.state==="unexpected")?"unexpected":rows.every(t=>t.state==="before")?"before":rows.every(t=>t.state==="after")?"after":"mixed";
   pendingReview={id:pending.id,seq:pending.seq,state,targets:rows};
   issues.push("Unresolved intent: "+pending.id+" ("+state+")");
  }
  return {state:issues.length?"blocked":"consistent",issues,pending:pendingReview,targets};
 }catch(e){return blocked(e instanceof Error?e.message:"Invalid recovery snapshot");}
}
