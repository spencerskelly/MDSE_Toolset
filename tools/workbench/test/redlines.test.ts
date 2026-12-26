import test from "node:test";
import assert from "node:assert/strict";
import {sha256Text} from "../../importer/src/sha256.ts";
import {withExtRef} from "../src/ext_files.ts";
import type {ExtRef} from "../src/ext_files.ts";
import {redlineCompletedRef,planRedlineCopy,applyRedlineCopy,redlineSourceChoices,redlineOpenPath,redlineWorkingCopies,redlineExportPath,applyRedlineExport,reconcileRedlineExport,REDLINE_EXPORT_ROOT} from "../src/redlines.ts";
import {extRefsOf} from "../src/ext_files.ts";
const uid="20261208120000000aaaaaaaaaaaaa",guid="20261208120100000bbbbbbbbbbbbb",flow={flowId:"RDL-2612-0001",guid,author:"pilot",at:"2026-12-08T12:01:00Z"};
const sourceText="%PDF-1.7\nsynthetic fixture",bytes=new TextEncoder().encode(sourceText);
const source:ExtRef={kind:"drawing",root:"drawings",file:"SYN-001 A.pdf",rev:"A",sha256:sha256Text(sourceText),size:bytes.length,mtime:0,added:flow.at,by:"pilot"};
const notePath="BOM/Parts/Assembly/Synthetic/SYN-001 A.md",base="---\ntype: Object\nsubtype: part\nid: OBJ-00001\nuid: "+uid+"\npartNumber: SYN-001\nrevision: A\nstatus: Production\n---\n# Baseline\n\n## SysML v2\n\n"+String.fromCharCode(96).repeat(3)+"sysml\npart def SYN;\n"+String.fromCharCode(96).repeat(3)+"\n";
const before=withExtRef(base,source);
function fixture(){
 let note=before,copy:Uint8Array|null=null,creates=0,failLink=false,original=bytes;
 const plan=planRedlineCopy(notePath,before,source,flow);
 const host={note:async()=>note,readSource:async()=>original,readCopy:async()=>copy,createCopy:async(_p:string,b:Uint8Array)=>{assert.equal(copy,null);copy=b;creates++;},verifyCopy:async(_p:string,b:Uint8Array)=>{assert.deepEqual(copy,b);},link:async(p:typeof plan)=>{if(failLink)throw Error("stale note");assert.equal(note,p.before);note=p.after;}};
 return {plan,host,get note(){return note;},get copy(){return copy;},get creates(){return creates;},editCopy:(b:Uint8Array)=>{copy=b;},changeSource:()=>{original=new TextEncoder().encode("%PDF-CHANGED");},failLink:()=>{failLink=true;}};
}
test("exact revision copies original bytes, embeds working copy and retains unchanged baseline",async()=>{
 const f=fixture();const r=await applyRedlineCopy(f.host,f.plan);
 assert.match(r.path,new RegExp("^Redlines/"+uid+"/"+guid+"/[a-f0-9]{64}-REDLINE\\.pdf$"));
 assert.deepEqual(f.copy,bytes);assert.equal(f.creates,1);assert.ok(f.note.includes("![["+r.path+"]]"));assert.ok(f.note.includes(source.sha256));assert.ok(f.note.includes("productionApproved\":false"));
 assert.equal(f.note.slice(f.note.indexOf("## SysML v2")),before.slice(before.indexOf("## SysML v2")));assert.ok(redlineOpenPath(f.note,flow,r.path));
 assert.equal(redlineSourceChoices(f.note).length,1);
 const edited=new TextEncoder().encode("%PDF-1.7\nedited redline");f.editCopy(edited);
 const repeat=planRedlineCopy(notePath,f.note,source,flow);assert.equal(repeat.before,repeat.after);assert.equal((await applyRedlineCopy(f.host,repeat)).reused,true);assert.deepEqual(f.copy,edited);assert.equal(f.creates,1);
});
test("D-0210: a master note may be redlined; wrong revision, redline source and unsupported formats are refused",()=>{
 assert.equal(planRedlineCopy(notePath,before.replace("revision: A\n",""),source,flow).copyPath.endsWith("-REDLINE.pdf"),true,"any governed note may start a redline");
 assert.throws(()=>planRedlineCopy(notePath,before.replace("revision: A\n","revision: B\n"),source,flow),/Select exactly/);
 assert.equal(redlineSourceChoices(withExtRef(base,{...source,drawingRole:"redline"})).length,0);
 assert.equal(redlineSourceChoices(withExtRef(base,{...source,file:"SYN-001 A.tif"})).length,0);
});
test("source hash mismatch and preexisting copy refuse before any write",async()=>{
 const a=fixture();a.changeSource();await assert.rejects(applyRedlineCopy(a.host,a.plan),/Original drawing changed/);assert.equal(a.creates,0);assert.equal(a.note,before);
 const b=fixture();b.editCopy(bytes);await assert.rejects(applyRedlineCopy(b.host,b.plan),/already exists/);assert.equal(b.creates,0);
});
test("failed association preserves copied bytes, no automatic replay or deletion",async()=>{
 const f=fixture();f.failLink();await assert.rejects(applyRedlineCopy(f.host,f.plan),/Preserve copied redline/);assert.deepEqual(f.copy,bytes);assert.equal(f.note,before);
 await assert.rejects(applyRedlineCopy(f.host,f.plan),/already exists/);assert.equal(f.creates,1);
});

