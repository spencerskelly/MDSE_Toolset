/* Read-only view and private action drafts for the existing intake projection. No new journal,
 * author identity, mutation, approvals, path opening, or AI polling. */
import {importPackageHash} from "../../core/src/import_package.ts";
export const INTAKE_SNAPSHOT_LIMIT=24*1024*1024;
type IntakeRow=Record<string,unknown>;
type IntakeGroup={label:string;rows:IntakeRow[]};
const intakeObject=(v:unknown):v is IntakeRow=>v!==null&&typeof v==="object"&&!Array.isArray(v);
const intakeString=(v:unknown):string=>typeof v==="string"?v:"";
const intakeRows=(v:unknown):IntakeRow[]=>{
 if(!Array.isArray(v)||!v.every(intakeObject))throw Error("Invalid intake projection rows");
 return v;
};
const migrationStages={
 "reported-only":"Reported only","access-held":"Access held","inventory-discrepancy":"Inventory discrepancy",
 "identity-protection-review":"Identity / protection review","technical-review-open":"Technical review open",
 "technical-review-complete":"Technical review complete"
} as const;
const migrationStage=(v:unknown):v is keyof typeof migrationStages=>typeof v==="string"&&Object.hasOwn(migrationStages,v);
const count=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0;
function migrationGroups(value:unknown):IntakeGroup[]{
 if(value===undefined)return []; // Retained pre-progress snapshots are still readable.
 if(!intakeObject(value)||value.authorizesFileAction!==false)throw Error("Invalid migration progress");
 const rows=intakeRows(value.rows),roots=intakeRows(value.byRoot),seen=new Set<string>(),byRoot=new Map<string,IntakeRow[]>();
 for(const r of rows){
  if(typeof r.root!=="string"||!r.root||typeof r.relativePath!=="string"||!r.relativePath||!migrationStage(r.state)||
   !Array.isArray(r.issues)||!r.issues.every(x=>typeof x==="string")||
   !["protectedLocation","receiptLinked","importedRecorded"].every(k=>typeof r[k]==="boolean")||
   ![null,"retain","duplicate-link-candidate","archive-candidate","link-verified","stale-record"].includes(r.disposition as string|null))throw Error("Invalid migration location");
  const root=r.root.toLowerCase(),key=JSON.stringify([root,r.relativePath.toLowerCase()]);
  if(seen.has(key))throw Error("Duplicate migration location");
  seen.add(key);const group=byRoot.get(root)??[];group.push(r);byRoot.set(root,group);
 }
 function summary(s:IntakeRow,members:IntakeRow[],label:string){
  if(s.identifiedLocations!==members.length||!intakeObject(s.stages)||
   Object.keys(s.stages).some(k=>!migrationStage(k))||
   Object.keys(migrationStages).some(k=>((s.stages as IntakeRow)[k]!==undefined&&!count((s.stages as IntakeRow)[k]))||
    ((s.stages as IntakeRow)[k]??0)!==members.filter(r=>r.state===k).length)||
   s.receiptLinkedLocations!==members.filter(r=>r.receiptLinked===true).length||
   s.recordedImportedLocations!==members.filter(r=>r.importedRecorded===true).length||
   s.protectedOrUnknownLocations!==members.filter(r=>r.protectedLocation===true).length||
   !intakeObject(s.dispositionRecords))throw Error("Inconsistent migration progress totals");
  const dispositions=s.dispositionRecords;
  const expected=new Map<string,number>();
  for(const r of members)if(typeof r.disposition==="string")expected.set(r.disposition,(expected.get(r.disposition)??0)+1);
  if(Object.keys(dispositions).length!==expected.size||[...expected].some(([k,v])=>dispositions[k]!==v))throw Error("Inconsistent migration dispositions");
  return {label,identifiedLocations:s.identifiedLocations,stages:s.stages,receiptLinkedLocations:s.receiptLinkedLocations,recordedImportedLocations:s.recordedImportedLocations,protectedOrUnknownLocations:s.protectedOrUnknownLocations,dispositionRecords:dispositions};
 }
 const overall=summary(value,rows,"All identified locations");
 if(![value.documents,value.revisions,value.historicalObservations].every(count))throw Error("Invalid migration history totals");
 const summaries:IntakeRow[]=[{...overall,documents:value.documents,revisions:value.revisions,historicalObservations:value.historicalObservations}];
 for(const r of roots){
  if(typeof r.root!=="string"||!byRoot.has(r.root.toLowerCase()))throw Error("Invalid migration root summary");
  const key=r.root.toLowerCase();summaries.push(summary(r,byRoot.get(key)!,r.root));byRoot.delete(key);
 }
 if(byRoot.size)throw Error("Missing migration root summary");
 return [{label:"Migration overview",rows:summaries},{label:"Migration locations",rows}];
}
export async function inspectIntakeSnapshot(raw:string,vaultUid:string|null){
 if(!vaultUid||!/^\d{17}[a-z-]{13}$/.test(vaultUid))throw Error("Initialized current vault identity required");
 if(new TextEncoder().encode(raw).length>INTAKE_SNAPSHOT_LIMIT)throw Error("Intake snapshot exceeds display limit");
 const p:unknown=JSON.parse(raw);
 if(!intakeObject(p))throw Error("Invalid intake projection");
 const {snapshotSha256,...body}=p;
 if(body.schema!=="mdse-pilot-workspace/0.1"||body.vaultUid!==vaultUid)throw Error("Snapshot is not bound to this vault; prepare a new snapshot");
 if(!/^[A-Za-z0-9_-]{1,100}$/.test(intakeString(body.reviewer))||!Number.isFinite(Date.parse(intakeString(body.at)))||
 !["authorizesVaultWrite","authorizesFileAction","authorizesRelease","authorizesAIExecution"].every(k=>body[k]===false))throw Error("Invalid review-only snapshot");
 if(typeof snapshotSha256!=="string"||await importPackageHash(JSON.stringify(body,null,2)+"\n")!==snapshotSha256)throw Error("Intake snapshot checksum mismatch");
 const q=body.queue,r=body.register;
 if(!intakeObject(q)||!intakeObject(r)||!Number.isSafeInteger(r.sequence)||Number(r.sequence)<0||!intakeObject(r.counts))throw Error("Invalid intake projection metadata");
 const groups:IntakeGroup[]=[
  {label:"Assigned AI batches",rows:intakeRows(q.batches)},
  {label:"Observed documents",rows:intakeRows(r.sources)},
  {label:"Reported inventory (not verified)",rows:intakeRows(r.inventory)},
  {label:"Duplicate candidates",rows:intakeRows(r.duplicates)},
  {label:"Proposed dispositions",rows:intakeRows(r.dispositions)},
  {label:"Incoming documents",rows:intakeRows(r.incoming)},
  {label:"Outgoing documents",rows:intakeRows(r.outgoing)},
  {label:"Office previews",rows:intakeRows(body.office)},
  {label:"Import receipt links",rows:intakeRows(r.receiptLinks)},
  ...migrationGroups(r.migrationProgress)
 ];
 return {reviewer:intakeString(body.reviewer),at:intakeString(body.at),sequence:Number(r.sequence),vaultUid,snapshotSha256,registerHead:r.head,queue:groups[0]!.rows,groups};
}
// An action draft is not execution authority. The existing local queue adapter
// independently verifies live state and uses its established writers.
export type IntakeActionKind="enqueue"|"prepare-next"|"submit-result"|"record-review";
type IntakeActionSnapshot=Awaited<ReturnType<typeof inspectIntakeSnapshot>>;
const intakeSources=["Documents","Drawings","Datasheets","Design Files","Validation","Source Archive","Intake/Incoming"];
const intakeRel=(x:unknown):x is string=>typeof x==="string"&&x.length<=500&&x.split("/").every(s=>s&&s!=="."&&s!==".."&&!/[\\:<>|?*"\x00-\x1f]/.test(s)&&!/[. ]$/.test(s));
const intakeExact=(x:unknown):x is string=>typeof x==="string"&&!!x&&x.length<=200&&x.trim()===x&&!/[\x00-\x1f\x7f]/.test(x);
const intakeList=(x:unknown,max:number,valid:(v:unknown)=>boolean):x is string[]=>Array.isArray(x)&&x.length<=max&&x.every(valid)&&new Set(x).size===x.length;
const intakeKeys=(x:IntakeRow,keys:string[])=>Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const intakeBatch=(x:unknown):x is string=>typeof x==="string"&&/^batch-[a-f0-9-]{36}$/.test(x);
export function createIntakeActionRequest(snapshot:IntakeActionSnapshot,kind:IntakeActionKind,parameters:unknown){
 if(!intakeObject(parameters))throw Error("Invalid intake action parameters");
 const p=parameters;
 if(kind==="enqueue"){
  if(!intakeKeys(p,["sourceRoot","files","approvedRoots","partNumbers","uids"])||!intakeSources.includes(intakeString(p.sourceRoot))||
   !intakeList(p.files,100,intakeRel)||!p.files.length||!intakeList(p.approvedRoots,30,intakeRel)||!p.approvedRoots.length||
   !intakeList(p.partNumbers,100,intakeExact)||!intakeList(p.uids,100,x=>typeof x==="string"&&/^\d{17}[a-z-]{13}$/.test(x))||p.partNumbers.length+p.uids.length<1||p.partNumbers.length+p.uids.length>100)throw Error("Select explicit source files and approved vault roots with exact PN or UID selectors");
 }else{
  const expected=kind==="prepare-next"?"queued":kind==="submit-result"?"awaiting-ai":kind==="record-review"?"awaiting-review":"";
  if(!expected||!intakeKeys(p,kind==="prepare-next"?["batchId"]:["batchId","returnFile"])||!intakeBatch(p.batchId)||!snapshot.queue.some(r=>r.batchId===p.batchId&&r.state===expected))throw Error("Select an eligible assigned batch");
  if(kind==="prepare-next"&&snapshot.queue.find(r=>r.state==="queued")?.batchId!==p.batchId)throw Error("Prepare the oldest queued batch first");
  if(kind!=="prepare-next"&&(!intakeRel(p.returnFile)||!p.returnFile.startsWith("Intake/Returns/")||!p.returnFile.toLowerCase().endsWith(".json")))throw Error("Use a private JSON file under Intake/Returns");
 }
 return {schema:"mdse-intake-action-request/0.1",vaultUid:snapshot.vaultUid,reviewer:snapshot.reviewer,snapshotSha256:snapshot.snapshotSha256,kind,parameters:p,authorizesVaultWrite:false,authorizesAIExecution:false,authorizesRelease:false,authorizesDeletion:false};
}
export function verifyIntakeActionRequest(raw:string,snapshot:IntakeActionSnapshot){
 if(new TextEncoder().encode(raw).length>128*1024)throw Error("Intake action request too large");
 const p:unknown=JSON.parse(raw);if(!intakeObject(p))throw Error("Invalid intake action request");
 const expected=createIntakeActionRequest(snapshot,p.kind as IntakeActionKind,p.parameters);
 if(!intakeKeys(p,Object.keys(expected))||Object.entries(expected).some(([k,v])=>k!=="parameters"&&p[k]!==v))throw Error("Action is not bound to this review snapshot or contains unauthorized flags");
 return expected;
}
function intakeRowTitle(r:IntakeRow){
 const source=intakeString(r.relativePath),label=intakeString(r.batchId)||intakeString(r.label)||intakeString(r.stakeholder)||intakeString(r.id);
 if(source)return [intakeString(r.root),source].filter(Boolean).join("/");
 if(Array.isArray(r.members))return r.members.length+" matching recorded fingerprints";
 return label||"Recorded item";
}
export function mountIntakeSnapshot(root:HTMLElement,readVaultUid:()=>Promise<string|null>){
 const doc=root.ownerDocument,add=(tag:string,text="",parent=root)=>{const e=doc.createElement(tag);e.textContent=text;parent.appendChild(e);return e;};
 add("p","Select the private Review JSON generated by the local intake launcher. Never move it into the vault or public repository.");
 add("p","Point-in-time review only. Reviewer labels are not authenticated. The register may include other engineers' information. Refresh the source snapshot after any updates; use normal import and redline/ECO workflows to apply changes.");
 const input=add("input") as HTMLInputElement;input.type="file";input.accept=".json,application/json";input.setAttribute("aria-label","Choose private intake snapshot");
 const status=add("p");status.setAttribute("role","status");
 const filter=add("input") as HTMLInputElement;filter.type="search";filter.placeholder="Filter intake records";filter.hidden=true;
 const select=add("select") as HTMLSelectElement;select.setAttribute("aria-label","Intake record category");select.hidden=true;
 const actionPanel=add("div");const body=add("div");let data:Awaited<ReturnType<typeof inspectIntakeSnapshot>>|null=null,epoch=0,closed=false,limit=40;
 function drawActions(){
  actionPanel.replaceChildren();if(!data)return;
  const d=add("details","",actionPanel) as HTMLDetailsElement;add("summary","Prepare intake action (manual)",d);
  add("p","Build a private request. The companion applies it only after you explicitly run it against the retained Review JSON. No AI account access or vault writes.",d);
  const kind=add("select","",d) as HTMLSelectElement;
  for(const [v,label] of [["enqueue","Queue a file family"],["prepare-next","Prepare next AI handoff"],["submit-result","Collect returned AI JSON"],["record-review","Record reviewed decision JSON"]] as const){const o=add("option",label,kind) as HTMLOptionElement;o.value=v;}
  const fields=add("div","",d),message=add("p","",d);
  const render=()=>{
   fields.replaceChildren();message.textContent="";
   const entry=(label:string,placeholder:string)=>{const l=add("label",label,fields),i=add("textarea","",l) as HTMLTextAreaElement;i.placeholder=placeholder;return i;};
   const lines=(i:HTMLTextAreaElement)=>i.value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
   let parameters:()=>unknown;
   if(kind.value==="enqueue"){
    const root=add("select","",fields) as HTMLSelectElement;root.setAttribute("aria-label","Source folder");
    for(const v of intakeSources){const o=add("option",v,root) as HTMLOptionElement;o.value=v;}
    const files=entry("Source filenames, one relative path per line","example.xlsx\nolder/example.xlsx"),roots=entry("Approved vault note roots, one per line","BOM/Parts"),pn=entry("Exact part numbers, optional","SYNTHETIC"),uids=entry("Exact note UIDs, optional","One UID per line");
    parameters=()=>({sourceRoot:root.value,files:lines(files),approvedRoots:lines(roots),partNumbers:lines(pn),uids:lines(uids)});
   }else{
    const selectBatch=add("select","",fields) as HTMLSelectElement;selectBatch.setAttribute("aria-label","Assigned batch");
    const state=kind.value==="prepare-next"?"queued":kind.value==="submit-result"?"awaiting-ai":"awaiting-review";
    const eligible=(data?.queue??[]).filter(r=>r.state===state);for(const r of (kind.value==="prepare-next"?eligible.slice(0,1):eligible)){const o=add("option",intakeString(r.batchId),selectBatch) as HTMLOptionElement;o.value=intakeString(r.batchId);}
    if(!eligible.length)add("p","No eligible batch in this snapshot.",fields);
    const returned=kind.value==="prepare-next"?null:entry("Private returned JSON path","Intake/Returns/result.json");
    parameters=()=>({batchId:selectBatch.value,...(returned?{returnFile:returned.value.trim()}:{})});
   }
   const button=add("button","Download private action request",fields);
   button.onclick=async()=>{
    const captured=data,request=epoch;if(!captured)return;
    try{
     if(await readVaultUid()!==captured.vaultUid||closed||request!==epoch)throw Error("Vault or snapshot changed; refresh first");
     const draft=createIntakeActionRequest(captured,kind.value as IntakeActionKind,parameters());
     const url=URL.createObjectURL(new Blob([JSON.stringify(draft,null,2)+"\n"],{type:"application/json"}));
     const a=doc.createElement("a");a.href=url;a.download="MDSE-Intake-Action.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
     message.textContent="Save the request under the original workspace Intake/Returns folder (create it manually). Run pilot-action.mjs with the original workspace, saved Review JSON and downloaded request; use --confirmed after reviewing the request. Prepare the next snapshot after completion.";
    }catch(e){if(!closed&&request===epoch)message.textContent=e instanceof Error?e.message:"Request held";}
   };
  };kind.value="enqueue";kind.onchange=render;render();
 }
 function draw(){
  body.replaceChildren();if(!data)return;
  const g=data.groups[Number(select.value)]??data.groups[0],query=filter.value.trim().toLowerCase();
  if(!g)return;
  const migration=g.label==="Migration overview"||g.label==="Migration locations";
  if(migration)add("p","Distinct recorded locations, not parts or a complete server inventory. Technical review completion is not physical disposition or release approval.",body);
  const matches=g.rows.filter(r=>!query||JSON.stringify(r).toLowerCase().includes(query)||(migrationStage(r.state)&&migrationStages[r.state].toLowerCase().includes(query)));
  add("p",matches.length+" matching records",body);
  for(const r of matches.slice(0,limit)){
   const d=add("details","",body) as HTMLDetailsElement;add("summary",intakeRowTitle(r)+(intakeString(r.state)?" · "+(migration&&migrationStage(r.state)?migrationStages[r.state]:intakeString(r.state)):""),d);
   if(g.label==="Migration overview"&&intakeObject(r.stages)){
    d.open=true;
    const stages=r.stages;
    add("p",String(r.identifiedLocations)+" identified · "+(stages["technical-review-complete"]??0)+" technically reviewed · "+String(r.receiptLinkedLocations)+" receipt-linked",d);
    const list=add("ul","",d);
    for(const [k,label] of Object.entries(migrationStages))add("li",label+": "+(stages[k]??0),list);
    add("p","Recorded imported: "+String(r.recordedImportedLocations)+" · Protected or unknown: "+String(r.protectedOrUnknownLocations),d);
   }else if(g.label==="Migration locations"){
    add("p",[...((r.issues as string[])??[]),r.protectedLocation?"Protected or unknown — hold file action":null,r.receiptLinked?"Receipt linked":null,r.disposition?"Recorded disposition: "+String(r.disposition):null].filter(Boolean).join(" · ")||"No recorded exception",d);
   }
   const pre=add("pre","",d);pre.style.whiteSpace="pre-wrap";pre.style.overflowWrap="anywhere";
   d.ontoggle=()=>{if(d.open)pre.textContent=JSON.stringify(r,null,2);};
  }
  if(matches.length>limit){const more=add("button","Show more",body);more.onclick=()=>{limit+=40;draw();};}
 }
 input.onchange=async()=>{
  const request=++epoch;data=null;actionPanel.replaceChildren();body.replaceChildren();select.replaceChildren();filter.hidden=select.hidden=true;filter.value="";
  const file=input.files?.[0];if(!file){status.textContent="No snapshot selected";return;}
  status.textContent="Checking vault identity and snapshot checksum…";
  try{
   if(file.size>INTAKE_SNAPSHOT_LIMIT)throw Error("Intake snapshot exceeds display limit");
   const uid=await readVaultUid(),snapshot=await inspectIntakeSnapshot(await file.text(),uid);
   if(await readVaultUid()!==uid)throw Error("Current vault identity changed; select again");
   if(closed||request!==epoch)return;data=snapshot;
   status.textContent="Prepared "+snapshot.at+" · Reviewer "+snapshot.reviewer+" · Register sequence "+snapshot.sequence+" · Snapshot only";
   for(const [i,g] of snapshot.groups.entries()){const o=add("option",g.label+" ("+g.rows.length+")",select) as HTMLOptionElement;o.value=String(i);}
   const overview=snapshot.groups.findIndex(g=>g.label==="Migration overview");
   select.value=String(overview>=0?overview:0);filter.hidden=select.hidden=false;limit=40;draw();drawActions();
  }catch(e){if(!closed&&request===epoch)status.textContent="Snapshot held: "+(e instanceof Error?e.message:"Invalid file");}
 };
 filter.oninput=select.onchange=()=>{limit=40;draw();};
 return {destroy(){closed=true;++epoch;root.replaceChildren();}};
}
