/* Review-only engineering handoff. No stage, commit, push or release. */
import type {ModelIndex} from "./index.ts";
import type {CollaborationReview} from "../../core/src/collaboration_review.ts";
import type {PublicationPolicy,PublicationChange} from "../../core/src/publication_scope.ts";
import {publicationPathProblems} from "../../core/src/publication_scope.ts";
import {sha256Text} from "../../importer/src/sha256.ts";
import {extRefsOf} from "./ext_files.ts";
import {verificationRequirements} from "./flows.ts";
import {engineeringWorkQueue} from "./engineering_work_queue.ts";
export interface HandoffRequest{seed:string;includeEco:boolean;approvalRef:string}
export interface HandoffFile{sha256:string;bytes:number}
export interface HandoffHost{read(path:string):Promise<HandoffFile|null>}
export interface HandoffInput{
 files:Map<string,string>;ix:ModelIndex;actor:string;vaultUid:string;request:HandoffRequest;policy:PublicationPolicy;git:CollaborationReview;
 staged:PublicationChange[];holds:{kind:string}[];coordination:string;
}
const handoffString=(x:unknown):string=>typeof x==="string"?x:"";
const handoffHash=(x:unknown):x is string=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
export async function buildEngineeringHandoff(input:HandoffInput,host:HandoffHost){
 const {files,ix,actor,vaultUid,request,policy,git,staged,holds,coordination}=input;
 if(!actor||!/^\d{17}[a-z-]{13}$/.test(vaultUid))throw Error("Registered author and unambiguous vault UID required");
 const approvalRef=request.approvalRef.trim();
 if(approvalRef&&!/^[A-Za-z0-9][A-Za-z0-9_.:/-]{2,159}$/.test(approvalRef))throw Error("Enter a ticket or approval reference");
 const allowed=(path:string)=>publicationPathProblems(path,policy).length===0;
 if(!allowed(request.seed))throw Error("Selected flow outside configured publication scope");
 const queue=engineeringWorkQueue(files,ix,actor,""),seed=queue.items.find(i=>i.path===request.seed);
 if(!seed)throw Error("Selected flow unavailable or unreadable");
 const selected=queue.items.filter(i=>i.path===seed.path||request.includeEco&&!!seed.eco&&i.eco===seed.eco);
 const findings=new Set<string>(),sources=new Map<string,{path:string;roles:string[];sha256:string|null;bytes:number|null;state:string}>();
 const affected=new Set<string>(),requirements=new Set<string>(),cases=new Set<string>();
 const documents:{note:string;kind:string;revision:string;sha256:string;path:string|null;state:string}[]=[];
 const verification:{path:string;runId:string;casePath:string;status:string;result:string;hardware:string;firmware:string;caseSnapshot:string;caseMatches:boolean|null;evidence:{path:string;sha256:string;state:string}[]}[]=[];
 let excludedReferences=0,excludedGit=0,externalDocuments=0;
 function add(path:string,role:string){
  if(!allowed(path)){excludedReferences++;findings.add("Related records outside configured publication scope");return false;}
  let s=sources.get(path);if(!s){s={path,roles:[],sha256:null,bytes:null,state:"not inspected"};sources.set(path,s);}
  if(!s.roles.includes(role))s.roles.push(role);return true;
 }
 const flows=[];
 for(const i of selected){
  if(!add(i.path,"engineering flow"))continue;
  const issues=i.issues.map(s=>s.startsWith("Included parent not uniquely resolved")?"Included parent not uniquely resolved":s);
  if(i.status!=="complete")issues.push("Workflow not complete");
  if(i.deferred.length)issues.push("Deferred required fields remain");
  if(!i.handoff)issues.push("Pending or unrecorded completion/approval evidence");
  if(i.overlap.length)issues.push("Overlapping active engineering work");
  if(issues.length)findings.add(i.flowId+": "+issues.length+" workflow finding(s)");
  const claims=i.claims.filter(c=>add(c.path,c.reason)).map(c=>({path:c.path,reason:c.reason}));
  for(const c of claims)affected.add(c.path);
  flows.push({path:i.path,guid:i.guid,id:i.flowId,name:i.name,author:i.author,status:i.status,sections:{submitted:i.submitted,total:i.total,next:i.next},deferred:i.deferred,assignments:i.assignments.map(a=>({role:a.role,who:a.who,decision:a.decision,recorded:a.recorded,section:a.section})),claims,issues,overlap:i.overlap.length});
 }
 if(queue.issues.length)findings.add(queue.issues.length+" invalid flow inventory entries");
 for(const p of affected){
  const n=ix.notes.get(p);if(!n){findings.add("Claimed model element missing");continue;}
  for(const q of verificationRequirements(ix,p))if(add(q.path,"traced requirement"))requirements.add(q.path);
  if(n.type==="Verification"&&add(p,"verification case"))cases.add(p);
 }
 for(const q of requirements)for(const e of ix.inn.get(q)??[])if(e.kind==="verifies"&&ix.notes.get(e.from)?.type==="Verification"&&add(e.from,"candidate verification case"))cases.add(e.from);
 const elements=[...new Set([...affected,...requirements,...cases])].sort().map(p=>{
  const n=ix.notes.get(p);return {path:p,uid:n?.uid??"",id:n?.id??"",type:n?.type??"",revision:n?.meta.revision??"",partNumber:n?.meta.partNumber??"",title:n?.title??"",status:n?.status??""};
 });
 for(const e of elements)if(!e.uid)findings.add("Affected or related element has no model UID");
 for(const {path} of elements){
  const text=files.get(path);if(text===undefined)continue;
  for(const {ref} of extRefsOf(text)){
   if(ref.root!=="vault"){externalDocuments++;documents.push({note:path,kind:ref.kind,revision:ref.rev,sha256:handoffHash(ref.sha256)?ref.sha256:"",path:null,state:"external reference; location and bytes omitted"});continue;}
   if(add(ref.file,"associated document"))documents.push({note:path,kind:ref.kind,revision:ref.rev,sha256:handoffHash(ref.sha256)?ref.sha256:"",path:ref.file,state:"pending"});
  }
 }
 const runIds=new Set<string>(),runGuids=new Set<string>();
 for(const [path,text] of files){
  if(!text.includes("mdse-run"))continue;
  const fences=[...text.matchAll(/^\x60{3}mdse-run\r?\n([\s\S]*?)\r?\n\x60{3}[ \t]*$/gm)];
  if(fences.length!==1){findings.add("Unreadable or ambiguous test report fence present");continue;}
  try{
   const r=JSON.parse(fences[0]![1]!);
   if(r?.schema!==1||!cases.has(r.casePath))continue;
   if(!add(path,"related test report"))continue;
   const id=handoffString(r.runId),guid=handoffString(r.guid);
   if(!/^TRP-\d{4}-\d{4,}$/.test(id)||!/^\d{17}[a-z-]{13}$/.test(guid)||path!==r.folder+"/"+id+"/"+id+".md"||runIds.has(id)||runGuids.has(guid))findings.add("Test report identity or location requires review");
   runIds.add(id);runGuids.add(guid);
   const caseSnapshot=handoffHash(r.caseSnapshot?.sha256)?r.caseSnapshot.sha256:"",caseText=files.get(r.casePath);
   const caseMatches=caseSnapshot&&caseText!==undefined?sha256Text(caseText)===caseSnapshot:null;
   if(r.status!=="submitted"||caseMatches!==true||r.overall!=="Pass")findings.add("Related report requires result, submission or case-baseline review");
   const evidence:{path:string;sha256:string;state:string}[]=[];
   if(!Array.isArray(r.attachments))findings.add("Related report has unreadable evidence inventory");
   else for(const a of r.attachments){
    const file=handoffString(a?.file);
    if(!file.startsWith(r.folder+"/"+id+"/")||!handoffHash(a?.sha256)){findings.add("Invalid test evidence reference");continue;}
    if(add(file,"test evidence"))evidence.push({path:file,sha256:a.sha256,state:"pending"});
   }
   verification.push({path,runId:id,casePath:r.casePath,status:handoffString(r.status),result:handoffString(r.overall),hardware:handoffString(r.unit?.hw),firmware:handoffString(r.unit?.fw),caseSnapshot,caseMatches,evidence});
  }catch{findings.add("Unreadable test report record present");}
 }
 for(const path of cases)if(!verification.some(v=>v.casePath===path&&v.status==="submitted"))findings.add("Candidate verification case without a related submitted report");
 if(externalDocuments)findings.add("External documents require separate PDM or source-system verification");
 if(!approvalRef)findings.add("External stakeholder approval reference not supplied");
 if(coordination!=="available")findings.add("Workspace coordination is not available");
 if(holds.length)findings.add(holds.length+" unresolved workspace integrity finding(s)");
 if(!git.complete||git.source==="unavailable"||!git.local.head||!git.comparisonHead)findings.add("Git collaboration review incomplete");
 if(git.source!=="observed")findings.add("Shared branch comparison is cached, not freshly observed");
 if(git.remoteHistory?.commits.length)findings.add("Remote commits require separate review");
 const scopePaths=new Set(sources.keys()),stagedMap=new Map(staged.map(c=>[c.path,c]));
 const gitChanges:{path:string;inScope:boolean;index:string;worktree:string;stagedOid:string|null;worktreeSha256:string|null;state:string}[]=[];
 for(const c of git.changes){
  if(c.problems.length||!allowed(c.path)){excludedGit++;continue;}
  const s=stagedMap.get(c.path);if(s?.problems.length){excludedGit++;continue;}
  const inScope=scopePaths.has(c.path);
  if(!inScope)findings.add("Git changes outside selected engineering scope require classification");
  gitChanges.push({path:c.path,inScope,index:c.index,worktree:c.worktree,stagedOid:s?.newOid??null,worktreeSha256:null,state:"not inspected"});
  if(inScope)add(c.path,"local Git change");
 }
 const commits=(git.localHistory?.commits??[]).map(c=>({oid:c.oid,parent:c.parent,changes:c.changes.flatMap(x=>{
  if(x.problems.length||!allowed(x.path)){excludedGit++;return [];}
  const inScope=scopePaths.has(x.path);if(!inScope)findings.add("Local commits contain changes outside selected engineering scope");
  return [{path:x.path,status:x.status,oldOid:x.oldOid,newOid:x.newOid,inScope}];
 })}));
 if(excludedGit)findings.add("Git changes excluded by policy or unsafe state; paths withheld");
 if(sources.size+gitChanges.length>3000)throw Error("Handoff exceeds 3000 source/change entries; split scope");
 const inspected=new Map<string,HandoffFile|null>();
 async function read(path:string){if(!inspected.has(path))inspected.set(path,await host.read(path));return inspected.get(path)??null;}
 for(const s of [...sources.values()].sort((a,b)=>a.path.localeCompare(b.path))){
  try{const current=await read(s.path);if(!current){s.state="missing";findings.add("Referenced source missing");continue;}
   s.sha256=current.sha256;s.bytes=current.bytes;s.state="observed";
   const cached=files.get(s.path);if(cached!==undefined&&sha256Text(cached)!==current.sha256){s.state="model cache differs from disk";findings.add("Source cache differs from current file; refresh model");}
  }catch{s.state="inspection held";findings.add("Referenced files could not be safely fingerprinted");}
 }
 for(const c of gitChanges){
  try{const current=await read(c.path);c.worktreeSha256=current?.sha256??null;c.state=current?"observed":"absent";if(!current&&c.worktree!=="D"&&!(c.index==="D"&&c.worktree===" "))findings.add("Git working file unavailable");}
  catch{c.state="inspection held";findings.add("Git working file fingerprint unavailable");}
 }
 const match=(path:string,sha:string)=>{const s=sources.get(path);return s?.state==="observed"&&s.sha256===sha?"matches reference":"missing or differs";};
 for(const d of documents)if(d.path){d.state=match(d.path,d.sha256);if(d.state!=="matches reference")findings.add("Associated document differs from retained reference");}
 for(const v of verification)for(const e of v.evidence){e.state=match(e.path,e.sha256);if(e.state!=="matches reference")findings.add("Test evidence differs from retained reference");}
 const holdCounts:Record<string,number>={};for(const h of holds)if(/^[a-z-]+$/.test(h.kind))holdCounts[h.kind]=(holdCounts[h.kind]??0)+1;
 const manifest={schema:1,kind:"mdse-engineering-handoff-review",authorizesRelease:false,authorizesPublication:false,vaultUid,actor,approvalRef,seed:request.seed,eco:seed.eco,includeEco:request.includeEco,policy:{roots:[...policy.roots],extensions:[...policy.extensions]},flows,elements,documents,verification,sources:[...sources.values()].sort((a,b)=>a.path.localeCompare(b.path)),git:{branch:git.local.branch,head:git.local.head,comparisonHead:git.comparisonHead,source:git.source,complete:git.complete,changes:gitChanges.sort((a,b)=>a.path.localeCompare(b.path)),commits,remoteCommitCount:git.remoteHistory?.commits.length??null,excludedChanges:excludedGit},coordination,holdCounts,excludedReferences,findings:[...findings].sort()};
 return {manifest,fingerprint:sha256Text(JSON.stringify(manifest)),createdAt:new Date().toISOString()};
}
export type EngineeringHandoff=Awaited<ReturnType<typeof buildEngineeringHandoff>>;
export interface HandoffPanelHost{preview(request:HandoffRequest,observe:boolean):Promise<EngineeringHandoff>;openGit():void;openWork():void}
export function mountEngineeringHandoff(root:HTMLElement,host:HandoffPanelHost,seed=""){
 const doc=root.ownerDocument,make=(tag:string,text="",parent=root)=>{const e=doc.createElement(tag);e.textContent=text;parent.appendChild(e);return e;};
 const button=(label:string,fn:()=>void,parent=root)=>{const b=make("button",label,parent) as HTMLButtonElement;b.onclick=fn;return b;};
 root.replaceChildren();make("h3","Engineering handoff");
 make("p","Review manifest for a flow and optionally its exact ECO group. Internal engineering metadata, not source files or approval authority.");
 make("label","Flow record path");const flow=make("input") as HTMLInputElement;flow.value=seed;flow.placeholder="_ops/Flows/CHG-YYMM-0001.md";flow.style.width="100%";
 const ecoLabel=make("label","Include flows with the same recorded ECO ");const eco=make("input","",ecoLabel) as HTMLInputElement;eco.type="checkbox";eco.checked=true;
 make("label","External approval / ticket reference (optional for draft)");const approval=make("input") as HTMLInputElement;approval.style.width="100%";
 const remoteLabel=make("label","Explicitly observe shared branch ");const remote=make("input","",remoteLabel) as HTMLInputElement;remote.type="checkbox";
 const status=make("p");status.setAttribute("role","status");const body=make("div");let latest:EngineeringHandoff|null=null,busy=false,closed=false;
 const preview=button("Prepare handoff preview",()=>void load());
 const save=button("Export reviewed manifest JSON",()=>void exportCurrent());save.disabled=true;
 button("Return to work queue",()=>host.openWork());button("Review Git separately",()=>host.openGit());
 const request=()=>({seed:flow.value.trim(),includeEco:eco.checked,approvalRef:approval.value.trim()});
 function invalidate(){latest=null;save.disabled=true;body.replaceChildren();status.textContent="Inputs changed; prepare a new preview.";}
 for(const el of [flow,eco,approval,remote])el.onchange=invalidate;
 function render(p:EngineeringHandoff){
  body.replaceChildren();const m=p.manifest;
  make("p",m.flows.length+" flows · "+m.elements.length+" elements · "+m.documents.length+" document references · "+m.verification.length+" reports · "+m.git.changes.length+" local Git changes",body);
  make("p","Manifest fingerprint: "+p.fingerprint,body);
  make("h4","Review findings ("+m.findings.length+")",body);for(const f of m.findings)make("p",f,body);
  for(const [title,rows] of [["Flows",m.flows],["Affected and related elements",m.elements],["Documents",m.documents],["Verification reports",m.verification],["Source fingerprints",m.sources],["Git changes",m.git.changes],["Local commit history",m.git.commits]] as const){
   const d=make("details","",body);make("summary",title+" ("+rows.length+")",d);
   const t=make("textarea","",d) as HTMLTextAreaElement;t.readOnly=true;t.rows=10;t.style.width="100%";t.value=JSON.stringify(rows,null,2);
  }
  make("p","Export re-inspects scope; changed fingerprint requires a new review. Export outside the vault for stakeholder review.",body);
 }
 function setBusy(v:boolean){busy=v;preview.disabled=v;save.disabled=v||!latest;flow.disabled=v;eco.disabled=v;approval.disabled=v;remote.disabled=v;}
 async function load(){if(busy||closed)return;latest=null;setBusy(true);body.replaceChildren();status.textContent="Inspecting engineering scope…";
  try{const p=await host.preview(request(),remote.checked);if(closed)return;latest=p;render(p);status.textContent="Preview created; review before export.";}
  catch(e){if(!closed)status.textContent=e instanceof Error?e.message:String(e);}finally{if(!closed)setBusy(false);}}
 async function exportCurrent(){if(busy||closed||!latest)return;const approved=latest;setBusy(true);status.textContent="Rechecking manifest…";
  try{const current=await host.preview(request(),remote.checked);if(closed)return;if(current.fingerprint!==approved.fingerprint){latest=current;render(current);status.textContent="Scope changed. Review the new preview before export.";return;}
   const url=URL.createObjectURL(new Blob([JSON.stringify(current,null,2)+"\n"],{type:"application/json"}));const a=doc.createElement("a");a.href=url;a.download="MDSE-handoff-"+current.fingerprint.slice(0,16)+".json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);status.textContent="Manifest export requested. No publication or release action performed.";
  }catch(e){if(!closed){latest=null;status.textContent="Export held: "+(e instanceof Error?e.message:String(e));}}finally{if(!closed)setBusy(false);}}
 return {destroy(){closed=true;root.replaceChildren();}};
}
