import test from "node:test";
import assert from "node:assert/strict";
import {browserWorkspaceWritable,browserAllJournalsReady,browserImportHolds} from "../src/workspace_guard.ts";
import {splitHeldWrites} from "../../core/src/browser_journal_holds.ts";
const missing=()=>new DOMException("missing","NotFoundError");
const root=(names:string[]|null)=>({getFileHandle:async()=>{throw missing();},getDirectoryHandle:async(name:string)=>{if(name!==".mdse"||names===null)throw missing();return {getFileHandle:async(name:string)=>{if(!names.includes(name))throw missing();return {};}} as unknown as FileSystemDirectoryHandle;}});
test("unmanaged browser targets retain compatibility",async()=>{await browserWorkspaceWritable(root(null));await browserWorkspaceWritable(root([]));});
test("managed marker or occupied lease blocks browser writes",async()=>{
 for(const name of ["workspace-coordination.json","workspace-lease.json"])await assert.rejects(browserWorkspaceWritable(root([name])),/direct browser writes disabled/);
});
test("unknown directory permission fails closed",async()=>{
 await assert.rejects(browserWorkspaceWritable({getFileHandle:async()=>{throw missing();},getDirectoryHandle:async()=>{throw new DOMException("denied","NotAllowedError");}}),/denied/);
});

