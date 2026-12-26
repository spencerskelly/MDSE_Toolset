import test from "node:test";
import assert from "node:assert/strict";
import {buildIndex} from "../../workbench/src/index.ts";
import {buildEffectiveParameterIndex,epRefreshPackage} from "../../workbench/src/effective_parameters.ts";
import {renderExtBlock} from "../../workbench/src/ext_files.ts";
import {Sha256,sha256Text} from "../../importer/src/sha256.ts";
import {validatePartRefreshRequest,collectPartRefreshEvidence,makePartRefreshManifest} from "../../importer/src/part_refresh_bundle.ts";
import {reviewPartRefreshProposals,compileReviewedPartRefresh} from "../../importer/src/part_refresh_review.ts";
import {bomOwnedHash} from "../../core/src/bom_own.ts";
import type {RefreshReadRoot} from "../../importer/src/part_refresh_bundle.ts";
const payload=new TextEncoder().encode("%PDF synthetic test content");
const hash=new Sha256().update(payload).hex();
const ref={kind:"datasheet" as const,root:"datasheets",file:"Family/example.pdf",rev:"A",sha256:hash,size:payload.length,mtime:0,added:"",by:""};
const note=(key:string,body:string[],parents:string[]=[],abstract=false,extra="")=>["---","type: Object","id: OBJ-0000"+key.charCodeAt(0),"uid: 202612221200000"+key.charCodeAt(0)+"example------",...(abstract?["abstract: true"]:["partNumber: "+key,"revision: A","status: Draft","sourceRole: authoritative-model","primarySymbol: "+key+"::"+key]), "---","# "+key,extra,"## SysML v2","","```sysml","package "+key+" {","    "+(abstract?"abstract ":"")+"part def "+key+(parents.length?" :> "+parents.join(", "):"")+" {",...body.map(l=>"        "+l),"    }","}","```",""].join("\n");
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

async function setup(notes=live,selected=["Parts/B.md"]){
 const model=validatePartRefreshRequest(request(notes,selected),notes),e=await collectPartRefreshEvidence(model,mapped());
 const manifest=makePartRefreshManifest(model,e,{vaultUid:"20261222120000000example------",reviewer:"example------",locationMapSha256:"b".repeat(64),requestFileSha256:sha256Text(JSON.stringify(model.request))});
 const owner=(model.request as any).parts[0],assoc=manifest.associations[0]!;
 const row={ownerUid:owner.uid,ownerPath:owner.path,ownerRevision:owner.revision,modelSha256:owner.modelSha256,fieldName:"voltage",operation:"add-value",currentValue:null,proposedValue:0,valueType:"number",unit:"V",evidenceSha256:assoc.sha256,evidencePackagePath:assoc.packagePath,locator:"page 2, table 1",conditions:"",confidence:"high",rationale:"Synthetic evidence"};
 const pack={schema:"mdse-part-refresh-proposals/1",modelSelectionSha256:model.modelSelectionSha256,proposals:[row]};
 return {model,manifest,pack,notes};
}

