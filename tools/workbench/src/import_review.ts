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
export async function validateImportReview(pack:ImportPackage,marker:string,files:Map<string,string>,policy:PublicationPolicy,options:BuildOptions={},verifiedAttachments=false):Promise<string[]>{
 await verifyImportTarget(pack,marker,files);
 const issues:string[]=[],next=new Map(files),changed=new Set(pack.writes.map(w=>w.path));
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
interface ImportReviewHost{intakeVaultUid?():Promise<string|null>;recover(fingerprint:string,reason:string):Promise<string>;history():Promise<ImportHistoryEntry[]>;inspect(fingerprint:string):Promise<{intent:ImportIntent;current:ImportReconciliationRecord;historical:ImportReconciliationRecord|null;parentEligibility?:ImportParentEligibility}>;preview(pack:ImportPackage):Promise<string[]>;previewDetailed?(pack:ImportPackage):Promise<{issues:string[];projection:ImportProjection}>;openDocuments?(mode:"vault"|"part"|"eco"|"managed"|"inventory"|"history"):void;apply(pack:ImportPackage):Promise<string>;deny(pack:ImportPackage):Promise<string>}
export function mountImportReview(root:HTMLElement,host:ImportReviewHost,initialId?:string){
 const doc=root.ownerDocument;
 const add=(tag:string,text="",parent=root)=>{const e=doc.createElement(tag);e.textContent=text;parent.appendChild(e);return e;};
 root.replaceChildren();add("h3","Engineering imports");
 add("p","One review workflow for BOM, BOM + sales, EA/QEAX and document ingestion. Prepare source proposals with the approved Importer build; review exact package content and projected source coverage here. No deletion or release approval.");
 const guidance=add("details");add("summary","1 · Choose source and prepare proposal",guidance);
 for(const [name,description] of [["BOM","Select All_BOMs or the revision-aware BOM workbook in the Importer. Review additions, replacements and removal candidates. Approve/deny individual items or whole categories there; export a dependency-closed JSON package."],["BOM + sales","Select the BOM plus its sales export in the Importer. Sales enriches BOM records; there is no standalone sales mutation route."],["EA / QEAX","Select the QEAX in the Importer, review merge decisions and ledger, then export the EA package including attachment witnesses."],["Documents / drawings","Use the document actions below. Match by part/revision or explicitly attach a managed file."]]){add("strong",name,guidance);add("p",description,guidance);}
 add("p","Open the supplied approved tools/importer/dist/mdse_importer.html outside Obsidian. Use the same target vault; do not use browser Apply for an enrolled Git workspace.",guidance);
 if(host.openDocuments){const actions=add("details");add("summary","Document and drawing intake",actions);for(const [mode,label] of [["vault","Scan vault-wide"],["part","Scan selected part"],["eco","Scan selected ECO"],["inventory","Review document inventory / duplicates"],["history","Document reconciliation history"]] as const){const b=add("button",label,actions);b.onclick=()=>{if(!busy&&!disposed)host.openDocuments!(mode);};}}
 let intakeView:{destroy():void}|undefined;
 if(host.intakeVaultUid){const intake=add("details") as HTMLDetailsElement;intake.open=initialId==="intake";add("summary","Private intake review — register and AI queue",intake);const view=add("div","",intake);intakeView=mountIntakeSnapshot(view,()=>host.intakeVaultUid!());}
 add("h4","2 · Select exported package");
 const input=add("input") as HTMLInputElement;input.type="file";input.accept=".json,application/json";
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
   const pack=await parseImportPackage(await file.text());
   const report=host.previewDetailed?await host.previewDetailed(pack):{issues:await host.preview(pack),projection:null};
   if(disposed||id!==epoch)return;
   const issues=report.issues;
   add("p",pack.writes.length+" proposed notes · "+pack.kind+" · preparer "+pack.actor+" · "+pack.fingerprint,body);
   const source=add("div","",body);add("h4","3 · Verify original source files",source);
   add("p","Select the original BOM, sales export or QEAX named in the package. Exact SHA-256 matches are required in this interface before approval; a match proves bytes, not correctness of interpretation.",source);
   const originalFiles=add("input","",source) as HTMLInputElement;originalFiles.type="file";originalFiles.multiple=true;
   const sourceStatus=add("p","Original source bytes not verified.",source),sourceRows=add("div","",source);
   for(const s of pack.sources)add("p",s.kind+" · "+s.name+" · "+s.sha256,sourceRows);
   let matched=false,sourceEpoch=0,sourceBusy=false;
   add("h4","4 · Review proposed changes and coverage",body);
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
   const show=()=>{list.replaceChildren();const q=wf.value.trim().toLowerCase(),rows=pack.writes.filter(w=>(ws.value==="all"||(w.before===null?"add":"replace")===ws.value)&&w.path.toLowerCase().includes(q));add("p",rows.length+" matching proposed note changes",list);for(const w of rows.slice(0,limit)){const row=add("details","",list);add("summary",(w.before===null?"Add ":"Replace ")+w.path,row);for(const [label,value] of [["Before",w.before??"(absent)"],["Proposed",w.after]]){add("strong",label,row);const pre=add("pre",value,row);pre.style.whiteSpace="pre-wrap";pre.style.maxHeight="300px";pre.style.overflow="auto";}}more.hidden=rows.length<=limit;};wf.oninput=ws.onchange=()=>{limit=50;show();};more.onclick=()=>{limit+=50;show();};show();
   status.textContent=issues.length?"Review blocked":"Package validation passed; verify original files and explicitly review.";
   for(const issue of issues.slice(0,100))add("p",issue,body);
   if(issues.length>100)add("p","First 100 validation findings shown; "+issues.length+" total.",body);
   add("h4","5 · Decide dependency-closed group",body);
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
     const msg=await (approved?host.apply(pack):host.deny(pack));if(!disposed){status.textContent=msg;body.replaceChildren();const link=add("button","Open import history and current reconciliation",body);link.onclick=()=>history.click();}
    }catch(e){if(!disposed){status.textContent=(e instanceof Error?e.message:"Import operation failed")+" — inspect history before preparing another package.";}}
    finally{busy=false;if(!disposed){input.disabled=history.disabled=false;originalFiles.disabled=reviewed.disabled=true;apply.disabled=deny.disabled=true;}}
   }
   apply.onclick=()=>void confirm(true);deny.onclick=()=>void confirm(false);
  }catch(e){if(!disposed&&id===epoch)status.textContent=e instanceof Error?e.message:"Invalid import package";}
 };
 if(initialId&&initialId!=="intake")history.click();
 return {destroy(){disposed=true;++epoch;intakeView?.destroy();root.replaceChildren();}};
}
