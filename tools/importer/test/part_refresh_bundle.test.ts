import test from "node:test";
import assert from "node:assert/strict";
import {buildIndex} from "../../workbench/src/index.ts";
import {buildEffectiveParameterIndex,epRefreshPackage} from "../../workbench/src/effective_parameters.ts";
import {renderExtBlock} from "../../workbench/src/ext_files.ts";
import {Sha256} from "../src/sha256.ts";
import {validatePartRefreshRequest,collectPartRefreshEvidence,makePartRefreshManifest} from "../src/part_refresh_bundle.ts";
import type {RefreshReadRoot} from "../src/part_refresh_bundle.ts";
const payload=new TextEncoder().encode("%PDF synthetic test content");
const hash=new Sha256().update(payload).hex();
const ref={kind:"datasheet" as const,root:"datasheets",file:"Family/example.pdf",rev:"A",sha256:hash,size:payload.length,mtime:0,added:"",by:""};
const note=(key:string,body:string[],parents:string[]=[],abstract=false,extra="")=>["---","type: Object","id: "+key,"uid: "+key,...(abstract?["abstract: true"]:["partNumber: "+key,"revision: A"]), "---","# "+key,extra,"## SysML v2","","```sysml","package "+key+" {","    "+(abstract?"abstract ":"")+"part def "+key+(parents.length?" :> "+parents.join(", "):"")+" {",...body.map(l=>"        "+l),"    }","}","```",""].join("\n");
const a=note("A",["attribute voltage : ScalarValues::Real [0..1]; // review unit: V"],[],true);
const b=note("B",[],["A::A"],false,"\n"+renderExtBlock(ref)+"\n");
const c=note("C",[],["A::A"],false,"\n"+renderExtBlock(ref)+"\n");
const live:[string,string][]=[["Concepts/A.md",a],["Parts/B.md",b],["Parts/C.md",c]];
function request(notes=live,selected=["Parts/B.md","Parts/C.md"],withDocs=true){
 const ix=buildIndex(new Map(notes)),rows=buildEffectiveParameterIndex(ix).rows.filter(r=>selected.includes(r.note.path));
 return JSON.parse(JSON.stringify(epRefreshPackage(rows,ix,new Set(withDocs?selected.map(p=>JSON.stringify([p,0])):[]))));
}
function file(name:string,data=payload,mtime=0){
 return {kind:"file" as const,name,async getFile(){return {size:data.length,lastModified:mtime,async arrayBuffer(){return data.slice().buffer;}}}};
}
function dir(name:string,children:{name:string;kind:"file"|"directory"}[]):RefreshReadRoot{
 return {kind:"directory",name,async *entries(){for(const c of children)yield [c.name,c];}};
}
const mapped=(data=payload)=>new Map([["datasheets",dir("Datasheets",[dir("Family",[file("example.pdf",data)])])]]);
test("selected identities, exact inheritance and references reconstructed; shared evidence copied once",async()=>{
 const model=validatePartRefreshRequest(request(),live);
 assert.equal(model.notes.length,3);assert.deepEqual(model.requestedRoots,["datasheets"]);
 const e=await collectPartRefreshEvidence(model,mapped());
 assert.equal(e.files.length,1);assert.equal(e.associations.length,2);assert.equal(e.summary.uniqueBytes,payload.length);
 assert.equal(e.associations[0]!.ownerRevision,"A");assert.equal(e.associations[0]!.packagePath,"Evidence/"+hash+".pdf");
 assert.deepEqual(e.files[0]!.bytes,payload);
 const m=makePartRefreshManifest(model,e,{vaultUid:"synthetic-vault",reviewer:"example------",locationMapSha256:"b".repeat(64),requestFileSha256:"c".repeat(64)});
 assert.equal(m.authorizesWrite,false);assert.equal(m.files[0]!.sha256,hash);assert(!JSON.stringify(m).includes("C:\\\\"));
});
test("changed part, abstract, spoofed values and unselected new document cannot pass exact request verification",()=>{
 const r=request();
 const altered=structuredClone(r);altered.parts[0].parameters[0].value=999;
 assert.throws(()=>validatePartRefreshRequest(altered,live),/changed/);
 const drift=live.map(([p,t])=>[p,p==="Concepts/A.md"?t.replace("review unit: V","review unit: mV"):t] as [string,string]);
 assert.throws(()=>validatePartRefreshRequest(r,drift),/changed/);
 const wrong=structuredClone(r);wrong.parts[0].selectedDocumentReferences[0].file="Family/other.pdf";
 assert.throws(()=>validatePartRefreshRequest(wrong,live),/reference absent/);
 assert.throws(()=>validatePartRefreshRequest(r,[...live,["Other/B.md",b]]),/identity/);
});
test("missing mapped root, byte mismatch and exact path spelling collision are held",async()=>{
 const model=validatePartRefreshRequest(request(),live);
 await assert.rejects(collectPartRefreshEvidence(model,new Map()),/Choose the mapped/);
 const changed=payload.slice();changed[0]^=1;
 await assert.rejects(collectPartRefreshEvidence(model,mapped(changed)),/bytes changed/);
 const alias=new Map([["datasheets",dir("Datasheets",[dir("Family",[file("example.pdf"),file("EXAMPLE.pdf")])])]]);
 await assert.rejects(collectPartRefreshEvidence(model,alias),/ambiguous/);
 const wrongCase=new Map([["datasheets",dir("Datasheets",[dir("family",[file("example.pdf")])])]]);
 await assert.rejects(collectPartRefreshEvidence(model,wrongCase),/case-mismatched/);
});
test("unsafe paths, executable types, missing size/hash, duplicate and redline associations are held",()=>{
 for(const change of [{file:"../escape.pdf"},{file:"Family/payload.exe"},{size:0},{sha256:""},{drawingRole:"redline" as const}]){
  const newB=b.replace(renderExtBlock(ref),renderExtBlock({...ref,...change}));
  const notes=live.map(([p,t])=>[p,p==="Parts/B.md"?newB:t] as [string,string]);
  assert.throws(()=>validatePartRefreshRequest(request(notes,["Parts/B.md"]),notes),/not a supported/);
 }
 const dup=live.map(([p,t])=>[p,p==="Parts/B.md"?t.replace(renderExtBlock(ref),renderExtBlock(ref)+"\n"+renderExtBlock(ref)):t] as [string,string]);
 assert.throws(()=>validatePartRefreshRequest(request(dup,["Parts/B.md"]),dup),/ambiguous/);
});
test("model-only selection permitted without implied evidence; unselected documents never read",async()=>{
 const model=validatePartRefreshRequest(request(live,["Parts/B.md"],false),live);
 assert.deepEqual(model.requestedRoots,[]);
 const e=await collectPartRefreshEvidence(model,new Map());
 assert.equal(e.summary.uniqueFiles,0);assert.equal(e.associations.length,0);
});
test("changed file metadata during capture holds even if first read hash matched",async()=>{
 const model=validatePartRefreshRequest(request(),live);let reads=0;
 const rotating={kind:"file" as const,name:"example.pdf",async getFile(){return {size:payload.length,lastModified:++reads,async arrayBuffer(){return payload.slice().buffer;}}}};
 await assert.rejects(collectPartRefreshEvidence(model,new Map([["datasheets",dir("Datasheets",[dir("Family",[rotating])])]])),/bytes changed/);
});
