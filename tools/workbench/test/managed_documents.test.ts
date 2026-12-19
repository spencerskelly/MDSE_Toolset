import test from "node:test";
import assert from "node:assert/strict";
import {prepareManagedDocument,applyManagedDocument,managedDocumentHash,inspectDocumentOperations,previewDocumentParentResolution,recordDocumentParentResolution} from "../src/managed_documents.ts";
import {extRefsOf} from "../src/ext_files.ts";
import {retainedBinaryCreate} from "../../core/src/binary_evidence.ts";
import type {ManagedDocumentHost,ManagedDocumentSource,ManagedDocumentPlan} from "../src/managed_documents.ts";
const path="Parts/8302764 E.md",base="---\ntype: Object\nid: OBJ-00001\nuid: 20261206120000000abcdefghijklm\nstatus: Draft\ntags: []\npartNumber: 8302764\nrevision: E\n---\n# Controller\n";
const source:ManagedDocumentSource={name:"8302764 E02.pdf",kind:"drawing",bytes:new TextEncoder().encode("%PDF-1.7\nsynthetic")};
const policy={roots:["Parts","Documents"],extensions:[".md",".pdf"]},at="2026-12-06T00:00:00Z",actor="engineer-a";
function fixture(){
 const notes=new Map([[path,base]]),files=new Map<string,Uint8Array>(),intents=new Map<string,ManagedDocumentPlan>(),outcomes=new Map<string,{state:string;detail:string}>();
 let fail=false,creates=0;
 const host:ManagedDocumentHost={note:async p=>notes.get(p)??null,bucket:async h=>[...files.keys()].filter(p=>p.startsWith("Documents/Managed/"+h+"/")),read:async p=>files.get(p)??null,create:async(p,b)=>{if(files.has(p))throw Error("exists");assert.ok(intents.size);files.set(p,new Uint8Array(b));creates++;},intent:async(id,p)=>{if(intents.has(id))throw Error("exists");intents.set(id,p);},outcome:async(id,r)=>{outcomes.set(id,r);},link:async p=>{if(fail)throw Error("link failure");assert.equal(notes.get(p.notePath),p.before);notes.set(p.notePath,p.after);}};
 return {host,notes,files,intents,outcomes,fail:()=>{fail=true;},creates:()=>creates};
}
test("managed drawing verifies CL1/CL2 association, content identity and source preservation",async()=>{
 const f=fixture(),p=await prepareManagedDocument(f.host,path,source,policy,actor,at);
 assert.equal(p.action,"create");assert.equal(p.ref.rev,"E02");assert.equal(f.files.size,0);
 await applyManagedDocument(f.host,p,source,policy,"document-000001");
 assert.equal(f.creates(),1);assert.equal(extRefsOf(f.notes.get(path)!)[0]!.ref.sha256,p.sha256);assert.equal(f.outcomes.get("document-000001")?.state,"verified");
 const again=await prepareManagedDocument(f.host,path,source,policy,actor,at);
 assert.equal(again.action,"reuse");assert.equal(again.before,again.after);
 await applyManagedDocument(f.host,again,source,policy,"document-000002");assert.equal(f.creates(),1);
});
test("different filename for identical content and corrupt existing file require review",async()=>{
 const f=fixture(),p=await prepareManagedDocument(f.host,path,source,policy,actor,at);
 f.files.set(p.ref.file,new Uint8Array(source.bytes));
 await assert.rejects(prepareManagedDocument(f.host,path,{...source,name:"8302764 E.pdf"},policy,actor,at),/Duplicate content/);
 f.files.set(p.ref.file,new TextEncoder().encode("%PDF-1.7\nchanged"));
 await assert.rejects(prepareManagedDocument(f.host,path,source,policy,actor,at),/differs/);
});
test("revision mismatch, redline, unsupported signatures and unsafe names are blocked",async()=>{
 const f=fixture();for(const name of ["8302764 D.pdf","8302764 E redline.pdf","../8302764 E.pdf"])await assert.rejects(prepareManagedDocument(f.host,path,{...source,name},policy,actor,at));
 await assert.rejects(prepareManagedDocument(f.host,path,{...source,bytes:new TextEncoder().encode("not pdf")},policy,actor,at),/signature/);
});
test("stale proposal and failed association preserve existing document and review evidence",async()=>{
 const f=fixture(),p=await prepareManagedDocument(f.host,path,source,policy,actor,at);
 f.notes.set(path,base+"edited");await assert.rejects(applyManagedDocument(f.host,p,source,policy,"document-000001"),/stale/);assert.equal(f.files.size,0);
 f.notes.set(path,base);f.fail();await assert.rejects(applyManagedDocument(f.host,p,source,policy,"document-000002"),/requires review/);
 assert.equal(await managedDocumentHash(f.files.get(p.ref.file)!),p.sha256);assert.equal(f.notes.get(path),base);assert.equal(f.outcomes.get("document-000002")?.state,"review");
});

