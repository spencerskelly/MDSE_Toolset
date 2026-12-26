import test from "node:test";
import assert from "node:assert/strict";
import * as F from "../src/flows.ts";
import * as G from "../src/flow_guide.ts";

test("every flow has a guide, and every section of every flow has a goal and questions (no missing or stale keys)", () => {
  for (const d of F.flowDefs()) {
    const g = G.guideOf(d.id); assert.ok(g, `${d.id} has a guide`);
    assert.ok(g!.purpose && g!.start && g!.finish, `${d.id} purpose, start and finish`);
    const keys = F.flowSections(d).map((s) => s.key).filter((k) => k !== "driving-reason" && k !== "files-and-evidence");
    assert.deepEqual(Object.keys(g!.sections).sort(), [...keys].sort(), `${d.id} guide sections match the form`);
    for (const k of keys) { assert.ok(g!.sections[k]!.goal, `${d.id} ${k} goal`); assert.ok(g!.sections[k]!.ask.length, `${d.id} ${k} questions`); }
  }
});

test("a guide walks every section in order and names every field, required mark and table of the form", () => {
  for (const d of F.flowDefs()) {
    const text = G.renderGuide(d), secs = F.flowSections(d);
    assert.match(text, new RegExp(`^mdseGuide: ${d.id}$`, "m"));
    assert.match(text, new RegExp(`^generatedBy: ${G.GUIDE_MARK}$`, "m"));
    let at = 0;
    secs.forEach((s, i) => { const h = `\n## ${i + 1}. ${s.title}\n`; const p = text.indexOf(h); assert.ok(p > at, `${d.id} section ${s.title} in order`); at = p; });
    for (const s of secs) for (const b of s.blocks) {
      for (const f of b.fields ?? []) assert.ok(text.includes(`| ${f.label.replace(/\|/g, "\\|")} | ${f.req && f.kind !== "read" ? "Yes" : ""} |`), `${d.id} field ${f.label}`);
      if (b.t === "table" && b.title) assert.ok(text.includes(`**Table: ${b.title}**`), `${d.id} table ${b.title}`);
    }
  }
  const chg = G.renderGuide(F.flowDef("CHG")!);
  assert.match(chg, /\| Material \| Yes \| Choose: — \(not selected\), Aluminum 6061, .*\|/);
  assert.match(chg, /Shown only when the element type is mechanical/);
  assert.match(chg, /\| Affected part or assembly \| Yes \| Filled from the selected note; a change shows the old value\./);
  assert.match(chg, /Filled from the model: the parents that use the selected element\./);
  assert.equal(G.guidePath(F.flowDef("CHG")!), "99_System/07_Guides/Flows/Change flow guide.md");
});

test("the tool writes a guide when it is missing or an out-of-date generated copy, never over a hand-kept one", () => {
  const wanted = G.renderGuide(F.flowDef("RDL")!);
  assert.equal(G.guideNeedsWrite(undefined, wanted), true);
  assert.equal(G.guideNeedsWrite(wanted, wanted), false);
  assert.equal(G.guideNeedsWrite(wanted.replace("## 1. Driving reason", "## 1. Driving reason (old)"), wanted), true);
  assert.equal(G.guideNeedsWrite("# Our own redline guide\n", wanted), false);
  assert.equal(G.allGuides().size, 14);
});

test("guide regeneration requires an exact matching frontmatter owner and flow ID",()=>{
 const wanted=G.renderGuide(F.flowDef("RDL")!),changed=wanted+"\nold generated content\n";
 assert.notEqual(changed,wanted);
 assert.equal(G.guideNeedsWrite(changed,wanted),true);
 assert.equal(G.guideNeedsWrite("# Hand kept guide\n\ngeneratedBy: "+G.GUIDE_MARK,wanted),false);
 assert.equal(G.guideNeedsWrite(changed.replace("mdseGuide: RDL","mdseGuide: CHG"),wanted),false);
 assert.equal(G.guideNeedsWrite(changed.replace("generatedBy: "+G.GUIDE_MARK,"generatedBy: "+G.GUIDE_MARK+"\ngeneratedBy: other"),wanted),false);
 assert.equal(G.guideNeedsWrite(changed.replace("generatedBy: "+G.GUIDE_MARK+"\n","")+"\ngeneratedBy: "+G.GUIDE_MARK,wanted),false);
});

import {requestFields,requestUrgencies} from "../src/work_requests.ts";
test("every selectable field and editable table column lists every defined choice in its section, including blank",()=>{
 for(const d of F.flowDefs()){
  const guide=G.renderGuide(d),sections=F.flowSections(d);
  const req=guide.split("## Request work or start work")[1]!.split("## How")[0]!;
  assert.ok(req.includes(requestUrgencies(d.id).join(" / ")));
  const esc=(s:string)=>s.replace(/\|/g,"\\|");
  const label=(s:string)=>s||"— (not selected)";
  for(const f of requestFields(d)){
   const row=req.split("\n").find(l=>l.startsWith("| "+esc(f.label)+" |"));assert.ok(row,d.id+" request "+f.label);
   if(f.opts)assert.ok(row.includes(f.opts.map(label).map(esc).join(", ")));
  }
  sections.forEach((s,i)=>{
   const section=guide.split("\n## "+(i+1)+". "+s.title+"\n")[1]!.split("\n## ")[0]!;
   for(const b of s.blocks){
    for(const f of b.fields??[]){
     const row=section.split("\n").find(l=>l.startsWith("| "+esc(f.label)+" |"));assert.ok(row,d.id+" "+f.label);
     if(f.kind==="select")assert.ok(row.includes("Choose: "+(f.opts??[]).map(label).map(esc).join(", ")),d.id+" "+f.label);
     if(f.optsFrom)assert.ok(row.includes(f.optsFrom));
    }
    for(const c of b.cols??[])if(c.edit&&c.opts)assert.ok(section.includes(c.label+" (editable; choose: "+c.opts.map(label).join(" / ")),d.id+" "+c.label);
   }
  });
 }
});
