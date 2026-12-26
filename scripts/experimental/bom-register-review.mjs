#!/usr/bin/env node
// Private single-operator register handoff. Reuse the established journal;
// append only reported inventory assertions, never source or vault writes.
import fs from "node:fs";
import path from "node:path";
import {createHash} from "node:crypto";
import {pathToFileURL} from "node:url";
import {registerInventoryDraft} from "../../tools/importer/src/bom_document_register.ts";
import {previewRegisterEvents,appendEvents} from "./document-register.mjs";
const hash=v=>createHash("sha256").update(v).digest("hex");
function loadDraft(file,actor){
 const p=path.resolve(file),stat=fs.lstatSync(p);
 if(!stat.isFile()||stat.isSymbolicLink()||stat.size>32*1024*1024||fs.realpathSync.native(p)!==p)throw Error("Use a canonical private register draft file");
 const raw=fs.readFileSync(p,"utf8"),draft=JSON.parse(raw);
 if(raw!==JSON.stringify(draft,null,2))throw Error("Use exact importer-generated draft bytes, not edited JSON");
 if(draft.reviewer!==actor)throw Error("Reviewing author does not match draft");
 return {sha256:hash(raw),events:registerInventoryDraft(draft)};
}
export function previewBomRegister(register,file,actor){
 const {sha256,events}=loadDraft(file,actor),p=previewRegisterEvents(register,events);
 const body={schema:"mdse-bom-register-intake-preview/1",draftSha256:sha256,actor,head:p.head,pending:p.pending,unchanged:p.unchanged,authorizesFileAction:false};
 return {...body,digest:hash(JSON.stringify(body))};
}
export function applyBomRegister(register,file,actor,reviewDigest){
 const p=previewBomRegister(register,file,actor);
 if(p.digest!==reviewDigest)throw Error("Draft or register head changed; review fresh preview");
 const {sha256,events}=loadDraft(file,actor);
 if(sha256!==p.draftSha256)throw Error("Draft changed during review");
 return {...appendEvents(register,events,p.head),draftSha256:sha256,authorizesFileAction:false};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
 try{const [cmd,register,file,actor,digest]=process.argv.slice(2);if(!register||!file||!actor)throw Error("Usage: preview REGISTER DRAFT AUTHOR | apply REGISTER DRAFT AUTHOR PREVIEW-DIGEST");
 const result=cmd==="preview"&&!digest?previewBomRegister(register,file,actor):cmd==="apply"&&digest?applyBomRegister(register,file,actor,digest):null;
 if(!result)throw Error("Choose preview or explicitly reviewed apply");console.log(JSON.stringify(result,null,2));
 }catch(e){console.error(e.message);process.exitCode=1;}
}