type MockEntry={ [key:string]:MockEntry|string };
function guardTree(tree:MockEntry):FileSystemDirectoryHandle{
 return {
  getDirectoryHandle:async(name:string)=>{const v=tree[name];if(v===undefined)throw missing();if(typeof v==="string")throw new DOMException("not directory","TypeMismatchError");return guardTree(v);},
  getFileHandle:async(name:string)=>{const v=tree[name];if(v===undefined)throw missing();if(typeof v!=="string")throw new DOMException("not file","TypeMismatchError");return {getFile:async()=>new Blob([v])};},
  entries:async function*(){for(const [name,v] of Object.entries(tree))yield [name,{kind:typeof v==="string"?"file":"directory"}];}
 } as unknown as FileSystemDirectoryHandle;
}
test("operation logs no longer stop a run at the outer boundary; Git and managed markers still do (IMP-143)",async()=>{
 await browserAllJournalsReady(guardTree({_ops:{Transactions:{}}}));
 await browserAllJournalsReady(guardTree({_ops:{Transactions:{"TX-123":{}},ImportReceipts:{["a".repeat(64)+".json"]:"{}"}}}));
 await assert.rejects(browserAllJournalsReady(guardTree({".git":"gitdir: elsewhere"})),/Cannot establish browser journal safety/);
 await assert.rejects(browserAllJournalsReady(guardTree({".mdse":{"enrollment-journal":{"x.json":"{}"}}})),/Desktop journal evidence present/);
});
const txId="TX-123-1111111111111111",rel="Parts/A.md";
const prepared=(id=txId)=>JSON.stringify({meta:{id,actor:"eng",context:"Importer guarded write",at:"2026-12-07"},operations:[{path:rel,beforeHash:null,afterHash:"a".repeat(64),beforeArchive:null}]});
const done=(id=txId)=>JSON.stringify({id,state:"completed",attempted:[rel],verified:[rel],conflicts:[]});
test("earlier browser import records hold only their notes until finished",async()=>{
 const name="Import 2026 "+txId,records:MockEntry={"prepared.json":prepared()};
 const tree=guardTree({"99_System":{"11_Import":{[name]:records}}});
 const holds=await browserImportHolds(tree);
 assert.equal(holds.length,1);assert.equal(holds[0]!.kind,"browser-import");assert.deepEqual(holds[0]!.paths,[rel]);
 records["receipt.json"]=done();
 assert.deepEqual(await browserImportHolds(tree),[]);
 records["receipt.json"]=JSON.stringify({id:txId,state:"conflict",attempted:[rel],verified:[],conflicts:["unexpected"]});
 assert.deepEqual((await browserImportHolds(tree))[0]!.paths,[rel]);
});
test("transaction logs: finished never hold, unfinished hold their targets, unreadable targets hold the run",async()=>{
 const log:MockEntry={"prepared.json":prepared()};
 const tree=guardTree({_ops:{Transactions:{[txId]:log}}});
 assert.deepEqual((await browserImportHolds(tree)).map(h=>h.paths),[[rel]]);
 log["receipt.json"]=done();
 assert.deepEqual(await browserImportHolds(tree),[]);
 const odd=guardTree({_ops:{Transactions:{"not-a-tx":{}}}});
 assert.equal((await browserImportHolds(odd))[0]!.paths,null);
});
test("import receipts never hold; an intent whose transaction is unfinished holds its targets",async()=>{
 const key="b".repeat(64),intent=JSON.stringify({schema:2,txId,targets:[{path:rel}]});
 const tx:MockEntry={"prepared.json":prepared()};
 const receipts:MockEntry={[key+".json"]:"{}",[key+".intent.json"]:intent,"IMP-261209-2300-abcdefghijklm.json":"{}"};
 const tree=guardTree({_ops:{ImportReceipts:receipts,Transactions:{[txId]:tx}}});
 const holds=await browserImportHolds(tree);
 assert.deepEqual(holds.map(h=>[h.kind,h.paths]),[["transaction",[rel]],["import",[rel]]]);
 tx["receipt.json"]=done();
 assert.deepEqual(await browserImportHolds(tree),[]);
 assert.deepEqual(await browserImportHolds(guardTree({_ops:{ImportReceipts:{[key+".json"]:"{}"}}})),[],"decision-only legacy record");
});
test("held notes, and notes that refer to them, are not written; the rest is",()=>{
 const writes=[{path:"BOM/Parts/Part/Electrical/12345678.md",content:"# 12345678"},{path:"BOM/Parts/Assembly/Mechanical/87654321.md",content:"part p : P12345678; [[12345678]]"},{path:"BOM/Parts/Product/Charger/55550000.md",content:"[[87654321]]"},{path:"BOM/Parts/Part/Hardware/11112222.md",content:"# other"}];
 const split=splitHeldWrites(writes,[{kind:"transaction",id:txId,detail:"x",paths:["BOM/Parts/Part/Electrical/12345678.md"]}]);
 assert.deepEqual(split.held.map(w=>w.path),writes.slice(0,3).map(w=>w.path));
 assert.deepEqual(split.write.map(w=>w.path),["BOM/Parts/Part/Hardware/11112222.md"]);
 const all=splitHeldWrites(writes,[{kind:"transaction",id:"inventory",detail:"x",paths:null}]);
 assert.equal(all.write.length,0);assert.equal(all.blocked.length,1);
});
test("a Workbench import whose log is on another PC is finished when its decision and reconciliation records exist (D-0201)",async()=>{
 const key="c".repeat(64),intent=JSON.stringify({schema:2,txId,targets:[{path:rel}]});
 const tree=guardTree({_ops:{ImportReceipts:{[key+".intent.json"]:intent,[key+".json"]:"{}",[key+".reconciliation.json"]:"{}"}}});
 assert.deepEqual(await browserImportHolds(tree),[]);
 const unfinished=guardTree({_ops:{ImportReceipts:{[key+".intent.json"]:intent}}});
 assert.deepEqual((await browserImportHolds(unfinished)).map(h=>h.paths),[[rel]]);
});
test("a held BOM child holds the parent that names it by note id (IMP-143)",()=>{
 const writes=[{path:"BOM/Parts/Part/Screw/P1 -A.md",content:"---\nid: OBJ_00002\n---\n"},{path:"BOM/Parts/Assembly/X/TOP-1 -A.md",content:"---\nid: OBJ_00012\n---\npart s : OBJ_00002::P_P1__A;\n"},{path:"BOM/Parts/Part/Screw/P9.md",content:"---\nid: OBJ_00099\n---\n"}];
 const split=splitHeldWrites(writes,[{kind:"transaction",id:"TX",detail:"x",paths:["BOM/Parts/Part/Screw/P1 -A.md"]}]);
 assert.deepEqual(split.held.map(w=>w.path),writes.slice(0,2).map(w=>w.path));
 assert.deepEqual(split.write.map(w=>w.path),["BOM/Parts/Part/Screw/P9.md"]);
});

test("new vault setup verifies plugin binary and note bytes, and holds missing or changed files",async()=>{
 const {verifyNewVaultReadback}=await import("../src/workspace_guard.ts");
 const enc=new TextEncoder(),files=[{path:".vault.yaml",content:"vault_uid: example"},{path:".obsidian/plugins/mdse/main.js",bytes:new Uint8Array([0,255,1])}];
 const actual=new Map([[files[0].path,enc.encode(files[0].content)],[files[1].path,files[1].bytes!]]);
 await verifyNewVaultReadback(files,async p=>actual.get(p)??null);
 actual.delete(files[1].path);
 await assert.rejects(verifyNewVaultReadback(files,async p=>actual.get(p)??null),/readback differs/);
 actual.set(files[1].path,new Uint8Array([0,254,1]));
 await assert.rejects(verifyNewVaultReadback(files,async p=>actual.get(p)??null),/readback differs/);
});