test("operation recovery inspection distinguishes verified binary from unlinked note",async()=>{
 const f=fixture(),plan=await prepareManagedDocument(f.host,path,source,policy,actor,at);
 f.fail();await assert.rejects(applyManagedDocument(f.host,plan,source,policy,"document-000003"));
 const rows=await inspectDocumentOperations({list:async()=>["document-000003.intent.json","document-000003.outcome.json"],record:async n=>n.endsWith(".intent.json")?plan:f.outcomes.get("document-000003")??null,note:f.host.note,read:f.host.read});
 assert.equal(rows[0]?.state,"review");assert.equal(rows[0]?.fileState,"matches");assert.equal(rows[0]?.noteState,"before");
 assert.equal(f.files.size,1);
});

test("managed drawing creation can use retained shared binary transaction before association",async()=>{
 const f=fixture(),records=new Map<string,unknown>(),archives=new Map<string,Uint8Array>(),order:string[]=[];
 const create=f.host.create,link=f.host.link;
 f.host.create=async(p,b)=>{
  await retainedBinaryCreate({
   read:async p=>archives.get(p)??await f.host.read(p),
   retain:async(p,b)=>{archives.set(p,b);order.push("archive");},
   record:async(p,r)=>{records.set(p,r);order.push(p.endsWith("prepared.json")?"prepare":"receipt");},
   create:async(p,b)=>{order.push("create");await create(p,b);}
  },{id:"TX-123-0123456789abcdef",actor,context:"Managed drawing",capability:"synthetic",at},p,b);
 };
 f.host.link=async p=>{order.push("link");await link(p);};
 const p=await prepareManagedDocument(f.host,path,source,policy,actor,at);
 await applyManagedDocument(f.host,p,source,policy,"document-000004");
 assert.deepEqual(order,["archive","prepare","create","receipt","link"]);
 assert.equal(archives.size,1);assert.equal(records.size,2);
 assert.equal(f.outcomes.get("document-000004")?.state,"verified");
 const again=await prepareManagedDocument(f.host,path,source,policy,actor,at);
 await applyManagedDocument(f.host,again,source,policy,"document-000005");
 assert.equal(archives.size,1);assert.equal(f.creates(),1);
});
test("binary divergence during note association is held instead of reporting verified",async()=>{
 const f=fixture(),link=f.host.link;
 f.host.link=async p=>{await link(p);f.files.set(p.ref.file,new TextEncoder().encode("external edit"));};
 const plan=await prepareManagedDocument(f.host,path,source,policy,actor,at);
 await assert.rejects(applyManagedDocument(f.host,plan,source,policy,"document-000006"),/requires review/);
 assert.equal(f.outcomes.get("document-000006")?.state,"review");
 assert.equal(new TextDecoder().decode(f.files.get(plan.ref.file)),"external edit");
});
test("copying the reviewed source isolates application from later input mutation",async()=>{
 const f=fixture(),local={...source,bytes:new Uint8Array(source.bytes)},original=new Uint8Array(local.bytes),intent=f.host.intent;
 f.host.intent=async(id,p)=>{await intent(id,p);local.bytes.fill(0);};
 const plan=await prepareManagedDocument(f.host,path,local,policy,actor,at);
 await applyManagedDocument(f.host,plan,local,policy,"document-000007");
 assert.deepEqual(f.files.get(plan.ref.file),original);
 assert.equal(f.outcomes.get("document-000007")?.state,"verified");
});


