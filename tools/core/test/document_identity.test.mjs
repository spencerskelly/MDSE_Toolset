import test from "node:test";
import assert from "node:assert/strict";
import {documentContentHash,verifyDocumentBytes,fingerprintDocumentInventory,documentDuplicateGroups,inspectAttachmentPayloads,createAttachmentPayloads,decodeAttachmentPayload} from "../src/document_identity.ts";
const bytes=new TextEncoder().encode("%PDF-1.7\nfixture");
const fixture=async()=>({path:"Attachments/drawing.pdf",size:bytes.length,sha256:await documentContentHash(bytes),data:btoa(String.fromCharCode(...bytes))});
test("inventory groups only verified identical content and preserves held entries",async()=>{
 const entries=["a.pdf","b.pdf","missing.pdf","../escape.pdf"].map(file=>({root:"vault",file,size:0,mtime:0}));
 const rows=await fingerprintDocumentInventory(entries,{fingerprint:async e=>{if(e.file==="missing.pdf")throw Error("missing");return {sha256:await documentContentHash(bytes),size:bytes.length};}});
 assert.deepEqual(rows.map(r=>r.state),["verified","verified","held","held"]);assert.equal(documentDuplicateGroups(rows).length,1);assert.equal(documentDuplicateGroups(rows)[0].length,2);
 await assert.rejects(fingerprintDocumentInventory(entries,{fingerprint:async()=>assert.fail()},undefined,2),/scan limit/);
});
test("attachment payload verifies exact bytes and blocks unsupported path or altered contents",async()=>{
 const f=await fixture();assert.deepEqual(await decodeAttachmentPayload(f),bytes);
 for(const path of ["Attachments/../x.pdf","Parts/x.pdf","Attachments/x.exe"])await assert.rejects(decodeAttachmentPayload({...f,path}));
 await assert.rejects(decodeAttachmentPayload({...f,sha256:"a".repeat(64)}),/hash or size mismatch/);
});
test("attachment import creates absent content, reuses matching bytes and preserves mismatches",async()=>{
 const f=await fixture(),files=new Map();let creates=0;
 const host={read:async p=>files.get(p)??null,create:async(p,b)=>{assert.ok(!files.has(p));creates++;files.set(p,b);}};
 assert.equal((await inspectAttachmentPayloads(host,[f],()=>true))[0].state,"create");assert.equal(creates,0);
 assert.equal((await createAttachmentPayloads(host,[f],()=>true))[0].state,"create");
 assert.ok(await verifyDocumentBytes(files.get(f.path),f));
 assert.equal((await createAttachmentPayloads(host,[f],()=>true))[0].state,"reuse");assert.equal(creates,1);
 files.set(f.path,new Uint8Array([1]));await assert.rejects(createAttachmentPayloads(host,[f],()=>true),/preserve it/);assert.equal(files.get(f.path)[0],1);
 await assert.rejects(createAttachmentPayloads(host,[f],()=>false),/outside configured scope/);
});
