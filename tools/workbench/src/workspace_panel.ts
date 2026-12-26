/* Workspace management is a presentation and navigation surface, never a
 * mutation authorization. Explicit refresh; no journal scans on note selection. */
export type WorkspaceSection="overview"|"transactions"|"imports"|"collection"|"documents"|"collaboration"|"drafts"|"work"|"handoff"|"users";
export interface WorkspaceOverview {
 checkedAt:string;vault:string;uid:string|null;
 lease:{state:string;detail:string;record:{actor:string;operation:string;at:string}|null};
 enrollment:{state:string;detail:string};
 journal:{state:string;holds:{kind:string;id:string;detail:string}[];legacyImports:string[]}|null;
 inspectionError:string;
 drafts:{state:string;detail:string};
 git:{phase:string;detail:string;checkedAt:string|null};
 versions:{name:string;version:string}[];
}
export interface WorkspacePanelHost {
 inspect():Promise<WorkspaceOverview>;
 open(section:Exclude<WorkspaceSection,"overview">,id?:string):void;
}
const workspaceRoutes:Record<string,{label:string;section?:Exclude<WorkspaceSection,"overview">;detail:string}>={
 transaction:{label:"Inspect transaction",section:"transactions",detail:"Compare retained intent and current targets; observation is not terminal recovery."},
 import:{label:"Review import history",section:"imports",detail:"Review source coverage and current reconciliation."},
 document:{label:"Inspect document history",section:"documents",detail:"Review retained file and note association evidence."},
 git:{label:"Review collaboration",section:"collaboration",detail:"Review local Git operations and existing recovery actions."},
 deployment:{label:"Administrator review",detail:"Preserve deployment evidence; do not reload, repair or activate until reviewed."},
 "private-stage":{label:"Administrator review",detail:"Inspect the private Git staging journal with the administrative host; do not install the index."},
 "browser-import":{label:"Administrator review",detail:"Preserve the browser import archive and compare its prepared record and receipt. No automatic replay."},
 enrollment:{label:"Administrator review",detail:"Use workspace:enroll inspect or review on the identified vault; no automatic provisioning."}
};
export function workspaceOverviewState(s:WorkspaceOverview):{label:string;detail:string}{
 if(s.inspectionError||!s.journal||s.lease.state==="review"||s.enrollment.state==="held"||s.journal.holds.length)return {label:"Review required",detail:"Governed writes may be held. Investigate the findings before continuing."};
 if(s.lease.state==="occupied")return {label:"Workspace occupied",detail:"A cooperating operation owns the workspace lease. Do not remove it."};
 if(s.lease.state==="legacy")return {label:"Legacy workspace",detail:"Not enrolled in managed coordination; no managed write assurance."};
 if(s.lease.state!=="available")return {label:"Inspection incomplete",detail:"Workspace readiness could not be established."};
 return {label:"No journal holds observed",detail:"Point-in-time inspection only. Each operation still requires its own preflight and authority."};
}
export function mountWorkspacePanel(root:HTMLElement,host:WorkspacePanelHost){
 const doc=root.ownerDocument;
 const make=(tag:string,text="",parent:HTMLElement=root)=>{const el=doc.createElement(tag);el.textContent=text;parent.appendChild(el);return el;};
 const action=(parent:HTMLElement,label:string,fn:()=>void)=>{const b=make("button",label,parent) as HTMLButtonElement;b.onclick=fn;return b;};
 root.replaceChildren();
 make("h3","Workspace management");
 make("p","Inspect workspace readiness, private evidence and local drafts. No inspection grants write or release authority.");
 const refresh=action(root,"Refresh workspace status",()=>void load());
 const status=make("p","");status.setAttribute("role","status");
 const nav=make("div");nav.style.display="flex";nav.style.gap="5px";nav.style.flexWrap="wrap";
 for(const [id,label] of [["work","Engineering work"],["handoff","Handoff"],["transactions","Transactions"],["imports","Imports"],["collection","Collect engineering data"],["documents","Documents"],["collaboration","Collaboration"],["drafts","Local drafts"],["users","Users"]] as const)action(nav,label,()=>host.open(id));
 const content=make("div");
 let disposed=false,busy=false,current:WorkspaceOverview|null=null;
 function section(title:string,detail:string){
  const box=make("div","",content);box.style.padding="9px 0";box.style.borderBottom="1px solid var(--background-modifier-border)";
  make("strong",title,box);if(detail)make("p",detail,box);return box;
 }
 function draw(){
  content.replaceChildren();const s=current;if(!s)return;
  const top=workspaceOverviewState(s);make("h4",top.label,content);make("p",top.detail,content);
  section("Workspace identity",s.vault+" · "+(s.uid??"UID unavailable or ambiguous"));
  const enroll=section("Enrollment · "+s.enrollment.state,s.enrollment.detail);
  if(s.enrollment.state==="held"||s.lease.state==="review"||s.lease.state==="legacy")make("p","Contact your administrator. Use docs/WORKSPACE_ENROLLMENT.md and the workspace:enroll command for controlled enrollment. Do not edit or remove the marker to bypass a hold.",enroll);
  const lease=section("Coordination · "+s.lease.state,s.lease.detail);
  if(s.lease.record)make("p",s.lease.record.actor+" · "+s.lease.record.operation+" · "+s.lease.record.at,lease);
  const git=section("Git · "+s.git.phase,s.git.detail+(s.git.checkedAt?" · "+s.git.checkedAt:""));
  action(git,"Review collaboration",()=>host.open("collaboration"));
  const drafts=section("Local drafts · "+s.drafts.state,s.drafts.detail);action(drafts,"Inspect retained checkpoints",()=>host.open("drafts"));
  const holds=section("Integrity findings · "+(s.journal?s.journal.holds.length:"unavailable"),s.inspectionError||"Retained evidence only; current source state requires targeted inspection.");
  if(s.journal){
   make("p",s.journal.legacyImports.length+" older import decision(s) without modern reconciliation.",holds);
   const filter=make("input","",holds) as HTMLInputElement;filter.type="search";filter.placeholder="Filter findings by type or ID";filter.setAttribute("aria-label","Filter integrity findings");
   const rows=make("div","",holds);let limit=50;
   const more=action(holds,"Show more findings",()=>{limit+=50;drawRows();});
   function drawRows(){
    rows.replaceChildren();const q=filter.value.trim().toLowerCase(),matching=s!.journal!.holds.filter(x=>[x.kind,x.id,x.detail].join(" ").toLowerCase().includes(q));
    make("p",matching.length+" matching findings",rows);
    for(const r of matching.slice(0,limit)){
     const row=make("details","",rows);row.style.overflowWrap="anywhere";make("summary",r.kind+" · "+r.id,row);make("p",r.detail,row);
     const route=workspaceRoutes[r.kind];if(route){make("p",route.detail,row);if(route.section)action(row,route.label,()=>host.open(route.section!,r.id));}
     else make("p","Preserve evidence and request administrative investigation.",row);
    }
    more.hidden=matching.length<=limit;
   }
   filter.oninput=()=>{limit=50;drawRows();};drawRows();
  }
  const versions=section("Installed version information","Reported plugin manifests only; not verified build compatibility.");
  for(const v of s.versions)make("div",v.name+" · "+v.version,versions);
  make("p","Inspected "+s.checkedAt+". Refresh after resolving a finding.",content);
 }
 async function load(){
  if(busy||disposed)return;busy=true;refresh.disabled=true;current=null;content.replaceChildren();status.textContent="Inspecting local workspace…";
  try{const result=await host.inspect();if(disposed)return;current=result;status.textContent="Inspection complete.";draw();}
  catch(e){if(!disposed)status.textContent="Inspection unavailable: "+(e instanceof Error?e.message:String(e));}
  finally{busy=false;if(!disposed)refresh.disabled=false;}
 }
 void load();
 return {destroy(){disposed=true;root.replaceChildren();}};
}