import {verifyPartRefreshHandoff} from "../src/part_refresh_apply.ts";
import {txExecute} from "../../core/src/transaction.ts";
const actor="example------",marker="vault_uid: 20261222120000000example------\nschema: mdse-vault/0.1\n";
async function handoff(){
 const {model,manifest,pack,notes}=await setup();
 const candidate=compileReviewedPartRefresh(pack,model,manifest,manifest,notes,[1],actor);
 const h={schema:"mdse-part-refresh-handoff/1",requestText:JSON.stringify(model.request),manifestText:JSON.stringify(manifest),proposalText:JSON.stringify(pack),vaultMarkerSha256:sha256Text(marker),candidate};
 const evidence={name:hash+".pdf",size:payload.length,async arrayBuffer(){return payload.slice().buffer;}};
 return {h,evidence,notes};
}
test("reconstruct exact candidate; original notes untouched until separate writer",async()=>{
 const {h,evidence,notes}=await handoff();
 const r=await verifyPartRefreshHandoff(JSON.stringify(h),[evidence],notes,marker,actor);
 assert.equal(r.writes.length,1);assert.equal(r.writes[0]!.before,b);assert.equal(r.writes[0]!.after,h.candidate.changes[0]!.after);
 assert.equal(notes[1]![1],b);
});
test("arbitrary postimage, preimage, row selection and stale whole-model snapshot rejected",async()=>{
 const {h,evidence,notes}=await handoff();
 for(const mutate of [(x:typeof h)=>{x.candidate.changes[0]!.after+="malicious";},(x:typeof h)=>{x.candidate.changes[0]!.before+="changed";},(x:typeof h)=>{x.candidate.approvedRows=[99];}]){
  const bad=structuredClone(h);mutate(bad);await assert.rejects(verifyPartRefreshHandoff(JSON.stringify(bad),[evidence],notes,marker,actor));
 }
 await assert.rejects(verifyPartRefreshHandoff(JSON.stringify(h),[evidence],notes.map(([p,t])=>[p,p==="Parts/C.md"?t+"\nother edit":t]),marker,actor),/Candidate differs/);
});
test("wrong vault, reviewer, stale ancestor, missing, extra and changed evidence held",async()=>{
 const {h,evidence,notes}=await handoff(),raw=JSON.stringify(h);
 await assert.rejects(verifyPartRefreshHandoff(raw,[evidence],notes,marker+"changed",actor),/Vault marker/);
 await assert.rejects(verifyPartRefreshHandoff(raw,[evidence],notes,marker,"unknown------"),/reviewing author/);
 await assert.rejects(verifyPartRefreshHandoff(raw,[evidence],notes.map(([p,t])=>[p,p==="Concepts/A.md"?t.replace("review unit: V","review unit: mV"):t]),marker,actor),/changed/);
 await assert.rejects(verifyPartRefreshHandoff(raw,[],notes,marker,actor),/Evidence/);
 await assert.rejects(verifyPartRefreshHandoff(raw,[evidence,evidence],notes,marker,actor),/exactly/);
 await assert.rejects(verifyPartRefreshHandoff(raw,[{...evidence,arrayBuffer:async()=>new Uint8Array(payload.length).buffer}],notes,marker,actor),/bytes differ/);
});
test("shared transaction holds interrupted mutation and preserves prepared preimages; replay rejected",async()=>{
 const {h,evidence,notes}=await handoff(),raw=JSON.stringify(h),r=await verifyPartRefreshHandoff(raw,[evidence],notes,marker,actor);
 const state=new Map(notes);let prepared:any=null,receipt:any=null;
 const adapter={read:async(p:string)=>state.get(p)??null,equal:(x:string,y:string)=>x===y,prepare:async(_m:any,w:any)=>{prepared=w;},finish:async(r:any)=>{receipt=r;},compareWrite:async(p:string,b:string|null,a:string|null)=>{assert.equal(state.get(p),b);state.set(p,a!);throw Error("simulated interruption after write");}};
 await assert.rejects(txExecute(adapter,{id:"fixture",actor,context:"refresh",capability:"test",at:"now"},r.writes,"hold"),/held/);
 assert.equal(prepared[0].before,b);assert.equal(receipt,null);assert.equal(state.get(r.writes[0]!.path),r.writes[0]!.after);
 await assert.rejects(verifyPartRefreshHandoff(raw,[evidence],[...state],marker,actor),/changed/);
});
import {verifyPartRefreshReversal} from "../src/part_refresh_apply.ts";
test("guarded undo must reconstruct the same original and refuses intervening edits",async()=>{
 const {h,evidence,notes}=await handoff(),raw=JSON.stringify(h);
 const r=await verifyPartRefreshHandoff(raw,[evidence],notes,marker,actor);
 const current=new Map(notes);for(const w of r.writes)current.set(w.path,w.after);
 const undo=await verifyPartRefreshReversal(raw,[evidence],[...current],marker,actor);
 assert.deepEqual(undo.writes,r.writes.map(w=>({path:w.path,before:w.after,after:w.before})));
 current.set(r.writes[0]!.path,r.writes[0]!.after+"\nsubsequent change");
 await assert.rejects(verifyPartRefreshReversal(raw,[evidence],[...current],marker,actor),/current target differs/);
});
import {readFileSync} from "node:fs";
import {createContext,runInContext} from "node:vm";
test("generated Workbench bundle exposes same exact verifier",async()=>{
 const {h,evidence,notes}=await handoff();
 const plugin=readFileSync(new URL("../dist/plugin/main.js",import.meta.url),"utf8"),stop=plugin.indexOf("/* sql.js 1.17.0");
 assert.ok(stop>0);
 const context=createContext({TextEncoder,TextDecoder,Uint8Array,ArrayBuffer,crypto,console,setTimeout,clearTimeout});
 runInContext(plugin.slice(0,stop),context);
 const actual=await runInContext("WB.verifyPartRefreshHandoff",context)(JSON.stringify(h),[evidence],notes,marker,actor);
 const expected=await verifyPartRefreshHandoff(JSON.stringify(h),[evidence],notes,marker,actor);
 assert.equal(JSON.stringify(actual),JSON.stringify(expected));
});

import {reviewPartRefreshCollection,preparePartRefreshCollection} from "../src/part_refresh_apply.ts";
import {collectPartRefreshCaptured} from "../../importer/src/part_refresh_bundle.ts";
test("Workbench collection independently reviews exact proposal, reconstructs compatible handoff and holds stale review",async()=>{
 const {h,evidence,notes}=await handoff();
 const input={requestText:h.requestText,manifestText:h.manifestText,proposalText:h.proposalText};
 const r=await reviewPartRefreshCollection(input,[evidence],notes,marker,actor);
 assert.equal(r.rows[0]!.disposition,"eligible");assert.equal(r.rows[0]!.document?.file,ref.file);
 const p=await preparePartRefreshCollection(input,[evidence],notes,marker,actor,[1],r.fingerprint);
 assert.deepEqual((await verifyPartRefreshHandoff(p.text,[evidence],notes,marker,actor)).writes,p.writes);
 await assert.rejects(preparePartRefreshCollection(input,[evidence],notes,marker,actor,[1],"wrong"),/Review changed/);
 await assert.rejects(preparePartRefreshCollection(input,[evidence],notes,marker,actor,[],r.fingerprint));
 const changed=JSON.parse(input.proposalText);changed.proposals[0].conditions="25 C";
 const conditional={...input,proposalText:JSON.stringify(changed)};
 const held=await reviewPartRefreshCollection(conditional,[evidence],notes,marker,actor);
 assert.notEqual(held.rows[0]!.disposition,"eligible");
 await assert.rejects(preparePartRefreshCollection(conditional,[evidence],notes,marker,actor,[1],held.fingerprint));
});
test("desktop evidence reader and legacy Importer reader share exact capture manifest",async()=>{
 const {model}=await setup(live,["Parts/B.md","Parts/C.md"]);
 const browser=await collectPartRefreshEvidence(model,mapped());let reads=0;
 const desktop=await collectPartRefreshCaptured(model,async()=>{reads++;return payload;});
 assert.equal(reads,1);assert.deepEqual(desktop,browser);
 await assert.rejects(collectPartRefreshCaptured(model,async()=>new Uint8Array(payload.length)),/Evidence bytes changed/);
});
