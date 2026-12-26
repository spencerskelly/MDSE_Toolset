import test from "node:test";
import assert from "node:assert/strict";
import MDSE from "../../core/src/mdse_core.js";
import { buildIndex } from "../src/index.ts";
import type { ModelIndex } from "../src/index.ts";
import * as E from "../src/edit.ts";
const ED = E;
import { importedVault, classes } from "./harness.ts";

const base = await importedVault();
const build = (f: Map<string, string>): ModelIndex => buildIndex(f, { classes });
const apply = (f: Map<string, string>, p: E.EditPlan): Map<string, string> => { const m = new Map(f); for (const w of p.writes) m.set(w.path, w.after); return m; };
const AUTHOR = "skellyspencer";

test("a new element gets id, uid, status and a SysML block, and passes the format check (D-0030)", () => {
  const ix = build(base);
  const plan = E.planAddElement(ix, classes, { type: "Requirement", subtype: "functional", title: "Stop at 80 % */ charge", folder: "01 New", text: "The charger shall stop at 80 %. */ done", author: AUTHOR, now: new Date(2026, 9, 20, 9, 42, 1, 5) });
  assert.deepEqual(plan.problems, []);
  assert.equal(plan.writes.length, 1);
  const w = plan.writes[0]!;
  assert.equal(w.before, null);
  assert.match(w.path, /^01 New\/REQ-\d{5}\.md$/, "the file is named by the id (MOD-170)");
  const f2 = apply(base, plan), ix2 = build(f2), n = ix2.notes.get(w.path)!;
  assert.ok(n, "indexed");
  assert.match(n.id, /^REQ-\d{5}$/); assert.equal(n.meta.name, "Stop at 80 % */ charge"); assert.equal(n.title, "Stop at 80 % */ charge");
  assert.match(n.uid, /^20261020094201005skellyspencer$/);
  assert.equal(n.status, "Draft");
  assert.deepEqual(n.issues, [], "format check");
  assert.deepEqual(n.warnings, []);
  assert.equal(n.def!.doc, "The charger shall stop at 80 %. * / done");
  assert.equal(n.body, "", "wording is not repeated in the body");
});

test("ids continue from the highest number; uids never repeat", () => {
  const ix = build(base);
  const a = E.planAddElement(ix, classes, { type: "Object", subtype: "part", title: "Fan", folder: "", author: AUTHOR, now: new Date(2026, 0, 1, 0, 0, 0, 0) });
  const f2 = apply(base, a), ix2 = build(f2);
  const b = E.planAddElement(ix2, classes, { type: "Object", subtype: "part", title: "Fan", folder: "", author: AUTHOR, now: new Date(2026, 0, 1, 0, 0, 0, 0) });
  const n1 = ix2.notes.get(a.writes[0]!.path)!, f3 = apply(f2, b), n2 = build(f3).notes.get(b.writes[0]!.path)!;
  assert.notEqual(n1.id, n2.id); assert.notEqual(n1.uid, n2.uid); assert.notEqual(n1.path, n2.path);
  assert.equal(Number(n2.id.slice(-5)), Number(n1.id.slice(-5)) + 1);
});

test("an element is refused without a name, an author or a valid subtype", () => {
  const ix = build(base);
  for (const o of [{ title: "  ", author: AUTHOR, subtype: "part" }, { title: "X", author: "", subtype: "part" }, { title: "X", author: AUTHOR, subtype: "nope" }])
    assert.equal(E.planAddElement(ix, classes, { type: "Object", folder: "", ...o }).problems.length, 1);
});

const EDGE: Record<string, string[]> = { owns: ["hasPart", "hasPort", "hasAction", "hasState", "hasFlow"], satisfy: ["satisfies"], verify: ["verifies"], allocate: ["allocatedTo"], perform: ["performs"],
  derivedFrom: ["derivedFrom"], refines: ["refines"], trace: ["trace"], dependsOn: ["dependsOn"], specializes: ["specializes"], include: ["includes"], extend: ["extendedBy"] };