test("D-0210: any linked PDF can be redlined — a datasheet on a part, not only a drawing",()=>{
 const ds:ExtRef={...source,kind:"datasheet",root:"datasheets",file:"MPN123 datasheet.pdf",rev:""};
 const note=withExtRef(before,ds);
 assert.deepEqual(redlineSourceChoices(note).map(r=>r.kind).sort(),["datasheet","drawing"]);
 assert.equal(JSON.parse(/```mdse-redline\n(.*)\n```/.exec(planRedlineCopy(notePath,note,ds,flow).after)![1]!).sourceKind,"datasheet");
});

test("D-0210: export names count up per part, kind and revision",()=>{
 assert.equal(redlineExportPath("SYN-001","drawing","A","pdf",[]),"SYN-001/SYN-001 DWG A RL1.pdf");
 assert.equal(redlineExportPath("SYN-001","drawing","A","PDF",["SYN-001 DWG A RL1.pdf","SYN-001 DWG A RL3.pdf","SYN-001 DWG B RL7.pdf","SYN-001 DS RL2.pdf"]),"SYN-001/SYN-001 DWG A RL4.pdf");
 assert.equal(redlineExportPath("SYN:001","datasheet","","pdf",[]),"SYN-001/SYN-001 DS RL1.pdf");
});

async function exported(o:{failReadBack?:boolean;noteChanges?:boolean}={}){
 const f=fixture();await applyRedlineCopy(f.host,f.plan);
 const marked=new TextEncoder().encode("%PDF-1.7\nmarked up in Inkling");f.editCopy(marked);
 let note=f.note,copy:Uint8Array|null=marked;const dest=new Map<string,Uint8Array>(),removed:string[]=[];
 let intent:any=null;
 const host={
  readIntent:async()=>intent,createIntent:async(v:any)=>{assert.equal(intent,null);intent=structuredClone(v);},
  note:async()=>note,readCopy:async()=>copy,verifyCopy:async(_p:string,b:Uint8Array)=>{assert.deepEqual(copy,b);},
  destinationBinding:()=>"a".repeat(64),verifyDest:async(p:string,b:Uint8Array)=>{assert.deepEqual(dest.get(p),b);},
  listDest:async(dir:string)=>[...dest.keys()].filter(k=>k.startsWith(dir+"/")).map(k=>k.slice(dir.length+1)),
  createDest:async(file:string,b:Uint8Array)=>{if(dest.has(file))throw Error("exists");dest.set(file,b);},
  readDest:async(file:string)=>o.failReadBack&&dest.has(file)?new TextEncoder().encode("%PDF-other"):dest.get(file)??null,
  statDest:async(file:string)=>dest.has(file)?{size:dest.get(file)!.length,mtime:1765400000000}:null,
  writeNote:async(_p:string,b:string,a:string)=>{if(note!==b)throw Error("stale");note=a;},
  removeCopy:async(p:string)=>{removed.push(p);copy=null;},
 };
 if(o.noteChanges){const real=host.note;let n=0;host.note=async()=>(++n>1?note+"x":await real());}
 const comments=[{page:2,kind:"Text",text:"Change Ø6.0 to Ø6.5",author:"pilot",id:"c2n1"}];
 return {f,host,dest,removed,get note(){return note;},get copy(){return copy;},run:()=>applyRedlineExport(host,notePath,f.note,guid,{root:REDLINE_EXPORT_ROOT,by:"pilot",at:"2026-12-11T09:00:00",comments})};
}

