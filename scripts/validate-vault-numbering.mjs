// Shared server-side number allocation checks. The existing Workbench
// numbering format and parser remain authoritative; no allocation or repair.
import {NUMBER_POLICY_PATH,NUMBER_REGISTER_PATH,parseNumberPolicy,parseNumberRegister,usedNumbers} from "../tools/workbench/src/numbering.ts";
const start="<!-- MDSE_NUMBER_DATA_START -->",end="<!-- MDSE_NUMBER_DATA_END -->";
const key=s=>s.normalize("NFKC").toUpperCase();
const code=(kind,number)=>kind+":"+key(number);
const validPath=p=>typeof p==="string"&&p.length>0&&p.length<=1024&&p.split("/").every(x=>x&&x!=="."&&x!==".."&&!/[\\<>:"|?*\x00-\x1f\x7f]/.test(x)&&!/[. ]$/.test(x))&&/\.md$/i.test(p);
const partFormat=n=>typeof n==="string"&&/^[1-9]\d{3,7}$/.test(n);
function ecoFormat(n){
 if(typeof n!=="string")return false;
 const m=/^ECO-(\d{2})(\d{2})(\d{2})(?:-(0[2-9]|[1-9]\d{1,3}))?$/.exec(n);
 if(!m)return false;
 const dt=new Date(Date.UTC(2000+Number(m[1]),Number(m[2])-1,Number(m[3])));
 return dt.getUTCFullYear()===2000+Number(m[1])&&dt.getUTCMonth()===Number(m[2])-1&&dt.getUTCDate()===Number(m[3]);
}
function block(text,parse){
 if(text===undefined)return parse(undefined);
 const normalized=text.replace(/\r\n/g,"\n");
 if(normalized.split(start).length!==2||normalized.split(end).length!==2||normalized.indexOf(end)<normalized.indexOf(start))throw Error("Ambiguous numbering data block");
 const data=parse(normalized);
 // Existing Workbench renderer produces canonical JSON. This also rejects
 // duplicate JSON keys and lossy representations rather than choosing a value.
 const payload=normalized.slice(normalized.indexOf(start)+start.length,normalized.indexOf(end)).trim();
 if(payload!==JSON.stringify(data,null,2))throw Error("Noncanonical numbering data block");
 return data;
}
function register(text){
 const rows=block(text,parseNumberRegister),seen=new Set();
 for(const r of rows){
  if(!r||Object.keys(r).some(k=>!["kind","number","path","at","by","status","reason"].includes(k))||
   !["part","eco"].includes(r.kind)||!(r.kind==="part"?partFormat(r.number):ecoFormat(r.number))||
   !validPath(r.path)||typeof r.at!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(r.at)||!Number.isFinite(Date.parse(r.at))||new Date(r.at).toISOString()!==r.at||
   typeof r.by!=="string"||!/^[A-Za-z0-9_-]{3,80}$/.test(r.by)||!["issued","reserved","voided"].includes(r.status)||
   (r.reason!==undefined&&(typeof r.reason!=="string"||r.reason.length>1000||/[\x00-\x1f\x7f]/.test(r.reason)))||
   (r.status==="voided"&&!r.reason?.trim()))throw Error("Invalid allocation row");
  const k=code(r.kind,r.number);if(seen.has(k))throw Error("Duplicate allocation");seen.add(k);
 }
 return rows;
}
function master(n){return n.type==="Object"&&n.subtype==="part"&&n.part&&!n.rev?{kind:"part",number:n.part}:n.type==="Info"&&n.subtype==="change"&&n.eco?{kind:"eco",number:n.eco}:null;}
const sameRow=(a,b)=>["kind","number","path","at","by","status","reason"].every(k=>a[k]===b[k]);
const sameIdentity=(a,b)=>["kind","number","path","at","by"].every(k=>a[k]===b[k]);
/** history contains each introduced commit's exact numbering files (or undefined).
 * Existing unregistered imported masters are not silently allocated; new
 * controlled assignments require a register row. Range changes need separate
 * administrative baseline approval. */
export function validateNumberPublication(baseFiles,headFiles,baseNotes,headNotes,history){
 const problems=[],add=(code,path=NUMBER_REGISTER_PATH,commit)=>problems.push({code,path,...(commit?{commit}:{})});
 let policy,prior,baseRegister;
 const basePolicy=baseFiles.get(NUMBER_POLICY_PATH),baseText=baseFiles.get(NUMBER_REGISTER_PATH);
 try{policy=block(basePolicy,parseNumberPolicy);prior=register(baseText);baseRegister=prior;}catch{add("INVALID_BASE_NUMBERING_RECORD");return {problems,legacyUnregistered:0};}
 let usedPart,usedEco;
 try{usedPart=usedNumbers(baseFiles,"part");usedEco=usedNumbers(baseFiles,"eco");}catch{add("INVALID_BASE_NUMBER_INVENTORY");return {problems,legacyUnregistered:0};}
 let high=Number(policy.partStart)-1;
 for(const n of usedPart)if(partFormat(n)&&n.length===policy.partStart.length&&Number(n)>=Number(policy.partStart)&&Number(n)<=Number(policy.partEnd))high=Math.max(high,Number(n));
 // Explicit first-assignment records are new company numbers, not historical
 // externally supplied identities. Existing holes below the baseline stay consumed.
 const assignedParts=new Set([...headNotes.values()].filter(n=>n.numberingStatus==="Assigned"&&master(n)?.kind==="part").map(n=>n.part));
 let prevText=baseText;
 for(const h of history){
  if(h.policy!==basePolicy)add("NUMBER_POLICY_CHANGE_REQUIRES_ADMIN_BASELINE",NUMBER_POLICY_PATH,h.commit);
  if(h.register===prevText)continue;
  if(h.register===undefined&&prevText!==undefined){add("NUMBER_REGISTER_REMOVED",NUMBER_REGISTER_PATH,h.commit);continue;}
  let rows;
  try{rows=register(h.register);}catch{add("INVALID_NUMBER_REGISTER",NUMBER_REGISTER_PATH,h.commit);continue;}
  if(rows.length<prior.length)add("NUMBER_HISTORY_REMOVED",NUMBER_REGISTER_PATH,h.commit);
  for(let i=0;i<prior.length;i++){
   const a=prior[i],b=rows[i];if(!b||sameRow(a,b))continue;
   if(!sameIdentity(a,b)||!(a.status==="issued"&&b.status==="voided"&&b.reason?.trim()))add("NUMBER_HISTORY_REWRITTEN",NUMBER_REGISTER_PATH,h.commit);
  }
  for(const r of rows.slice(prior.length)){
   const used=r.kind==="part"?usedPart:usedEco,k=key(r.number);
   if(used.has(k))add("NUMBER_ALREADY_CONSUMED",NUMBER_REGISTER_PATH,h.commit);
   used.add(k);
   if(r.kind==="part"){
    const n=Number(r.number);
    if(policy.status!=="approved"||r.number.length!==policy.partStart.length||n<Number(policy.partStart)||n>Number(policy.partEnd))add("NUMBER_OUTSIDE_APPROVED_RANGE",NUMBER_REGISTER_PATH,h.commit);
    if(n<=high)add("PART_NUMBER_NOT_MONOTONIC",NUMBER_REGISTER_PATH,h.commit);
    else if(assignedParts.has(r.number)&&n!==high+1)add("PART_NUMBER_NOT_CONSECUTIVE",NUMBER_REGISTER_PATH,h.commit);
    high=Math.max(high,n);
   }
  }
  prior=rows;prevText=h.register;
 }
 let final;
 try{final=register(headFiles.get(NUMBER_REGISTER_PATH));}catch{add("INVALID_HEAD_NUMBER_REGISTER");return {problems,legacyUnregistered:0};}
 const map=new Map(final.map(r=>[code(r.kind,r.number),r])),oldMap=new Map(baseRegister.map(r=>[code(r.kind,r.number),r]));
 const masters=new Map(),allPart=new Set();
 let legacyUnregistered=0;
 for(const [uid,n] of headNotes){
  const id=master(n),old=baseNotes.get(uid);
  if(n.type==="Object"&&n.subtype==="part"&&n.part){
   const k=code("part",n.part),r=map.get(k);allPart.add(k);
   if(r&&r.status!=="issued")add("CONSUMED_OR_RESERVED_PART_IN_USE",n.path);
  }
  if(!id)continue;
  const k=code(id.kind,id.number),r=map.get(k);masters.set(k,n);
  if(r&&r.status!=="issued")add("NONISSUED_NUMBER_IN_USE",n.path);
  const assigned=n.numberingStatus==="Assigned",inRange=id.kind==="part"&&partFormat(id.number)&&id.number.length===policy.partStart.length&&Number(id.number)>=Number(policy.partStart)&&Number(id.number)<=Number(policy.partEnd);
  const controlled=id.kind==="eco"||assigned||(policy.status==="approved"&&inRange);
  if(!r){
   if(controlled&&(!old||assigned&&old.numberingStatus!=="Assigned"))add("NEW_CONTROLLED_NUMBER_UNREGISTERED",n.path);
   else legacyUnregistered++;
  }
  if(assigned&&(!r||r.status!=="issued")&&!old)add("ASSIGNED_PART_WITHOUT_ISSUE",n.path);
  if(r&&!oldMap.has(k)&&r.status==="issued"&&r.path!==n.path)add("NEW_ALLOCATION_PATH_MISMATCH",n.path);
 }
 for(const r of final){
  const k=code(r.kind,r.number);
  if(r.status==="issued"&&!masters.has(k))add("ISSUED_NUMBER_HAS_NO_MASTER");
  if(r.status!=="issued"&&(masters.has(k)||r.kind==="part"&&allPart.has(k)))add("NONISSUED_NUMBER_STILL_REFERENCED");
 }
 return {problems,legacyUnregistered};
}
