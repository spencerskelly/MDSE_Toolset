/* Collaboration review stays in the existing Workbench panel. No mutation controls. */
import type {CollaborationReview} from "../../core/src/collaboration_review.ts";
import type {PublicationScope} from "../../core/src/publication_scope.ts";
import type {ConflictComparison} from "../../core/src/conflict_comparison.ts";
import type {RecoveryPreview} from "../../core/src/operation_recovery.ts";
import {engineeringNoteReview} from "../../core/src/engineering_conflict.ts";
import {engineeringModelReview} from "./engineering_model_review.ts";
import type {ResolutionChoice,ResolutionPlan,ResolutionRequest} from "../../core/src/engineering_resolution.ts";

export interface CollaborationPanelHost {
  review(remote:boolean):Promise<CollaborationReview>;
  openExisting(path:string):void;
  compare?(path:string,kind:"index"|"history",heads?:{local:string;comparison:string}):Promise<ConflictComparison>;
  previewRecovery?(id:string):Promise<{epoch:number;preview:RecoveryPreview}>;
  recordRecovery?(plan:{epoch:number;preview:RecoveryPreview}):Promise<unknown>;
  previewResolution?(request:Omit<ResolutionRequest,"actor">):Promise<{epoch:number;plan:ResolutionPlan}>;
  recordResolution?(review:{epoch:number;plan:ResolutionPlan}):Promise<unknown>;
}
export function mountCollaborationPanel(root:HTMLElement,host:CollaborationPanelHost,initialId?:string){
  const doc=root.ownerDocument;
  const make=(tag:string,text="",parent:HTMLElement=root):HTMLElement=>{
    const e=doc.createElement(tag);if(text)e.textContent=text;parent.appendChild(e);return e;
  };
  root.replaceChildren();
  const heading=make("h3","Collaboration review");
  heading.style.margin="0 0 8px";
  make("p","Review local changes, committed history and recovery records. This view cannot commit, publish, merge or approve a release.");
  const releaseReview=make("details");make("summary","Release review (private summary)",releaseReview);
  const releaseViewer=mountReleaseSummaryViewer(make("div","",releaseReview));
  const controls=make("div");controls.style.display="flex";controls.style.gap="8px";controls.style.flexWrap="wrap";
  const local=make("button","Refresh local",controls) as HTMLButtonElement;
  const remote=make("button","Review shared branch",controls) as HTMLButtonElement;
  remote.title="Explicit remote observation; may download Git objects without updating refs";
  const filter=make("input","",controls) as HTMLInputElement;filter.type="search";filter.placeholder="Filter paths, commits, journal";filter.setAttribute("aria-label","Filter collaboration review");if(initialId&&initialId!=="inventory")filter.value=initialId;
  const status=make("p","");status.setAttribute("role","status");
  const detail=make("div");
  const body=make("div");
  let current:CollaborationReview|null=null,disposed=false,serial=0,busy=false,limit=200;
  const short=(s:string|null)=>s?s.slice(0,12):"—";
  const matches=(...values:string[])=>values.join(" ").toLowerCase().includes(filter.value.trim().toLowerCase());
  const item=(parent:HTMLElement,lines:string[])=>{
    const row=make("div","",parent);row.style.padding="6px 0";row.style.borderBottom="1px solid var(--background-modifier-border)";row.style.overflowWrap="anywhere";
    for(const [i,line] of lines.entries()){const e=make(i===0?"strong":"div",line,row);if(i>0)e.style.fontSize="var(--font-ui-smaller)";}
    return row;
  };
  let detailSerial=0;
  function resetDetail(){++detailSerial;detail.replaceChildren();}
  async function compare(path:string,kind:"index"|"history",heads?:{local:string;comparison:string}){
    if(!host.compare||busy||disposed)return;
    resetDetail();const request=detailSerial;make("p","Inspecting immutable versions…",detail);
    try{
      const r=await host.compare(path,kind,heads);if(disposed||request!==detailSerial)return;
      detail.replaceChildren();make("h4",r.path+" — "+r.classification,detail);
      make("p","Comparison of pinned objects; no file or index changes. "+r.checkedAt,detail);
      if(r.path.toLowerCase().endsWith(".md")&&r.versions.length===3&&r.versions.every(v=>v.text!==null)){
        const [ancestor,first,second]=r.versions.map(v=>v.text!) as [string,string,string];
        const notes=engineeringNoteReview(ancestor,first,second),model=engineeringModelReview(ancestor,first,second);
        const summary=make("details","",detail);make("summary","Engineering changes ("+(notes.rows.length+model.rows.length)+")",summary);
        make("p","Advisory comparison only. Protected identities, revisions, approvals and authoritative source require their existing engineering workflow.",summary);
        for(const issue of [...notes.issues,...model.issues])make("p",issue,summary);
        const rows=[...notes.rows,...model.rows];
        for(const row of rows.slice(0,200)){
          const group=make("details","",summary);make("summary",row.category+" · "+row.key+" · "+row.state+(row.protected?" · protected":""),group);
          make("p",row.reason,group);
          for(const [i,v] of [row.base,row.first,row.second].entries()){
            make("strong",r.versions[i]!.label,group);
            const pre=make("pre",v??"(absent)",group);pre.style.whiteSpace="pre-wrap";pre.style.overflowWrap="anywhere";pre.style.maxHeight="240px";pre.style.overflow="auto";
          }
        }
        if(rows.length>200)make("p","Showing first 200 engineering changes. Full pinned source remains below.",summary);
        if(kind==="index"&&host.previewResolution&&host.recordResolution&&notes.rows.length&&!notes.issues.length&&!model.rows.length&&!model.issues.length&&notes.rows.every(x=>x.category==="Property"&&!x.protected&&["description","businessLine"].includes(x.key))){
          const form=make("details","",detail);make("summary","Prepare resolution decision",form);
          make("p","Select a value for every changed property and record the engineering reason. This archives a proposal only; it does not change the note or index.",form);
          const choices:Record<string,ResolutionChoice>=Object.create(null);
          const result=make("div","",form);
          const fields=make("div","",form);
          const invalidate=()=>{result.replaceChildren();};
          for(const row of notes.rows){
            const group=make("div","",fields);make("strong",row.key,group);
            const select=make("select","",group) as HTMLSelectElement;select.setAttribute("aria-label",row.key+" resolution");
            for(const [value,label] of [["","Choose value"],["ancestor","Ancestor: "+(row.base??"(absent)")],["first","First: "+(row.first??"(absent)")],["second","Second: "+(row.second??"(absent)")]] as const){const option=make("option",label,select) as HTMLOptionElement;option.value=value;}
            select.onchange=()=>{if(select.value)choices[row.key]=select.value as ResolutionChoice;else delete choices[row.key];invalidate();};
          }
          const reason=make("input","",form) as HTMLInputElement;reason.placeholder="Engineering reason";reason.setAttribute("aria-label","Engineering reason");reason.oninput=invalidate;
          const prepare=make("button","Validate proposal",form) as HTMLButtonElement;
          prepare.onclick=async()=>{
            if(busy||disposed||request!==detailSerial)return;
            busy=true;prepare.disabled=true;local.disabled=remote.disabled=true;invalidate();
            const selected={...choices},why=reason.value;
            try{
              const plan=await host.previewResolution!({path:r.path,choices:selected,reason:why,expectedOids:r.versions.map(v=>v.oid??"")});
              if(disposed||request!==detailSerial||JSON.stringify(selected)!==JSON.stringify(choices)||why!==reason.value)return;
              const pre=make("pre",plan.plan.candidate,result);pre.style.whiteSpace="pre-wrap";pre.style.maxHeight="240px";pre.style.overflow="auto";
              const confirm=make("button","Record resolution proposal",result) as HTMLButtonElement;
              confirm.onclick=async()=>{
                if(busy||disposed||request!==detailSerial||!result.contains(confirm))return;
                busy=true;confirm.disabled=true;local.disabled=remote.disabled=true;
                try{await host.recordResolution!(plan);if(!disposed&&request===detailSerial){result.replaceChildren();make("p","Proposal archived locally. Source and Git index unchanged.",result);}}
                catch(e){if(!disposed&&request===detailSerial)make("p",e instanceof Error?e.message:"Proposal archive failed",result);}
                finally{if(!disposed){busy=false;local.disabled=remote.disabled=false;}}
              };
            }catch(e){if(!disposed&&request===detailSerial)make("p",e instanceof Error?e.message:"Proposal validation failed",result);}
            finally{if(!disposed){busy=false;prepare.disabled=false;local.disabled=remote.disabled=false;}}
          };
        }
        if(notes.candidate!==null&&!model.rows.length&&!model.issues.length){
          const draft=make("details","",summary);make("summary","Supported-property draft proposal (not applied)",draft);
          const pre=make("pre",notes.candidate,draft);pre.style.whiteSpace="pre-wrap";pre.style.maxHeight="360px";pre.style.overflow="auto";
        }
      }else if(r.versions.some(v=>v.text===null)){
        make("p","A version is absent or unavailable for text review. Preserve all competing object IDs; no automatic attachment or database merge.",detail);
      }
      for(const v of r.versions){
        const section=make("details","",detail);make("summary",v.label+" · "+short(v.oid),section);
        if(v.text===null)make("p",v.reason??"Preview unavailable",section);
        else{const pre=make("pre",v.text,section);pre.style.whiteSpace="pre-wrap";pre.style.overflowWrap="anywhere";pre.style.maxHeight="360px";pre.style.overflow="auto";}
      }
      const close=make("button","Close comparison",detail);close.onclick=resetDetail;
    }catch(e){if(!disposed&&request===detailSerial)detail.textContent=e instanceof Error?e.message:"Comparison unavailable";}
  }
  async function recover(id:string){
    if(!host.previewRecovery||!host.recordRecovery||busy||disposed)return;
    resetDetail();const request=detailSerial;make("p","Inspecting operation evidence…",detail);
    try{
      const plan=await host.previewRecovery(id);if(disposed||request!==detailSerial)return;
      detail.replaceChildren();make("h4","Recovery review: "+id,detail);make("p",plan.preview.reason,detail);
      make("p","Intended "+short(plan.preview.intendedHead)+" · observed "+short(plan.preview.observedHead),detail);
      if(plan.preview.eligible){
        make("p","Confirm only after review. This appends a local recovery record; it does not retry, commit, merge or approve anything.",detail);
        const b=make("button","Record verified recovery",detail) as HTMLButtonElement;
        b.onclick=async()=>{if(b.disabled||disposed||request!==detailSerial)return;b.disabled=true;local.disabled=remote.disabled=true;busy=true;
          try{await host.recordRecovery!(plan);if(!disposed&&request===detailSerial){resetDetail();status.textContent="Recovery recorded; refresh local snapshot.";current=null;draw();}}
          catch(e){if(!disposed&&request===detailSerial)make("p",e instanceof Error?e.message:"Recovery record failed; inspect journal",detail);}
          finally{if(!disposed){busy=false;local.disabled=remote.disabled=false;}}
        };
      }
      const close=make("button","Close recovery review",detail);close.onclick=()=>{if(!busy)resetDetail();};
    }catch(e){if(!disposed&&request===detailSerial)detail.textContent=e instanceof Error?e.message:"Recovery review unavailable";}
  }
  function draw(){
    if(disposed)return;
    body.replaceChildren();if(!current)return;
    const r=current, localState=r.local;
    make("h4","Repository snapshot",body);
    item(body,["Branch: "+(localState.branch??"detached"),"Local "+short(localState.head)+" · comparison "+short(r.comparisonHead),
      r.source==="observed"?"Remote observed at review time":r.source==="cached"?"Cached upstream only — not remote freshness evidence":"Remote unavailable",
      "Checked "+r.checkedAt,"Cached ahead "+(localState.ahead??"unknown")+" · behind "+(localState.behind??"unknown")]);
    if(r.issues.length){const section=make("div","",body);make("h4","Needs review",section);for(const issue of r.issues)item(section,[issue]);}
    make("h4","Local file changes ("+r.changes.length+")",body);
    make("p","Path checks are preliminary, not content or file-mode approval. Ignored files are not enumerated.",body);
    const localRows=r.changes.filter(c=>matches(c.path,c.index+c.worktree,...c.problems));
    for(const c of localRows.slice(0,limit)){
      const row=item(body,[c.path,"Index "+c.index+" · working copy "+c.worktree,c.problems.length?c.problems.join("; "):"Path within configured scope"]);
      if(c.conflict&&host.compare){const b=make("button","Compare index versions",row);b.onclick=()=>void compare(c.path,"index");}
      if(c.path.toLowerCase().endsWith(".md")&&c.index!=="D"&&c.worktree!=="D"&&!c.conflict){const b=make("button","Open existing note",row) as HTMLButtonElement;b.onclick=()=>host.openExisting(c.path);}
    }
    if(!localRows.length)make("p","No matching local changes.",body);
    if(localRows.length>limit)make("p","Showing "+limit+" of "+localRows.length+" matching files.",body);
    function history(title:string,h:PublicationScope|null){
      make("h4",title+(h?" ("+h.commits.length+")":""),body);
      if(!h){make("p","No history available in this snapshot. Check repository and comparison status above.",body);return;}
      const entries=h.commits.filter(c=>matches(c.oid)||c.changes.some(x=>matches(x.path,...x.problems)));
      let remaining=limit;
      for(const commit of entries.slice(0,limit)){
        const section=item(body,[commit.oid,commit.changes.length+" changed paths · parent "+short(commit.parent)]);
        const matched=commit.changes.filter(c=>matches(commit.oid,c.path,...c.problems)), shown=matched.slice(0,remaining);
        for(const c of shown)make("div",c.status+" "+c.path+(c.problems.length?" — "+c.problems.join("; "):" — scope check passed"),section);
        remaining-=shown.length;
        if(matched.length>shown.length)make("div","Some matching files are hidden by the display limit; filter or show more.",section);
      }
      if(entries.length>limit)make("p","Showing "+limit+" of "+entries.length+" matching commits.",body);
      if(!entries.length)make("p","No matching commits.",body);
    }
    history("Local committed history",r.localHistory);history("Shared committed history",r.remoteHistory);
    if(host.compare&&r.localHistory&&r.remoteHistory&&localState.head&&r.comparisonHead){
      const left=new Set(r.localHistory.commits.flatMap(c=>c.changes.map(x=>x.path))),right=new Set(r.remoteHistory.commits.flatMap(c=>c.changes.map(x=>x.path)));
      const overlap=[...left].filter(p=>right.has(p)).sort();
      if(overlap.length){make("h4","Competing paths ("+overlap.length+")",body);for(const path of overlap.filter(p=>matches(p)).slice(0,limit)){const row=item(body,[path,"Changed in both committed histories; compare before resolution"]);const b=make("button","Compare committed versions",row);b.onclick=()=>void compare(path,"history",{local:localState.head!,comparison:r.comparisonHead!});}}
    }
    make("h4","Operation journal ("+r.journal.length+")",body);
    if(r.pending.length)make("p",r.pending.length+" unresolved operation(s). Do not retry before review.",body);
    const records=r.journal.filter(j=>matches(j.id,j.actor,j.branch,j.operation,j.state,j.detail,j.at));
    for(const j of records.slice(0,limit)){const row=item(body,[j.operation+" · "+j.state,j.id+" · "+j.actor+" · "+j.at,"Branch "+j.branch+" · local "+short(j.localHead)+" · remote "+short(j.remoteHead)+" · intended "+short(j.intendedHead),j.detail]);if(r.pending.includes(j.id)&&host.previewRecovery&&host.recordRecovery){const b=make("button","Review recovery",row);b.onclick=()=>void recover(j.id);}}
    if(!records.length)make("p","No matching journal records.",body);
    if(records.length>limit)make("p","Showing "+limit+" of "+records.length+" matching records.",body);
    if(localRows.length>limit||records.length>limit||[r.localHistory,r.remoteHistory].some(h=>h&&(h.commits.length>limit||h.commits.reduce((n,c)=>n+c.changes.length,0)>limit))){
      const more=make("button","Show more results",body) as HTMLButtonElement;more.onclick=()=>{limit+=200;draw();};
    }
  }
  async function refresh(observe:boolean){
    if(disposed||busy)return;resetDetail();busy=true;const request=++serial;
    local.disabled=remote.disabled=true;current=null;draw();status.textContent=observe?"Reviewing shared branch…":"Reviewing local repository…";
    try{
      const result=await host.review(observe);if(disposed||serial!==request)return;
      current=result;limit=200;status.textContent=result.complete?"Snapshot collected. Not publication authorization.":"Snapshot collected with review items.";draw();
    }catch(e){if(!disposed&&serial===request)status.textContent=e instanceof Error?e.message:"Collaboration review unavailable";}
    finally{if(!disposed&&serial===request){busy=false;local.disabled=remote.disabled=false;}}
  }
  local.onclick=()=>void refresh(false);remote.onclick=()=>void refresh(true);filter.oninput=()=>{limit=200;draw();};
  void refresh(false);
  return {destroy(){disposed=true;++serial;++detailSerial;releaseViewer.destroy();root.replaceChildren();}};
}


