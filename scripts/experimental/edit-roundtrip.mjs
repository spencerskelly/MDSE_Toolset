#!/usr/bin/env node
// Provider-neutral review-only edit exchange. No vault reads/writes or change authorization.
import fs from "node:fs";
import path from "node:path";
import {createHash,randomUUID} from "node:crypto";
import {pathToFileURL} from "node:url";
const schema="mdse-edit-roundtrip/0.1";
const fail=(ok,msg)=>{if(!ok)throw Error(msg);};
const hash=x=>createHash("sha256").update(x).digest("hex");
const json=v=>JSON.stringify(v,null,2)+"\n";
const read=p=>JSON.parse(fs.readFileSync(p,"utf8"));
const scalar=v=>v===null||typeof v==="string"||typeof v==="boolean"||typeof v==="number"&&Number.isFinite(v);
const token=v=>typeof v==="string"&&/^[A-Za-z0-9_-][A-Za-z0-9_.:-]{0,159}$/.test(v);
const valueEqual=(a,b)=>Object.is(a,b)||a===b;
const fieldId=r=>json([r.uid,r.field]);
const types=new Set(["routine","controlled","review"]);
const validateRecords=rows=>{
 fail(Array.isArray(rows)&&rows.length>0&&rows.length<=20000,"Expected 1–20000 mapped records");
 const m=new Map();for(const r of rows){
  fail(r&&Object.keys(r).every(k=>["uid","field","revision","value","impact"].includes(k))&&token(r.uid)&&token(r.field)&&(r.revision===null||token(r.revision))&&scalar(r.value)&&types.has(r.impact),"Invalid mapped record");
  fail(!m.has(fieldId(r)),"Duplicate mapped field");m.set(fieldId(r),r);
 }return m;
};
const escapeCsv=s=>'"'+String(s).replaceAll('"','""')+'"';
export const editCsv=rows=>rows.map(row=>row.map(escapeCsv).join(",")).join("\r\n")+"\r\n";
export const EDIT_HEADER=["record","uid","field","revision","operation","value"];
// Text prefix prevents Excel from executing formulas or modifying leading zeros.
// A numeric/boolean value is separately typed by its prefix. Blank never means clear.
function encodeValue(v){return v===null?"null:":typeof v==="string"?"text:"+v:typeof v==="boolean"?"bool:"+v:"number:"+v;}
function decodeValue(v){
 if(v==="null:")return null;
 if(v.startsWith("text:"))return v.slice(5);
 if(v==="bool:true"||v==="bool:false")return v==="bool:true";
 if(/^number:-?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(v)&&Number.isFinite(Number(v.slice(7))))return Number(v.slice(7));
 throw Error("Invalid typed value; use text:, number:, bool: or null:");
}
export function parseEditCsv(s){
 fail(typeof s==="string"&&s.length<=20*1024*1024,"CSV too large");
 s=s.replace(/^\uFEFF/,"");const rows=[];let row=[],cell="",quoted=false,after=false;
 for(let i=0;i<s.length;i++){const c=s[i];
  if(quoted){if(c==='"'){if(s[i+1]==='"'){cell+='"';i++;}else{quoted=false;after=true;}}else cell+=c;continue;}
  if(after&&c!==","&&c!=="\r"&&c!=="\n")throw Error("Invalid CSV quote");
  if(c==='"'){fail(cell===""&&!after,"Invalid CSV quote");quoted=true;}
  else if(c===","){row.push(cell);cell="";after=false;}
  else if(c==="\r"||c==="\n"){if(c==="\r"&&s[i+1]==="\n")i++;row.push(cell);rows.push(row);row=[];cell="";after=false;}
  else cell+=c;
 }
 fail(!quoted,"Unclosed CSV quote");if(row.length||cell||after){row.push(cell);rows.push(row);}
 fail(rows.length>0&&json(rows[0])===json(EDIT_HEADER),"Unexpected CSV header");
 return rows.slice(1);
}
export function makeEditExport({vaultId,actor,records},sessionId=randomUUID(),at=new Date().toISOString()){
 fail(token(vaultId)&&token(actor)&&token(sessionId)&&typeof at==="string"&&Number.isFinite(Date.parse(at)),"Invalid export identity");
 validateRecords(records);
 const mapped=records.map((r,i)=>({record:"R"+(i+1),...r}));
 const body={schema,sessionId,vaultId,actor,at,records:mapped};
 const baseline={...body,sha256:hash(json(body))};
 return {baseline,workingCsv:editCsv([EDIT_HEADER,...mapped.map(r=>[r.record,"uid:"+r.uid,"field:"+r.field,r.revision===null?"unknown:":"revision:"+r.revision,"keep",encodeValue(r.value)])])};
}
export function previewEditedCsv(baseline,workingCsv,current){
 const {sha256,...body}=baseline;
 fail(body.schema===schema&&hash(json(body))===sha256&&body.vaultId===current.vaultId&&token(current.actor),"Baseline or vault mismatch");
 const originals=body.records.map(({record,...r})=>r);validateRecords(originals);
 const m=new Map(body.records.map(r=>[r.record,r]));fail(m.size===body.records.length&&[...m.keys()].every(x=>/^R[1-9]\d*$/.test(x)),"Invalid baseline mapping");
 const present=validateRecords(current.records),seen=new Set(),changes=[];
 for(const row of parseEditCsv(workingCsv)){
  fail(row.length===6&&m.has(row[0])&&!seen.has(row[0]),"Unknown or duplicate row identity");seen.add(row[0]);
  const [record,uid,field,revision,operation,v]=row,before=m.get(record),latest=present.get(fieldId(before));
  fail(uid==="uid:"+before.uid&&field==="field:"+before.field&&revision===(before.revision===null?"unknown:":"revision:"+before.revision),"Read-only row mapping altered");
  fail(["keep","set","clear"].includes(operation),"Operation must be keep, set or clear; removal requires separate proposal");
  // keep ignores no edits: a changed value in keep is staged as an explicit edit.
  const proposed=operation==="clear"?(fail(v==="null:","Clear requires null:"),null):decodeValue(v);
  fail(proposed!==null||before.value===null||operation==="clear","Clearing requires explicit clear operation");
  let state,route="none";
  if(operation==="keep"&&valueEqual(proposed,before.value))state="unchanged";
  else if(valueEqual(proposed,before.value))state="unchanged";
  else if(!latest||latest.revision!==before.revision)state="conflict";
  else if(valueEqual(latest.value,proposed))state="already-current";
  else if(!valueEqual(latest.value,before.value))state="conflict";
  else {state="proposal";route=before.impact==="controlled"||latest.impact==="controlled"?"redline-or-eco":before.impact==="routine"&&latest.impact==="routine"?"routine-review":"impact-review";}
  changes.push({record,uid:before.uid,field:before.field,revision:before.revision,before:before.value,current:latest?latest.value:null,currentExists:!!latest,proposed,state,route});
 }
 // Missing rows are surfaced, never delete; current records beyond scope are untouched.
 for(const r of body.records)if(!seen.has(r.record))changes.push({record:r.record,uid:r.uid,field:r.field,revision:r.revision,before:r.value,state:"missing-row",route:"review"});
 return {schema,sessionId:body.sessionId,vaultId:body.vaultId,actor:current.actor,baselineSha256:sha256,workingSha256:hash(workingCsv),changes,authorizesWrite:false,authorizesRelease:false};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
 try{const [cmd,...a]=process.argv.slice(2);
  if(cmd==="export"&&a.length===2){
   const v=makeEditExport(read(a[0]));const r=path.resolve(a[1]);fs.mkdirSync(r,{mode:0o700});
   fs.writeFileSync(path.join(r,"baseline.json"),json(v.baseline),{flag:"wx",mode:0o600});
   fs.writeFileSync(path.join(r,"working.csv"),v.workingCsv,{flag:"wx",mode:0o600});
  }else if(cmd==="preview"&&a.length===3)console.log(json(previewEditedCsv(read(a[0]),fs.readFileSync(a[1],"utf8"),read(a[2]))));
  else throw Error("Usage: export INPUT.json NEW-PRIVATE-DIR | preview BASELINE.json WORKING.csv CURRENT.json");
 }catch(e){console.error(e.message);process.exitCode=1;}
}
