/* Import record, schema 3 (IMP-141, D-0198). One JSON file per import run at
 * _ops/ImportReceipts/<import id>.json, created once, never edited, written last.
 * It is the record of what the run changed; unchanged fields are not stored. */
import {Sha256} from "../../importer/src/sha256.ts";
export const IMPORT_RECEIPT_ROOT="_ops/ImportReceipts";
export const IMPORT_RECEIPT_SCHEMA=3;
export type ReceiptAction="created"|"filled"|"added"|"replaced"|"review"|"not-written"|"held";
export type ReceiptPreviousSource="earlier-import"|"edited"|"unknown";
export interface ReceiptSource {kind:string;name:string;sha256:string}
export interface ReceiptEntry {
 path:string;uid:string|null;field:string;action:ReceiptAction;
 previous:string|null;imported:string|null;previousSource:ReceiptPreviousSource|null;
 /** Source location of the imported value: row, cell or EA element, when known. */
 at:string|null;detail:string;
}
export interface ImportReceipt {
 schema:3;importId:string;actor:string;at:string;tool:string;vaultMode:string;
 sources:ReceiptSource[];written:string[];held:string[];entries:ReceiptEntry[];
}
const irAuthor=/^[a-z][a-z-]{2,39}$/;
const irId=/^IMP-\d{6}-\d{6}-[a-z][a-z-]{2,39}$/;
/** A readable import id: IMP-YYMMDD-HHMMSS-<author code>, local time. */
export function makeImportId(when:Date,author:string):string{
 if(!irAuthor.test(author))throw Error("Author code required for an import id");
 const p=(n:number)=>String(n).padStart(2,"0");
 return `IMP-${p(when.getFullYear()%100)}${p(when.getMonth()+1)}${p(when.getDate())}-${p(when.getHours())}${p(when.getMinutes())}${p(when.getSeconds())}-${author}`;
}
export const importReceiptPath=(id:string):string=>{if(!irId.test(id))throw Error("Invalid import id");return IMPORT_RECEIPT_ROOT+"/"+id+".json";};
/** The vault's collaboration mode from `.vault.yaml` (GOV-032); "unspecified" when absent. */
export function vaultModeOf(marker:string|null):string{
 const m=/^collaboration:\s*["']?(git|sharepoint)["']?\s*$/m.exec(marker??"");
 return m?m[1]!:"unspecified";
}
const irActions=new Set<ReceiptAction>(["created","filled","added","replaced","review","not-written","held"]);
const irSources=new Set(["earlier-import","edited","unknown"]);
const irStr=(v:unknown)=>typeof v==="string";
const irOptStr=(v:unknown)=>v===null||typeof v==="string";
/** Throws unless the text is a valid schema-3 receipt; returns it parsed. */
export function validateImportReceipt(text:string,expectedId?:string):ImportReceipt{
 const r=JSON.parse(text);
 if(!r||r.schema!==3||!irId.test(r.importId)||(expectedId!==undefined&&r.importId!==expectedId))throw Error("Not a schema-3 import receipt");
 if(!irAuthor.test(r.actor)||!irStr(r.at)||!Number.isFinite(Date.parse(r.at))||!irStr(r.tool)||!irStr(r.vaultMode))throw Error("Receipt run fields invalid");
 if(!Array.isArray(r.sources)||!r.sources.every((s:any)=>irStr(s?.kind)&&irStr(s?.name)&&/^[a-f0-9]{64}$/.test(s?.sha256)))throw Error("Receipt sources invalid");
 for(const k of ["written","held"])if(!Array.isArray(r[k])||!r[k].every((p:unknown)=>irStr(p)&&(p as string).length>0))throw Error("Receipt "+k+" list invalid");
 if(!Array.isArray(r.entries))throw Error("Receipt entries invalid");
 for(const e of r.entries)if(!e||!irStr(e.path)||!e.path||!irOptStr(e.uid)||!irStr(e.field)||!irActions.has(e.action)||!irOptStr(e.previous)||!irOptStr(e.imported)||!(e.previousSource===null||irSources.has(e.previousSource))||!irOptStr(e.at)||!irStr(e.detail))throw Error("Receipt entry invalid");
 return r as ImportReceipt;
}
/** Stable text: fixed key order, two-space indent, trailing newline. */
export function renderImportReceipt(r:ImportReceipt):string{
 const e=(x:ReceiptEntry)=>({path:x.path,uid:x.uid,field:x.field,action:x.action,previous:x.previous,imported:x.imported,previousSource:x.previousSource,at:x.at,detail:x.detail});
 const text=JSON.stringify({schema:r.schema,importId:r.importId,actor:r.actor,at:r.at,tool:r.tool,vaultMode:r.vaultMode,
  sources:r.sources.map(s=>({kind:s.kind,name:s.name,sha256:s.sha256})),written:[...r.written],held:[...r.held],entries:r.entries.map(e)},null,2)+"\n";
 validateImportReceipt(text,r.importId);
 return text;
}
export const importReceiptSha256=(text:string):string=>new Sha256().update(new TextEncoder().encode(text)).hex();
/** The line the run's changelog note carries (IMP-075). */
export const importReceiptLine=(id:string,sha256:string):string=>`Import record: \`${importReceiptPath(id)}\` · SHA-256 \`${sha256}\``;
/** Review 2026-12-10 item 10 (D-0199): the value each note field last received from an import,
 * keyed by `path + "\u0000" + field`, from the import records in time order. A value written by the
 * import (filled, added, replaced) or offered for review (accepted in the Workbench it equals that
 * value) counts. A field no record mentions is absent, so callers fall back to the note's stamp. */
export const IMPORTED_VALUE_ACTIONS:ReadonlySet<ReceiptAction>=new Set(["filled","added","replaced","review"]);
export const importedValueKey=(path:string,field:string):string=>path+"\u0000"+field;
export function lastImportedValues(receipts:readonly ImportReceipt[]):Map<string,string|null>{
 const out=new Map<string,string|null>(),t=(r:ImportReceipt):number=>{const n=Date.parse(r.at);return Number.isNaN(n)?0:n;};
 for(const r of [...receipts].sort((a,b)=>t(a)-t(b)||(a.importId<b.importId?-1:a.importId>b.importId?1:0)))
  for(const e of r.entries)if(IMPORTED_VALUE_ACTIONS.has(e.action))out.set(importedValueKey(e.path,e.field),e.imported);
 return out;
}