test("managed document retains explicit child bindings before either child executes",async()=>{
 const f=fixture(),p=await prepareManagedDocument(f.host,path,source,policy,actor,at),id="document-000008";
 const children={binary:"TX-123-0123456789abcdef",note:"TX-124-1111111111111111"};
 const order:string[]=[],create=f.host.create,link=f.host.link;
 f.host.create=async(rel,b,txId)=>{assert.equal(txId,children.binary);assert.deepEqual((f.intents.get(id) as any).childTransactions,children);order.push("binary");await create(rel,b);};
 f.host.link=async(plan,txId)=>{assert.equal(txId,children.note);order.push("note");await link(plan);};
 await applyManagedDocument(f.host,p,source,policy,id,children);assert.deepEqual(order,["binary","note"]);
 assert.notEqual(f.intents.get(id)?.fingerprint,p.fingerprint);
 // Simulate a parent outcome lost after both child transactions completed.
 f.outcomes.delete(id);
 const hash=(s:string)=>managedDocumentHash(new TextEncoder().encode(s));
 const reader={list:async()=>[id+".intent.json"],record:async(n:string)=>n.endsWith(".intent.json")?f.intents.get(id)??null:null,note:f.host.note,read:f.host.read,
  inspectChild:async(txId:string)=>({id:txId,actor,preparedHash:"a".repeat(64),terminalHash:"b".repeat(64),terminalKind:"receipt" as const,authorizesWrite:false as const,targets:txId===children.binary?[{path:p.ref.file,beforeHash:null,afterHash:p.sha256}]:[{path:p.notePath,beforeHash:await hash(p.before),afterHash:await hash(p.after)}]})};
 const rows=await inspectDocumentOperations(reader);assert.equal(rows[0]?.state,"review");assert.match(rows[0]?.detail??"",/Parent recovery eligibility/);
 f.files.set(p.ref.file,new Uint8Array([1]));assert.match((await inspectDocumentOperations(reader))[0]?.detail??"",/Parent recovery held/);
 assert.equal(f.outcomes.has(id),false);
});
test("legacy and invalid child bindings cannot authorize parent recovery",async()=>{
 const f=fixture(),p=await prepareManagedDocument(f.host,path,source,policy,actor,at),id="document-000009";
 await assert.rejects(applyManagedDocument(f.host,p,source,policy,id,{binary:null,note:null}),/Invalid explicit/);
 assert.equal(f.intents.size,0);
 await applyManagedDocument(f.host,p,source,policy,id);f.outcomes.delete(id);
 const rows=await inspectDocumentOperations({list:async()=>[id+".intent.json"],record:async n=>n.endsWith(".intent.json")?p:null,note:f.host.note,read:f.host.read});
 assert.match(rows[0]?.detail??"",/legacy intent lacks explicit child bindings/);
});


