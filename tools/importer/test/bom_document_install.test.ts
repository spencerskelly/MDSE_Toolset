import {test} from "node:test";
import assert from "node:assert/strict";
import {installApprovedReferenceCopies,type DocumentInstallHost} from "../src/bom_document_install.ts";
import {Sha256} from "../src/sha256.ts";
import type {StorageReview,ReferenceStorageRow} from "../src/bom_document_storage.ts";
const bytes=new TextEncoder().encode("%PDF-1.7 synthetic"),sha=new Sha256().update(bytes).hex(),file="Collected/"+sha+".pdf",path="datasheets/"+file,alias="Datasheets/"+file,actor="genericreview";
const ref:ReferenceStorageRow={documentKey:"synthetic-doc",companyNamespace:"example",internalPN:"EXAMPLE-1",internalCL1:"A",manufacturerKey:"maker",manufacturerPN:"SYNTHETIC",documentKind:"datasheet",documentRevision:"1",sourceUrl:"https://example.com/test.pdf",sourceName:"test.pdf",evidenceId:"doc",sha256:sha,size:bytes.length,root:"datasheets",file,kind:"datasheet",disposition:"stage-copy",reviewer:actor,storageStatus:"missing-copy",reason:"not observed"};
const report:StorageReview={schema:"mdse-document-storage-review/1",authorizesWrite:false,findings:[],references:[ref],copies:[{path:alias,sha256:sha,size:bytes.length,fileIndex:0}],observations:[{root:"datasheets",observedAt:"2026-12-22T00:00:00.000Z",entries:0}]};
const draft={...report,bomSha256:"a".repeat(64),vaultUid:"12345678901234567abcdefghijklm",locationMapSha256:"b".repeat(64),reviewer:actor,observedOnly:true as const};
const meta={id:"TX-123-1234567890abcdef",actor,context:"synthetic test",capability:"synthetic host only",at:"2026-12-22T00:00:00.000Z"};
function fixture(){
 const files=new Map<string,Uint8Array>(),archives=new Map<string,Uint8Array>(),records=new Map<string,unknown>(),calls:string[]=[];
 const host:DocumentInstallHost={withApprovedScope:async(b,run)=>{assert.equal(b.actor,actor);calls.push("approved");return run();},read:async p=>files.get(p)??null,createExclusive:async(p,b)=>{assert.ok(!files.has(p));assert.ok([...records.keys()].some(k=>k.endsWith("prepared.json")));calls.push("create");files.set(p,b);},verifyTarget:async(p,b)=>assert.deepEqual(files.get(p)??null,b),retain:async(p,b)=>{assert.ok(!archives.has(p));archives.set(p,b);calls.push("retain");},readRetained:async p=>archives.get(p)??null,record:async(p,v)=>{assert.ok(!records.has(p));records.set(p,v);calls.push(p.endsWith("prepared.json")?"intent":"receipt");}};
 return {host,files,archives,records,calls};
}
const payload=()=>new Map([[alias,bytes]]);
test("exclusive install retains checked image and durable intent before copy, then receipt",async()=>{
 const f=fixture(),r=await installApprovedReferenceCopies(f.host,draft,payload(),meta);assert.equal(r.state,"completed");assert.deepEqual(f.files.get(path),bytes);assert.deepEqual(f.calls,["approved","retain","intent","create","receipt"]);
 await assert.rejects(installApprovedReferenceCopies(f.host,draft,payload(),meta),/appeared/);
});
test("tampered payload, unapproved actor, controlled copy and conflict fail before create",async()=>{
 const f=fixture();await assert.rejects(installApprovedReferenceCopies(f.host,draft,new Map([[alias,new Uint8Array(bytes.length)]]),meta),/fingerprint/);await assert.rejects(installApprovedReferenceCopies(f.host,draft,payload(),{...meta,actor:"other"}),/actor/);
 await assert.rejects(installApprovedReferenceCopies(f.host,{...draft,references:[{...ref,disposition:"link-only"}]},payload(),meta),/eligible/);
 f.files.set(path,new Uint8Array([1]));await assert.rejects(installApprovedReferenceCopies(f.host,draft,payload(),meta),/appeared/);assert.equal(f.records.size,0);assert.deepEqual(f.files.get(path),new Uint8Array([1]));
});
test("failure after create retains intent and bytes, no false receipt or deletion",async()=>{
 const f=fixture(),old=f.host.createExclusive;f.host.createExclusive=async(p,b)=>{await old(p,b);throw Error("simulated interruption");};
 await assert.rejects(installApprovedReferenceCopies(f.host,draft,payload(),meta),/held/);assert.deepEqual(f.files.get(path),bytes);assert.equal(f.records.size,1);assert.equal(f.archives.size,1);
});
test("host rejection or failed retained image prevents mutation",async()=>{
 const f=fixture();f.host.withApprovedScope=async()=>{throw Error("native authority unavailable");};await assert.rejects(installApprovedReferenceCopies(f.host,draft,payload(),meta),/unavailable/);assert.equal(f.files.size,0);
 const g=fixture();g.host.readRetained=async()=>new Uint8Array([0]);await assert.rejects(installApprovedReferenceCopies(g.host,draft,payload(),meta),/readback/);assert.equal(g.files.size,0);
});
