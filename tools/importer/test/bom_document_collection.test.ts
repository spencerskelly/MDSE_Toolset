import {test} from "node:test";
import assert from "node:assert/strict";
import {planBomDocuments} from "../src/bom_document_collection.ts";
import {Sha256} from "../src/sha256.ts";
const bom="a".repeat(64),reviewer="generic-reviewer",bytes=new TextEncoder().encode("%PDF-1.7\nSynthetic test only");
const sha=new Sha256().update(bytes).hex(),file={name:"example.pdf",sha256:sha,size:bytes.length,bytes};
const inventory=new Map([["EXAMPLE-1",new Set(["A"])],["EXAMPLE-2",new Set(["B"])]]);
function fixture(){
 const parts=[...inventory].map(([partNumber,rs])=>({companyNamespace:"example",partNumber,cl1:[...rs][0],scope:"revision",reviewStatus:"approved",evidenceId:"bom"}));
 const manufacturer_map=parts.map(p=>({companyNamespace:"example",internalPN:p.partNumber,internalCL1:p.cl1,manufacturerKey:"example-maker",manufacturerPN:"GENERIC-1",evidenceId:"bom",reviewStatus:"approved"}));
 const documents=manufacturer_map.map(m=>({...m,documentKey:"generic-document",documentKind:"datasheet",documentRevision:"1",copyPolicy:"copy-reference",evidenceId:"doc"}));
 return {schemaVersion:"mdse-enhancement/0.1",author:reviewer,parts,manufacturer_map,documents,evidence:[{evidenceId:"bom",sha256:bom,sourceName:"example.xlsx"},{evidenceId:"doc",sha256:sha,sourceName:file.name,sourceKind:"public-manufacturer-reference",sourceUrl:"https://example.com/example.pdf",namedFolder:"datasheets",relativePath:"Example/example.pdf"}]};
}
const plan=(f=fixture(),files=[file],author=reviewer)=>planBomDocuments(f,bom,inventory,files,author);
test("shared datasheet byte content staged once with two exact revision references",()=>{const p=plan();assert.deepEqual(p.findings,[]);assert.equal(p.references.length,2);assert.equal(p.copies.length,1);assert.equal(p.references[0].file,p.references[1].file);assert.equal(p.authorizesWrite,false);assert.equal(p.copies[0].path,"Datasheets/Collected/"+sha+".pdf");});
test("controlled original creates only proposed link, not staged copy",()=>{const f=fixture();f.documents.forEach(d=>d.copyPolicy="link-existing");const p=plan(f,[]);assert.deepEqual(p.findings,[]);assert.equal(p.copies.length,0);assert.ok(p.references.every(r=>r.disposition==="link-only"));});
test("protect selected identity, review and manufacturer association",()=>{let f=fixture();f.documents[0].internalCL1="X";assert.ok(plan(f).findings.some(i=>i.code==="PART_REVISION"));f=fixture();f.manufacturer_map=[];assert.ok(plan(f).findings.some(i=>i.code==="MANUFACTURER_MAPPING"));f=fixture();f.documents[0].reviewStatus="proposed";assert.ok(plan(f).findings.some(i=>i.code==="REVIEW"));assert.equal(plan(f,[], "other").findings[0].code,"MANIFEST");});
test("reject forged file checksum, unsafe URL, unassigned file and conflicting root",()=>{assert.equal(plan(fixture(),[{...file,bytes:new Uint8Array(bytes.length)}]).findings[0].code,"FILE_INTEGRITY");let f=fixture();f.evidence[1].sourceUrl="https://example.com/example.pdf?token=secret";assert.ok(plan(f).findings.some(i=>i.code==="COPY_POLICY"));f=fixture();f.documents[1].documentKind="manual";assert.ok(plan(f).findings.some(i=>i.code==="CANONICAL_ROOT"));assert.ok(plan(fixture(),[file,{...file,name:"unused.pdf"}]).findings.some(i=>i.code==="UNASSIGNED_FILE"));});
test("reject unsafe link destination and ambiguous evidence",()=>{let f=fixture();f.documents.forEach(d=>d.copyPolicy="link-existing");f.evidence[1].relativePath="../private.pdf";assert.ok(plan(f,[]).findings.some(i=>i.code==="LINK_LOCATION"));f=fixture();f.evidence.push(f.evidence[1]);assert.ok(plan(f).findings.some(i=>i.code==="REVIEW"));});
test("a different revision of a document may link to the same part",()=>{const f=fixture();f.documents[1]={...f.documents[0],documentRevision:"2"};assert.deepEqual(plan(f).findings,[]);});
