import test from "node:test";
import assert from "node:assert/strict";
import {loadChangeItems,filterChangeItems,groupChangeItems,bulkAcceptAllowed,planResolution,removeMarker,earlierValues,crAutoKind} from "../src/change_resolution.ts";
import {renderImportReceipt} from "../../core/src/import_receipt.ts";
import {addImportReviewFlags} from "../../importer/src/bom_review.ts";
const base="---\nuid: U1\ndescription: RES 10K\n---\n# 123\n\n\n\n## Source: EA\n\n- BOM source: x\n\n## SysML v2\n```sysml\npart def P {\n        part a : X [2];\n}\n```\n";
const desc={path:"BOM/123.md",field:"DESCRIPTION",previous:"RES 10K",imported:"RES 10K 1%",previousSource:"earlier-import" as const,detail:"description"};
const line={path:"BOM/123.md",field:"LINE_CHANGED usage:1",previous:"        part a : X [2];",imported:"        part a : X [3];",previousSource:"edited" as const,detail:"quantity"};
const rec=(id:string,entries:any[])=>({path:"_ops/ImportReceipts/"+id+".json",text:renderImportReceipt({schema:3,importId:id,actor:"patexample",at:"2026-12-"+id.slice(8,10)+"T10:00:00",tool:"0.20.78",vaultMode:"sharepoint",sources:[{kind:"bom",name:"B.xlsx",sha256:"a".repeat(64)}],written:["BOM/123.md"],held:[],entries:entries.map(e=>({uid:null,at:null,...e,action:"review"}))})});
const flagged=addImportReviewFlags([],new Map([["BOM/123.md",base]]),[desc,line],"IMP-261210-100000-patexample","B.xlsx").writes[0]!.content;
test("items come from import records; open while the bullet is on the note; resolution records are attached",()=>{
 const r=rec("IMP-261210-100000-patexample",[desc,line]);
 const {items,issues}=loadChangeItems([r,{path:"_ops/ImportReceipts/bad.json",text:"{}"}],new Map([["BOM/123.md",flagged]]),[{text:JSON.stringify({kind:"import-resolution",key:"x",choice:"keep"}),author:"a",at:"t"}]);
 assert.equal(issues.length,1);assert.equal(items.length,2);assert.ok(items.every(i=>i.open));
 const byType=groupChangeItems(items,"type").map(g=>g.key);assert.deepEqual(byType,["DESCRIPTION","LINE_CHANGED"]);
 assert.deepEqual(groupChangeItems(items,"note").map(g=>g.items.length),[2]);
 assert.equal(filterChangeItems(items,{view:"note",importId:"IMP-x",status:"open"}).length,0);
 const after=loadChangeItems([r],new Map([["BOM/123.md",base]]),[]).items;assert.ok(after.every(i=>!i.open),"no bullet, not open");
});
test("bulk Accept only when every open item's value came from an earlier import and can be placed",()=>{
 const items=loadChangeItems([rec("IMP-261210-100000-patexample",[desc,line])],new Map([["BOM/123.md",flagged]]),[]).items;
 assert.equal(bulkAcceptAllowed(items.filter(i=>i.field==="DESCRIPTION")),true);
 assert.equal(bulkAcceptAllowed(items.filter(i=>i.field.startsWith("LINE")),),false,"edited in the vault: one at a time");
 assert.equal(crAutoKind("MANUFACTURER","a\tb"),null);
});
test("keep removes only the marker; accept places the value exactly; the callout goes when empty",()=>{
 const kept=planResolution(flagged,desc,"keep");
 assert.ok(kept.includes("description: RES 10K\n")&&kept.includes("1 value(s) to review")&&!kept.includes("`RES 10K 1%`"));
 assert.throws(()=>planResolution(kept,line,"accept"),/reviewed engineering edit/);
 const acc=planResolution(kept,line,"keep");
 assert.ok(acc.includes("part a : X [2];")&&!acc.includes("[!flagConflict]"),"last bullet removes the callout without changing structure");
 const desc2=planResolution(flagged,desc,"accept");assert.ok(desc2.includes("description: RES 10K 1%\n"));
 const entered=planResolution(flagged,desc,"enter","RES 10K 0.1%");assert.ok(entered.includes("description: RES 10K 0.1%\n"));
 assert.throws(()=>planResolution(flagged.replace("description: RES 10K\n","description: other\n"),desc,"accept"),/no longer holds/);
 assert.throws(()=>planResolution(flagged.replace("part a : X [2];","part a : X [2];\n        part a : X [2];"),line,"accept"),/reviewed engineering edit/);
});
test("EA review items use the Source differs callout",()=>{
 const ea="---\nuid: U2\nstatus: Draft\nowner: Pat\n---\n# E\n\n> [!flagConflict] Source differs: owner\n> Source: x. Note has `Pat`, source has `Sam`. Nothing was changed.\n\n\n\n## Source: EA\n";
 const e={path:"Model/E.md",field:"owner",previous:"Pat",imported:"Sam",previousSource:"unknown" as const,detail:"Pat vs Sam"};
 const items=loadChangeItems([rec("IMP-261211-100000-patexample",[e])],new Map([["Model/E.md",ea]]),[]).items;
 assert.equal(items[0]!.open,true);assert.equal(items[0]!.group,"EA owner");
 const out=planResolution(ea,e,"accept");assert.ok(out.includes("owner: Sam\n")&&!out.includes("Source differs"));
 assert.equal(removeMarker(ea,e).includes("Source differs"),false);
 assert.deepEqual(earlierValues(items,items[0]!),[]);
});

test("old receipts cannot bulk accept or automatically delete assembly lines",()=>{
 const items=loadChangeItems([rec("IMP-261210-100000-patexample",[{...line,previousSource:"earlier-import"}])],new Map([["BOM/123.md",flagged]]),[]).items;
 assert.equal(bulkAcceptAllowed(items),false);
 assert.equal(crAutoKind(line.field,line.previous),null);
 assert.throws(()=>planResolution(flagged,{...line,field:"LINE_REMOVED usage:1",imported:null},"accept"),/reviewed engineering edit/);
 assert.throws(()=>planResolution(flagged,line,"enter","        part a : X [99];"),/reviewed engineering edit/);
 for(const declaration of ["[]","[structure]","null"])assert.throws(()=>planResolution(flagged.replace(/^---\n/,"---\nbomOwns: "+declaration+"\n"),desc,"accept"),/model-owned or ownership is invalid/);
});
