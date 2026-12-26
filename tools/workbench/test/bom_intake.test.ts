import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {buildConceptSeed,CONCEPT_REGISTRY} from "../../base-vault/src/concept_seed.ts";
import {importPackageHash,importSnapshotFingerprint,createImportPackage,importSnapshotPath} from "../../core/src/import_package.ts";
import {bomOwnedHash} from "../../core/src/bom_own.ts";
import MDSE from "../../core/src/mdse_core.js";
import {sha256Text} from "../../importer/src/sha256.ts";
import {parseDelimited} from "../../importer/src/bom.ts";
import {scanBomUpdate,applyBomUpdate,bomPackageRowEvidence,confirmBomScopes,isScopeLine} from "../../importer/src/bom_update.ts";
import {bomIntakeRequest,compileBomIntakeReview,validateBomIntakeClassification} from "../src/bom_intake.ts";
import {validateImportReview,projectImportCoverage} from "../src/import_review.ts";
import {planWorkRequest,parseWorkRequest,requestDefinition,requestReference,readRequestReference} from "../src/work_requests.ts";
const seed=buildConceptSeed(process.cwd()),catalog=JSON.parse(seed[CONCEPT_REGISTRY]!).concepts.map(c=>({...c,sha256:sha256Text(seed[c.path]!)}));
const classes=JSON.parse(readFileSync("tools/core/src/classes.json","utf8"));
const marker="fixture marker",actor="skellyspencer",at="2026-12-24T10:00:00Z";
const head="Parent Part Number\tParent CL1\tParent CL2\tParent Part Name\tParent Source\tParent State\tLinenumber\tChild Part Number\tChild CL1\tChild CL2\tChild Name\tChild Source\tChild State\tSSC\tReference Designator\tCild Notes\tFrom\tTO\tAmount\tUnit\tParentCL1CL2";
const raw=head+"\nA-100\t-A\t01\tTEST ASSEMBLY\tmake\tX\t1\tB-200\t-A\t01\tTEST RESISTOR\tbuy\tX\t\t\t\t2/Jan/19\t\t2\tea\tA-100";
async function fixture(files=new Map(Object.entries(seed)),source=raw,runDate=at,complete=false){
 const grid=parseDelimited(source),fp=sha256Text(source);
 const sc=scanBomUpdate(grid,{sourceName:"fixture.tsv",fingerprint:fp,runDate,authorCode:actor,classes,existing:{hasVault:true,files},pending:[],earlierRevisions:"keep",revisionNotes:true});
 const gridSha256=sha256Text(JSON.stringify(grid)),scopes=complete?confirmBomScopes(sc,[...new Set(sc.items.filter(isScopeLine).map(i=>i.path))],{actor,at,sourceSha256:fp,gridSha256}):[];
 const approved=new Set(sc.items.filter(x=>complete||!["LINE_REMOVED","LINE_CHANGED"].includes(x.category)).map(x=>x.id)),denied=new Set<string>();
 const r=applyBomUpdate(sc,{approved,denied,sourceName:"fixture.tsv",runDate,scopes});
 const pack=await createImportPackage({actor,createdAt:at,sources:[{kind:"BOM",name:"fixture.tsv",sha256:fp}],vaultFingerprint:await importPackageHash(marker),snapshotFingerprint:await importSnapshotFingerprint(files),writes:r.writes.filter(x=>importSnapshotPath(x.path)).map(x=>({path:x.path,before:files.get(x.path)??null,after:x.content})),proposalReport:r.report,rowEvidence:bomPackageRowEvidence(sc,approved,denied),bomIntake:{sheet:null,gridSha256,...(scopes.length?{scopes}:{})}});
 const req=bomIntakeRequest(pack,files,catalog);
 const find=(frag:string)=>req.catalog.find(x=>x.abstractPath.includes(frag))!;
 const response={schema:"mdse-bom-classification-response/1",sourcePackageFingerprint:pack.fingerprint,decisions:req.parts.map(p=>({pn:p.pn,abstractUid:p.pn==="A-100"?find("032_Electrical_ASM").uid:find("041_Electronic_Part").uid,objectType:p.pn==="A-100"?"Assembly":"Part",reason:"Synthetic engineering review"}))};
 return {files,pack,req,response};
}
test("classification is required before generated families; native relationships, identity, source rows and revision bytes survive routing",async()=>{
 const {files,pack,req,response}=await fixture();assert.equal(req.parts.length,2);assert.ok(req.catalog.length>0);assert.match(validateBomIntakeClassification(pack,files,catalog).join(),/require classification/);
 const reviewed=await compileBomIntakeReview(pack,files,marker,catalog,response,actor,{reason:"Fixture review"});
 assert.notEqual(reviewed.fingerprint,pack.fingerprint);assert.equal(reviewed.bomIntake!.review!.originalFingerprint,pack.fingerprint);assert.deepEqual(validateBomIntakeClassification(reviewed,files,catalog),[]);
 assert.equal(reviewed.writes.length,pack.writes.length);
 assert.deepEqual(await validateImportReview(reviewed,marker,files,{roots:["1_Structures"],extensions:[".md"]},{classes},false,catalog),[]);
 const coverage=await projectImportCoverage(reviewed,files);assert.equal(coverage.proposed.counts?.present,coverage.current.counts?.present!+1);
 for(let i=0;i<pack.writes.length;i++){const a=pack.writes[i]!,b=reviewed.writes[i]!;const am=MDSE.parse(a.after).meta,bm=MDSE.parse(b.after).meta;for(const k of ["uid","id","partNumber","revision","primarySymbol"])assert.equal(am[k],bm[k]);assert.equal(bomOwnedHash(a.after),bomOwnedHash(b.after));if(am.revision)assert.equal(a.after,b.after);assert.match(b.path,/^1_Structures\/(16_Assemblies|17_Components)\//);}
 assert.equal(reviewed.rowEvidence!.rows.length,pack.rowEvidence!.rows.length);
 for(const row of reviewed.rowEvidence!.rows)for(const witness of row.required)assert.ok(files.has(witness.path)||reviewed.writes.some(w=>w.path===witness.path),witness.path);
});
test("wrong response, duplicate decisions, changed baseline, and drifted abstract are held; explicit Review works",async()=>{
 const {files,pack,response}=await fixture();
 await assert.rejects(compileBomIntakeReview(pack,files,marker,catalog,{...response,sourcePackageFingerprint:"0".repeat(64)},actor,{reason:"Fixture review"}),/exact original/);
 await assert.rejects(compileBomIntakeReview(pack,files,marker,catalog,{...response,decisions:[response.decisions[0],response.decisions[0]]},actor,{reason:"Fixture review"}),/exactly one/);
 await assert.rejects(compileBomIntakeReview(pack,files,marker+"!",catalog,response,actor,{reason:"Fixture review"}),/marker differs/);
 const d={...response,decisions:response.decisions.map(x=>({...x,abstractUid:null}))};
 const rev=await compileBomIntakeReview(pack,files,marker,catalog,d,actor,{reason:"Fixture review"});assert.ok(rev.writes.every(w=>w.path.startsWith("1_Structures/18_Structure_Review/")));assert.deepEqual(validateBomIntakeClassification(rev,files,catalog),[]);
 const approved=await compileBomIntakeReview(pack,files,marker,catalog,response,actor,{reason:"Fixture review"});const path=catalog.find(c=>c.uid===response.decisions[0]!.abstractUid).path;files.set(path,files.get(path)+"changed");assert.match(validateBomIntakeClassification(approved,files,catalog).join(),/catalog changed/);
 const {bomIntake,...legacy}=pack;assert.deepEqual(validateBomIntakeClassification(legacy,files,catalog),[]);
});
test("BOM requests preserve original request and optional source inputs independently of engineering data",()=>{
 const files=new Map<string,string>();const plan=planWorkRequest("BOM",{description:"Collect exact source",pn:"",revision:"",partWording:"",urgency:"Routine",urgencyReason:"",neededBy:"",recipient:"",values:{"bom.source":"test.tsv","bom.sheet":"Test"}},actor,files,new Date(at));assert.deepEqual(plan.problems,[]);const w=plan.writes[0]!;files.set(w.path,w.after);const req=parseWorkRequest(w.after)!;assert.equal(req.values["bom.source"],"test.tsv");assert.equal(requestDefinition(req.flow)!.name,"Import BOM");const ref=requestReference(w.path,w.after);assert.deepEqual(readRequestReference(ref,files),req);
});

test("repeat source with next CL1 after classified placement keeps master and new revision together",async()=>{
 const a=await fixture(),v=await compileBomIntakeReview(a.pack,a.files,marker,catalog,a.response,actor,{reason:"Fixture review"});
 const files=new Map(a.files);for(const w of v.writes)files.set(w.path,w.after);
 const b=await fixture(files,raw.replace("A-100\t-A\t01","A-100\t-B\t01"),"2026-12-24T11:00:00Z");
 assert.equal(b.req.parts.length,0);const next=await compileBomIntakeReview(b.pack,files,marker,catalog,b.response,actor,{reason:"Next CL1"});
 assert.deepEqual(validateBomIntakeClassification(next,files,catalog),[]);
 const revisions=next.writes.filter(w=>w.before===null);assert.ok(revisions.some(w=>w.path.startsWith("1_Structures/16_Assemblies/")));
 assert.deepEqual(await validateImportReview(next,marker,files,{roots:["1_Structures"],extensions:[".md"]},{classes},false,catalog),[]);
});

import {classificationDraft,classificationDraftResponse} from "../src/bom_intake.ts";
import {makeBomNoWriteReconciliation} from "../../importer/src/bom_update.ts";
import {PART_REFRESH_AI_INSTRUCTIONS} from "../../importer/src/part_refresh_bundle.ts";
test("self-contained classification AI contract names return file and exact role vocabulary; manual correction preserves original identity",async()=>{
 const {req,pack,files,response}=await fixture();
 assert.equal(req.responseFile,"MDSE_BOM_Classification_Response.json");
 assert.match(req.instructions,/every requested PN exactly once/);assert.match(req.instructions,/do NOT include controlMethod/);
 const empty=classificationDraft(req);assert.ok(empty.every(d=>d.abstractUid===undefined&&d.objectType===""));
 assert.throws(()=>classificationDraftResponse(req,empty),/Missing/);
 const loaded=classificationDraft(req,response);
 loaded[0]!.abstractUid=null;loaded[0]!.reason="Source ambiguity, Review";
 const out=classificationDraftResponse(req,loaded);
 assert.deepEqual(out.decisions.map(d=>d.pn),req.parts.map(p=>p.pn));
 const result=await compileBomIntakeReview(pack,files,marker,catalog,out,actor,{reason:"Manual correction and review"});
 assert.ok(result.writes.some(w=>w.path.startsWith("1_Structures/18_Structure_Review/")));
 assert.throws(()=>classificationDraft(req,{...response,sourcePackageFingerprint:"x"}),/fingerprint/);
 assert.throws(()=>classificationDraft(req,{...response,decisions:[response.decisions[0],response.decisions[0]]}),/duplicate/);
 assert.throws(()=>classificationDraft(req,{...response,decisions:response.decisions.map(d=>({...d,abstractUid:"20261222120000000example------"}))}),/ineligible/);
 const partial=classificationDraft(req,{...response,decisions:response.decisions.slice(0,1)});assert.throws(()=>classificationDraftResponse(req,partial),/Missing/);
});
test("module AI control assertion never becomes engineer-confirmed revision control",async()=>{
 const {req,response}=await fixture(),module=req.catalog.find(c=>c.requiresRevisionControl)!;
 const d=response.decisions[0]!;
 const incoming={...response,decisions:[{...d,abstractUid:module.uid,objectType:"Assembly",controlMethod:"revision"},...response.decisions.slice(1)]};
 const draft=classificationDraft(req,incoming);assert.equal(draft[0]!.controlMethod,undefined);
 assert.throws(()=>classificationDraftResponse(req,draft),/Confirm actual CL1/);
 draft[0]!.controlMethod="revision";assert.equal(classificationDraftResponse(req,draft).decisions[0]!.controlMethod,"revision");
});
test("zero selected additions yields non-authorizing scan record with source rows, not a package; any approved selection is held",async()=>{
 const files=new Map(Object.entries(seed)),grid=parseDelimited(raw);
 const sc=scanBomUpdate(grid,{sourceName:"fixture.tsv",fingerprint:sha256Text(raw),runDate:at,authorCode:actor,classes,existing:{hasVault:true,files},pending:[],earlierRevisions:"keep",revisionNotes:true});
 const context={actor,scanAt:at,exportedAt:at,sources:[{kind:"BOM",name:"fixture.tsv",sha256:sha256Text(raw)}],worksheet:null,gridSha256:sha256Text(JSON.stringify(grid)),vaultFingerprint:await importPackageHash(marker),snapshotFingerprint:await importSnapshotFingerprint(files)};
 const rec=makeBomNoWriteReconciliation(sc,new Set(),new Set(),context);
 assert.equal(rec.authorizesWrite,false);assert.equal(rec.schema,"mdse-bom-no-write-reconciliation/1");assert.ok(rec.rowEvidence.rows.length);assert.ok(rec.rowEvidence.decisions.every(d=>d.decision==="pending"));assert.ok(!("writes" in rec));
 assert.throws(()=>makeBomNoWriteReconciliation(sc,new Set([sc.items[0]!.id]),new Set(),context),/Selected additions/);
 assert.throws(()=>makeBomNoWriteReconciliation(sc,new Set(),new Set(),{...context,snapshotFingerprint:"x"}),/fingerprints/);
});
test("shared private parameter instructions prescribe exact return JSON and evidence handling gates",()=>{
 for(const phrase of ["Part_Refresh_Proposals.json","1–500","exactly these 16 keys","no relevant modeled fields","exact manufacturer ordering code","never merge their specifications","retain the original request","No automatic model write"])assert.ok(PART_REFRESH_AI_INSTRUCTIONS.toLowerCase().includes(phrase.toLowerCase()),phrase);
});

import {mountImportReview} from "../src/import_review.ts";
class IntakeElement{
 tag:string;textContent="";children:IntakeElement[]=[];style:Record<string,string>={};value="";checked=false;disabled=false;hidden=false;open=false;type="";files:any[]=[];placeholder="";onclick:any;onchange:any;oninput:any;
 ownerDocument={createElement:(t:string)=>new IntakeElement(t)};
 constructor(tag:string){this.tag=tag;}
 appendChild(e:IntakeElement){this.children.push(e);return e;}
 replaceChildren(...e:IntakeElement[]){this.children=e;}
 setAttribute(_k:string,_v:string){}
 addEventListener(_k:string,_v:any){}
 all():IntakeElement[]{return [this,...this.children.flatMap(c=>c.all())];}
 querySelector(s:string){return this.all().find(e=>e.tag===s);}
}
const tickIntake=()=>new Promise<void>(resolve=>setImmediate(resolve));
test("task-first BOM interface loads AI suggestions, supports manual correction, and blocks apply until source and confirmation",async()=>{
 const {req,files,pack,response}=await fixture(),root=new IntakeElement("root");let applied=0,prepared:any=null;
 const host={classificationContext:async()=>({files,marker,catalog,actor}),preview:async(p:any)=>{prepared=p;return [];},apply:async()=>{applied++;return "Applied and verified";},deny:async()=>"",recover:async()=>"",history:async()=>[],inspect:async()=>{throw Error("not used");}};
 const view=mountImportReview(root as unknown as HTMLElement,host,"bom");
 const find=(tag:string,text:string)=>root.all().find(e=>e.tag===tag&&e.textContent===text)!;
 const input=root.all().find(e=>e.tag==="input"&&e.type==="file")!;
 input.files=[new File([JSON.stringify(pack)],"proposal.json")];await input.onchange();
 const responseFile=root.all().filter(e=>e.tag==="input"&&e.type==="file")[1]!;
 responseFile.files=[new File([JSON.stringify(response)],"MDSE_BOM_Classification_Response.json")];await responseFile.onchange();
 const first=root.all().find(e=>e.tag==="details"&&e.children[0]?.textContent.startsWith(req.parts[0]!.pn+" · "))!;
 const abstract=first.all().filter(e=>e.tag==="select")[1]!;abstract.value="review";abstract.onchange();
 const why=first.all().find(e=>e.tag==="textarea")!;why.value="Manual uncertainty review";why.oninput();
 const reason=root.all().find(e=>e.tag==="textarea"&&e.placeholder==="Engineering work reason (required)")!;reason.value="Collect source";reason.oninput();
 await find("button","Validate all classification decisions").onclick();
 const confirm=root.all().find(e=>e.tag==="label"&&e.textContent.startsWith("I reviewed every classification"))!.children[0]!;
 const prepare=find("button","Prepare reviewed package and continue");assert.equal(prepare.disabled,true);
 confirm.checked=true;confirm.onchange();assert.equal(prepare.disabled,false);
 prepare.onclick();await tickIntake();await tickIntake();assert.ok(prepared.bomIntake.review.decisions.some((d:any)=>d.abstractUid===null));
 const apply=find("button","Approve and apply entire group");assert.equal(apply.disabled,true);
 const check=root.all().find(e=>e.tag==="label"&&e.textContent.startsWith("I reviewed the proposed group"))!.children[0]!;
 const original=root.all().find(e=>e.tag==="input"&&e.type==="file"&&(e as any).multiple)!;
 original.files=[new File([raw],"fixture.tsv")];await original.onchange();assert.equal(apply.disabled,true);check.checked=true;check.onchange();assert.equal(apply.disabled,false);
 apply.onclick();await tickIntake();await tickIntake();assert.equal(applied,1);assert.ok(find("h4","Verified application — review remaining findings"));
 view.destroy();
});

test("DEC-043: a package may change existing BOM lines only with a matching completeness confirmation, source rows and retained history",async()=>{
 const two=raw+"\nA-100\t-A\t01\tTEST ASSEMBLY\tmake\tX\t2\tC-300\t-A\t01\tTEST CAPACITOR\tbuy\tX\t\t\t\t2/Jan/19\t\t1\tea\tA-100";
 const a=await fixture(undefined,two),v=await compileBomIntakeReview(a.pack,a.files,marker,catalog,a.response,actor,{reason:"First"});
 const files=new Map(a.files);for(const w of v.writes)files.set(w.path,w.after);
 // line 1 changes from 2 to 5 and line 2 is no longer listed
 const b=await fixture(files,raw.replace("\t2\tea\tA-100","\t5\tea\tA-100"),"2026-12-26T11:00:00Z",true);
 assert.deepEqual(b.pack.bomIntake!.scopes!.map(c=>[c.pn,c.revision,c.changed,c.removed]),[["A-100","-A",1,1]]);
 const ok=await compileBomIntakeReview(b.pack,files,marker,catalog,b.response,actor,{reason:"Newer BOM"});
 assert.deepEqual(validateBomIntakeClassification(ok,files,catalog),[]);assert.deepEqual(ok.bomIntake!.scopes,b.pack.bomIntake!.scopes);
 assert.deepEqual(await validateImportReview(ok,marker,files,{roots:["1_Structures"],extensions:[".md"]},{classes},false,catalog),[]);
 const c=(await projectImportCoverage(ok,files)).proposed.counts!;assert.equal(c.differs+c.missing,0);
 const again=async(f:(p:any)=>void)=>{const {schema,kind,fingerprint,...d}=structuredClone(ok) as any;f(d);return createImportPackage(d);};
 const path=ok.bomIntake!.scopes![0]!.path,w=(d:any)=>d.writes.find((x:any)=>x.path===path);
 assert.match(validateBomIntakeClassification(await again(d=>{delete d.bomIntake.scopes;}),files,catalog).join(),/requires separate review/);
 assert.match(validateBomIntakeClassification(await again(d=>{d.bomIntake.scopes[0].removed=2;}),files,catalog).join(),/does not match the proposed lines/);
 assert.match(validateBomIntakeClassification(await again(d=>{w(d).after=w(d).after.split("\n").filter((l:string)=>!l.startsWith("- Reviewed structure change")).join("\n");}),files,catalog).join(),/not retained/);
 assert.match(validateBomIntakeClassification(await again(d=>{w(d).after=w(d).after.replace("[5]","[6]");}),files,catalog).join(),/differs from its source rows/);
 for(const f of [(d:any)=>{d.bomIntake.scopes[0].sourceSha256="0".repeat(64);},(d:any)=>{d.bomIntake.scopes[0].statement="yes";},(d:any)=>{d.bomIntake.scopes[0].baselineNoteSha256="0".repeat(64);},(d:any)=>{d.bomIntake.scopes.push(d.bomIntake.scopes[0]);},(d:any)=>{d.bomIntake.scopes[0].path="BOM/none.md";}])await assert.rejects(again(f),/completeness confirmation/);
});
