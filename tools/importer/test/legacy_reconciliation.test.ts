import test from "node:test";
import assert from "node:assert/strict";
import {browserDecodeVaultMarkdown} from "../src/workspace_guard.ts";
import {bomRowAuditCounts,bomRowAuditSection,type BomRowAudit} from "../src/bom.ts";
test("vault scan holds malformed UTF-8 with the original note path",()=>{
 const bad=new Uint8Array([0x2d,0x2d,0x2d,0x0a,0xc3,0x28]);
 assert.throws(()=>browserDecodeVaultMarkdown(bad.buffer,"BOM/Bad.md"),/Invalid UTF-8 in vault note: BOM\/Bad.md/);
});
test("strict Markdown decoding keeps File.text semantics for valid Unicode and a leading UTF-8 BOM",()=>{
 const text="---\nuid: demo\n---\nUnicode é 電気";
 assert.equal(browserDecodeVaultMarkdown(new TextEncoder().encode(text).buffer,"valid.md"),text);
 assert.equal(browserDecodeVaultMarkdown(new TextEncoder().encode("\uFEFF"+text).buffer,"bom.md"),text);
});
test("100,000 physical rows remain fully enumerated in the governed Markdown audit (BOM-027)",()=>{
 const rows:BomRowAudit[]=Array.from({length:100000},(_,i)=>({row:i+1,disposition:i%2?"generated-part":"held",reason:"source | check\nvalue",parent:"A",parentRevision:"B",line:String(i+1),child:String(i),childRevision:"C",relatedRow:i||undefined,target:"BOM/A.md",evidence:"Unicode é | cell\nsecond line"}));
 assert.deepEqual(bomRowAuditCounts(rows),{held:50000,"generated-part":50000});
 const lines=bomRowAuditSection(rows).split("\n").filter(l=>/^\| \d+ \|/.test(l));
 assert.equal(lines.length,rows.length);
 for(let i=0;i<rows.length;i++){
  const r=rows[i]!;
  const expected="| "+[r.row,r.disposition,"A B",r.line,String(i)+" C",r.relatedRow??"",r.target,"source &#124; check value","Unicode é &#124; cell second line"].join(" | ")+" |";
  assert.equal(lines[i],expected);
 }
});