test("export links the verified marked-up file with comments and retains the working copy",async()=>{
 const x=await exported();const r=await x.run();
 assert.equal(r.file,"SYN-001/SYN-001 DWG A RL1.pdf");assert.equal(r.removed,false);assert.equal(x.removed.length,0);assert.notEqual(x.copy,null);
 assert.equal(new TextDecoder().decode(x.dest.get(r.file)),"%PDF-1.7\nmarked up in Inkling");
 assert.equal(redlineWorkingCopies(x.note).length,0,"the working-copy section is gone");
 assert.ok(!x.note.includes("![[Redlines/"),"no embed of a vault copy remains");
 const ref=extRefsOf(x.note).map(e=>e.ref).find(e=>e.root===REDLINE_EXPORT_ROOT)!;
 assert.deepEqual([ref.kind,ref.drawingRole,ref.baseline,ref.rev,ref.flow,ref.file],["drawing","redline","A","A",flow.flowId,r.file]);
 assert.match(x.note,/Change Ø6\.0 to Ø6\.5 — pilot \^c-[0-9a-f]{8}-c2n1/);
 assert.ok(extRefsOf(x.note).some(e=>e.ref.root==="drawings"&&e.ref.sha256===source.sha256),"the original drawing link stays");
 assert.equal(x.note.slice(x.note.indexOf("## SysML v2")),before.slice(before.indexOf("## SysML v2")));
 const again=await exported();again.dest.set("SYN-001/SYN-001 DWG A RL1.pdf",new Uint8Array([1]));assert.equal((await again.run()).file,"SYN-001/SYN-001 DWG A RL2.pdf","an existing export is never overwritten");
});

test("D-0210: a failed read-back or a changed note keeps the working copy",async()=>{
 const a=await exported({failReadBack:true});await assert.rejects(a.run(),/does not read back the same/);assert.notEqual(a.copy,null);assert.equal(a.removed.length,0);assert.equal(redlineWorkingCopies(a.note).length,1);
 const b=await exported({noteChanges:true});await assert.rejects(b.run(),/changed/);assert.notEqual(b.copy,null);assert.equal(b.removed.length,0);
});

 test("export holds if editor saves again after destination creation",async()=>{
 const x=await exported();const read=x.host.readCopy;let calls=0;
 x.host.readCopy=async()=>++calls===1?read():new TextEncoder().encode("%PDF-newer markup");
 await assert.rejects(x.run(),/Working copy changed during export/);assert.equal(x.removed.length,0);assert.equal(redlineWorkingCopies(x.note).length,1);assert.equal(x.dest.size,1);
 });
 test("export does not invoke deletion even if a host exposes it",async()=>{
 const x=await exported();x.host.removeCopy=async()=>{throw Error("must never delete");};
 const result=await x.run();assert.equal(result.removed,false);assert.notEqual(x.copy,null);assert.equal(redlineWorkingCopies(x.note).length,0);assert.equal(x.dest.size,1);
 });

test("interrupted export retries the pinned destination without duplicate numbering",async()=>{
 const x=await exported(),write=x.host.writeNote;
 x.host.writeNote=async()=>{throw Error("interrupted");};
 await assert.rejects(x.run(),/interrupted/);assert.equal(x.dest.size,1);assert.notEqual(x.copy,null);
 x.host.writeNote=write;const result=await x.run();assert.equal(result.file,"SYN-001/SYN-001 DWG A RL1.pdf");assert.equal(x.dest.size,1);assert.match(x.note,/mdse-redline-export/);assert.ok(x.note.includes(source.sha256));assert.ok(x.note.includes(guid));assert.equal(redlineCompletedRef(x.note,guid)?.file,result.file);assert.equal(redlineCompletedRef(x.note,"20261208120100000ccccccccccccc"),null);
});

