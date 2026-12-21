import test from "node:test";
import assert from "node:assert/strict";
import {inspectIntakeSnapshot} from "../src/intake_snapshot.ts";
import {importPackageHash} from "../../core/src/import_package.ts";
const uid="20260101000000000abcdefghijklm";
const body={schema:"mdse-pilot-workspace/0.1",at:"2026-01-01T00:00:00.000Z",reviewer:"engineer",vaultUid:uid,queue:{batches:[{batchId:"F1",state:"queued",files:2}]},register:{sequence:0,counts:{},sources:[{relativePath:"<img onerror=alert(1)>",root:"synthetic"}],inventory:[],duplicates:[],dispositions:[],incoming:[],outgoing:[],receiptLinks:[]},office:[],authorizesVaultWrite:false,authorizesFileAction:false,authorizesRelease:false,authorizesAIExecution:false};
async function snapshot(value:Record<string,unknown>){return JSON.stringify({...value,snapshotSha256:await importPackageHash(JSON.stringify(value,null,2)+"\n")});}
test("intake projection shows assigned work and register without granting authorization",async()=>{
 const data=await inspectIntakeSnapshot(await snapshot(body),uid);
 assert.equal(data.groups[0].rows[0].batchId,"F1");assert.equal(data.groups[1].rows[0].relativePath,"<img onerror=alert(1)>");assert.equal(data.groups.length,9);
});
test("foreign, unbound, modified and invalid snapshots are held",async()=>{
 const raw=await snapshot(body);
 await assert.rejects(inspectIntakeSnapshot(raw,"20260101000000000abcdefghijklz"),/not bound/);
 await assert.rejects(inspectIntakeSnapshot(raw,null),/identity/);
 await assert.rejects(inspectIntakeSnapshot(raw.replace("queued","approved"),uid),/checksum/);
 await assert.rejects(inspectIntakeSnapshot(await snapshot({...body,vaultUid:undefined}),uid),/not bound/);
 await assert.rejects(inspectIntakeSnapshot(await snapshot({...body,authorizesFileAction:true}),uid),/review-only/);
 await assert.rejects(inspectIntakeSnapshot(await snapshot({...body,queue:{batches:[null]}}),uid),/rows/);
});

test("file selection uses only text, and a failed replacement clears previous private records",async()=>{
 const {mountIntakeSnapshot}=await import("../src/intake_snapshot.ts");
 class Element {
  children:Element[]=[];textContent="";value="";hidden=false;files:any[]=[];style={};type="";accept="";placeholder="";onchange:any;oninput:any;onclick:any;
  tag:string;constructor(tag:string){this.tag=tag;}
  ownerDocument={createElement:(tag:string)=>new Element(tag)};
  appendChild(e:Element){this.children.push(e);return e;}
  replaceChildren(){this.children=[];}
  setAttribute(){}
 }
 const root=new Element("root"),controller=mountIntakeSnapshot(root as unknown as HTMLElement,async()=>uid),file=root.children.find(e=>e.type==="file")!;
 const raw=await snapshot(body);file.files=[{size:raw.length,text:async()=>raw}];await file.onchange();
 const all=(e:Element):string=>[e.textContent,...e.children.map(all)].join(" ");
 assert.match(all(root),/F1 · queued/);assert.match(all(root),/Snapshot only/);
 file.files=[{size:raw.length,text:async()=>raw.replace("queued","approved")}];await file.onchange();
 assert.match(all(root),/checksum mismatch/);assert.doesNotMatch(all(root),/F1/);
 controller.destroy();assert.equal(root.children.length,0);
});