async function parentRecoveryFixture(){
 const f=fixture(),p=await prepareManagedDocument(f.host,path,source,policy,actor,at),id="document-000010",children={binary:"TX-123-0123456789abcdef",note:"TX-124-1111111111111111"};
 await applyManagedDocument(f.host,p,source,policy,id,children);
 const prefix=".mdse/document-operations/"+id,records=new Map([[prefix+".intent.json",JSON.stringify(f.intents.get(id))],[prefix+".outcome.json",JSON.stringify({state:"review",detail:"Interrupted after link"})]]);
 const hash=(s:string)=>managedDocumentHash(new TextEncoder().encode(s));
 const child=async(txId:string)=>({id:txId,actor,preparedHash:"a".repeat(64),terminalHash:"b".repeat(64),terminalKind:"receipt" as const,authorizesWrite:false as const,targets:txId===children.binary?[{path:p.ref.file,beforeHash:null,afterHash:p.sha256}]:[{path:p.notePath,beforeHash:await hash(p.before),afterHash:await hash(p.after)}]});
 const host={raw:async(k:string)=>records.get(k)??null,note:f.host.note,read:f.host.read,bucket:f.host.bucket,inspectChild:child,inspectHistoricalChild:child,createExclusive:async(k:string,s:string)=>{assert(!records.has(k));records.set(k,s);}};
 const reader={list:async()=>[...records.keys()].map(k=>k.split("/").at(-1)!),record:async(n:string)=>JSON.parse(records.get(".mdse/document-operations/"+n)??"null"),rawRecord:async(n:string)=>records.get(".mdse/document-operations/"+n)??null,note:host.note,read:host.read,inspectChild:child,inspectHistoricalChild:child};
 return {...f,p,id,prefix,records,host,reader,preview:()=>previewDocumentParentResolution(host,id,policy)};
}
test("document parent terminal disposition preserves intent and review outcome; later edits remain historical",async()=>{
 const f=await parentRecoveryFixture(),p=await f.preview(),original=new Map(f.records),note=f.notes.get(path);
 const r=await recordDocumentParentResolution(f.host,p,policy,"reviewer-a","Verified binary and association",async()=>{});
 assert.equal(r.sourceWrites,false);assert.equal(r.releasesProduct,false);assert.equal(f.notes.get(path),note);
 for(const [k,v] of original)assert.equal(f.records.get(k),v);
 assert.equal((await inspectDocumentOperations(f.reader))[0]?.state,"verified");
 f.notes.set(path,"later legitimate edit");const row=(await inspectDocumentOperations(f.reader))[0];
 assert.equal(row?.state,"verified");assert.equal(row?.noteState,"changed");
 await assert.rejects(recordDocumentParentResolution(f.host,p,policy,"reviewer-a","Repeat",async()=>{}),/existing parent resolution/);
});
test("document parent refuses stale bytes, lost authority and changed retained children",async()=>{
 const f=await parentRecoveryFixture(),p=await f.preview();
 await assert.rejects(recordDocumentParentResolution(f.host,p,policy,"reviewer-a","Review",async()=>{throw Error("Authority revoked");}),/revoked/);
 let n=0;await assert.rejects(recordDocumentParentResolution(f.host,p,policy,"reviewer-a","Review",async()=>{if(++n===2)f.files.set(f.p.ref.file,new Uint8Array([1]));}),/Current file/);
 assert(!f.records.has(f.prefix+".resolution.json"));
 f.files.set(f.p.ref.file,source.bytes);
 const inspect=f.host.inspectChild;f.host.inspectChild=async id=>({...await inspect(id),terminalHash:"0".repeat(64)});
 await assert.rejects(f.preview(),/evidence changed/);
});
test("document parent refuses verified outcome, duplicate bucket and unbound legacy intent",async()=>{
 const f=await parentRecoveryFixture(),out=f.prefix+".outcome.json",old=f.records.get(out)!;
 f.records.set(out,JSON.stringify({state:"verified",detail:"Already complete"}));await assert.rejects(f.preview(),/cannot be replaced/);f.records.set(out,old);
 f.files.set(f.p.ref.file.replace(/\.pdf$/,"-alias.pdf"),source.bytes);await assert.rejects(f.preview(),/bucket differs/);
 f.files.delete(f.p.ref.file.replace(/\.pdf$/,"-alias.pdf"));
 f.records.set(f.prefix+".intent.json",JSON.stringify(f.p));await assert.rejects(f.preview(),/both explicit child bindings/);
});
