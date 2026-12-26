import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildSyntheticQeax } from "../../../testing/fixtures/synthetic-ea/make_qeax.mjs";
import { runImport } from "../src/run.ts";
import { parseDelimited, parseBom, buildBom } from "../src/bom.ts";
import { scanBomUpdate } from "../src/bom_update.ts";
import * as C from "../src/import_check.ts";
import { sqliteReader, defaultOptions, ROOT } from "./harness.ts";

const classes = JSON.parse(readFileSync(ROOT + "tools/core/src/classes.json", "utf8"));
const dir = mkdtempSync(join(tmpdir(), "mdse-chk-"));
const qeax = join(dir, "syn.qeax");
buildSyntheticQeax(qeax);
const run = async (over = {}) => { const r = sqliteReader(qeax); try { return await runImport(r, defaultOptions(over)); } finally { r.close(); } };
const vaultOf = (files: Array<{ path: string; content?: string; bytes?: Uint8Array }>) => new Map(files.filter((f) => !f.bytes && f.content !== undefined).map((f) => [f.path, f.content!]));

test("EA: after a full write every element and connector is in the vault; nothing is missing", async () => {
  const res = await run();
  const vault = vaultOf(res.files), written = new Set(res.files.map((f) => f.path));
  const c = C.checkEaImport("syn.qeax", res, vault, written, new Set(res.files.map((f) => f.path)));
  assert.deepEqual(c.lines.filter((l) => C.CHECK_PROBLEM.has(l.status)), [], "no element or connector is missing or different");
  assert.ok(c.complete);
  assert.ok(c.counts.written > 10);
  assert.equal(c.counts.written + c.counts.present + c.counts["by-rule"] + c.counts.missing + c.counts.differs, res.ledger.filter((r) => ["t_object", "t_connector", "t_package"].includes(r.source_table)).length, "one result per element, connector and package");
});

test("EA: a second run over the same vault finds everything already present; a lost note and an edited note are reported", async () => {
  const first = await run(), vault = vaultOf(first.files);
  const again = C.checkEaImport("syn.qeax", { ...first, files: [] }, vault, new Set());
  assert.equal(again.counts.written, 0); assert.ok(again.counts.present > 10); assert.ok(again.complete, "identical values already imported count as imported");
  const row = first.ledger.find((r) => r.source_table === "t_object" && r.target_file.endsWith(".md") && r.ea_guid)!;
  const lost = new Map(vault); lost.delete(row.target_file);
  const c1 = C.checkEaImport("syn.qeax", { ...first, files: [] }, lost, new Set());
  assert.ok(!c1.complete); assert.ok(c1.lines.some((l) => l.status === "missing" && l.target === row.target_file));
  const edited = new Map(vault); edited.set(row.target_file, vault.get(row.target_file)!.split(row.ea_guid).join("{EDITED}"));
  const c2 = C.checkEaImport("syn.qeax", first, edited, new Set());
  assert.ok(c2.lines.some((l) => l.status === "differs" && l.target === row.target_file));
});

const HEAD = "Parent Part Number\tParent CL1\tParent CL2\tParent Part Name\tParent Source\tParent State\tLinenumber\tChild Part Number\tChild CL1\tChild CL2\tChild Name\tChild Source\tChild State\tSSC\tReference Designator\tCild Notes\tFrom\tTO\tAmount\tUnit\tParentCL1CL2";
const ROWS = [
  "1000001\tA\t01\tFRAME ASSY\tmake\tPRODUCTIONPREPARATION\t10\t1000002\tA\t01\tPLATE\tbuy\tPRODUCTIONPREPARATION\t\t\t\t2/Jan/19\t\t2\tea\t1000001A01",
  "1000001\tA\t01\tFRAME ASSY\tmake\tPRODUCTIONPREPARATION\t20\t1000003\tB\t02\tBOLT M6\tbuy\tPRODUCTIONPREPARATION\t\t\t\t2/Jan/19\t\t4\tea\t1000001A01",
];
const grid = (rows: string[]) => parseDelimited([HEAD, ...rows].join("\n"));
const opts = (existing: Map<string, string> | null) => ({ sourceName: "bom.tsv", fingerprint: "a".repeat(64), runDate: "2026-11-29T18:00:00", authorCode: "skellyspencer", classes,
  existing: existing ? { hasVault: true, files: existing, allPaths: new Set(existing.keys()) } : null, pending: [] as Array<[string, string]>, revisionNotes: true });

