import {test} from "node:test";
import assert from "node:assert/strict";
import {reviewDocumentStorage,observeDocumentRoot,documentLocationMap,type RootObservation,type StorageEntry,type ReadDirectory} from "../src/bom_document_storage.ts";
import type {DocumentCollectionPlan,CollectionReference} from "../src/bom_document_collection.ts";
import {Sha256} from "../src/sha256.ts";
const bytes=new TextEncoder().encode("%PDF-1.7 synthetic"),sha=new Sha256().update(bytes).hex(),rel="Collected/"+sha+".pdf";
const ref:CollectionReference={documentKey:"generic-doc",companyNamespace:"example",internalPN:"EXAMPLE-1",internalCL1:"A",manufacturerKey:"generic",manufacturerPN:"SYNTHETIC",documentKind:"datasheet",documentRevision:"1",sourceUrl:"https://example.com/test.pdf",sourceName:"test.pdf",evidenceId:"doc",sha256:sha,size:bytes.length,root:"datasheets",file:rel,kind:"datasheet",disposition:"stage-copy",reviewer:"generic-reviewer"};
const plan:DocumentCollectionPlan={schema:"mdse-bom-document-collection/1",bomSha256:"a".repeat(64),authorizesWrite:false,findings:[],references:[ref,{...ref,internalPN:"EXAMPLE-2"}],copies:[{path:"Datasheets/"+rel,sha256:sha,size:bytes.length,fileIndex:0}]};
const obs=(entries:StorageEntry[]):RootObservation=>({root:"datasheets",entries,observedAt:"2026-12-21T00:00:00Z"});
const row=(file:string,hash:string|undefined=sha):StorageEntry=>({file,kind:"file",size:bytes.length,sha256:hash});
test("missing reference staged once, later import reuses exact physical bytes",()=>{
 const first=reviewDocumentStorage(plan,[obs([])]);assert.deepEqual(first.findings,[]);assert.equal(first.copies.length,1);assert.equal(first.references[0].storageStatus,"missing-copy");
 const second=reviewDocumentStorage(plan,[obs([{file:"Collected",kind:"directory"},row(rel)])]);assert.deepEqual(second.findings,[]);assert.equal(second.copies.length,0);assert.ok(second.references.every(r=>r.storageStatus==="reuse"));assert.equal(second.authorizesWrite,false);
});
test("unique existing bytes at different filename are reused without changing original",()=>{
 const p=reviewDocumentStorage(plan,[obs([row("by-maker/technical.pdf")])]);assert.deepEqual(p.findings,[]);assert.equal(p.copies.length,0);assert.equal(p.references[0].file,"by-maker/technical.pdf");
});
test("ambiguous duplicate, differing exact target, unverified and missing roots hold",()=>{
 for(const entries of [[row("one.pdf"),row("two.pdf")],[row(rel,"b".repeat(64)),row("one.pdf")],[{...row("one.pdf"),sha256:undefined}],[row(rel.toUpperCase())],[row("Collected")],[{file:rel,kind:"directory"}],[row("one.exe")]] as StorageEntry[][]){
  assert.ok(reviewDocumentStorage(plan,[obs(entries)]).findings.length);
 }
 assert.ok(reviewDocumentStorage(plan,[]).findings.length);
 assert.ok(reviewDocumentStorage(plan,[obs([row("same.pdf"),row("SAME.pdf")])]).findings.length);
});
test("controlled original must match exact original path and hash",()=>{
 const p={...plan,copies:[],references:[{...ref,disposition:"link-only" as const,file:"controlled.pdf",size:null}]};
 assert.equal(reviewDocumentStorage(p,[obs([row("controlled.pdf")])]).references[0].storageStatus,"verified-original");
 assert.ok(reviewDocumentStorage(p,[obs([row("other.pdf")])]).findings.length);
 assert.ok(reviewDocumentStorage(p,[obs([row("controlled.pdf","b".repeat(64))])]).findings.length);
});
function dir(name:string,children:any[]):ReadDirectory{return {kind:"directory",name,async *entries(){for(const h of children)yield [h.name,h];}};}
function file(name:string,b:Uint8Array){return {kind:"file",name,getFile:async()=>new File([b],name,{lastModified:1})};}
test("read-only walker fingerprints relevant size and retains collision paths",async()=>{
 const o=await observeDocumentRoot("datasheets",dir("Datasheets",[dir("old",[file("existing.pdf",bytes)]),file("unrelated.txt",new Uint8Array(1))]),plan.references);
 assert.equal(o.entries.find(e=>e.file==="old/existing.pdf")?.sha256,sha);
 assert.equal(o.entries.find(e=>e.file==="unrelated.txt")?.sha256,undefined);
 assert.equal(reviewDocumentStorage(plan,[o]).copies.length,0);
 await assert.rejects(observeDocumentRoot("datasheets",dir("Datasheets",[file("a.pdf",bytes),file("A.pdf",bytes)]),plan.references),/colliding/);
});
test("read errors and changed metadata hold the scan",async()=>{
 const broken={kind:"file",name:"bad.pdf",getFile:async()=>{throw Error("permission");}};
 await assert.rejects(observeDocumentRoot("datasheets",dir("Datasheets",[broken]),plan.references),/permission/);
 let reads=0;const changed={kind:"file",name:"change.pdf",getFile:async()=>new File([bytes],"change.pdf",{lastModified:++reads})};
 await assert.rejects(observeDocumentRoot("datasheets",dir("Datasheets",[changed]),plan.references),/changed/);
});
test("map binding rejects mismatched vault, duplicate/missing/overlapping roots and invalid paths",()=>{
 const uid="12345678901234567abcdefghijklm",m={schema:"mdse-portable-locations/1",vaultUid:uid,roots:[{id:"vault",effectivePath:"C:\\Workspace\\Vault"},{id:"datasheets",effectivePath:"D:\\Other\\Datasheets"}]};
 assert.equal(documentLocationMap(m,uid,["datasheets"]).get("datasheets"),"D:\\Other\\Datasheets");
 assert.throws(()=>documentLocationMap(m,"x",["datasheets"]),/vault/);
 assert.throws(()=>documentLocationMap(m,uid,["drawings"]),/Missing/);
 assert.throws(()=>documentLocationMap({...m,roots:[...m.roots,m.roots[1]]},uid,["datasheets"]),/duplicate/);
 assert.throws(()=>documentLocationMap({...m,roots:[m.roots[0],{id:"datasheets",effectivePath:"C:\\Workspace\\Vault\\files"}]},uid,["datasheets"]),/Overlapping/);
});
test("mapped proposal and capture roots cannot be used as document collection roots",()=>{
 const uid="20261222000000000pilot--------",m={schema:"mdse-portable-locations/1",vaultUid:uid,roots:[{id:"vault",effectivePath:"C:\\Vault"},{id:"ai-evidence",effectivePath:"D:\\AI-Evidence"},{id:"capture-inbox",effectivePath:"C:\\Capture"}]};
 for(const id of ["ai-evidence","capture-inbox"])assert.throws(()=>documentLocationMap(m,uid,[id]),/not an engineering document/);
});
