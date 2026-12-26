import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {initRegister,appendEvents,inspectRegister,manifestObservations,verifyPreparedManifest} from "./experimental/document-register.mjs";
import {init,enqueue,prepareNext} from "./experimental/intake-queue.mjs";
const at="2026-01-01T00:00:00.000Z",hash="a".repeat(64),hash2="b".repeat(64);
const e=(id,type,data,time=at)=>({id,type,actor:"engineer",at:time,data});
const doc=e("D","document",{documentId:"DOC",title:"Synthetic drawing",number:"EXAMPLE",kind:"drawing"});
const rev=e("R","revision",{revisionId:"REV",documentId:"DOC",literal:"A",state:"released",releaseEvidence:"synthetic evidence"});
const obs=(id,relativePath,opts={},time=at)=>e(id,"observe",{root:"documents",relativePath,revisionId:"REV",access:"full",sha256:hash,size:10,official:"no",restricted:"no",lastOpenedAt:null,lastOpenEvidence:null,...opts},time);
function fixture(t){const p=fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(),"mdse-register-")));t.after(()=>fs.rmSync(p,{recursive:true,force:true}));const r=path.join(p,"register");initRegister(r);return r;}
test("persist identity, observations, separate intake and issued snapshot, replay idempotently",t=>{
 const r=fixture(t);const events=[doc,rev,obs("O1","a.pdf"),obs("O2","b.pdf"),e("I","incoming",{revisionId:"REV",observations:["O1"],stakeholder:"supplier",eventDate:at,baseline:null,evidence:"receipt",status:"received"}),e("OUT","outgoing",{revisionId:"REV",observations:["O2"],stakeholder:"customer",eventDate:at,baseline:"model snapshot",evidence:"sent record",status:"shared"}),e("P","processed",{observationId:"O1",stage:"imported",reference:"verified receipt"})];
 assert.deepEqual(appendEvents(r,events),{written:7,unchanged:0});assert.deepEqual(appendEvents(r,events),{written:0,unchanged:7});
 let s=inspectRegister(r);assert.equal(s.counts.importedCurrent,1);assert.equal(s.incoming.length,1);assert.equal(s.outgoing.length,1);assert.deepEqual(s.exactDuplicateCandidates,[["O1","O2"]]);
 appendEvents(r,[obs("O3","a.pdf",{sha256:hash2},"2026-01-02T00:00:00.000Z")]);s=inspectRegister(r);assert.equal(s.counts.importedCurrent,0);assert.equal(s.historicalObservations.length,3);assert.equal(s.outgoing[0].data.observations[0],"O2");
 assert.throws(()=>appendEvents(r,[{...events[0],data:{...events[0].data,title:"Changed"}}]),/reused/);
});
test("protected and uncertain locations held; verified candidate requires matched revision/bytes",t=>{
 const r=fixture(t);appendEvents(r,[doc,rev,obs("P1","p.pdf",{official:"yes",restricted:"yes"}),obs("O1","a.pdf"),obs("O2","b.pdf"),obs("O3","c.pdf",{restricted:"unknown"})]);
 const disp=(id,source,target,action="duplicate-link-candidate",extra={})=>e(id,"disposition",{observationId:source,targetObservationId:target,action,basis:"exact-bytes",reference:"owner review",approvedBy:null,...extra});
 assert.throws(()=>appendEvents(r,[disp("A","P1","O2")]),/held/);
 assert.throws(()=>appendEvents(r,[disp("B","O3","O2")]),/held/);
 assert.throws(()=>appendEvents(r,[disp("C","O1","O2","archive-candidate")]),/inactivity/);
 appendEvents(r,[disp("DISP","O1","O2")]);assert.equal(inspectRegister(r).dispositions[0].stale,false);
 appendEvents(r,[obs("O4","a.pdf",{sha256:hash2},"2026-01-02T00:00:00.000Z")]);assert.equal(inspectRegister(r).dispositions[0].stale,true);
 assert.throws(()=>appendEvents(r,[obs("P2","p.pdf",{},"2026-01-02T00:00:00.000Z")]),/cannot be silently cleared/);
});
test("intake manifest preserves source observations and defaults unknown access restrictions",t=>{
 const r=fixture(t),m={schema:"mdse-intake-ai/0.1",batchId:"batch-123",files:[{id:"F1",relativePath:"folder/doc.pdf",sha256:hash,size:10}]};
 const events=manifestObservations(m,"source","engineer",at);appendEvents(r,events);assert.equal(inspectRegister(r).locations[0].data.official,"unknown");assert.equal(appendEvents(r,events).unchanged,1);
 assert.throws(()=>manifestObservations({...m,files:[{...m.files[0],relativePath:"../secret"}]},"source","engineer",at),/Invalid intake source/);
});
test("journal corruption holds without silently dropping prior events",t=>{
 const r=fixture(t);appendEvents(r,[doc,rev]);const p=path.join(r,"events","000000001.json");const j=JSON.parse(fs.readFileSync(p,"utf8"));j.events[0].data.title="tampered";fs.writeFileSync(p,JSON.stringify(j));assert.throws(()=>inspectRegister(r),/integrity/);
});

test("real intake queue bridge rechecks manifest and copied source bytes",t=>{
 const r=fixture(t),parent=path.dirname(r),source=path.join(parent,"source"),q=path.join(parent,"queue");fs.mkdirSync(source);fs.writeFileSync(path.join(source,"example.txt"),"synthetic source");init(q);
 enqueue(q,source,"engineer",["example.txt"]);const batch=prepareNext(q,"engineer"),manifestPath=path.join(batch.folder,"manifest.json");
 const m=verifyPreparedManifest(manifestPath);appendEvents(r,manifestObservations(m,"source","engineer",at));
 assert.equal(inspectRegister(r).counts.locations,1);
 fs.writeFileSync(path.join(batch.folder,m.files[0].packageFile),"changed");
 assert.throws(()=>verifyPreparedManifest(manifestPath),/fingerprint/);
});
test("repeat same revision/content exposes reusable prior import without claiming another location was imported",t=>{
 const r=fixture(t);appendEvents(r,[doc,rev,obs("O1","a.pdf"),e("P","processed",{observationId:"O1",stage:"imported",reference:"receipt"}),obs("O2","b.pdf")]);
 const s=inspectRegister(r);assert.equal(s.counts.importedCurrent,1);assert.deepEqual(s.locations.find(x=>x.id==="O2").matchingImportedObservations,["O1"]);
});
