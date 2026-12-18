import test from "node:test";
import assert from "node:assert/strict";
import {mountCollaborationPanel} from "../src/collaboration_panel.ts";
import type {CollaborationReview} from "../../core/src/collaboration_review.ts";

class FakeElement {
  tag:string; textContent=""; style:Record<string,string>={}; children:FakeElement[]=[];
  value=""; disabled=false; onclick:(()=>void)|null=null; oninput:(()=>void)|null=null;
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