test("BOM: after the import the same file finds nothing left to add; a changed quantity in the vault is reported", () => {
  const g = grid(ROWS), base = new Map([[".vault.yaml", "x"]]);
  const built = buildBom(g, opts(base)); assert.equal(built.status, "WRITE_READY");
  const vault = new Map([...base, ...vaultOf(built.files)]), written = new Set(built.files.map((f) => f.path));
  const c = C.checkBomImport("bom.tsv", scanBomUpdate(g, opts(vault)), parseBom(g).skipped, written);
  assert.deepEqual(c.lines.filter((l) => C.CHECK_PROBLEM.has(l.status)), []);
  assert.ok(c.complete); assert.ok(c.counts.written > 0);
  const g2 = grid([ROWS[0]!, ROWS[1]!.replace("\t4\tea\t", "\t6\tea\t")]);
  const c2 = C.checkBomImport("bom2.tsv", scanBomUpdate(g2, opts(vault)), parseBom(g2).skipped, new Set());
  assert.ok(!c2.complete, "the vault does not hold the file's quantity");
  assert.ok(c2.lines.some((l) => l.status === "differs" && /line/i.test(l.why)), JSON.stringify(c2.lines));
});

test("BOM: a source line missing from the vault and a skipped row are both reported", () => {
  const g = grid(ROWS), base = new Map([[".vault.yaml", "x"]]);
  const built = buildBom(grid([ROWS[0]!]), opts(base));                   // the vault got only the first line
  const vault = new Map([...base, ...vaultOf(built.files)]);
  const g3 = grid([...ROWS, "\t\t\t\t\t\t30\t\t\t\tNO NUMBER\t\t\t\t\t\t\t\t1\tea\t"]);
  const c = C.checkBomImport("bom.tsv", scanBomUpdate(g3, opts(vault)), parseBom(g3).skipped, new Set());
  assert.ok(!c.complete);
  assert.ok(c.lines.some((l) => l.status === "missing"), JSON.stringify(c.lines));
  assert.ok(c.lines.some((l) => l.status === "by-rule" && /^row \d+$/.test(l.record)), "the skipped row is listed with its reason");
});

