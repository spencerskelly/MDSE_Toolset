import test from "node:test";
import assert from "node:assert/strict";
import {mountCollaborationPanel,mountReleaseSummaryViewer,parseReleaseSummaryView} from "../src/collaboration_panel.ts";
import type {CollaborationReview} from "../../core/src/collaboration_review.ts";

class FakeElement {
  tag:string; textContent=""; style:Record<string,string>={}; children:FakeElement[]=[];
  value=""; type=""; files:File[]=[]; onchange:(()=>void)|null=null; disabled=false; onclick:(()=>void)|null=null; oninput:(()=>void)|null=null;
  ownerDocument:{createElement:(tag:string)=>FakeElement};
  constructor(tag:string){this.tag=tag;this.ownerDocument={createElement:t=>new FakeElement(t)};}
  appendChild(e:FakeElement){this.children.push(e);return e;}
  replaceChildren(...children:FakeElement[]){this.children=children;}
  setAttribute(_name:string,_value:string){}
  all():FakeElement[]{return [this,...this.children.flatMap(c=>c.all())];}
}
const tick=()=>new Promise<void>(resolve=>setImmediate(resolve));
const snapshot={local:{branch:"shared",head:"a".repeat(40),upstreamHead:"a".repeat(40),ahead:0,behind:0},
  changes:[{path:"Engineering/record.md",index:"?",worktree:"?",conflict:false,problems:[]},{path:"Engineering/deleted.md",index:"D",worktree:" ",conflict:false,problems:[]}],
  localHistory:null,remoteHistory:null,journal:[],pending:[],issues:[],source:"cached",comparisonHead:"a".repeat(40),
  checkedAt:"2026-12-06T00:00:00Z",policyConfigured:true,complete:true} as unknown as CollaborationReview;
test("collaboration panel refreshes locally, explicitly observes remote, and opens existing note paths",async()=>{
  const root=new FakeElement("root"), calls:boolean[]=[], opened:string[]=[];
  const view=mountCollaborationPanel(root as unknown as HTMLElement,{review:async remote=>{calls.push(remote);return {...snapshot,source:remote?"observed":"cached"};},openExisting:p=>opened.push(p)});
  await tick();assert.deepEqual(calls,[false]);
  assert.ok(root.all().some(e=>e.textContent.includes("Cached upstream only")));
  const buttons=root.all().filter(e=>e.tag==="button"&&e.textContent==="Open existing note");
  assert.equal(buttons.length,1);buttons[0]!.onclick?.();assert.deepEqual(opened,["Engineering/record.md"]);
  root.all().find(e=>e.textContent==="Review shared branch")!.onclick?.();await tick();
  assert.deepEqual(calls,[false,true]);assert.ok(root.all().some(e=>e.textContent.includes("Remote observed")));
  view.destroy();assert.equal(root.children.length,0);
});
test("closing the collaboration panel discards an outstanding review result",async()=>{
  const root=new FakeElement("root");let deliver:(r:CollaborationReview)=>void=()=>{};
  const view=mountCollaborationPanel(root as unknown as HTMLElement,{review:()=>new Promise(resolve=>{deliver=resolve;}),openExisting:()=>{}});
  view.destroy();deliver(snapshot);await tick();assert.equal(root.children.length,0);
});

const releaseSummary=()=>({
 schema:1,kind:"release-review-summary",binding:{provider:"github",host:"github.example.test",projectId:1,observerId:2,requestId:3,baseline:"a".repeat(40),sourceHead:"b".repeat(40)},ecoNumber:"ECO-261219",ecoUid:"20261219120000001engineera----",releasedCommit:"c".repeat(40),assessedAt:"2026-12-19T12:04:00.000Z",assessmentSha256:"d".repeat(64),retention:{},checks:[{name:"eco-scope",state:"findings",findings:1,summary:"Missing drive"},{name:"effective-host-policy",state:"not-assessed",findings:null,summary:"Pending authority"}],findings:[{check:"eco-scope",code:"MISSING_DRIVE",path:"Parts/Synthetic.md",uid:"20261219120000002engineera----"}],projectedFindingCount:1,findingsTruncated:false,findingsExhaustive:false,status:"held-for-release-authority",complete:false,authorizesWrite:false,authorizesMerge:false,authorizesRelease:false,authorizesEcoClosure:false,authorizesErpHandoff:false
});
test("release summary parser accepts held display only and rejects authority claims and inconsistent rows",()=>{
 const s=releaseSummary();assert.equal(parseReleaseSummaryView(JSON.stringify(s)).findings.length,1);
 for(const bad of [{...s,authorizesRelease:true},{...s,complete:true},{...s,projectedFindingCount:0},{...s,findings:[{...s.findings[0],check:"unknown"}]},{...s,checks:[{...s.checks[0],findings:0}]}])assert.throws(()=>parseReleaseSummaryView(JSON.stringify(bad)));
});
test("private release viewer displays unverified findings, filters and clears without navigation",async()=>{
 const root=new FakeElement("root"),view=mountReleaseSummaryViewer(root as unknown as HTMLElement);
 const input=root.all().find(e=>e.type==="file")!;
 input.files=[{size:100,text:async()=>JSON.stringify(releaseSummary())} as File];input.onchange?.();await tick();
 assert(root.all().some(e=>e.textContent.includes("Unverified summary loaded")));assert(root.all().some(e=>e.textContent==="Parts/Synthetic.md"));
 const filter=root.all().find(e=>e.type==="search")!;filter.value="unmatched";filter.oninput?.();assert(!root.all().some(e=>e.textContent==="Parts/Synthetic.md"));
 root.all().find(e=>e.textContent==="Clear release summary")!.onclick?.();assert(!root.all().some(e=>e.textContent.includes("ECO-261219")));
 let deliver:(s:string)=>void=()=>{};input.files=[{size:100,text:()=>new Promise<string>(r=>{deliver=r;})} as File];input.onchange?.();view.destroy();deliver(JSON.stringify(releaseSummary()));await tick();assert.equal(root.children.length,0);
});

test("release summary accepts both provider identifiers and rejects non-string providers",()=>{
 const summary=releaseSummary();
 for(const provider of ["github","gitlab"])assert.equal(parseReleaseSummaryView(JSON.stringify({...summary,binding:{...summary.binding,provider}})).provider,provider);
 for(const provider of [null,123,{},["github"],"unknown"])assert.throws(()=>parseReleaseSummaryView(JSON.stringify({...summary,binding:{...summary.binding,provider}})));
});
test("replacing or clearing a selected file cannot leave the previous assessment visible",async()=>{
 const root=new FakeElement("root"),view=mountReleaseSummaryViewer(root as unknown as HTMLElement);
 const input=root.all().find(e=>e.type==="file")!;
 input.files=[{size:100,text:async()=>JSON.stringify(releaseSummary())} as File];input.onchange?.();await tick();
 assert(root.all().some(e=>e.textContent.includes("ECO-261219")));
 input.files=[{size:100,text:async()=>"{invalid"} as File];input.onchange?.();await tick();
 assert(!root.all().some(e=>e.textContent.includes("ECO-261219")));
 let deliver:(s:string)=>void=()=>{};input.files=[{size:100,text:()=>new Promise<string>(r=>{deliver=r;})} as File];input.onchange?.();input.files=[];input.onchange?.();deliver(JSON.stringify(releaseSummary()));await tick();
 assert(!root.all().some(e=>e.textContent.includes("ECO-261219")));
 assert(root.all().some(e=>e.textContent==="No release summary selected."));view.destroy();
});
