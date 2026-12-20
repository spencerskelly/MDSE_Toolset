// Review-only ERP handoff inventory. No ERP payload, network or writes.
// Input references must be independently retained; no local approval flag
// can turn an engineering disposition into permission to update ERP.
import {createHash} from "node:crypto";
import MDSE from "../tools/core/src/mdse_core.js";
import {prepareReleaseDisposition,readReleaseDisposition} from "./release-disposition.mjs";
import {inspectReleasedDelta,inspectReleasedMarkdown} from "./release-post-merge.mjs";

const ensure=(ok,msg)=>{if(!ok)throw Error(msg);};
const canon=x=>JSON.stringify(x,null,2)+"\n";
const digest=s=>typeof s==="string"&&/^[a-f0-9]{64}$/.test(s);
const hash=x=>createHash("sha256").update("MDSE ERP handoff review inventory v1\0").update(canon(x)).digest("hex");
const scalar=s=>typeof s==="string"&&s.length>0&&s.length<=120&&s===s.trim()&&!/[\x00-\x1f\x7f\ufffd]/.test(s);
const fields=["type","subtype","uid","id","partNumber","revision","cl1","partLifecycle"];
function identity(text){
 if(text===null)return {kind:"absent"};
 if(!text.startsWith("---\n")&&!text.startsWith("---\r\n"))return {kind:"unresolved",reason:"No supported governed frontmatter"};
 try{
  const n=MDSE.parse(text),m=n.meta,lines=n.text.slice(4,n.fmBlockEnd).split("\n");
  for(const k of fields){
   const hits=lines.filter(x=>new RegExp("^\\s*[\"']?"+k+"[\"']?\\s*:","i").test(x));
   if(hits.length>1||hits.length===1&&!hits[0].startsWith(k+":"))throw Error("Ambiguous fields");
  }
  if(typeof m.uid!=="string"||!/^\d{17}[a-z-]{13}$/.test(m.uid)||typeof m.id!=="string"||!/^[A-Z]+-\d{5}$/.test(m.id)||!scalar(m.type))throw Error("Identity unavailable");
  if(m.type!=="Object"||m.subtype!=="part")return {kind:"other-governed",uid:m.uid,type:m.type,subtype:scalar(m.subtype)?m.subtype:""};
  if(!scalar(m.partNumber))throw Error("Part number unavailable");
  const rev=m.revision||m.cl1||"";
  if((m.revision&&m.cl1&&m.revision!==m.cl1)||rev&&!scalar(rev)||m.partLifecycle&&!["proposed","current","obsolete"].includes(m.partLifecycle))throw Error("Ambiguous part identity");
  return {kind:rev?"part-revision":"part-master",uid:m.uid,partNumber:m.partNumber,revision:rev,partLifecycle:m.partLifecycle||null};
 }catch{return {kind:"unresolved",reason:"Unsupported or ambiguous governed identity"};}
}
const isPart=x=>["part-master","part-revision"].includes(x.kind);
function classify(row,ecoPath,ecoUid){
 const {change:c}=row;
 if(!/\.md$/i.test(c.path))return {...c,before:{kind:"not-inspected"},after:{kind:"not-inspected"},review:"external-file-review"};
 const before=identity(row.before),after=identity(row.after);
 let review="model-impact-review";
 if(c.path===ecoPath&&after.kind==="other-governed"&&after.uid===ecoUid&&after.type==="Info"&&after.subtype==="change")review="eco-tracking-review";
 else if(before.kind==="unresolved"||after.kind==="unresolved")review="unresolved-identity";
 else if([before,after].some(x=>x.kind==="other-governed"&&x.type==="Info"&&x.subtype==="change"))review="additional-eco-review";
 else if(isPart(before)||isPart(after)){
  if(before.kind!=="absent"&&after.kind!=="absent"&&(!isPart(before)||!isPart(after)||["kind","uid","partNumber","revision"].some(k=>before[k]!==after[k])))review="part-identity-conflict";
  else review="erp-part-review";
 }
 return {...c,before,after,review};
}
/** Inventory accounts for every endpoint delta entry. It neither claims BOM
 * impact completeness nor decides ERP applicability. Deleted notes never imply
 * ERP deletion; new CL1 notes never imply automatic promotion. */
export function prepareErpHandoffReview(input,dispositionText,dispositionDigest){
 ensure(digest(dispositionDigest),"Independent disposition reference required");
 const d=readReleaseDisposition(dispositionText,dispositionDigest,input);
 const verified=prepareReleaseDisposition({...input,preparedAt:d.preparedAt});
 ensure(verified.text===dispositionText&&verified.sha256===dispositionDigest,"Disposition does not match inspected released scope");
 const {changes}=inspectReleasedDelta(input.repo,d.binding.baseline,d.releasedCommit,d.ecoPath);
 const rows=inspectReleasedMarkdown(input.repo,changes).map(x=>classify(x,d.ecoPath,d.ecoUid)).sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
 ensure(rows.length===d.changeCount,"Incomplete ERP review inventory");
 const counts={};for(const r of rows)counts[r.review]=(counts[r.review]||0)+1;
 const body={schema:1,kind:"erp-handoff-review-inventory",binding:d.binding,ecoNumber:d.ecoNumber,ecoUid:d.ecoUid,releasedCommit:d.releasedCommit,dispositionSha256:dispositionDigest,scopeSha256:d.scopeSha256,policy:d.policy,rows,counts,status:"held-for-authority-and-mapping",erpApplicability:"not-assessed",authorizesRelease:false,authorizesEcoClosure:false,authorizesErpHandoff:false,authorizesErpWrite:false};
 const sha256=hash(body),text=canon({body,sha256});
 ensure(Buffer.byteLength(text)<=4*1024*1024,"ERP review inventory exceeds supported size");
 return {text,sha256};
}
/** Rebuild from independently retained references and trusted pinned Git
 * objects; canonical bytes must match. No external system has been updated. */
export function verifyErpHandoffReview(text,expectedDigest,input,dispositionText,dispositionDigest){
 ensure(typeof text==="string"&&Buffer.byteLength(text)<=4*1024*1024&&digest(expectedDigest),"Invalid ERP inventory bytes or reference");
 const r=prepareErpHandoffReview(input,dispositionText,dispositionDigest);
 ensure(r.sha256===expectedDigest&&r.text===text,"ERP inventory differs from verified release scope");
 return JSON.parse(r.text).body;
}