test("changed source link refuses export before destination creation",async()=>{
 const x=await exported(),changed=x.f.note.replace(source.sha256, "f".repeat(64));
 x.host.note=async()=>changed;
 await assert.rejects(applyRedlineExport(x.host,notePath,changed,guid,{root:REDLINE_EXPORT_ROOT,by:"pilot",at:flow.at,comments:[]}),/source association changed/);
 assert.equal(x.dest.size,0);assert.equal(x.removed.length,0);
});
test("comment extraction pin rejects a newer save before any destination write",async()=>{
 const x=await exported();
 await assert.rejects(applyRedlineExport(x.host,notePath,x.f.note,guid,{root:REDLINE_EXPORT_ROOT,by:"pilot",at:flow.at,comments:[],expectedCopySha256:"f".repeat(64)}),/changed after comment extraction/);
 assert.equal(x.dest.size,0);assert.notEqual(x.copy,null);
});

test("concurrent export destination claimant is never overwritten or deleted",async()=>{
 const x=await exported(),create=x.host.createIntent,claimed=new TextEncoder().encode("%PDF-concurrent claimant");
 x.host.createIntent=async(v:any)=>{await create(v);x.dest.set(v.file,claimed);};
 await assert.rejects(x.run(),/claimed concurrently/);
 assert.deepEqual(x.dest.get("SYN-001/SYN-001 DWG A RL1.pdf"),claimed);
 assert.equal(x.note,x.f.note);assert.notEqual(x.copy,null);assert.equal(x.removed.length,0);
});

test("working copy persistence refusal preserves unlinked copy",async()=>{
 const f=fixture();f.host.verifyCopy=async()=>{throw Error("flush refused");};
 await assert.rejects(applyRedlineCopy(f.host,f.plan),/flush refused/);
 assert.deepEqual(f.copy,bytes);assert.equal(f.note,before);
});
test("export persistence refusal leaves both files and retry rechecks pinned destination",async()=>{
 const x=await exported();let checks=0;const verify=x.host.verifyDest;
 x.host.verifyDest=async(p,b)=>{checks++;if(checks===1)throw Error("flush refused");await verify(p,b);};
 await assert.rejects(x.run(),/flush refused/);
 assert.equal(x.note,x.f.note);assert.equal(x.dest.size,1);assert.notEqual(x.copy,null);
 const r=await x.run();assert.equal(r.file,"SYN-001/SYN-001 DWG A RL1.pdf");assert.equal(x.dest.size,1);assert.equal(checks,3);
});
test("changed or legacy unbound destination root holds a retry without new export",async()=>{
 const x=await exported();x.host.verifyDest=async()=>{throw Error("flush refused");};
 await assert.rejects(x.run(),/flush refused/);
 x.host.destinationBinding=()=>"b".repeat(64);
 await assert.rejects(x.run(),/destination root changed or unbound/);
 assert.equal(x.dest.size,1);assert.equal(x.note,x.f.note);
});