/** Presentation only. A file selected by the engineer is NOT a verified
 * assessment or a trusted current-vault binding. No filesystem paths from
 * the summary are opened, copied into the vault or used for authority. */
export interface ReleaseSummaryView {
  ecoNumber:string; ecoUid:string; releasedCommit:string; assessedAt:string; assessmentSha256:string;
  provider:"github"|"gitlab"; host:string; projectId:number; requestId:number;
  checks:Array<{name:string;state:string;findings:number|null;summary:string}>;
  findings:Array<{check:string;code:string;path:string;uid:string|null}>;
  projectedFindingCount:number; findingsTruncated:boolean;
}
const RELEASE_SUMMARY_MAX=2*1024*1024;
export function parseReleaseSummaryView(raw:string):ReleaseSummaryView {
  const requireSummary=(ok:unknown):void=>{if(!ok)throw Error("Unsupported or inconsistent release summary");};
  const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
  const str=(v:unknown,max:number):v is string=>typeof v==="string"&&v.length<=max&&!/[\x00-\x1f\x7f]/.test(v);
  const oid=(v:unknown):v is string=>typeof v==="string"&&/^[a-f0-9]{40}$/.test(v);
  const digest=(v:unknown):v is string=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
  const count=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0;
  requireSummary(typeof raw==="string"&&raw.length<=RELEASE_SUMMARY_MAX&&new TextEncoder().encode(raw).length<=RELEASE_SUMMARY_MAX);
  const r=JSON.parse(raw);
  requireSummary(object(r)&&r.schema===1&&r.kind==="release-review-summary"&&r.status==="held-for-release-authority"&&r.complete===false&&r.findingsExhaustive===false);
  for(const k of ["authorizesWrite","authorizesMerge","authorizesRelease","authorizesEcoClosure","authorizesErpHandoff"])requireSummary(r[k]===false);
  requireSummary(!Object.keys(r).some(k=>k.startsWith("authorizes")&&r[k]!==false));
  const b=r.binding;
  requireSummary(object(b)&&(b.provider==="github"||b.provider==="gitlab")&&str(b.host,253)&&b.host.length>0&&count(b.projectId)&&b.projectId>0&&count(b.requestId)&&b.requestId>0&&count(b.observerId)&&b.observerId>0&&oid(b.baseline)&&oid(b.sourceHead));
  requireSummary(typeof r.ecoNumber==="string"&&/^ECO-\d{6}(?:-\d{2,4})?$/.test(r.ecoNumber)&&typeof r.ecoUid==="string"&&/^\d{17}[a-z-]{13}$/.test(r.ecoUid)&&oid(r.releasedCommit)&&digest(r.assessmentSha256)&&typeof r.assessedAt==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(r.assessedAt)&&Number.isFinite(Date.parse(r.assessedAt))&&new Date(r.assessedAt).toISOString()===r.assessedAt);
  requireSummary(Array.isArray(r.checks)&&r.checks.length>0&&r.checks.length<=100&&Array.isArray(r.findings)&&r.findings.length<=250);
  const checkNames=new Set<string>();
  const checks=r.checks.map((x:any)=>{
    requireSummary(object(x)&&typeof x.name==="string"&&/^[a-z][a-z0-9-]{0,79}$/.test(x.name)&&!checkNames.has(x.name)&&str(x.summary,1000)&&["findings","no-findings-in-scope","unable-to-assess","not-assessed"].includes(x.state as string)&&
      (x.state==="findings"?count(x.findings)&&x.findings>0:x.state==="no-findings-in-scope"?x.findings===0:x.findings===null));
    checkNames.add(x.name);return {name:x.name,state:x.state,findings:x.findings,summary:x.summary};
  });
  const findings=r.findings.map((x:any)=>{
    requireSummary(object(x)&&typeof x.check==="string"&&checkNames.has(x.check)&&str(x.code,200)&&x.code.length>0&&str(x.path,1024)&&(x.uid===null||str(x.uid,128)));
    return {check:x.check,code:x.code,path:x.path,uid:x.uid};
  });
  requireSummary(count(r.projectedFindingCount)&&r.projectedFindingCount>=findings.length&&r.findingsTruncated===(r.projectedFindingCount>findings.length));
  return {ecoNumber:r.ecoNumber,ecoUid:r.ecoUid,releasedCommit:r.releasedCommit,assessedAt:r.assessedAt,assessmentSha256:r.assessmentSha256,provider:b.provider,host:b.host,projectId:b.projectId,requestId:b.requestId,checks,findings,projectedFindingCount:r.projectedFindingCount,findingsTruncated:r.findingsTruncated};
}
export function mountReleaseSummaryViewer(root:HTMLElement){
  const doc=root.ownerDocument;
  const make=(tag:string,text="",parent:HTMLElement=root)=>{const e=doc.createElement(tag);e.textContent=text;parent.appendChild(e);return e;};
  root.replaceChildren();
  make("p","Select a private summary exported by the administrative release-review host. Display only: the file is unverified, may be stale or belong to another vault, and never authorizes release.");
  const input=make("input") as HTMLInputElement;input.type="file";input.accept=".json,application/json";input.setAttribute("aria-label","Select private release summary");
  const clear=make("button","Clear release summary") as HTMLButtonElement;
  const status=make("p","No release summary selected.");status.setAttribute("role","status");
  const filter=make("input") as HTMLInputElement;filter.type="search";filter.placeholder="Filter check, finding, path or UID";filter.setAttribute("aria-label","Filter release summary");
  const content=make("div");
  let data:ReleaseSummaryView|null=null,disposed=false,serial=0;
  function draw(){
    content.replaceChildren();if(!data)return;
    make("h4",data.ecoNumber+" — held for release authority",content);
    make("p","Unverified historical summary · "+data.provider+" · "+data.host+" · project "+data.projectId+" · request "+data.requestId,content);
    make("p","Assessed "+data.assessedAt+" · released commit "+data.releasedCommit,content);
    make("p","Assessment digest (reported, not verified): "+data.assessmentSha256,content);
    const states:Record<string,string>={"findings":"Review required","no-findings-in-scope":"Reported no findings in scope","unable-to-assess":"Unable to assess","not-assessed":"Not assessed"};
    const query=filter.value.trim().toLowerCase(),matching=(...xs:string[])=>xs.join(" ").toLowerCase().includes(query);
    make("h4","Checks ("+data.checks.length+")",content);
    for(const c of data.checks.filter(c=>matching(c.name,c.state,c.summary))){
      const e=make("div","",content);e.style.overflowWrap="anywhere";
      make("strong",c.name+" · "+states[c.state]+(c.findings===null?"":" ("+c.findings+")"),e);make("p",c.summary,e);
    }
    const matches=data.findings.filter(f=>matching(f.check,f.code,f.path,f.uid??""));
    make("h4","Finding references ("+matches.length+" of "+data.findings.length+" displayed)",content);
    make("p","The exported finding list is not exhaustive."+ (data.findingsTruncated?" Export display limit reached.":"")+" Paths and UIDs are historical references only; independently locate the current note in Engineering.",content);
    for(const f of matches){
      const e=make("div","",content);e.style.overflowWrap="anywhere";e.style.borderBottom="1px solid var(--background-modifier-border)";
      make("strong",f.check+" · "+f.code,e);if(f.path)make("div",f.path,e);if(f.uid)make("div","UID: "+f.uid,e);
    }
    if(!matches.length)make("p","No matching displayed finding references. This is not a clearance.",content);
  }
  async function load(file:File){
    const request=++serial;data=null;draw();status.textContent="Reading selected private summary…";
    try{
      if(file.size>RELEASE_SUMMARY_MAX)throw Error("Summary too large");
      const parsed=parseReleaseSummaryView(await file.text());
      if(disposed||request!==serial)return;
      data=parsed;status.textContent="Unverified summary loaded. No release authority.";draw();
    }catch{if(!disposed&&request===serial){status.textContent="Summary unavailable or unsupported. No release authority.";data=null;draw();}}
  }
  input.onchange=()=>{const file=input.files?.[0];if(file)void load(file);else{++serial;data=null;status.textContent="No release summary selected.";draw();}};
  clear.onclick=()=>{++serial;data=null;input.value="";filter.value="";status.textContent="No release summary selected.";draw();};
  filter.oninput=draw;
  return {destroy(){disposed=true;++serial;data=null;root.replaceChildren();}};
}
