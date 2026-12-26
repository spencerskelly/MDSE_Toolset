import {bomIntakeRequest,classificationDraft,classificationDraftResponse,compileBomIntakeReview,validateBomIntakeClassification} from "./bom_intake.ts";
import type {BomIntakeCatalogRow} from "./bom_intake.ts";
/* Review a dependency-closed BOM change group. Never independently select
 * arbitrary generated note writes; return to the BOM planner to change choices. */
import {mountIntakeSnapshot} from "./intake_snapshot.ts";
import {fileSha256} from "../../importer/src/sha256.ts";
import {reconcileImportIntent} from "../../core/src/import_history.ts";
import {importPackageHash} from "../../core/src/import_package.ts";
import {createIndexParseCache} from "./index.ts";
import type {BuildOptions} from "./index.ts";
import type {ImportPackage} from "../../core/src/import_package.ts";
import {parseImportPackage,IMPORT_PACKAGE_LIMIT,verifyImportTarget} from "../../core/src/import_package.ts";
import {publicationPathProblems} from "../../core/src/publication_scope.ts";
import type {PublicationPolicy} from "../../core/src/publication_scope.ts";
export async function validateImportReview(pack:ImportPackage,marker:string,files:Map<string,string>,policy:PublicationPolicy,options:BuildOptions={},verifiedAttachments=false,catalog:readonly BomIntakeCatalogRow[]=[]):Promise<string[]>{
 await verifyImportTarget(pack,marker,files);
 const issues:string[]=validateBomIntakeClassification(pack,files,catalog),next=new Map(files),changed=new Set(pack.writes.map(w=>w.path));
 if(pack.eaEvidence?.attachments.length&&!verifiedAttachments)issues.push(pack.eaEvidence.attachments.length+" binary additions require a separate coordinated attachment workflow; do not apply incomplete references");
 for(const w of pack.writes){if(publicationPathProblems(w.path,policy).length)issues.push("Outside configured scope: "+w.path);next.set(w.path,w.after);}
 const cache=createIndexParseCache();
 const before=(await cache.build(files,options)).index,after=(await cache.build(next,options)).index;
 const identifiers=new Map<string,string>();
 for(const [p,n] of after.notes){
  for(const key of ["uid:"+n.uid,...(n.id?["id:"+n.id]:[]),...(n.guid?["guid:"+n.guid]:[]),...[...new Set([n.def?.symbol,n.meta.primarySymbol].filter(Boolean))].map(s=>"symbol:"+s)]){
   const prior=identifiers.get(key);if(prior&&(changed.has(p)||changed.has(prior)))issues.push("Duplicate identity "+key+": "+prior+" / "+p);else if(!prior)identifiers.set(key,p);
  }
 }
 for(const p of changed){const n=after.notes.get(p);if(!n){issues.push("Not an indexed engineering note: "+p);continue;}for(const x of n.issues)issues.push(p+": "+x);}
 const edgeKey=(e:{from:string;kind:string;toSymbol:string;ref?:{owner:string}})=>JSON.stringify([e.from,e.kind,e.toSymbol,e.ref?.owner??""]);
 const existing=new Set(before.edges.filter(e=>!e.to).map(edgeKey));
 for(const e of after.edges)if(!e.to&&!existing.has(edgeKey(e)))issues.push("New unresolved relationship: "+e.from+" / "+e.kind+" / "+e.toSymbol);
 return [...new Set(issues)].sort();
}
import type {ImportHistoryEntry,ImportIntent,ImportReconciliationRecord,ImportParentEligibility} from "../../core/src/import_history.ts";
export interface ImportProjection{
 current:ImportReconciliationRecord;proposed:ImportReconciliationRecord;
}
export async function projectImportCoverage(pack:ImportPackage,files:ReadonlyMap<string,string>):Promise<ImportProjection>{
 // Projection is never a transaction or a persisted reconciliation receipt.
 const targets:ImportIntent["targets"]=[];
 for(let i=0;i<pack.writes.length;i+=64)targets.push(...await Promise.all(pack.writes.slice(i,i+64).map(async w=>({path:w.path,beforeHash:w.before===null?null:await importPackageHash(w.before),afterHash:await importPackageHash(w.after)}))));
 const intent:ImportIntent={schema:2,packageFingerprint:pack.fingerprint,txId:"projection-only",decision:"approved",actor:pack.actor,preparer:pack.actor,at:pack.createdAt,sources:pack.sources,vaultFingerprint:pack.vaultFingerprint,targets,rowEvidence:pack.rowEvidence??null,...(pack.eaEvidence?{eaEvidence:{records:pack.eaEvidence.records,attachments:pack.eaEvidence.attachments.map(({data,...w})=>w)}}:{})};
 const next=new Map(files);for(const w of pack.writes)next.set(w.path,w.after);
 const at=new Date().toISOString();
 return {current:await reconcileImportIntent(intent,files,at),proposed:await reconcileImportIntent(intent,next,at)};
}
export interface ImportSourceMatch{kind:string;name:string;sha256:string;state:"matched"|"missing"|"ambiguous"}
export async function matchImportSources(pack:ImportPackage,selected:readonly File[]):Promise<ImportSourceMatch[]>{
 // Original file bytes are read in bounded slices. Filenames alone are
 // not evidence. Renamed copies with identical bytes are acceptable.
 if(selected.length>8)throw Error("Select only the original files for this package (maximum eight)");
 const hashes:string[]=[];for(const file of selected)hashes.push(await fileSha256(file));
 return pack.sources.map(s=>{const n=hashes.filter(h=>h===s.sha256).length;return {kind:s.kind,name:s.name,sha256:s.sha256,state:n===1?"matched":n>1?"ambiguous":"missing"};});
}
interface ImportReviewHost{openCollection?(pack?:ImportPackage):void;classificationContext?(pack:ImportPackage):Promise<{files:Map<string,string>;marker:string;catalog:readonly BomIntakeCatalogRow[];actor:string}>;elementContext?(path:string):HTMLElement;request?:{ref:{path:string;hash:string};description:string;source:string;worksheet:string};refreshPreview?(text:string,sources:File[]):Promise<any>;refreshApply?(text:string,sources:File[],fingerprint:string):Promise<{message:string;undo?:()=>Promise<string>}>;intakeVaultUid?():Promise<string|null>;recover(fingerprint:string,reason:string):Promise<string>;history():Promise<ImportHistoryEntry[]>;inspect(fingerprint:string):Promise<{intent:ImportIntent;current:ImportReconciliationRecord;historical:ImportReconciliationRecord|null;parentEligibility?:ImportParentEligibility}>;preview(pack:ImportPackage):Promise<string[]>;previewDetailed?(pack:ImportPackage):Promise<{issues:string[];projection:ImportProjection}>;openDocuments?(mode:"vault"|"part"|"eco"|"managed"|"inventory"|"history"):void;apply(pack:ImportPackage):Promise<string>;deny(pack:ImportPackage):Promise<string>}
export function mountImportReview(root:HTMLElement,host:ImportReviewHost,initialId?:string){
 const doc=root.ownerDocument;
 const add=(tag:string,text="",parent=root)=>{const e=doc.createElement(tag);e.textContent=text;parent.appendChild(e);return e;};
 root.replaceChildren();const bomFlow=initialId==="bom"||!!host.request;add("h3",bomFlow?"Import BOM":"Engineering imports");
 add("p","Prepare source proposals with the Importer. Classify new BOM families here before creating notes; review and verify every proposed group. Sales and parameter enrichment are optional. No deletion or release approval.");
 const guidance=add("details") as HTMLDetailsElement;guidance.open=bomFlow;add("summary","1 · Choose source and prepare proposal",guidance);
 for(const [name,description] of [["BOM","Select All_BOMs or the revision-aware BOM workbook in the Importer. Select the intended worksheet and a dependency-closed proposed group; export JSON for review here. Do not apply in the browser for governed work."],["BOM + sales","Select the BOM plus its sales export in the Importer. Sales enriches BOM records; there is no standalone sales mutation route."],["EA / QEAX","Select the QEAX in the Importer, review merge decisions and ledger, then export the EA package including attachment witnesses."],["Documents / drawings","Use the document actions below. Match by part/revision or explicitly attach a managed file."]].filter(([name])=>!bomFlow||name?.startsWith("BOM"))){add("strong",name,guidance);add("p",description,guidance);}
 add("p","Open the matching supplied MDSE Importer HTML outside Obsidian. Select the same existing vault read-only, choose the exact BOM and worksheet, scan, then Export BOM proposal for Workbench. Return here with that JSON and the original source file(s). Do not use legacy browser Apply for governed work.",guidance);
 const other=bomFlow?add("details"):root;if(bomFlow)add("summary","Other import and enrichment tools (optional)",other);
 if(host.openCollection){const b=add("button","Collect engineering data (optional)",other);b.onclick=()=>{if(!busy&&!disposed)host.openCollection!();};}
 if(host.openDocuments){const actions=add("details","",other);add("summary","Document and drawing intake",actions);for(const [mode,label] of [["vault","Scan vault-wide"],["part","Scan selected part"],["eco","Scan selected ECO"],["inventory","Review document inventory / duplicates"],["history","Document reconciliation history"]] as const){const b=add("button",label,actions);b.onclick=()=>{if(!busy&&!disposed)host.openDocuments!(mode);};}}
 let intakeView:{destroy():void}|undefined;
 if(host.intakeVaultUid){const intake=add("details","",other) as HTMLDetailsElement;intake.open=initialId==="intake";add("summary","Private intake review — register and AI queue",intake);const view=add("div","",intake);intakeView=mountIntakeSnapshot(view,()=>host.intakeVaultUid!());}
 // Separate handoff contract; never pass a refresh candidate to the BOM writer.
 let refreshView:{destroy():void}|undefined;
 if(host.refreshPreview&&host.refreshApply){
  const section=add("details","",other);add("summary","Reviewed part parameter refresh",section);
  const inside=add("div","",section);
  refreshView=mountPartRefreshReview(inside,host.refreshPreview,host.refreshApply);
 }
 if(host.request){const req=add("details") as HTMLDetailsElement;req.open=true;add("summary","Original BOM request (read-only)",req);add("p",host.request.description,req);add("p",[host.request.source,host.request.worksheet].filter(Boolean).join(" · "),req);}
 add("h4","2 · Select exported package");
 const input=add("input") as HTMLInputElement;input.type="file";input.accept=".json,application/json";input.setAttribute("aria-label","Select BOM or import proposal JSON");
 if(bomFlow)add("p","Select the MDSE-BOM-… JSON from Importer, or a previously saved reviewed package to resume. If no additions were selected, retain the read-only BOM reconciliation report instead of forcing a write.");
 const status=add("p");status.setAttribute("role","status");const history=add("button","Import history and reconciliation") as HTMLButtonElement;const historyBody=add("div");const body=add("div");let disposed=false,epoch=0,busy=false;
 history.onclick=async()=>{
  if(disposed||busy)return;
  const request=++epoch;body.replaceChildren();historyBody.replaceChildren();status.textContent="Reading import evidence…";
  try{
   const records=await host.history();if(disposed||request!==epoch)return;
   status.textContent=records.length+" import package(s), "+records.filter(r=>r.state==="unresolved").length+" unresolved operations. Historical reconciliation is not a guarantee of current state.";
   const hf=add("input","",historyBody) as HTMLInputElement;hf.type="search";hf.placeholder="Filter source, actor, fingerprint or transaction";hf.value=initialId&&initialId!=="inventory"?initialId:"";
   const hs=add("select","",historyBody) as HTMLSelectElement;for(const s of ["all","applied","denied","unresolved","recovered","legacy"]){const o=add("option",s,hs) as HTMLOptionElement;o.value=s;}
   const hl=add("div","",historyBody);
   const historyRows:{entry:ImportHistoryEntry;el:HTMLElement}[]=[];
   for(const r of records){
    const section=add("details","",hl);historyRows.push({entry:r,el:section});add("summary",r.state+" · "+(r.source||r.fingerprint.slice(0,16))+" · "+r.at,section);
    add("p",r.decision+" · "+r.actor+" · "+r.targetCount+" proposed targets · "+r.detail,section);
    if(r.counts)add("p",Object.entries(r.counts).map(([k,n])=>k+": "+n).join(" · "),section);
    if(!r.txId)continue;
    const inspect=add("button","Inspect current state / retained evidence",section);
    const details=add("div","",section);
    inspect.onclick=async()=>{
     if(disposed||busy||request!==epoch)return;details.replaceChildren();add("p","Inspecting…",details);
     try{
      const snapshot=await host.inspect(r.fingerprint);if(disposed||request!==epoch)return;details.replaceChildren();
      add("p","Transaction "+snapshot.intent.txId+" · Current inspection only; no retry or rollback.",details);
      if(snapshot.parentEligibility)add("p","Parent recovery eligibility: "+snapshot.parentEligibility.state+" · "+snapshot.parentEligibility.detail,details);
      if(r.state==="unresolved"&&snapshot.historical===null){
        add("p","If the terminal transaction receipt verifies completion, record a new reconciliation of current state. This cannot prove the original row coverage.",details);
        const reason=add("input","",details) as HTMLInputElement;reason.placeholder="Recovery reason";reason.setAttribute("aria-label","Recovery reason");
        const confirm=add("button","Record current recovery evidence",details) as HTMLButtonElement;
        confirm.onclick=async()=>{
          if(disposed||busy||request!==epoch)return;busy=true;confirm.disabled=true;input.disabled=true;
          try{const msg=await host.recover(r.fingerprint,reason.value);if(!disposed&&request===epoch){details.replaceChildren();add("p",msg,details);}}
          catch(e){if(!disposed&&request===epoch)add("p",e instanceof Error?e.message:"Recovery blocked",details);}
          finally{busy=false;if(!disposed){input.disabled=false;confirm.disabled=false;}}
        };
      }
      if(snapshot.current.facts){
        const fs=add("details","",details);add("summary","Source-derived scalar facts ("+snapshot.current.facts.length+")",fs);
        const problems=snapshot.current.facts.filter(f=>f.status!=="present");
        add("p",problems.length+" missing or different facts; distinct from worksheet row coverage.",fs);
        for(const f of problems.slice(0,100))add("p",f.path+" · "+f.key+" · expected "+f.expected+" · current "+(f.actual??"(absent)"),fs);
        if(problems.length>100)add("p","First 100 findings shown; full evidence retained in reconciliation record.",fs);
      }
      if(snapshot.current.attachmentStates){
        const section=add("details","",details);add("summary","Current attachment verification ("+snapshot.current.attachmentStates.length+")",section);
        for(const a of snapshot.current.attachmentStates.slice(0,200))add("p",a.path+" · "+a.state,section);
        if(snapshot.current.attachmentStates.length>200)add("p","First 200 attachment results shown.",section);
      }
      const states=snapshot.current.noteStates;add("p",["before","after","other"].map(s=>s+": "+states.filter(x=>x.state===s).length).join(" · "),details);
      for(const n of states.filter(x=>x.state==="other").slice(0,100))add("p","Unexpected target content: "+n.path,details);
      const filter=add("input","",details) as HTMLInputElement;filter.type="search";filter.placeholder="Filter rows / paths / reasons";
      const select=add("select","",details) as HTMLSelectElement;
      for(const s of ["all","missing","differs","held","by-rule","present"]){const option=add("option",s,select) as HTMLOptionElement;option.value=s;}
      const results=add("div","",details),more=add("button","Show more",details);let limit=100;
      const draw=()=>{
       results.replaceChildren();const toRows=(rec:ImportReconciliationRecord|null)=>rec?.rows??rec?.eaRows?.map((x,i)=>({row:i+1,status:x.status,target:x.target,reason:x.table+" / "+x.pk+" · "+x.reason,relatedDecisions:[],changedTargets:[]}))??[];
       const old=toRows(snapshot.historical),current=toRows(snapshot.current);
       const rows=current.filter(x=>(select.value==="all"||x.status===select.value)&&[x.row,x.target,x.reason,...x.relatedDecisions].join(" ").toLowerCase().includes(filter.value.trim().toLowerCase()));
       add("p",rows.length+" matching current rows. Prior values refer to recorded reconciliation only.",results);
       for(const x of rows.slice(0,limit)){
        const row=add("details","",results);add("summary","Row "+x.row+" · "+x.status+" · "+x.target,row);
        const w=snapshot.intent.rowEvidence?.rows[x.row-1];add("p",x.reason+" · related proposal decisions: "+(x.relatedDecisions.join(", ")||"none"),row);
        if(old[x.row-1])add("p","Recorded result: "+old[x.row-1]!.status+" · "+old[x.row-1]!.reason,row);
        if(w)add("pre",w.disposition+" · "+w.reason+"\n"+w.evidence,row).style.whiteSpace="pre-wrap";
       }
       more.hidden=rows.length<=limit;
      };
      filter.oninput=select.onchange=()=>{limit=100;draw();};more.onclick=()=>{limit+=100;draw();};draw();
     }catch(e){if(!disposed&&request===epoch)details.textContent=e instanceof Error?e.message:"Inspection unavailable";}
    };
   }
   const drawHistory=()=>{const q=hf.value.trim().toLowerCase();for(const {entry:r,el} of historyRows)el.hidden=(hs.value!=="all"&&r.state!==hs.value)||![r.source,r.actor,r.fingerprint,r.txId,r.state].join(" ").toLowerCase().includes(q);};
   hf.oninput=hs.onchange=drawHistory;drawHistory();
  }catch(e){if(!disposed&&request===epoch)status.textContent=e instanceof Error?e.message:"History unavailable";}
 };
 input.onchange=async()=>{
  if(disposed||busy)return;
  const id=++epoch;historyBody.replaceChildren();body.replaceChildren();const file=input.files?.[0];if(!file)return;
  try{
   if(file.size>IMPORT_PACKAGE_LIMIT)throw Error("Package too large");
   status.textContent="Validating package and projecting reconciliation…";
   const pack=await parseImportPackage(await file.text());if(bomFlow)guidance.open=false;await showPackage(pack,id);
  }catch(e){if(!disposed&&id===epoch)status.textContent=e instanceof Error?e.message:"Invalid import package";}
 };
 const download=(value:unknown,name:string)=>{const link=doc.createElement("a"),u=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:"application/json"}));link.href=u;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(u),1000);};
 async function showPackage(pack:ImportPackage,id:number){
  if(disposed||id!==epoch)return;body.replaceChildren();
  try{
   if(host.request&&(!pack.bomIntake||pack.bomIntake.requestRef&&JSON.stringify(pack.bomIntake.requestRef)!==JSON.stringify(host.request.ref)||pack.bomIntake.review&&!pack.bomIntake.requestRef))throw Error("Select a current unreviewed BOM proposal for this request, or its matching reviewed package.");
   if(pack.bomIntake&&!pack.bomIntake.review&&host.classificationContext){
    const ctx=await host.classificationContext(pack);if(disposed||id!==epoch)return;
    const req=bomIntakeRequest(pack,ctx.files,ctx.catalog);
    {
     status.textContent="Classification review — no notes have been created.";
     add("h4","3 · Classify and review new part families",body);
     add("p",req.parts.length+" new PN families · "+req.catalog.length+" eligible abstract definitions. Existing families retain their identity and location. AI output is private, advisory and requires explicit engineering review.",body);
     add("p","Worksheet: "+(req.worksheet??"CSV / TSV"),body);
     if(req.parts.length){
      add("p","Option A: export the self-contained request JSON. Upload only to the approved private engineering AI account and ask it to follow the embedded instructions and return MDSE_BOM_Classification_Response.json. Keep the original response privately. Option B: classify directly using the controls below. Either route requires explicit human review.",body);
      const exportReq=add("button","Export private AI classification request",body);exportReq.onclick=()=>download(req,"MDSE_BOM_Classification_Request.json");
      const showPrompt=add("details","",body);add("summary","AI instructions included in export",showPrompt);add("pre",req.instructions,showPrompt).style.whiteSpace="pre-wrap";
     }else add("p","No new PN families: classification is not needed. Enter the engineering reason, validate and continue to original source verification.",body);
     const responseLabel=add("label","Returned AI classification JSON (optional)",body),responseInput=add("input","",responseLabel) as HTMLInputElement;responseInput.type="file";responseInput.accept=".json";responseLabel.hidden=!req.parts.length;
     let draft=classificationDraft(req),page=0,compiled:ImportPackage|null=null,token=0,fileToken=0;
     const count=add("p","",body),filter=add("input","",body) as HTMLInputElement;filter.type="search";filter.placeholder="Filter PN / description";filter.hidden=!req.parts.length;
     const onlyPendingLabel=add("label"," Show unfinished decisions only ",body),onlyPending=add("input","",onlyPendingLabel) as HTMLInputElement;onlyPending.type="checkbox";onlyPendingLabel.hidden=!req.parts.length;
     const nav=add("div","",body),prev=add("button","Previous",nav) as HTMLButtonElement,next=add("button","Next",nav) as HTMLButtonElement;nav.hidden=!req.parts.length;
     const editable=add("div","",body),reviewArea=add("div","",body);
     const message=add("p","Select an AI response or classify manually.",body);message.setAttribute("role","status");
     add("label","Engineering work reason (required)",body);const reason=add("textarea","",body) as HTMLTextAreaElement;reason.placeholder="Engineering work reason (required)";reason.value=host.request?.description??"";
     const validate=add("button","Validate all classification decisions",body) as HTMLButtonElement;
     const confirmLabel=add("label","I reviewed every classification, Review placement and any module revision-control decision. ",body),confirm=add("input","",confirmLabel) as HTMLInputElement;confirm.type="checkbox";confirm.disabled=true;
     const prepare=add("button","Prepare reviewed package and continue",body) as HTMLButtonElement;prepare.disabled=true;
     const descriptions=new Map(req.parts.map(p=>[p.pn,p])),catalogByUid=new Map(req.catalog.map(c=>[c.uid,c]));
     const isComplete=(d:typeof draft[number])=>d.abstractUid!==undefined&&!!d.objectType&&!!d.reason.trim()&&(!d.abstractUid||!catalogByUid.get(d.abstractUid)?.requiresRevisionControl||d.controlMethod==="revision");
     const updateCount=()=>{const complete=draft.filter(isComplete).length;count.textContent=complete+" / "+draft.length+" classification decisions entered; validate all before continuing.";};
     const refresh=()=>{confirm.disabled=!compiled;prepare.disabled=!compiled||!confirm.checked;};confirm.onchange=refresh;
     const invalidate=()=>{++token;compiled=null;confirm.checked=false;reviewArea.replaceChildren();refresh();updateCount();};
     function renderEditor(){
      editable.replaceChildren();const q=filter.value.trim().toLowerCase(),hits=draft.filter(d=>(!onlyPending.checked||!isComplete(d))&&(d.pn+" "+descriptions.get(d.pn)?.description).toLowerCase().includes(q));page=Math.min(page,Math.max(0,Math.ceil(hits.length/25)-1));
      prev.disabled=page===0;next.disabled=(page+1)*25>=hits.length;
      if(req.parts.length)add("p",hits.length+" matching PN families • page "+(page+1)+" / "+Math.max(1,Math.ceil(hits.length/25)),editable);
      for(const d of hits.slice(page*25,page*25+25)){
       const part=descriptions.get(d.pn)!,item=add("details","",editable);
       add("summary",d.pn+" · "+part.description+" · "+(d.abstractUid===null?"Review":d.abstractUid===undefined?"Unclassified":catalogByUid.get(d.abstractUid)?.name??"Unknown"),item);
       add("p","Source hints: "+[part.priorSuggestion.objectType,part.priorSuggestion.partCategory,...part.notes.map(n=>[n.revision||"master",n.sourceRole,n.sourceCategory,n.makeBuy,...Object.values(n.manufacturerFacts)].filter(Boolean).join(" / "))].filter(Boolean).join(" · "),item);
       if(part.sourceRows.length){const evidence=add("details","",item);add("summary","Source row examples ("+part.sourceRows.length+" of "+part.sourceRowCount+")",evidence);for(const r of part.sourceRows)add("pre","Row "+r.row+" · "+r.reason+"\n"+r.evidence,evidence).style.whiteSpace="pre-wrap";}
       const roleLabel=add("label","Physical role ",item),role=add("select","",roleLabel) as HTMLSelectElement;
       for(const [v,t] of [["","Select role"],["Product","Product"],["Assembly","Assembly"],["Part","Part"]]){const o=add("option",t,role) as HTMLOptionElement;o.value=v!;}role.value=d.objectType;
       const abstractLabel=add("label"," Eligible abstract ",item),abstract=add("select","",abstractLabel) as HTMLSelectElement;
       function abstracts(){abstract.replaceChildren();for(const [v,t] of [["","Select abstract"],["review","Explicit Structure Review (no specialization)"],...req.catalog.filter(c=>!d.objectType||c.allowedObjectTypes.includes(d.objectType)).map(c=>[c.uid,c.name+" — "+c.folder])]){const o=add("option",t,abstract) as HTMLOptionElement;o.value=v!;}abstract.value=d.abstractUid===null?"review":d.abstractUid??"";}
       abstracts();
       const details=add("p","",item),moduleLabel=add("label","I confirm actual source CL1 and revision control for this physical module. ",item),module=add("input","",moduleLabel) as HTMLInputElement;module.type="checkbox";
       function showAbstract(){const c=d.abstractUid?catalogByUid.get(d.abstractUid):null;details.textContent=c?c.description+" · "+c.folder:d.abstractUid===null?"Explicit Review: no specialization; retain source and investigate later.":"";moduleLabel.hidden=!c?.requiresRevisionControl;module.checked=d.controlMethod==="revision";module.disabled=!part.notes.some(n=>!!n.revision);}
       showAbstract();
       const reasonLabel=add("label"," Evidence / classification reason ",item),why=add("textarea","",reasonLabel) as HTMLTextAreaElement;why.value=d.reason;why.maxLength=2000;
       function changed(){invalidate();const summary=item.querySelector("summary");if(summary)summary.textContent=d.pn+" · "+part.description+" · "+(d.abstractUid===null?"Review":d.abstractUid===undefined?"Unclassified":catalogByUid.get(d.abstractUid)?.name??"Unknown");message.textContent="Decisions edited; validate all before continuing.";}
       role.onchange=()=>{d.objectType=role.value as typeof d.objectType;const c=d.abstractUid?catalogByUid.get(d.abstractUid):null;if(c&&(!d.objectType||!c.allowedObjectTypes.includes(d.objectType)))d.abstractUid=undefined;delete d.controlMethod;abstracts();showAbstract();changed();};
       abstract.onchange=()=>{d.abstractUid=abstract.value==="review"?null:abstract.value||undefined;delete d.controlMethod;showAbstract();changed();};
       module.onchange=()=>{if(module.checked)d.controlMethod="revision";else delete d.controlMethod;changed();};
       why.oninput=()=>{d.reason=why.value;changed();};
      }
      updateCount();
     }
     filter.oninput=onlyPending.onchange=()=>{page=0;renderEditor();};prev.onclick=()=>{page--;renderEditor();};next.onclick=()=>{page++;renderEditor();};
     responseInput.onchange=async()=>{const t=++fileToken;invalidate();const revision=token;const f=responseInput.files?.[0];if(!f)return;try{if(f.size>IMPORT_PACKAGE_LIMIT)throw Error("Select a bounded JSON response.");const raw=JSON.parse(await f.text());if(disposed||id!==epoch||t!==fileToken)return;if(revision!==token){message.textContent="Draft changed while reading response; reselect JSON to replace the draft.";return;}draft=classificationDraft(req,raw);page=0;renderEditor();message.textContent="AI suggestions loaded. Review and correct them here; any missing decisions and physical module control confirmations require human input.";}catch(e){if(!disposed&&id===epoch&&t===fileToken)message.textContent="AI response held: "+String((e as Error).message??e)+". Existing manual draft retained; correct the response or classify manually.";}};
     reason.oninput=invalidate;
     validate.onclick=async()=>{const t=++token;compiled=null;confirm.checked=false;refresh();reviewArea.replaceChildren();message.textContent="Validating exact classifications…";
      try{
       const response=classificationDraftResponse(req,draft);
       const result=await compileBomIntakeReview(pack,ctx.files,ctx.marker,ctx.catalog,response,ctx.actor,{...(host.request?{requestRef:host.request.ref}:{}),...(reason.value.trim()?{reason:reason.value.trim()}:{})});
       if(disposed||id!==epoch||t!==token)return;
       compiled=result;
       const groups=new Map<string,NonNullable<NonNullable<ImportPackage["bomIntake"]>["review"]>["decisions"]>();for(const d of result.bomIntake!.review!.decisions){const c=catalogByUid.get(d.abstractUid??""),key=d.objectType+" · "+(c?.folder??"1_Structures/18_Structure_Review");const g=groups.get(key)??[];g.push(d);groups.set(key,g);}
       for(const [key,ds] of groups){const section=add("details","",reviewArea);add("summary",key+" ("+ds.length+")",section);for(const d of ds)add("p",d.pn+" · "+(descriptions.get(d.pn)?.description??"")+" · "+(catalogByUid.get(d.abstractUid??"")?.name??"Review")+" · "+(d.controlMethod??"")+" · "+d.reason,section);}
       message.textContent="Proposed placements validated. Inspect groups, confirm review, then prepare and continue.";refresh();
      }catch(e){if(!disposed&&id===epoch&&t===token)message.textContent=String((e as Error).message??e);}
     };
     prepare.onclick=()=>{if(!compiled||!confirm.checked||disposed||id!==epoch)return;const result=compiled;void showPackage(result,id);};
     renderEditor();
     return;
    }
   }
   const report=host.previewDetailed?await host.previewDetailed(pack):{issues:await host.preview(pack),projection:null};
   if(disposed||id!==epoch)return;
   const issues=report.issues;
   if(pack.bomIntake?.review){add("p","Classification review retained · "+pack.bomIntake.review.decisions.length+" new PN families · "+(pack.bomIntake.sheet??"CSV / TSV"),body);const save=add("button","Save reviewed package for later",body);save.onclick=()=>download(pack,"MDSE_BOM_Reviewed_Package.json");}
   if(pack.kind==="bom-update"&&!pack.bomIntake)add("p","Legacy proposal: classification witness unavailable. Re-export with the current Importer for new BOM families.",body);
   if(pack.bomIntake?.scopes?.length){
    const scoped=add("details","",body) as HTMLDetailsElement;scoped.open=true;add("summary","Existing revisions updated from a file confirmed complete ("+pack.bomIntake.scopes.length+")",scoped);
    add("p","These notes lose or change BOM lines. The earlier lines stay in each note as history. Check that the source really is the complete, latest BOM.",scoped);
    for(const c of pack.bomIntake.scopes)add("p",c.pn+" | "+c.revision+" · "+c.changed+" changed, "+c.removed+" removed · confirmed by "+c.actor+" at "+c.at,scoped);
   }
   add("p",pack.writes.length+" proposed notes · "+pack.kind+" · preparer "+pack.actor+" · "+pack.fingerprint,body);
   const source=add("div","",body);add("h4",pack.bomIntake?"4 · Verify original source files":"3 · Verify original source files",source);
   add("p","Select the original BOM, sales export or QEAX named in the package. Exact SHA-256 matches are required in this interface before approval; a match proves bytes, not correctness of interpretation.",source);
   const originalFiles=add("input","",source) as HTMLInputElement;originalFiles.type="file";originalFiles.multiple=true;
   const sourceStatus=add("p","Original source bytes not verified.",source),sourceRows=add("div","",source);
   for(const s of pack.sources)add("p",s.kind+" · "+s.name+" · "+s.sha256,sourceRows);
   let matched=false,sourceEpoch=0,sourceBusy=false;
   add("h4",pack.bomIntake?"5 · Review proposed changes and coverage":"4 · Review proposed changes and coverage",body);
   const counts=new Map<string,{approved:number;dependency:number;denied:number;pending:number}>();
   for(const d of pack.rowEvidence?.decisions??[]){const c=counts.get(d.category)??{approved:0,dependency:0,denied:0,pending:0};c[d.decision]++;counts.set(d.category,c);}
   if(pack.rowEvidence){
    add("p",pack.rowEvidence.rows.length+" audited worksheet rows · "+pack.rowEvidence.decisions.length+" proposal decisions. To modify decisions, return to the domain planner and export a new package.",body);
    const category=add("details","",body);add("summary","Decisions by change category ("+counts.size+")",category);
    const table=add("table","",category),head=add("tr","",table);for(const s of ["Category","Approve","Dependency","Deny","Pending"])add("th",s,head);
    for(const [k,c] of [...counts].sort(([a],[b])=>a.localeCompare(b))){const tr=add("tr","",table);for(const x of [k,c.approved,c.dependency,c.denied,c.pending])add("td",String(x),tr);}
    const df=add("input","",category) as HTMLInputElement;df.type="search";df.placeholder="Filter category, decision, path or ID";
    const list=add("div","",category),next=add("button","Show more decisions",category);let limit=100;
    const draw=()=>{list.replaceChildren();const q=df.value.trim().toLowerCase(),ds=pack.rowEvidence!.decisions.filter(d=>[d.category,d.decision,d.path,d.id].join(" ").toLowerCase().includes(q));add("p",ds.length+" matching decisions",list);for(const d of ds.slice(0,limit))add("p",d.decision+" · "+d.category+" · "+d.path+" · "+d.id,list);next.hidden=ds.length<=limit;};df.oninput=()=>{limit=100;draw();};next.onclick=()=>{limit+=100;draw();};draw();
   }else if(pack.eaEvidence){add("p",pack.eaEvidence.records.length+" EA ledger records · "+pack.eaEvidence.attachments.length+" binary attachment witnesses",body);for(const f of pack.eaEvidence.attachments.slice(0,100))add("p",f.path+" · "+f.size+" bytes · "+f.sha256,body);}
   else add("p","Legacy package: no structured source-row evidence.",body);
   if(report.projection){
    const coverage=add("details","",body) as HTMLDetailsElement;coverage.open=true;add("summary","Projected source reconciliation — not executed",coverage);
    add("p","Counts compare current snapshot with the proposed note writes in memory. They do not verify all source cells, binary evidence, test applicability or completed import.",coverage);
    const table=add("table","",coverage),header=add("tr","",table);for(const x of ["Source result","Current","If applied"])add("th",x,header);
    const p=report.projection;
    if(p.current.counts&&p.proposed.counts)for(const s of ["present","missing","differs","held","by-rule"] as const){const tr=add("tr","",table);for(const x of [s,p.current.counts[s],p.proposed.counts[s]])add("td",String(x),tr);}
    else add("p","No structured row coverage available.",coverage);
    const flat=(r:ImportReconciliationRecord)=>r.rows?.map(x=>({key:String(x.row),status:x.status,target:x.target,reason:x.reason}))??r.eaRows?.map(x=>({key:x.table+" / "+x.pk,status:x.status,target:x.target,reason:x.reason}))??[];
    const rows=flat(p.proposed),before=flat(p.current),search=add("input","",coverage) as HTMLInputElement;search.type="search";search.placeholder="Filter source row, target or reason";
    const select=add("select","",coverage) as HTMLSelectElement;for(const s of ["review","changed","all","present","missing","differs","held","by-rule"]){const o=add("option",s,select) as HTMLOptionElement;o.value=s;}
    const results=add("div","",coverage),more=add("button","Show more rows",coverage);let limit=100;
    const draw=()=>{results.replaceChildren();const q=search.value.trim().toLowerCase(),items=rows.map((r,i)=>({r,old:before[i]})).filter(({r,old})=>(select.value==="all"||select.value==="review"&&["missing","differs","held"].includes(r.status)||select.value==="changed"&&old?.status!==r.status||r.status===select.value)&&[r.key,r.target,r.reason].join(" ").toLowerCase().includes(q));add("p",items.length+" matching source records",results);for(const {r,old} of items.slice(0,limit)){const d=add("details","",results);add("summary",r.key+" · "+(old?.status??"unknown")+" → "+r.status+" · "+r.target,d);add("p",r.reason,d);}more.hidden=items.length<=limit;};search.oninput=select.onchange=()=>{limit=100;draw();};more.onclick=()=>{limit+=100;draw();};draw();
    if(p.proposed.facts){const f=add("details","",coverage);const missing=p.proposed.facts.filter(x=>x.status!=="present");add("summary","Scalar fact findings ("+missing.length+")",f);for(const x of missing.slice(0,100))add("p",x.path+" · "+x.key+" · "+x.status+" · expected "+x.expected+" · projected "+(x.actual??"(absent)"),f);if(missing.length>100)add("p","First 100 shown.",f);}
   }
   const proposal=add("details","",body);add("summary","Importer proposal report (not executed)",proposal);add("pre",pack.proposalReport,proposal).style.whiteSpace="pre-wrap";
   const changes=add("div","",body),wf=add("input","",changes) as HTMLInputElement;wf.type="search";wf.placeholder="Filter proposed note path";
   const ws=add("select","",changes) as HTMLSelectElement;for(const s of ["all","add","replace"]){const o=add("option",s,ws) as HTMLOptionElement;o.value=s;}
   const list=add("div","",changes),more=add("button","Show more notes",changes);let limit=50;
   const show=()=>{list.replaceChildren();const q=wf.value.trim().toLowerCase(),rows=pack.writes.filter(w=>(ws.value==="all"||(w.before===null?"add":"replace")===ws.value)&&w.path.toLowerCase().includes(q));add("p",rows.length+" matching proposed note changes",list);for(const w of rows.slice(0,limit)){const row=add("details","",list);add("summary",(w.before===null?"Add ":"Replace ")+w.path,row);if(w.before!==null&&host.elementContext){let added=false;row.addEventListener("toggle",()=>{if(!added&&(row as HTMLDetailsElement).open){added=true;row.appendChild(host.elementContext!(w.path));}});}for(const [label,value] of [["Before",w.before??"(absent)"],["Proposed",w.after]]){add("strong",label,row);const pre=add("pre",value,row);pre.style.whiteSpace="pre-wrap";pre.style.maxHeight="300px";pre.style.overflow="auto";}}more.hidden=rows.length<=limit;};wf.oninput=ws.onchange=()=>{limit=50;show();};more.onclick=()=>{limit+=50;show();};show();
   status.textContent=issues.length?"Review blocked":"Package validation passed; verify original files and explicitly review.";
   for(const issue of issues.slice(0,100))add("p",issue,body);
   if(issues.length>100)add("p","First 100 validation findings shown; "+issues.length+" total.",body);
   add("h4",pack.bomIntake?"6 · Decide and verify dependency-closed group":"5 · Decide dependency-closed group",body);
   const reviewedLabel=add("label","I reviewed the proposed group and unresolved coverage findings. ",body),reviewed=add("input","",reviewedLabel) as HTMLInputElement;reviewed.type="checkbox";
   const apply=add("button","Approve and apply entire group",body) as HTMLButtonElement;
   const deny=add("button","Deny group and record decision",body) as HTMLButtonElement;
   const gates=()=>{apply.disabled=!!issues.length||!matched||!reviewed.checked||busy||sourceBusy;deny.disabled=!reviewed.checked||busy||sourceBusy;};
   reviewed.onchange=gates;gates();
   originalFiles.onchange=async()=>{const token=++sourceEpoch;matched=false;reviewed.checked=false;sourceBusy=true;gates();sourceStatus.textContent="Fingerprinting original file bytes…";
    try{const matches=await matchImportSources(pack,Array.from(originalFiles.files??[]));if(disposed||id!==epoch||token!==sourceEpoch)return;sourceRows.replaceChildren();for(const m of matches)add("p",m.kind+" · "+m.name+" · "+m.state+" · "+m.sha256,sourceRows);matched=matches.every(m=>m.state==="matched");sourceStatus.textContent=matched?"All package source fingerprints match.":"Missing or ambiguous source fingerprint; approve blocked.";}
    catch(e){if(!disposed&&id===epoch&&token===sourceEpoch)sourceStatus.textContent=e instanceof Error?e.message:String(e);}finally{if(!disposed&&id===epoch&&token===sourceEpoch){sourceBusy=false;gates();}}
   };
   async function confirm(approved:boolean){
    if(disposed||busy||sourceBusy||id!==epoch||!reviewed.checked||approved&&(!matched||issues.length))return;
    busy=true;input.disabled=originalFiles.disabled=reviewed.disabled=history.disabled=true;gates();
    try{
     if(approved){const matches=await matchImportSources(pack,Array.from(originalFiles.files??[]));if(disposed||id!==epoch)return;if(matches.some(m=>m.state!=="matched"))throw Error("Original source changed; prepare again");}
     const msg=await (approved?host.apply(pack):host.deny(pack));if(!disposed){status.textContent=msg;body.replaceChildren();add("h4",approved?"Verified application — review remaining findings":"Decision recorded — no application",body);add("p",approved?"Open the retained reconciliation to inspect unresolved rows. Essential collection is finished for this applied group; enrichment is optional. Return to Importer with a fresh scan for another group. This is not release.":"If another group is intended, return to Importer and prepare a fresh package.",body);const link=add("button","Open import history and current reconciliation",body);link.onclick=()=>history.click();if(approved&&pack.kind==="bom-update"&&host.openCollection){const collect=add("button","Collect documents and parameters for BOM items",body);collect.onclick=()=>host.openCollection!(pack);}}
    }catch(e){if(!disposed){status.textContent=(e instanceof Error?e.message:"Import operation failed")+" — inspect history before preparing another package.";}}
    finally{busy=false;if(!disposed){input.disabled=history.disabled=false;originalFiles.disabled=reviewed.disabled=true;apply.disabled=deny.disabled=true;}}
   }
   apply.onclick=()=>void confirm(true);deny.onclick=()=>void confirm(false);
  }catch(e){if(!disposed&&id===epoch)status.textContent=e instanceof Error?e.message:"Invalid import package";}
 }
 if(initialId&&initialId!=="intake"&&initialId!=="bom")history.click();
 return {destroy(){disposed=true;++epoch;intakeView?.destroy();refreshView?.destroy();root.replaceChildren();}};
}