test("completed export restores only a verified existing association without creating or rewriting anything",async()=>{
 const x=await exported(),r=await x.run(),saved=x.note;
 x.host.createDest=async()=>{throw Error("must not allocate");};x.host.writeNote=async()=>{throw Error("must not rewrite");};
 x.host.createIntent=async()=>{throw Error("must not recreate intent");};x.host.removeCopy=async()=>{throw Error("must not delete");};
 const recovered=await reconcileRedlineExport(x.host,notePath,saved,flow);
 assert.equal(recovered.file,r.file);assert.equal(recovered.removed,false);assert.equal(x.note,saved);assert.equal(x.dest.size,1);
 assert.deepEqual(x.copy,x.dest.get(r.file));
});
test("completed export reconciliation holds missing intent, changed destination, newer markup and wrong author",async()=>{
 const x=await exported(),r=await x.run(),saved=x.note;
 await assert.rejects(reconcileRedlineExport({...x.host,readIntent:async()=>null},notePath,saved,flow),/intent missing/);
 await assert.rejects(reconcileRedlineExport({...x.host,destinationBinding:()=>"b".repeat(64)},notePath,saved,flow),/intent missing/);
 await assert.rejects(reconcileRedlineExport({...x.host,readCopy:async()=>new TextEncoder().encode("%PDF-new markup")},notePath,saved,flow),/differs or is missing/);
 await assert.rejects(reconcileRedlineExport({...x.host,readDest:async()=>null},notePath,saved,flow),/differs or is missing/);
 await assert.rejects(reconcileRedlineExport(x.host,notePath,saved,{...flow,author:"another"}),/association conflicts/);
 await assert.rejects(reconcileRedlineExport({...x.host,verifyDest:async()=>{throw Error("flush refused");}},notePath,saved,flow),/flush refused/);
 assert.equal(x.dest.size,1);assert.equal(x.note,saved);assert.deepEqual(x.copy,x.dest.get(r.file));
});
test("completed export reconciliation holds a late changed note or destination",async()=>{
 const x=await exported();await x.run();const saved=x.note;let n=0;
 await assert.rejects(reconcileRedlineExport({...x.host,note:async()=>++n===1?saved:saved+"\nedit"},notePath,saved,flow),/changed during review/);
 let reads=0;const readDest=x.host.readDest;
 await assert.rejects(reconcileRedlineExport({...x.host,readDest:async p=>++reads===1?readDest(p):null},notePath,saved,flow),/changed during review/);
 assert.equal(x.dest.size,1);
});

test("working copy provenance cannot be retargeted to a different revision, part, or author",async()=>{
 const f=fixture();await applyRedlineCopy(f.host,f.plan);
 for(const changed of [
  f.note.replace('"baselineRevision":"A"','"baselineRevision":"B"'),
  f.note.replace('"partNumber":"SYN-001"','"partNumber":"SYN-OTHER"'),
  f.note.replace('"productionApproved":false','"productionApproved":true'),
  f.note.replace('"author":"pilot"','"author":"other"')
 ]){
  assert.notEqual(changed,f.note);
  assert.equal(redlineOpenPath(changed,flow,f.plan.copyPath),false);
  assert.throws(()=>planRedlineCopy(notePath,changed,source,flow),/provenance/);
  const x=await exported();x.host.note=async()=>changed;
  await assert.rejects(applyRedlineExport(x.host,notePath,changed,guid,{root:REDLINE_EXPORT_ROOT,by:"pilot",at:flow.at,comments:[]}),/association/);
  assert.equal(x.dest.size,0);
 }
});
test("one flow cannot create another working copy from a second linked file",async()=>{
 const f=fixture();await applyRedlineCopy(f.host,f.plan);
 const other={...source,file:"SYN-002 A.pdf"};
 assert.throws(()=>planRedlineCopy(notePath,withExtRef(f.note,other),other,flow),/already has a working copy/);
});
test("retained intent cannot rename an export to a different drawing revision",async()=>{
 const x=await exported({failReadBack:true});await assert.rejects(x.run(),/read back/);
 const intent=await x.host.readIntent();
 x.host.readIntent=async()=>({...intent,file:"SYN-001/SYN-001 DWG B RL1.pdf"});
 await assert.rejects(x.run(),/Prior export intent conflicts/);
 assert.equal(x.dest.size,1);
});

