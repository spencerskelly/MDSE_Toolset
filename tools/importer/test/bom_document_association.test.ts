import {test} from "node:test";
import assert from "node:assert/strict";
import {previewDocumentAssociations} from "../src/bom_document_association.ts";
import {registerInventoryDraft} from "../src/bom_document_register.ts";
import {renderExtBlock} from "../../workbench/src/ext_files.ts";
import type {StorageReview,ReferenceStorageRow} from "../src/bom_document_storage.ts";
const bom="a".repeat(64),sha="b".repeat(64),uid="12345678901234567abcdefghijklm",author="genericreview";
const ref:ReferenceStorageRow={documentKey:"synthetic-doc",companyNamespace:"example",internalPN:"EXAMPLE-1",internalCL1:"A",manufacturerKey:"maker",manufacturerPN:"SYNTHETIC",documentKind:"datasheet",documentRevision:"1",sourceUrl:"https://example.com/test.pdf",sourceName:"test.pdf",evidenceId:"doc",sha256:sha,size:100,root:"datasheets",file:"old/test.pdf",kind:"datasheet",disposition:"stage-copy",reviewer:author,storageStatus:"reuse",reason:"observed"};
const review:StorageReview={schema:"mdse-document-storage-review/1",authorizesWrite:false,findings:[],references:[ref],copies:[],observations:[{root:"datasheets",observedAt:"2026-12-22T00:00:00.000Z",entries:1}]};
function note(rev="A",additional="",body=""){return `---\ntype: Object\nsubtype: part\nid: OBJ-00001\nuid: ${uid}\nstatus: draft\neaType: BOM\nsourceRole: authoritative-model\npartNumber: "EXAMPLE-1"\n${rev?"revision: "+rev+"\n":""}${additional}---\n# Example\n${body}\n## Source: EA\n- BOM source: generic.xlsx (SHA-256 ${bom})\n## SysML v2\n`;}
const plan=(txt=note(),r=review,ns="example")=>previewDocumentAssociations(r,[["Moved/Example.md",txt]],bom,ns);
test("exact imported revision and source match produces UID-bound proposal independent of path",()=>{const p=plan();assert.equal(p.rows[0].status,"propose-link");assert.equal(p.rows[0].targetUid,uid);assert.equal(p.rows[0].targetPath,"Moved/Example.md");assert.equal(p.authorizesWrite,false);assert.match(p.rows[0].targetSha256!,/^[a-f0-9]{64}$/);});
test("master or other revision, incorrect namespace, duplicate fields and stale BOM witness hold",()=>{
 for(const [txt,ns] of [[note(""),"example"],[note("B"),"example"],[note(),"other"],[note("A","revision: A\n"),"example"],[note().replace(bom,"c".repeat(64)),"example"],[note("A","companyNamespace: other\n"),"example"],[note().replace("status: draft","status: obsolete"),"example"]])assert.equal(plan(txt,review,ns).rows[0].status,"held");
 const dup=previewDocumentAssociations(review,[["A.md",note()],["B.md",note()]],bom,"example");assert.equal(dup.rows[0].status,"held");
});
test("pending install never produces link proposal; exact existing reference reused and conflict held",()=>{
 assert.equal(plan(note(),{...review,references:[{...ref,storageStatus:"missing-copy"}]}).rows[0].status,"pending-install");
 const block=renderExtBlock({kind:"datasheet",root:ref.root,file:ref.file,rev:"1",sha256:sha,size:100,mtime:1,added:"2026-12-22",by:author});
 assert.equal(plan(note("A","",block)).rows[0].status,"already-linked");
 assert.equal(plan(note("A","",block.replace(sha,"c".repeat(64)))).rows[0].status,"held");
});
test("controlled drawing with mismatched literal revision is held and unsupported file type held",()=>{
 const d={...ref,kind:"drawing",documentKind:"drawing",file:"example.pdf",documentRevision:"B",disposition:"link-only" as const,storageStatus:"verified-original" as const};
 assert.equal(plan(note(),{...review,references:[d]}).rows[0].status,"held");
 assert.equal(plan(note(),{...review,references:[{...ref,file:"test.txt"}]}).rows[0].status,"held");
});
test("register events are deterministic inventory assertions, never verified observations or imported statuses",()=>{
 const draft={...review,bomSha256:bom,vaultUid:uid,locationMapSha256:"c".repeat(64),reviewer:author,observedOnly:true as const,copies:[],references:[ref,{...ref,documentKey:"other",storageStatus:"missing-copy" as const,file:"Collected/test.pdf"}]};
 const events=registerInventoryDraft(draft);assert.deepEqual(events,registerInventoryDraft(draft));assert.equal(events[0].type,"inventory");assert.equal(events[0].data.reportedSha256,sha);assert.equal(events[1].data.reportedAccess,"unknown");assert.equal(events[1].data.reportedSha256,null);assert.equal(events[1].data.reportedSize,null);
 assert.throws(()=>registerInventoryDraft({...draft,findings:[{code:"HOLD",detail:"held"}]}),/Unresolved/);
});