test("every relationship kind writes valid SysML the index reads back as the same edge", () => {
  const ix = build(base), done: string[] = [];
  for (const rel of E.ED_RELS.filter((r) => !r.legacyReadOnly)) {
    const froms = [...ix.notes.values()].filter((n) => rel.from(n));
    let hit = false;
    for (const from of froms) {
      const to = E.edTargets(ix, rel, from).find((t) => !ix.edges.some((e) => e.from === from.path && e.to === t.path && EDGE[rel.id]!.includes(e.kind)));
      if (!to) continue;
      const plan = E.planAddRelationship(ix, base, { rel: rel.id, from: from.path, to: to.path, name: "", mult: rel.id === "owns" ? "3" : "" });
      assert.deepEqual(plan.problems, [], `${rel.id} ${from.title} -> ${to.title}`);
      const f2 = apply(base, plan), ix2 = build(f2), n = ix2.notes.get(from.path)!;
      assert.deepEqual(n.warnings, [], `${rel.id}: block still scans clean`);
      assert.deepEqual(n.issues, [], `${rel.id}: format check`);
      assert.ok(ix2.edges.some((e) => e.from === from.path && e.to === to.path && EDGE[rel.id]!.includes(e.kind)), `${rel.id}: edge present`);
      assert.equal(E.planAddRelationship(ix2, f2, { rel: rel.id, from: from.path, to: to.path, name: "x" }).problems.length > 0 || rel.id === "owns", true, "a repeat is refused except owned usages");
      hit = true; done.push(rel.id); break;
    }
    assert.ok(hit, `fixture offers an eligible pair for ${rel.id}`);
  }
  assert.equal(done.length, E.ED_RELS.filter((r) => !r.legacyReadOnly).length);
});

test("unresolved provisional trace is not a new editable SysML relationship (D-0073)", () => {
  const ix = build(base), notes = [...ix.notes.values()].filter((n) => !!n.def);
  const from = notes[0]!, to = notes.find((n) => n.path !== from.path)!;
  assert.ok(!E.edRelsFor(from).some((r) => r.id === "trace"), "not offered in add/draw picker");
  const plan = E.planAddRelationship(ix, base, { rel: "trace", from: from.path, to: to.path });
  assert.ok(plan.problems.some((p) => p.includes("flagLink")), "direct API call also rejected");
});

test("ineligible pairs and unknown relationships are refused", () => {
  const ix = build(base), req = [...ix.notes.values()].find((n) => n.def?.keyword === "requirement def")!, part = [...ix.notes.values()].find((n) => n.def?.keyword === "part def")!;
  assert.equal(E.planAddRelationship(ix, base, { rel: "satisfy", from: req.path, to: part.path }).problems.length, 1);
  assert.equal(E.planAddRelationship(ix, base, { rel: "verify", from: part.path, to: req.path }).problems.length, 1);
  assert.equal(E.planAddRelationship(ix, base, { rel: "nope", from: part.path, to: req.path }).problems.length, 1);
  assert.equal(E.planAddRelationship(ix, base, { rel: "owns", from: part.path, to: part.path, mult: "x" }).problems.length, 1);
});

test("requirement text is replaced in place, helper docs are untouched, hostile text is escaped", () => {
  const ix = build(base), req = [...ix.notes.values()].find((n) => n.def?.keyword === "requirement def" && n.def.doc)!;
  const plan = E.planSetRequirementText(ix, base, req.path, "New wording */ with a closer");
  assert.deepEqual(plan.problems, []);
  const n = build(apply(base, plan)).notes.get(req.path)!;
  assert.equal(n.def!.doc, "New wording * / with a closer");
  assert.equal((MDSE.extractSysml(plan.writes[0]!.after) as string).match(/\bdoc\b/g)!.length, (MDSE.extractSysml(base.get(req.path)!) as string).match(/\bdoc\b/g)!.length, "still one doc");
  assert.equal(E.planSetRequirementText(ix, base, [...ix.notes.values()].find((x) => x.def?.keyword === "part def")!.path, "x").problems.length, 1);
});

test("the diff shows only the lines that changed", () => {
  assert.deepEqual(E.edDiff("a\nb\nc", "a\nB\nc"), { removed: ["b"], added: ["B"] });
  assert.deepEqual(E.edDiff(null, "x\ny"), { removed: [], added: ["x", "y"] });
});

import { readFileSync } from "node:fs";
import vm from "node:vm";
test("the built plugin and page compile as one scope (no module declares a name another already declared)", () => {
  for (const f of ["../dist/plugin/main.js", "../dist/mdse_workbench.html"]) {
    const src = readFileSync(new URL(f, import.meta.url), "utf8");
    const code = f.endsWith(".html") ? [...src.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]!).join("\n") : src;
    assert.doesNotThrow(() => new vm.Script(code), f);
  }
});

