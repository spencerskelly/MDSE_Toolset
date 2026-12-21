#!/usr/bin/env node
// Native XLSX working copy of the existing round-trip contract; private, preview only.
import fs from "node:fs";
import path from "node:path";
import {createHash} from "node:crypto";
import {createRequire} from "node:module";
import {pathToFileURL} from "node:url";
import MDSE from "../../tools/core/src/mdse_core.js";
import {buildIndex} from "../../tools/workbench/src/index.ts";
import {PLM_FIELDS,planSetPartFields} from "../../tools/workbench/src/edit_plm.ts";
import {propertyRead,propertyFrontmatterError,propertyValidate} from "../../tools/core/src/property_fields.ts";
import {workspaceVaultUid} from "../../tools/core/src/workspace_coordination.ts";
import {publicationPathProblems} from "../../tools/core/src/publication_scope.ts";
import {readLocalVault} from "./import-preview.mjs";
import {boundedWorkbook} from "./review-workbook.mjs";
import {makeEditExport,previewEditedCsv,parseEditCsv,editCsv,EDIT_HEADER} from "./edit-roundtrip.mjs";
const {readXlsx}=createRequire(import.meta.url)("../../tools/importer/src/xlsx_reader.js");
const classes=JSON.parse(fs.readFileSync(new URL("../../tools/core/src/classes.json",import.meta.url),"utf8"));
const json=v=>JSON.stringify(v,null,2)+"\n",hash=v=>createHash("sha256").update(v).digest("hex"),check=(x,m)=>{if(!x)throw Error(m);};
const uid=x=>typeof x==="string"&&/^\d{17}[a-z-]{13}$/.test(x);
const token=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(x);
const sha=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const sheet="MDSE edit",limit=32*1024*1024,schema="mdse-local-edit-workbook/0.1";
const repo=fs.realpathSync.native(path.resolve(import.meta.dirname,"../.."));
const inside=(a,b)=>{const r=path.relative(a,b);return r===""||(!path.isAbsolute(r)&&r!==".."&&!r.startsWith(".."+path.sep));};
const separate=(a,b)=>!inside(a,b)&&!inside(b,a);
function safeText(s){
 check(typeof s==="string"&&s.length<=32767&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/.test(s)&&!/_x[\da-f]{4}_/i.test(s)&&!/[\ud800-\udfff]/u.test(s),"Unsupported Excel text; split or use another edit format");
 return s;
}
const xml=s=>safeText(s).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll("\r","&#13;");
const main="http://schemas.openxmlformats.org/spreadsheetml/2006/main",rel="http://schemas.openxmlformats.org/officeDocument/2006/relationships",pkg="http://schemas.openxmlformats.org/package/2006/relationships",ct="http://schemas.openxmlformats.org/package/2006/content-types";
export function encodeEditWorkbook(exchange){
 const rows=[["MDSE baseline",exchange.baseline.sha256],EDIT_HEADER,...parseEditCsv(exchange.workingCsv)];
 const data=rows.map((r,i)=>'<row r="'+(i+1)+'">'+r.map((v,j)=>'<c r="'+String.fromCharCode(65+j)+(i+1)+'" s="1" t="inlineStr"><is><t xml:space="preserve">'+xml(v)+'</t></is></c>').join("")+"</row>").join("");
 check(Buffer.byteLength(data)<limit-10000,"Edit workbook too large; split selection");
 const parts={
 "[Content_Types].xml":'<Types xmlns="'+ct+'"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
 "_rels/.rels":'<Relationships xmlns="'+pkg+'"><Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="xl/workbook.xml"/></Relationships>',
 "xl/workbook.xml":'<workbook xmlns="'+main+'" xmlns:r="'+rel+'"><sheets><sheet name="'+sheet+'" sheetId="1" r:id="rId1"/></sheets></workbook>',
 "xl/_rels/workbook.xml.rels":'<Relationships xmlns="'+pkg+'"><Relationship Id="rId1" Type="'+rel+'/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="'+rel+'/styles" Target="styles.xml"/></Relationships>',
 "xl/styles.xml":'<styleSheet xmlns="'+main+'"><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>',
 "xl/worksheets/sheet1.xml":'<worksheet xmlns="'+main+'"><sheetViews><sheetView workbookViewId="0"><pane ySplit="2" topLeftCell="A3" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="1" width="16" customWidth="1"/><col min="2" max="2" width="42" customWidth="1"/><col min="3" max="5" width="23" customWidth="1"/><col min="6" max="6" width="48" customWidth="1"/></cols><sheetData>'+data+'</sheetData><autoFilter ref="A2:F'+rows.length+'"/></worksheet>'
 };
 const entries=Object.entries(parts).map(([p,s])=>[p,Buffer.from(s)]),bytes=MDSE.zip(entries);MDSE.verifyZip(bytes,entries);
 return Buffer.from(bytes);
}
export async function decodeEditWorkbook(bytes,baseline){
 const formulas=boundedWorkbook(bytes,true,true),wb=await readXlsx(bytes);
 check(formulas.size===1&&formulas.has(sheet)&&![...formulas.values()].some(s=>s.size)&&wb.sheets.length===1&&wb.sheets[0].name===sheet&&!wb.warnings.length,"Expected a single unmodified edit sheet; formulas/hidden rows unsupported");
 const rows=wb.sheets[0].rows;check(rows.length>=2&&rows.length<=20002,"Edit row limit");
 const values=rows.map(r=>{check(!r.hidden&&r.length<=6&&r.every(c=>!c||c.kind==="text"&&!c.struck&&!c.runs?.some(x=>x.strike)),"Only literal unstruck text cells are supported");return Array.from(r,c=>c?safeText(c.v):"");});
 check(values[0].length===2&&values[0][0]==="MDSE baseline"&&values[0][1]===baseline.sha256,"Workbook belongs to a different baseline");
 return editCsv(values.slice(1).filter(r=>r.some(x=>x!=="")));
}
function snapshot(vault,request){
 check(request&&request.schema==="mdse-edit-workbook-request/0.1"&&token(request.actor)&&Array.isArray(request.approvedRoots)&&request.approvedRoots.length>0&&request.approvedRoots.length<=30&&request.approvedRoots.every(r=>typeof r==="string"&&!r.split("/").some(x=>["99_system","_ops"].includes(x.toLowerCase()))&&!publicationPathProblems(r+"/probe.md",{roots:[r],extensions:[".md"]}).length)&&Array.isArray(request.selection)&&request.selection.length>0&&request.selection.length<=20000,"Explicit actor, engineering roots and UID/field selections required");
 const v=readLocalVault(vault),marker=v.files.get(".vault.yaml"),vaultId=workspaceVaultUid(marker);
 check(vaultId,"Initialized vault required");
 const ix=buildIndex(v.files,{classes}),notes=[...ix.notes.values()],seen=new Set(),records=[],identities=[];
 check(ix.duplicates.length===0,"Duplicate model IDs; resolve before editing");
 for(const item of request.selection){
  check(uid(item.uid)&&Array.isArray(item.fields)&&item.fields.length>0&&item.fields.every(k=>PLM_FIELDS.includes(k)),"Only governed native part fields supported");
  const candidates=notes.filter(n=>n.uid===item.uid),n=candidates[0];
  check(candidates.length===1&&!seen.has(item.uid)&&n.type==="Object"&&n.meta.partNumber&&n.id&&!n.issues.length&&!publicationPathProblems(n.path,{roots:request.approvedRoots,extensions:[".md"]}).length,"Ambiguous, invalid or out-of-scope part selection");seen.add(item.uid);
  const content=v.files.get(n.path),rev=n.meta.revision||null;
  check(notes.filter(x=>x.meta.partNumber?.toLowerCase()===n.meta.partNumber.toLowerCase()&&(x.meta.revision||null)?.toLowerCase()===rev?.toLowerCase()).length===1,"Duplicate part identity");
  identities.push({uid:n.uid,id:n.id,partNumber:n.meta.partNumber,revision:rev,path:n.path,noteSha256:v.noteHashes.get(n.path)});
  for(const field of item.fields){
   check(!(["objectType","partCategory"].includes(field)&&rev)&&!propertyFrontmatterError(content,field),"Property unsupported for selected revision or complex YAML");
   const prior=propertyRead(field,n.meta[field]);check(prior.state==="present"||prior.state==="not_recorded","Legacy or unsupported field needs native review");
   records.push({uid:n.uid,field,revision:rev,value:prior.state==="present"?prior.raw:null,impact:"review"});
  }
 }
 return {v,ix,vaultId,actor:request.actor,records,identities,markerSha256:hash(marker)};
}
export function prepareVaultWorkbook(vault,request){
 const s=snapshot(vault,request),exchange=makeEditExport({vaultId:s.vaultId,actor:s.actor,records:s.records});
 const body={schema,request,markerSha256:s.markerSha256,identities:s.identities,baseline:exchange.baseline},session={...body,sessionSha256:hash(json(body))};
 return {session,bytes:encodeEditWorkbook(exchange)};
}
export async function previewVaultWorkbook(vault,session,bytes,actor,reviewedSessionDigest){
 const {sessionSha256,...body}=session;
 check(body.schema===schema&&sha(reviewedSessionDigest)&&sessionSha256===reviewedSessionDigest&&hash(json(body))===sessionSha256&&token(actor),"Original private session digest required");
 const s=snapshot(vault,{...body.request,actor});check(s.markerSha256===body.markerSha256&&s.vaultId===body.baseline.vaultId,"Vault marker or identity changed");
 check(s.identities.every((n,i)=>["uid","id","partNumber","revision"].every(k=>n[k]===body.identities[i]?.[k]))&&s.identities.length===body.identities.length,"Part identity or revision changed; prepare fresh exchange");
 const workingCsv=await decodeEditWorkbook(bytes,body.baseline),p=previewEditedCsv(body.baseline,workingCsv,{vaultId:s.vaultId,actor,records:s.records});
 const groups=new Map(),nativePreviews=[];
 for(const c of p.changes.filter(c=>c.state==="proposal")){
  const g=groups.get(c.uid)??[];g.push(c);groups.set(c.uid,g);
 }
 for(const [id,changes] of groups){
  const n=s.identities.find(n=>n.uid===id),vals={},issues=[];
  for(const c of changes){
   if(c.proposed===""||c.proposed!==null&&propertyValidate(c.field,c.proposed))issues.push("Invalid governed value: "+c.field);
   else vals[c.field]=c.proposed??"";
  }
  // Do not plan a subset of a conflicted note's proposed edits.
  if(p.changes.some(c=>c.uid===id&&["conflict","missing-row"].includes(c.state)))issues.push("Resolve conflicting or missing rows on this part");
  if(!issues.length){const plan=planSetPartFields(s.ix,s.v.files,n.path,vals);issues.push(...plan.problems);if(!issues.length){
    check(plan.writes.length===1&&plan.writes[0].path===n.path&&plan.writes[0].before===s.v.files.get(n.path),"Unexpected native edit plan");
    nativePreviews.push({uid:id,path:n.path,baselineNoteSha256:n.noteSha256,fields:vals,summary:plan.summary,proposedNoteSha256:hash(plan.writes[0].after),route:"impact-review",authorizesVaultWrite:false});
  }}
  for(const c of changes)if(issues.length){c.state="held";c.route="review";c.issues=issues;}
 }
 return {...p,schema:"mdse-local-edit-workbook-preview/0.1",sessionSha256,workbookSha256:hash(bytes),currentIdentities:s.identities,nativePreviews,authorizesVaultWrite:false};
}
export function readPrivate(p,max=limit){const a=path.resolve(p),st=fs.lstatSync(a);check(st.isFile()&&st.size<=max&&fs.realpathSync.native(a)===a,"Select canonical regular private file");const bytes=fs.readFileSync(a),after=fs.lstatSync(a);check(st.size===bytes.length&&st.size===after.size&&st.ino===after.ino&&st.dev===after.dev&&st.mtimeMs===after.mtimeMs&&st.ctimeMs===after.ctimeMs,"File changed during read");return bytes;}
export function privateFolder(vault,p){const a=path.resolve(p),root=fs.realpathSync.native(vault);check(separate(root,a)&&separate(repo,a),"Private exchange folder must be outside vault and repository");return a;}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href)try{
 const [cmd,...a]=process.argv.slice(2);
 if(cmd==="export"&&a.length===3){
  const dir=privateFolder(a[0],a[2]);check(fs.realpathSync.native(path.dirname(dir))===path.dirname(dir),"Use canonical parent directory");
  const r=prepareVaultWorkbook(a[0],JSON.parse(readPrivate(a[1])));fs.mkdirSync(dir,{mode:0o700});
  fs.writeFileSync(path.join(dir,"session.json"),json(r.session),{flag:"wx",mode:0o600});fs.writeFileSync(path.join(dir,"working.xlsx"),r.bytes,{flag:"wx",mode:0o600});console.log(json({sessionSha256:r.session.sessionSha256,authorizesVaultWrite:false}));
 }else if(cmd==="preview"&&a.length===5){
  const dir=privateFolder(a[0],a[1]);check(fs.realpathSync.native(dir)===dir,"Use canonical session directory");
  console.log(json(await previewVaultWorkbook(a[0],JSON.parse(readPrivate(path.join(dir,"session.json"))),readPrivate(a[2]),a[3],a[4])));
 }else throw Error("Usage: export VAULT REQUEST.json NEW-PRIVATE-DIR | preview VAULT SESSION-DIR EDITED.xlsx ACTOR SESSION-DIGEST");
}catch(e){console.error(e.message);process.exitCode=1;}
