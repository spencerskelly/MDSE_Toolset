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
 const current=await snapshot(withProgress(progress));file.files=[{size:current.length,text:async()=>current}];await file.onchange();
 assert.match(all(root),/2 identified · 1 technically reviewed · 1 receipt-linked/);
 assert.match(all(root),/Protected or unknown: 2/);
 const select=root.children.find(e=>e.tag==="select")!;select.value="10";select.onchange();
 assert.match(all(root),/missing.pdf · Reported only/);assert.match(all(root),/source-observation-required/);
 file.files=[{size:raw.length,text:async()=>raw.replace("queued","approved")}];await file.onchange();
 assert.match(all(root),/checksum mismatch/);assert.doesNotMatch(all(root),/F1|missing.pdf|technically reviewed/);
 controller.destroy();assert.equal(root.children.length,0);
});

const migrationRows=[
 {root:"documents",relativePath:"example.pdf",observationId:"OBS",state:"technical-review-complete",issues:[],protectedLocation:true,receiptLinked:true,importedRecorded:false,sourceReview:"reviewed-complete",disposition:"retain"},
 {root:"documents",relativePath:"missing.pdf",observationId:null,state:"reported-only",issues:["source-observation-required"],protectedLocation:true,receiptLinked:false,importedRecorded:false,sourceReview:null,disposition:null}
];
const migrationTotals={identifiedLocations:2,stages:{"technical-review-complete":1,"reported-only":1},receiptLinkedLocations:1,recordedImportedLocations:0,protectedOrUnknownLocations:2,dispositionRecords:{retain:1}};
const progress={...migrationTotals,documents:1,revisions:1,historicalObservations:0,byRoot:[{root:"documents",...migrationTotals}],rows:migrationRows,authorizesFileAction:false};
const withProgress=(p:unknown)=>({...body,register:{...body.register,migrationProgress:p}});
test("migration view shows reviewed technical scope independently of receipt and disposition",async()=>{
 const d=await inspectIntakeSnapshot(await snapshot(withProgress(progress)),uid);
 assert.equal(d.groups[0].label,"Assigned AI batches");assert.equal(d.groups[0].rows[0].batchId,"F1");
 assert.equal(d.groups.find(g=>g.label==="Migration overview")?.rows[0].identifiedLocations,2);
 assert.equal(d.groups.find(g=>g.label==="Migration locations")?.rows[0].disposition,"retain");
});
test("migration snapshot with inconsistent totals, duplicate locations, or action authority is held",async()=>{
 for(const p of [{...progress,identifiedLocations:3},{...progress,byRoot:[]},{...progress,authorizesFileAction:true},
  {...progress,rows:[migrationRows[0],{...migrationRows[1],relativePath:"EXAMPLE.PDF"}]},
  {...progress,receiptLinkedLocations:2},{...progress,dispositionRecords:{retain:2}}]){
  await assert.rejects(inspectIntakeSnapshot(await snapshot(withProgress(p)),uid),/migration/i);
 }
});