import { existsSync } from "node:fs";
import { ED_HELP } from "../src/edit_help.ts";
test("every '?' topic is short, and the note it points at exists in the language notes (D-0031)", () => {
  for (const [k, t] of Object.entries(ED_HELP)) {
    assert.ok(t.title && t.what, k);
    assert.ok(t.what.length <= 200 && (t.options ?? []).every((o) => o.length <= 160) && (t.options ?? []).length <= 3, `${k}: concise`);
    if (t.note) assert.ok(existsSync(new URL(`../../../governance/language/sysml-v2/${t.note}.md`, import.meta.url)), `${k}: note ${t.note}`);
  }
  for (const r of ED.ED_RELS) assert.ok(ED_HELP[r.id], `help for ${r.id}`);
});

test("all index builders reserve partial IDs, retired IDs, former numbers, and ignore fixture numbers",async()=>{
 const files=new Map([
  ["Wrong folder/partial.md","---\nid: OBJ-00009\n---\n"],
  ["99_System/Other.md","---\nid: OBJ-00011\n---\n"],
  ["Retired.md","---\ntype: Object\nsubtype: part\nid: OBJ-00008\nuid: 20261224000000000example------\nstatus: Retired\ntags: []\n---\n# Retired\n\n## Former ids\n\n- OBJ-00015\n"],
  ["Fixture.md","---\ntype: Object\nsubtype: part\nid: OBJ-99000\nuid: 20261224000000001example------\nstatus: Draft\ntags: []\nfixture: true\n---\n"],
  ["99_System/11_Import/Run/Replaced/Old.md","---\nid: OBJ-00500\n---\n"]
 ]);
 const {buildIndexAsync,createIndexParseCache}=await import("../src/index.ts");
 const cache=createIndexParseCache();
 for(const ix of [build(files),await buildIndexAsync(files,{classes}),(await cache.build(files,{classes})).index,(await cache.build(files,{classes})).index]){
  assert.equal(E.edNextId(ix,"OBJ"),"OBJ-00016");
  assert.equal(E.edNextId(ix,"DOC"),"DOC-00001");
 }
});

test("reviewed requirement wording keeps exact CRLF footer, user text, and comment-only trailing evidence",()=>{
 const before=["---","type: Requirement","subtype: engineering","id: REQ-00001","uid: synthetic-uid","status: Draft","tags: []","sourceRole: authoritative-model","primarySymbol: R::Req","---","# Requirement","","User evidence must remain.","","## SysML v2","","Custom source preface.","","\x60\x60\x60sysml","package R {"," requirement def Req {","  // Existing native comment","  doc /* Old wording */"," }","}","","\x60\x60\x60","","<!-- retained provenance -->",""].join("\r\n");
 const path="REQ-00001.md",files=new Map([[path,before]]);
 const plan=E.planSetReviewedRequirementText(buildIndex(files),files,path,"New wording");
 assert.deepEqual(plan.problems,[]);assert.equal(plan.writes[0]!.after,before.replace("Old wording","New wording"));
});
test("reviewed wording rejects unsafe representations, ambiguous native metadata and incomplete footer",()=>{
 const original=["---","type: Requirement","subtype: engineering","id: REQ-00001","uid: synthetic-uid","status: Draft","tags: []","---","# Requirement","## SysML v2","\x60\x60\x60sysml","package R {"," requirement def Req {","  doc /* Old wording */"," }","}","\x60\x60\x60",""].join("\n"),path="R.md";
 const run=(text:string,wording:string)=>{const files=new Map([[path,text]]);return E.planSetReviewedRequirementText(buildIndex(files),files,path,wording);};
 for(const wording of ["Cannot preserve */ directly","New\n\x60\x60\x60\nmore","Cannot preserve /* directly"])assert.ok(run(original,wording).problems.length);
 for(const source of [original.replace("status: Draft","status: Draft\nstatus: Draft"),original.replace("status: Draft","status: Draft\nprimarySymbol: Other::Req"),original.replace(/\x60\x60\x60\n$/,""),original+"\n## Extra section\nDo not delete me"])assert.ok(run(source,"New wording").problems.length);
 assert.equal(run(original,"New wording").problems.length,0);
});