import {flowDef,startFlow,submitSection,pinRedlineTarget,redlinePreparedIssue,recordPreparedRedline,retargetRedline,redlineTargetIssue,flowPath,planSaveFlow,parseFlowNote,renderFlowNote,flowSections,sectionState} from "../src/flows.ts";
import {buildIndex} from "../src/index.ts";
import {engineeringWorkQueue} from "../src/engineering_work_queue.ts";
test("draft preparation records verified exact export and four existing sections, not issue or disposition",async()=>{
 const x=await exported(),result=await x.run(),files=new Map([[notePath,x.note]]);
 const d=flowDef("RDL")!,rec=startFlow(d,buildIndex(files),notePath,flow.author,new Date(flow.at),[]);
 Object.assign(rec,{guid:flow.guid,flowId:flow.flowId,author:flow.author,created:flow.at});
 pinRedlineTarget(rec,files);rec.vals["rs.stmt"]="Clarify drawing";rec.vals["d.summary"]="Marked dimension";
 rec.vals["m.link"]="made up";assert.ok("error" in submitSection(d,rec,"make-the-markup-copy",flow.author,new Date()));
 assert.ok("error" in recordPreparedRedline(rec,{...result.ref,sha256:"a".repeat(64)},files,flow.author,new Date()));
 const prepared=recordPreparedRedline(rec,result.ref,files,flow.author,new Date());
 assert.ok("rec" in prepared,JSON.stringify(prepared));assert.equal(prepared.rec.status,"open");assert.equal(redlinePreparedIssue(prepared.rec,files),"");
 assert.equal(prepared.rec.rdlDraft?.sourceSha256,source.sha256);
 assert.equal(prepared.rec.rdlDraft?.exportSha256,result.ref.sha256);
 assert.equal(Object.keys(prepared.rec.sub).length,4);
 assert.equal(prepared.rec.vals["s.dec"],"Pending");assert.deepEqual(prepared.rec.rows.decide,[]);
 for(const key of ["send-it-out","add-to-the-deviation-list","incorporate-or-cancel"])assert.ok("error" in submitSection(d,prepared.rec,key,flow.author,new Date()));
 const p=planSaveFlow(d,prepared.rec,files);assert.deepEqual(p.problems,[]);
 files.set(p.writes[0]!.path,p.writes[0]!.after);assert.deepEqual(parseFlowNote(p.writes[0]!.after),prepared.rec);
 const q=engineeringWorkQueue(files,buildIndex(files),flow.author,notePath).items.find(i=>i.guid===flow.guid)!;
 assert.match(q.next,/Draft prepared/);assert.equal(q.handoff,false);
 const changed=structuredClone(prepared.rec);changed.vals["d.summary"]="Different";assert.match(redlinePreparedIssue(changed,files),/changed/);assert.ok(planSaveFlow(d,changed,files).problems.length);
 files.set(notePath,x.note.replace("revision: A","revision: B"));assert.match(redlinePreparedIssue(prepared.rec,files),/revision changed/);
});
test("retarget is explicit before copy, preserves provenance, refuses attempted copy or submitted history",()=>{
 const other="other.md",files=new Map([[notePath,before],[other,before.replace(uid,"20261208120000001aaaaaaaaaaaaa").replace("SYN-001","SYN-002")]]),ix=buildIndex(files);
 const rec=startFlow(flowDef("RDL")!,ix,notePath,flow.author,new Date(flow.at),[]);pinRedlineTarget(rec,files);
 assert.equal(retargetRedline(rec,files,ix,other,flow.author,new Date(flow.at)),"");assert.equal(rec.pick,other);
 assert.equal(rec.rdlRetargets?.[0]?.fromTarget?.uid,uid);assert.equal(rec.rdlTarget?.pn,"SYN-002");
 rec.rdlAttempted=true;assert.match(retargetRedline(rec,files,ix,notePath,flow.author,new Date()),/locked/);
 files.set(other,files.get(other)!.replace("revision: A","revision: B"));assert.match(redlineTargetIssue(rec,files),/revision changed/);
});
test("historical complete redline remains readable, is not a handoff approval, and cannot be rewritten as newly completed",()=>{
 const d=flowDef("RDL")!,files=new Map([[notePath,before]]),r=startFlow(d,buildIndex(files),notePath,flow.author,new Date(flow.at),[]);
 r.status="complete";const raw=renderFlowNote(d,r);files.set(flowPath(r.flowId),raw);
 assert.equal(parseFlowNote(raw)?.status,"complete");assert.ok(planSaveFlow(d,r,files).problems.length);
 const q=engineeringWorkQueue(files,buildIndex(files),flow.author,notePath).items[0]!;
 assert.equal(q.handoff,false);assert.ok(q.issues.some(i=>i.includes("Historical redline completion")));
});