/** A new preview and explicit human assertion are required after any selection change. */
function mountPartRefreshReview(root:HTMLElement,preview:(text:string,sources:File[])=>Promise<any>,apply:(text:string,sources:File[],fingerprint:string)=>Promise<{message:string;undo?:()=>Promise<string>}>){
 const add=(tag:string,text="")=>{const e=root.ownerDocument.createElement(tag);e.textContent=text;root.appendChild(e);return e;};
 add("p","Select the current Importer refresh handoff and all unique files from the extracted Evidence folder of the original private evidence ZIP. The current vault, author, source bytes and reconstructed model changes must match. Close other writers. No release or Git publication.");
 add("label","Reviewed handoff JSON");const handoff=add("input") as HTMLInputElement;handoff.type="file";handoff.accept=".json";
 add("label","Original captured evidence files");const source=add("input") as HTMLInputElement;source.type="file";source.multiple=true;
 const show=add("button","Reconstruct and preview") as HTMLButtonElement,status=add("p"),rows=add("pre");rows.style.whiteSpace="pre-wrap";
 const label=add("label","I checked the actual document locators and applicability; apply all selected additions as shown.");
 const reviewed=root.ownerDocument.createElement("input");reviewed.type="checkbox";label.prepend(reviewed);
 const go=add("button","Apply reviewed parameter additions") as HTMLButtonElement;go.disabled=true;reviewed.disabled=true;
 const undoButton=add("button","Undo completed refresh (new guarded transaction)") as HTMLButtonElement;undoButton.hidden=true;
 let undoAction:(()=>Promise<string>)|undefined;
 let pin:{file:File;text:string;files:File[];fingerprint:string}|null=null,busy=false,disposed=false;
 function reset(){pin=null;reviewed.checked=false;reviewed.disabled=true;go.disabled=true;rows.textContent="";}
 handoff.onchange=source.onchange=()=>{undoButton.hidden=true;undoAction=undefined;reset();status.textContent="Preview required.";};
 reviewed.onchange=()=>{go.disabled=!pin||!reviewed.checked||busy;};
 show.onclick=async()=>{
  if(busy||disposed)return;undoButton.hidden=true;undoAction=undefined;reset();busy=true;show.disabled=handoff.disabled=source.disabled=true;status.textContent="Reconstructing from current vault and captured evidence…";
  try{
   const file=handoff.files?.[0],files=Array.from(source.files??[]);
   if(!file||file.size>64*1024*1024)throw Error("Select current refresh handoff JSON (max 64 MiB)");
   const text=await file.text(),p=await preview(text,files);if(disposed)return;
   pin={file,text,files,fingerprint:p.fingerprint};
   rows.textContent=p.rows.map((r:any)=>r.ownerPath+" · "+r.fieldName+" = "+JSON.stringify(r.proposedValue)+" "+r.unit+" · "+r.evidencePackagePath+" · "+r.locator).join("\n");
   status.textContent=p.writes.length+" note(s), "+p.rows.length+" selected addition(s). Re-check document contents before applying.";reviewed.disabled=false;
  }catch(e){if(!disposed)status.textContent=String(e instanceof Error?e.message:e);}
  finally{busy=false;if(!disposed)show.disabled=handoff.disabled=source.disabled=false;}
 };
 go.onclick=async()=>{
  if(busy||disposed||!pin||!reviewed.checked)return;
  const p=pin;busy=true;show.disabled=handoff.disabled=source.disabled=reviewed.disabled=go.disabled=true;
  try{if(await p.file.text()!==p.text)throw Error("Handoff file changed");const result=await apply(p.text,p.files,p.fingerprint);if(!disposed){status.textContent=result.message;undoAction=result.undo;undoButton.hidden=!undoAction;}}
  catch(e){if(!disposed)status.textContent=String(e instanceof Error?e.message:e)+" — inspect Transactions if an intent was prepared.";}
  finally{busy=false;if(!disposed){reset();show.disabled=handoff.disabled=source.disabled=false;}}
 };
 undoButton.onclick=async()=>{
  if(busy||disposed||!undoAction)return;
  if(!root.ownerDocument.defaultView?.confirm("Undo this completed refresh only if all exact postimages, source evidence and original model still match? This is a new transaction."))return;
  const action=undoAction;undoAction=undefined;undoButton.hidden=true;busy=true;show.disabled=handoff.disabled=source.disabled=true;
  try{const message=await action();if(!disposed)status.textContent=message;}
  catch(e){if(!disposed)status.textContent="Undo held: "+String(e instanceof Error?e.message:e)+" — inspect Transactions.";}
  finally{busy=false;if(!disposed)show.disabled=handoff.disabled=source.disabled=false;}
 };
 return {destroy(){disposed=true;}};
}