test("the report says complete or not, counts each result, and lists what is not imported", () => {
  const ok: C.ImportCheck = { source: "a.qeax", kind: "EA model", counts: { written: 3, present: 2, missing: 0, differs: 0, held: 0, "by-rule": 2, extra: 0 }, lines: [
    { status: "by-rule", record: "Element Note", target: "", why: "deferred_review · UNKNOWN_FAMILY · Map this family" },
    { status: "by-rule", record: "Element Text", target: "", why: "deferred_review · UNKNOWN_FAMILY · Map this family" }], complete: true };
  const bad: C.ImportCheck = { source: "b.tsv", kind: "BOM", counts: { written: 0, present: 4, missing: 1, differs: 0, held: 0, "by-rule": 0, extra: 0 }, lines: [{ status: "missing", record: "1000003", target: "BOM/Parts/1000003.md", why: "New part" }], complete: false };
  const t = C.renderImportCheck([ok, bad], { label: "2026-11-29 18.00", runDate: "2026-11-29T18:00:00", afterWrite: true });
  assert.match(t, /^# Import Check 2026-11-29 18\.00/);
  assert.match(t, /\*\*Not complete\.\*\*/);
  assert.match(t, /\| Written by this run \| 3 \|/);
  assert.match(t, /\| deferred_review · UNKNOWN_FAMILY \| 2 \| Element Note; Element Text \|/);
  assert.match(t, /\| 1000003 \| \[\[BOM\/Parts\/1000003\]\] \| New part \|/);
  assert.match(C.renderImportCheck([ok], { label: "x", runDate: "2026-11-29T18:00:00", afterWrite: false }), /\*\*Complete\.\*\*/);
});

test("D-0185: reconciliation verifies generated rows against actual relationship and note identities",()=>{
 const g=grid(ROWS), initial=scanBomUpdate(g,opts(new Map()));
 assert.equal(initial.rowChecks!.filter(r=>r.status==="missing").length,2);
 const built=buildBom(g,opts(new Map())), vault=vaultOf(built.files);
 const full=scanBomUpdate(g,opts(vault));assert.equal(full.rowChecks!.filter(r=>r.status==="present").length,2);
 const child=[...vault.keys()].find(p=>p.endsWith("/1000002 A.md"))!;
 const missing=new Map(vault);missing.delete(child);
 const m=scanBomUpdate(g,opts(missing));assert.ok(m.rowChecks!.some(r=>r.status==="missing"&&r.reason.includes("1000002")));
 const altered=new Map(vault);const parent=[...vault.keys()].find(p=>p.endsWith("/1000001 A.md"))!;altered.set(parent,altered.get(parent)!.replace(/\[2\]/,"[9]"));
 const d=scanBomUpdate(g,opts(altered));assert.ok(d.rowChecks!.some(r=>r.status==="differs"));
 const bad=grid([...ROWS,"\t\t\t\t\t\t30\t\t\t\tNO NUMBER\t\t\t\t\t\t\t\t1\tea\t"]);
 assert.equal(C.checkBomImport("bom.tsv",scanBomUpdate(bad,opts(vault)),parseBom(bad).skipped,new Set()).complete,false);
});

test("BOM: a difference flagged on the note for review is accounted for, so the check is complete (D-0199)", async () => {
  const { bomReviewItems, addImportReviewFlags } = await import("../src/bom_review.ts");
  const g = grid(ROWS), base = new Map([[".vault.yaml", "x"]]);
  const built = buildBom(g, opts(base));
  const vault = new Map([...base, ...vaultOf(built.files)]);
  const g2 = grid([ROWS[0]!, ROWS[1]!.replace("\tBOLT M6\t", "\tBOLT M6 ZINC\t")]);   // a part's description: a review item (a structure line would be applied, D-0207)
  const sc = scanBomUpdate(g2, opts(vault));
  const flagged = addImportReviewFlags([], sc.current, bomReviewItems(sc, new Set()), "IMP-261210-100000-skellyspencer", "bom2.tsv");
  assert.ok(flagged.added.length > 0);
  for (const w of flagged.writes) vault.set(w.path, w.content);
  const c = C.checkBomImport("bom2.tsv", scanBomUpdate(g2, opts(vault)), parseBom(g2).skipped, new Set(flagged.writes.map((w) => w.path)));
  assert.ok(c.complete, JSON.stringify(c.lines));
  assert.ok(c.counts.review > 0 && !c.lines.some((l) => l.status === "differs"));
});

test("GOV-034: the report lists every record, with no cap", () => {
  const lines = Array.from({ length: 650 }, (_, i) => ({ status: "missing" as const, record: "P-" + i, target: "BOM/Parts/P-" + i + ".md", why: "New part" }));
  const c: C.ImportCheck = { source: "b.tsv", kind: "BOM", counts: { written: 0, present: 0, missing: 650, differs: 0, review: 0, held: 0, "by-rule": 0, extra: 0 }, lines, complete: false };
  const t = C.renderImportCheck([c], { label: "x", runDate: "2026-12-10T12:00:00", afterWrite: true });
  assert.match(t, /\| P-649 \|/); assert.doesNotMatch(t, /more \| \| \|/);
});

test("D-0205: an alternate child revision kept as history in the parent note is accounted for; the check is complete", () => {
  // line 20 names 1000003 at two revisions: the later is the structure pin, the earlier is kept in the parent's body as revision history
  const rows = [...ROWS, "1000001\tA\t01\tFRAME ASSY\tmake\tPRODUCTIONPREPARATION\t20\t1000003\tA\t01\tBOLT M6\tbuy\tARCHIVED\t\t\t\t2/Jan/18\t1/Jan/19\t4\tea\t1000001A01"];
  const g = grid(rows), built = buildBom(g, opts(new Map())), vault = vaultOf(built.files);
  const scan = scanBomUpdate(g, opts(vault));
  const kept = scan.rowChecks!.filter((r) => /revision|retained|historical/i.test(r.reason));
  assert.ok(kept.length >= 1, JSON.stringify(scan.rowChecks)); assert.ok(kept.every((r) => r.status === "by-rule"), JSON.stringify(kept));
  const c = C.checkBomImport("bom.tsv", scan, parseBom(g).skipped, new Set(built.files.map((f) => f.path)));
  assert.deepEqual(c.lines.filter((l) => C.CHECK_PROBLEM.has(l.status)), []); assert.ok(c.complete);
});

test("same-revision changes require review; explicitly approved reconciliation preserves prior member evidence and completes the check", async () => {
  const { bomReviewItems } = await import("../src/bom_review.ts");
  const { applyBomUpdate, sysmlOf, confirmBomScopes, isScopeLine } = await import("../src/bom_update.ts");
  const g = grid(ROWS), base = new Map([[".vault.yaml", "x"]]);
  const vault = new Map([...base, ...vaultOf(buildBom(g, opts(base)).files)]);
  const g2 = grid([ROWS[0]!.replace("\t10\t1000002\t", "\t15\t1000002\t"), ROWS[1]!.replace("\t4\tea\t", "\t6\tea\t")]);   // line 10 renumbered to 15, line 20 quantity 4 -> 6
  const sc = scanBomUpdate(g2, opts(vault));
  const lines = sc.items.filter((i) => /^LINE_/.test(i.category));
  assert.ok(lines.length >= 3 && lines.every((i) => !i.latest), JSON.stringify(lines.map((i) => [i.category, i.kind, i.latest])));
  assert.equal(bomReviewItems(sc, new Set()).filter((r) => /^LINE_/.test(r.field)).length, lines.filter(i=>i.kind!=="add").length, "changed and absent lines must be reviewed");
  const pending = applyBomUpdate(sc, { approved: new Set(sc.items.filter(i=>i.kind==="add").map(i=>i.id)), sourceName:"bom2.tsv", runDate:"2026-12-10T12:00:00" });
  const pendingNote = pending.writes.find(w=>/^- BOM revision of: 1000001$/m.test(w.content!))!.content!;
  assert.match(sysmlOf(pendingNote)!, /attribute line = 10;/, "partial input cannot remove existing line");
  // DEC-043: the replacement needs the confirmation that the file is complete for the revision
  const scopes = confirmBomScopes(sc, [...new Set(lines.filter(isScopeLine).map((i) => i.path))], { actor: "syntheticuser", at: "2026-12-10T12:00:00Z", sourceSha256: "a".repeat(64), gridSha256: "b".repeat(64) });
  const ap = applyBomUpdate(sc, { approved: new Set(sc.items.map((i) => i.id)), sourceName: "bom2.tsv", runDate: "2026-12-10T12:00:00", scopes });
  for (const w of ap.writes) vault.set(w.path, w.content!);
  const note = [...vault.values()].find((t) => /^- BOM revision of: 1000001$/m.test(t))!;
  assert.match(sysmlOf(note)!, /attribute line = 15;/); assert.doesNotMatch(sysmlOf(note)!, /attribute line = 10;/);
  assert.match(note, /Reviewed structure change \(bom2\.tsv, 2026-12-10\): line 10 no longer listed/); assert.ok(note.includes(JSON.stringify(lines.find(i=>i.category==="LINE_REMOVED")!.before)), "original member preserved");
  const c = C.checkBomImport("bom2.tsv", scanBomUpdate(g2, opts(vault)), parseBom(g2).skipped, new Set(ap.writes.map((w) => w.path)));
  assert.ok(c.complete, JSON.stringify(c.lines.filter((l) => C.CHECK_PROBLEM.has(l.status))));
});
