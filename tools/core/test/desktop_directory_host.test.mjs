import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {tmpdir} from "node:os";
import {createDesktopDirectoryHost,resolveDesktopDirectoryPort,workspaceCoordination,desktopEvidenceWriter,WORKSPACE_COORDINATION_MARKER,WORKSPACE_LEASE_PATH} from "../src/workspace_coordination.ts";
import {assertApplicationWriteReady} from "../src/transaction_evidence.ts";
function fixture(t){
 const temp=fs.realpathSync.native(fs.mkdtempSync(path.join(tmpdir(),"mdse-desktop-host-")));
 t.after(()=>fs.rmSync(temp,{recursive:true,force:true}));
 const vault=path.join(temp,"Vault"),external=path.join(temp,"Redlines");
 fs.mkdirSync(path.join(vault,".mdse"),{recursive:true});fs.mkdirSync(external);
 fs.writeFileSync(path.join(vault,WORKSPACE_COORDINATION_MARKER),JSON.stringify({schema:1,mode:"managed"}));
 const calls=[];
 const port=root=>({canonicalRoot:root,registerCreatedDirectory(p){calls.push([root,"register",p]);},flushDirectory(p){calls.push([root,"flush",p]);}});
 return {vault,external,calls,port};
}
test("unbound Windows desktop preserves read-only review and refuses before lease or journal creation",async t=>{
 const f=fixture(t),p=resolveDesktopDirectoryPort(fs,path,f.vault,"vault","win32");
 const coord=workspaceCoordination(fs,path,f.vault,p);
 assert.equal((await coord.diagnose()).state,"available");
 await assert.rejects(coord.run("fixture","edit",async()=>assert.fail("unexpected mutation")),/MDSE_WINDOWS_HOST_UNBOUND/);
 await assert.rejects(coord.runLocalDraft("fixture","flow-db-save",async()=>assert.fail("unexpected draft mutation")),/MDSE_WINDOWS_HOST_UNBOUND/);
 assert.throws(()=>assertApplicationWriteReady(fs,path,f.vault,true,p),/MDSE_WINDOWS_HOST_UNBOUND/);
 assert.throws(()=>desktopEvidenceWriter(fs,path,f.external,resolveDesktopDirectoryPort(fs,path,f.external,"redline-output","win32")).flush(f.external),/MDSE_WINDOWS_HOST_UNBOUND/);
 assert(!fs.existsSync(path.join(f.vault,WORKSPACE_LEASE_PATH)));assert(!fs.existsSync(path.join(f.vault,"_ops")));
 assert.deepEqual(fs.readdirSync(f.external),[]);
 assert.equal(resolveDesktopDirectoryPort(fs,path,f.vault,"vault","linux"),undefined);
});
test("explicit desktop host routes lease, transaction evidence, target and external copy through separate stable ports",async t=>{
 const f=fixture(t),host=createDesktopDirectoryHost(fs,path,[{scope:"vault",port:f.port(f.vault)},{scope:"redline-output",port:f.port(f.external)}]);
 const port=resolveDesktopDirectoryPort(fs,path,f.vault,"vault","win32",host),out=resolveDesktopDirectoryPort(fs,path,f.external,"redline-output","win32",host);
 assert.equal(port,resolveDesktopDirectoryPort(fs,path,f.vault,"vault","win32",host));
 assert.notEqual(port,out);assert.throws(()=>resolveDesktopDirectoryPort(fs,path,f.external,"vault","win32",host),/root mismatch/);
 const coord=workspaceCoordination(fs,path,f.vault,port);
 await coord.run("fixture","note-write",async()=>{
  const store=assertApplicationWriteReady(fs,path,f.vault,true,port),writer=desktopEvidenceWriter(fs,path,f.vault,port);
  const id="TX-123-0123456789abcdef",base="_ops/Transactions/"+id;
  const encode=x=>new TextEncoder().encode(JSON.stringify(x));
  store.create(base+"/prepared.json",encode({meta:{id},operations:[{path:"Synthetic.md",before:null,after:"synthetic"}]}));
  await writer.createExclusive(path.join(f.vault,"Synthetic.md"),"synthetic");
  writer.verifyTarget("Synthetic.md","synthetic");
  store.create(base+"/receipt.json",encode({id,state:"completed",attempted:["Synthetic.md"],verified:["Synthetic.md"],conflicts:[]}));
  store.assertClear();
  const redlines=desktopEvidenceWriter(fs,path,f.external,out);await redlines.createExclusive(path.join(f.external,"Synthetic.png"),"fixture");
 });
 assert(!fs.existsSync(path.join(f.vault,WORKSPACE_LEASE_PATH)));
 assert(f.calls.some(([r,op,p])=>r===f.vault&&op==="flush"&&p===path.join(f.vault,".mdse")));
 assert(f.calls.some(([r,op,p])=>r===f.vault&&op==="flush"&&p.includes("Transactions")));
 assert(f.calls.some(([r,op])=>r===f.external&&op==="flush"));
});
test("host refuses duplicate, overlapping, foreign and missing bindings without a fallback",t=>{
 const f=fixture(t),sub=path.join(f.vault,"Sub");fs.mkdirSync(sub);
 assert.throws(()=>createDesktopDirectoryHost(fs,path,[{scope:"vault",port:f.port(f.vault)},{scope:"vault",port:f.port(f.external)}]),/duplicate/);
 assert.throws(()=>createDesktopDirectoryHost(fs,path,[{scope:"vault",port:f.port(f.vault)},{scope:"redline-output",port:f.port(sub)}]),/overlap/);
 const host=createDesktopDirectoryHost(fs,path,[{scope:"vault",port:f.port(f.vault)}]);
 assert.throws(()=>resolveDesktopDirectoryPort(fs,path,f.external,"redline-output","win32",host),/binding missing/);
 assert.throws(()=>resolveDesktopDirectoryPort(fs,path,f.external,"redline-output","linux",host),/binding missing/);
 assert.throws(()=>resolveDesktopDirectoryPort(fs,path,f.vault,"vault","win32",{portFor:()=>f.port(f.external)}),/root mismatch/);
 assert.deepEqual(f.calls,[]);
});
