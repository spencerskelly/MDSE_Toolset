#!/usr/bin/env node
// Native Word requirement wording exchange; same three-way comparison and native edit planner, no writes.
import fs from "node:fs";
import path from "node:path";
import {createHash} from "node:crypto";
import {pathToFileURL} from "node:url";
import MDSE from "../../tools/core/src/mdse_core.js";
import {buildIndex} from "../../tools/workbench/src/index.ts";
import {planSetRequirementText} from "../../tools/workbench/src/edit.ts";
import {workspaceVaultUid} from "../../tools/core/src/workspace_coordination.ts";
import {publicationPathProblems} from "../../tools/core/src/publication_scope.ts";
import {readLocalVault} from "./import-preview.mjs";
import {boundedOfficeParts} from "./review-workbook.mjs";
import {readPrivate,privateFolder} from "./edit-workbook.mjs";
import {makeEditExport,previewEditedCsv,editCsv,EDIT_HEADER} from "./edit-roundtrip.mjs";
const classes=JSON.parse(fs.readFileSync(new URL("../../tools/core/src/classes.json",import.meta.url),"utf8"));
const hash=x=>createHash("sha256").update(x).digest("hex"),json=x=>JSON.stringify(x,null,2)+"\n",check=(ok,m)=>{if(!ok)throw Error(m);};
const uid=x=>typeof x==="string"&&/^\d{17}[a-z-]{13}$/.test(x),token=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(x),sha=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const schema="mdse-local-edit-word/0.1",w="http://schemas.openxmlformats.org/wordprocessingml/2006/main",rel="http://schemas.openxmlformats.org/officeDocument/2006/relationships",pkg="http://schemas.openxmlformats.org/package/2006/relationships",ct="http://schemas.openxmlformats.org/package/2006/content-types";
function textOK(s){return typeof s==="string"&&s.length<=20000&&!/[\x00-\x09\x0b-\x1f\ufffe\uffff]/.test(s)&&!/[\ud800-\udfff]/u.test(s);}
const esc=s=>{check(textOK(s),"Unsupported Word text");return s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");};
const para=s=>'<w:p><w:r><w:t xml:space="preserve">'+esc(s)+'</w:t></w:r></w:p>';
const cell=s=>'<w:tc>'+s.split("\n").map(para).join("")+'</w:tc>';
const row=(a,b)=>'<w:tr>'+cell(a)+cell(b)+'</w:tr>';
const mapLabel=(r,n)=>[r.record,n.id,"UID: "+r.uid,"Revision: "+(r.revision??"(not recorded)")].join("\n");
const marker=b=>"MDSE requirement working copy | "+b.sha256;
const instruction="Edit the requirement wording only. Keep the identity column intact. Missing rows are not deletions. This working copy is not a released document.";
const header=["Requirement identity (do not edit)","Requirement wording (editable)"];
export function encodeEditWord(session){
 const b=session.baseline;
 const content=para(marker(b))+para(instruction)+'<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/><w:tblBorders><w:top w:val="single" w:sz="4"/><w:left w:val="single" w:sz="4"/><w:bottom w:val="single" w:sz="4"/><w:right w:val="single" w:sz="4"/><w:insideH w:val="single" w:sz="4"/><w:insideV w:val="single" w:sz="4"/></w:tblBorders></w:tblPr><w:tblGrid><w:gridCol w:w="3600"/><w:gridCol w:w="5760"/></w:tblGrid>'+row(...header)+b.records.map(r=>row(mapLabel(r,session.identities.find(n=>n.uid===r.uid)),r.value)).join("")+'</w:tbl><w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr>';
 const parts={
 "[Content_Types].xml":'<Types xmlns="'+ct+'"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
 "_rels/.rels":'<Relationships xmlns="'+pkg+'"><Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="word/document.xml"/></Relationships>',
 "word/document.xml":'<w:document xmlns:w="'+w+'"><w:body>'+content+'</w:body></w:document>'
 };
 const entries=Object.entries(parts).map(([p,s])=>[p,Buffer.from(s)]),bytes=MDSE.zip(entries);MDSE.verifyZip(bytes,entries);
 check(bytes.length<=32*1024*1024,"Word exchange too large");return Buffer.from(bytes);
}
// Small fail-closed reader for generated table shape, not a general DOCX extraction engine.
// XML processing instructions, comments, DTD, non-Word content and unknown structural nodes are held.
function parseDocument(xml){
 const root={name:"#",children:[],text:""},stack=[root];let offset=0,count=0;
 const decode=s=>{check(!/&(?!(?:amp|lt|gt|quot|apos|#[0-9]+|#x[0-9a-fA-F]+);)/.test(s),"Invalid XML entity");return s.replace(/&(amp|lt|gt|quot|apos|#[0-9]+|#x[0-9a-fA-F]+);/g,(_,v)=>v[0]==="#"?String.fromCodePoint(v[1]==="x"?parseInt(v.slice(2),16):Number(v.slice(1))):({amp:"&",lt:"<",gt:">",quot:'"',apos:"'"})[v]);};
 xml=xml.replace(/^\uFEFF?\s*<\?xml[^?]*\?>/,"").replace(/^\s*<\?xml[^?]*\?>/,"");
 for(const m of xml.matchAll(/<(?:"[^"]*"|'[^']*'|[^'"<>])*?>|[^<]+/g)){
  check(m.index===offset&&++count<=400000,"Malformed or oversized Word XML");offset+=m[0].length;
  const t=m[0],parent=stack.at(-1);
  if(!t.startsWith("<")){const v=decode(t);if(parent.name==="w:t")parent.text+=v;else check(!v.trim(),"Unexpected XML text");continue;}
  const close=/^<\/([\w:]+)\s*>$/.exec(t);
  if(close){check(stack.length>1&&stack.pop().name===close[1],"Malformed XML nesting");continue;}
  const start=/^<([\w:]+)([\s\S]*?)(\/?)>$/.exec(t);check(start&&stack.length<=35&&(stack.length===1||! /\bxmlns:w\s*=/.test(start[2])),"Unsupported Word XML");
  const n={name:start[1],attrs:start[2],children:[],text:""};parent.children.push(n);if(!start[3])stack.push(n);
 }
 check(offset===xml.length&&stack.length===1&&root.children.length===1&&root.children[0].name==="w:document"&&root.children[0].attrs.includes('xmlns:w="'+w+'"'),"Unsupported Word document namespace or structure");
 return root.children[0];
}
function only(n,allowed){check(n.children.every(c=>allowed.includes(c.name)),"Unsupported Word content in "+n.name);}
function pText(p){
 only(p,["w:pPr","w:r"]);
 const out=[];
 for(const r of p.children.filter(x=>x.name==="w:r")){
  only(r,["w:rPr","w:t","w:br","w:cr"]);
  for(const x of r.children){
   if(x.name==="w:t"){only(x,[]);out.push(x.text);}
   else if(x.name==="w:br"||x.name==="w:cr"){only(x,[]);check(!/w:type=/.test(x.attrs),"Only ordinary line breaks supported");out.push("\n");}
  }
 }
 const s=out.join("");check(textOK(s),"Unsupported Word wording");return s;
}
function cellText(c){only(c,["w:tcPr","w:p"]);return c.children.filter(p=>p.name==="w:p").map(pText).join("\n");}
export function decodeEditWord(bytes,session){
 let doc=null;
 for(const [p,raw] of boundedOfficeParts(bytes)){
  check(!/vba|embeddings|activeX|comments|footnotes|endnotes|customXml|header\d|footer\d/i.test(p),"Unsupported Word package content");
  if(!/\.(xml|rels)$/.test(p))continue;
  const x=new TextDecoder("utf-8",{fatal:true}).decode(raw);
  check(!/<!DOCTYPE|<!ENTITY|TargetMode\s*=\s*["']External/i.test(x),"External or unsupported Word content");
  if(p==="word/document.xml"){check(doc===null,"Duplicate Word document");doc=x;}
 }
 check(doc&&doc.length<=16*1024*1024&&!/<w:(?:ins|del|moveFrom|moveTo|rPrChange|pPrChange|tblPrChange|tcPrChange|trPrChange|strike|dstrike|vanish|webHidden|specVanish|rStyle|pStyle|fldChar|instrText|fldSimple|hyperlink|drawing|object|pict|sdt|gridSpan|vMerge|hMerge|numPr|commentRangeStart|commentRangeEnd|commentReference|altChunk|tab|sym)\b/.test(doc),"Tracked, hidden, numbered, merged, or complex Word content unsupported");
 const d=parseDocument(doc);only(d,["w:body"]);check(d.children.length===1,"Expected document body");
 const b=d.children[0];only(b,["w:p","w:tbl","w:sectPr"]);
 const kids=b.children.filter(n=>n.name!=="w:sectPr");
 check(kids.length===3&&kids[0].name==="w:p"&&kids[1].name==="w:p"&&kids[2].name==="w:tbl"&&pText(kids[0])===marker(session.baseline)&&pText(kids[1])===instruction,"Word baseline or document structure altered");
 const tbl=kids[2];only(tbl,["w:tblPr","w:tblGrid","w:tr"]);
 const rows=tbl.children.filter(x=>x.name==="w:tr").map(r=>{only(r,["w:trPr","w:tc"]);const cells=r.children.filter(c=>c.name==="w:tc");check(cells.length===2,"Expected two columns");return cells.map(cellText);});
 check(rows.length>=1&&rows.length<=501&&json(rows[0])===json(header),"Word header or row limit");
 const mapped=new Map(session.baseline.records.map(r=>[mapLabel(r,session.identities.find(n=>n.uid===r.uid)),r]));
 const out=[EDIT_HEADER];
 for(const [label,value] of rows.slice(1)){const r=mapped.get(label);check(r,"Unknown or altered requirement identity");out.push([r.record,"uid:"+r.uid,"field:"+r.field,r.revision===null?"unknown:":"revision:"+r.revision,"keep","text:"+value]);}
 return editCsv(out);
}
function snapshot(vault,request){
 check(request?.schema==="mdse-edit-word-request/0.1"&&token(request.actor)&&Array.isArray(request.approvedRoots)&&request.approvedRoots.length>0&&request.approvedRoots.length<=30&&request.approvedRoots.every(r=>typeof r==="string"&&!r.split("/").some(x=>["99_system","_ops"].includes(x.toLowerCase()))&&!publicationPathProblems(r+"/probe.md",{roots:[r],extensions:[".md"]}).length)&&Array.isArray(request.selection)&&request.selection.length>0&&request.selection.length<=500&&new Set(request.selection).size===request.selection.length&&request.selection.every(uid),"Explicit actor, engineering roots and requirement UIDs required");
 const v=readLocalVault(vault),mark=v.files.get(".vault.yaml"),vaultId=workspaceVaultUid(mark),ix=buildIndex(v.files,{classes}),notes=[...ix.notes.values()];
 check(vaultId&&ix.duplicates.length===0,"Initialized unambiguous vault required");const records=[],identities=[];
 for(const id of request.selection){
  const matches=notes.filter(n=>n.uid===id),n=matches[0];check(matches.length===1&&n.type==="Requirement"&&n.def?.keyword==="requirement def"&&n.id&&!n.issues.length&&!n.warnings.length&&!publicationPathProblems(n.path,{roots:request.approvedRoots,extensions:[".md"]}).length,"Invalid, ambiguous or out-of-scope requirement");
  const doc=n.def.doc;check(textOK(doc)&&doc.trim()===doc&&doc.length>0&&[...n.block.matchAll(/\bdoc\s*\/\*/g)].length===1,"Only existing unambiguous single-doc requirement wording supported");
  const revision=n.meta.revision||null;
  identities.push({uid:id,id:n.id,revision,symbol:n.def.symbol,path:n.path,noteSha256:v.noteHashes.get(n.path)});
  records.push({uid:id,field:"requirement-text",revision,value:doc,impact:"controlled"});
 }
 return {v,ix,vaultId,markerSha256:hash(mark),records,identities};
}
export function prepareVaultWord(vault,request){
 const s=snapshot(vault,request),exchange=makeEditExport({vaultId:s.vaultId,actor:request.actor,records:s.records});
 const body={schema,request,markerSha256:s.markerSha256,identities:s.identities,baseline:exchange.baseline},session={...body,sessionSha256:hash(json(body))};
 return {session,bytes:encodeEditWord(session)};
}
export function previewVaultWord(vault,session,bytes,actor,reviewedDigest){
 const {sessionSha256,...body}=session;
 check(body.schema===schema&&sha(reviewedDigest)&&sessionSha256===reviewedDigest&&hash(json(body))===sessionSha256&&token(actor),"Original private session digest required");
 const s=snapshot(vault,{...body.request,actor});
 check(s.vaultId===body.baseline.vaultId&&s.markerSha256===body.markerSha256&&s.identities.length===body.identities.length&&s.identities.every((n,i)=>["uid","id","revision","symbol"].every(k=>n[k]===body.identities[i]?.[k])),"Vault or requirement identity changed; refresh exchange");
 const p=previewEditedCsv(body.baseline,decodeEditWord(bytes,session),{vaultId:s.vaultId,actor,records:s.records}),nativePreviews=[];
 for(const c of p.changes.filter(c=>c.state==="proposal")){
  const n=s.identities.find(n=>n.uid===c.uid),issues=[];
  if(!textOK(c.proposed)||!c.proposed||c.proposed!==c.proposed.trim()||/\*\//.test(c.proposed))issues.push("Empty, unsupported or unsafe requirement wording");
  if(!issues.length){
   const plan=planSetRequirementText(s.ix,s.v.files,n.path,c.proposed);issues.push(...plan.problems);
   if(!issues.length){
    const write=plan.writes[0];check(plan.writes.length===1&&write.path===n.path&&write.before===s.v.files.get(n.path),"Unexpected native requirement plan");
    const strip=x=>x.replace(/\bdoc\s*\/\*[\s\S]*?\*\//g,"doc /* WORDING */");
    const proposedIndex=buildIndex(new Map([[n.path,write.after]]),{classes}),after=proposedIndex.notes.get(n.path);
    if(!after||after.issues.length||after.warnings.length||after.def?.doc!==c.proposed||strip(write.before)!==strip(write.after))issues.push("Native edit changes more than wording or does not preserve exact text");
    else nativePreviews.push({uid:n.uid,path:n.path,baselineNoteSha256:n.noteSha256,proposedNoteSha256:hash(write.after),wording:c.proposed,summary:plan.summary,route:"redline-or-eco",authorizesVaultWrite:false});
   }
  }
  if(issues.length){c.state="held";c.route="review";c.issues=issues;}
 }
 return {...p,schema:"mdse-local-edit-word-preview/0.1",sessionSha256,wordSha256:hash(bytes),currentIdentities:s.identities,nativePreviews,authorizesVaultWrite:false};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href)try{
 const [cmd,...a]=process.argv.slice(2);
 if(cmd==="export"&&a.length===3){
  const dir=privateFolder(a[0],a[2]);check(fs.realpathSync.native(path.dirname(dir))===path.dirname(dir),"Use canonical parent directory");
  const result=prepareVaultWord(a[0],JSON.parse(readPrivate(a[1])));fs.mkdirSync(dir,{mode:0o700});fs.writeFileSync(path.join(dir,"session.json"),json(result.session),{flag:"wx",mode:0o600});fs.writeFileSync(path.join(dir,"working.docx"),result.bytes,{flag:"wx",mode:0o600});console.log(json({sessionSha256:result.session.sessionSha256,authorizesVaultWrite:false}));
 }else if(cmd==="preview"&&a.length===5){
  const dir=privateFolder(a[0],a[1]);check(fs.realpathSync.native(dir)===dir,"Use canonical session directory");
  console.log(json(previewVaultWord(a[0],JSON.parse(readPrivate(path.join(dir,"session.json"))),readPrivate(a[2]),a[3],a[4])));
 }else throw Error("Usage: export VAULT REQUEST.json NEW-PRIVATE-DIR | preview VAULT SESSION-DIR EDITED.docx ACTOR SESSION-DIGEST");
}catch(e){console.error(e.message);process.exitCode=1;}
