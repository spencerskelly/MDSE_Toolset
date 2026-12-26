import {reconcileImportEvidence} from "../../core/src/import_reconciliation.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import MDSE from "../../core/src/mdse_core.js";
import { buildBom, parseDelimited } from "../src/bom.ts";
import { bomOwnedHash, bomOwnsOf } from "../../core/src/bom_own.ts";
import { scanBomUpdate, applyBomUpdate, closeApproval, bomPackageRowEvidence, bomDescriptionReviewExport, bomScopeTargets, bomScopeReviewExport, previewBomQuantityChange, bomScopeBlocks, confirmBomScopes, usedBomScopes, isScopeLine } from "../src/bom_update.ts";
import { ROOT } from "./harness.ts";
import { sha256Text } from "../src/sha256.ts";
import { bomReviewItems, isReviewKind } from "../src/bom_review.ts";

const classes = JSON.parse(readFileSync(ROOT + "tools/core/src/classes.json", "utf8"));
const HEAD = "Parent Part Number\tParent CL1\tParent CL2\tParent Part Name\tParent Source\tParent State\tLinenumber\tChild Part Number\tChild CL1\tChild CL2\tChild Name\tChild Source\tChild State\tSSC\tReference Designator\tCild Notes\tFrom\tTO\tAmount\tUnit\tParentCL1CL2";
type R = { p: string; pr?: string; pname?: string; line: string; c: string; cr?: string; cname?: string; q?: string; u?: string };
const row = (r: R): string => `${r.p}\t${(r.pr ?? "-A99").slice(0, 2)}\t${(r.pr ?? "-A99").slice(2)}\t${r.pname ?? "ASSY " + r.p}\tbuy\tX\t${r.line}\t${r.c}\t${(r.cr ?? "-A99").slice(0, 2)}\t${(r.cr ?? "-A99").slice(2)}\t${r.cname ?? "PART " + r.c}\tbuy\tX\t\t\t\t2/Jan/19\t\t${r.q ?? "1"}\t${r.u ?? "ea"}\t${r.p}`;
const bom = (rows: R[]): string => [HEAD, ...rows.map(row)].join("\n");
const V1: R[] = [{ p: "A-100", line: "1", c: "B-200", q: "2" }, { p: "A-100", line: "2", c: "C-300" }, { p: "A-100", line: "3", c: "D-400", q: "5", u: "m" }];
const opts = (existing: Map<string, string> | null, extra: object = {}) => ({ sourceName: "bom.tsv", fingerprint: "a".repeat(64), runDate: "2026-10-20T10:00:00", authorCode: "skellyspencer", classes, existing: existing ? { hasVault: true, files: existing } : null, pending: [] as Array<[string, string]>, earlierRevisions: "keep" as const, ...extra });
function vaultFrom(text: string): Map<string, string> { const r = buildBom(parseDelimited(text), { ...opts(null), dates: true }); return new Map(r.files.filter((f) => f.path.startsWith("BOM/")).map((f) => [f.path, f.content])); }
const scan = (v: Map<string, string>, rows: R[], extra: object = {}) => scanBomUpdate(parseDelimited(bom(rows)), opts(v, { sourceName: "bom2.tsv", runDate: "2026-11-01T09:00:00", ...extra }));
/** DEC-043: the person's confirmation for every revision the scan would change. */
const confirmAll = (s: ReturnType<typeof scan>) => confirmBomScopes(s, [...new Set(s.items.filter(isScopeLine).map((i) => i.path))], { actor: "syntheticuser", at: "2026-12-26T09:00:00.000Z", sourceSha256: "a".repeat(64), gridSha256: "b".repeat(64) });
const revVault = (rows: R[]) => new Map(buildBom(parseDelimited(bom(rows)), { ...opts(null), revisionNotes: true }).files.filter((f) => f.path.startsWith("BOM/")).map((f) => [f.path, f.content!] as [string, string]));
const cats = (s: ReturnType<typeof scan>) => s.items.map((i) => i.category).sort();

test("re-scanning the same BOM finds nothing to change", () => {
  const v = vaultFrom(bom(V1)), s = scan(v, V1);
  assert.deepEqual(s.items, []); assert.deepEqual(s.holds, []); assert.ok(s.unchanged >= 4);
});

test("scan: changed quantity, added line, removed line, new part, description and manufacturer, each in its own category", () => {
  const v = vaultFrom(bom(V1));
  const v2: R[] = [{ p: "A-100", line: "1", c: "B-200", q: "3" }, { p: "A-100", line: "3", c: "D-400", q: "5", u: "m" }, { p: "A-100", line: "4", c: "E-500" }];
  const s = scan(v, v2.slice(0, 3));
  assert.deepEqual(cats(s), ["LINE_ADDED", "LINE_CHANGED", "LINE_REMOVED", "NEW_PART"]);
  const changed = s.items.find((i) => i.category === "LINE_CHANGED")!; assert.match(changed.summary, /line 1.*quantity "2" → "3"/);
  assert.match(s.items.find((i) => i.category === "LINE_REMOVED")!.summary, /line 2 C.300 no longer listed/);
  const s2 = scan(v, V1.map((r) => (r.c === "B-200" ? { ...r, cname: "B RENAMED" } : r)));
  assert.ok(s2.items.some((i) => i.category === "DESCRIPTION" && i.pn === "B-200" && i.after === "B RENAMED"));
});

test("apply writes only the approved items; the stamp then describes the merged note, so the rest is offered again", () => {
  const v = vaultFrom(bom(V1)), rows: R[] = [{ p: "A-100", line: "1", c: "B-200", q: "3" }, { p: "A-100", line: "3", c: "D-400", q: "5", u: "m" }, { p: "A-100", line: "4", c: "E-500" }];
  const s = scan(v, rows), pick = (c: string) => s.items.filter((i) => i.category === c).map((i) => i.id);
  const r = applyBomUpdate(s, { approved: new Set(pick("LINE_CHANGED")), sourceName: "bom2.tsv", runDate: "2026-11-01T09:00:00" });
  const note = r.writes.find((w) => w.path.endsWith("/A-100.md"))!.content;
  assert.match(note, /B_200 \[3\]/); assert.ok(!/E_500/.test(note), "the added line was not approved"); assert.match(note, /C_300/, "the removal was not approved");
  assert.match(note, /^importSource: bom2\.tsv$/m); assert.match(note, /^importedOn: 2026-11-01$/m); assert.equal(/^importHash: (\w+)$/m.exec(note)![1], bomOwnedHash(note));
  assert.equal(MDSE.validate(note, classes).length, 0);
  assert.ok(r.writes.some((w) => w.path.startsWith("99_System/11_Import/BOM Update ")), "a report note is written");
  // scan again on the updated vault: the quantity change is done, the rest is still proposed
  const v2 = new Map(v); for (const w of r.writes) v2.set(w.path, w.content);
  const s2 = scan(v2, rows); assert.deepEqual(cats(s2), ["LINE_ADDED", "LINE_REMOVED", "NEW_PART"]);
});

test("approving a line that names a new part also creates that part's note", () => {
  const v = vaultFrom(bom(V1)), rows: R[] = [...V1, { p: "A-100", line: "4", c: "E-500" }];
  const s = scan(v, rows), added = s.items.find((i) => i.category === "LINE_ADDED")!;
  const { extra } = closeApproval(s, new Set([added.id])); assert.deepEqual(extra.map((i) => i.pn), ["E-500"]);
  const r = applyBomUpdate(s, { approved: new Set([added.id]), sourceName: "bom2.tsv", runDate: "2026-11-01T09:00:00" });
  assert.ok(r.writes.some((w) => w.path.endsWith("/E-500.md"))); assert.equal(r.alsoAdded.length, 1);
  const files = new Map(v); for (const w of r.writes) files.set(w.path, w.content);
  assert.deepEqual(scan(files, rows).items, []);
});

test("a new revision replaces the assembly as one item; an older revision in the file is held back", () => {
  const v = vaultFrom(bom(V1));
  const rev2: R[] = [{ p: "A-100", pr: "-B99", line: "1", c: "B-200", q: "2" }, { p: "A-100", pr: "-B99", line: "2", c: "C-300" }];
  const s = scan(v, rev2); const nr = s.items.find((i) => i.category === "NEW_REVISION")!;
  assert.ok(nr); assert.match(nr.summary, /"-A99" → "-B99" \(3 → 2 lines\)/);
  const r = applyBomUpdate(s, { approved: new Set([nr.id]), sourceName: "bom2.tsv", runDate: "2026-11-01T09:00:00" });
  const note = r.writes.find((w) => w.path.endsWith("/A-100.md"))!.content;
  assert.match(note, /attribute revision = "-B99";/); assert.match(note, /- Replaced revision "-A99" on 2026-11-01/);
  const v2 = new Map(v); for (const w of r.writes) v2.set(w.path, w.content);
  const back = scan(v2, V1); assert.ok(back.holds.some((h) => h.code === "OLDER_IN_FILE" && h.pn === "A-100")); assert.ok(!back.items.some((i) => i.pn === "A-100" && i.category === "NEW_REVISION"));
});

test("a note without a stamp is compared, not held; its items carry an unknown previous source (D-0199)", () => {
  const v = vaultFrom(bom(V1)), apath = [...v.keys()].find((k) => k.endsWith("/A-100.md"))!;
  v.set(apath, v.get(apath)!.replace(/^importHash: .*\n/m, ""));
  const s = scan(v, [{ p: "A-100", line: "1", c: "B-200", q: "9" }, { p: "A-100", line: "2", c: "C-300" }, { p: "A-100", line: "3", c: "D-400", q: "5", u: "m" }]);
  assert.ok(!s.holds.some((h) => h.code === "NO_BASELINE"));
  const mine = s.items.filter((i) => i.pn === "A-100");
  assert.ok(mine.length > 0); assert.ok(mine.every((i) => i.baseUnknown && i.edited));
});

test("a note edited by hand is still scanned: the file's value is offered back, marked as an edit, never ticked, and applying restamps it (BOM-033)", () => {
  const v = vaultFrom(bom(V1)), path = [...v.keys()].find((k) => k.endsWith("/A-100.md"))!;
  v.set(path, v.get(path)!.replace(/B_200 \[2\]/, "B_200 [9]").replace(/^description: .*$/m, "description: MY OWN NAME"));
  assert.notEqual(bomOwnedHash(v.get(path)!), /^importHash: (\w+)$/m.exec(v.get(path)!)![1], "the edit is visible to the stamp");
  const s = scan(v, V1);   // the file is unchanged since the import, but it no longer agrees with the note
  assert.deepEqual(s.holds, []); assert.deepEqual(cats(s), ["DESCRIPTION", "LINE_CHANGED"]);
  for (const i of s.items) { assert.equal(i.edited, true); assert.match(i.summary, /\[edited since last import\]$/); }
  assert.ok(s.items.every((i) => i.before !== "" && i.pn === "A-100"), "the item shows what is in the vault now");
  const r = applyBomUpdate(s, { approved: new Set(s.items.map((i) => i.id)), sourceName: "bom2.tsv", runDate: "2026-11-01T09:00:00" });
  const note = r.writes.find((w) => w.path.endsWith("/A-100.md"))!.content;
  assert.match(note, /B_200 \[2\]/); assert.match(note, /^description: ASSY A-100$/m); assert.equal(/^importHash: (\w+)$/m.exec(note)![1], bomOwnedHash(note)); assert.equal(MDSE.validate(note, classes).length, 0);
  const v2 = new Map(v); for (const w of r.writes) v2.set(w.path, w.content); assert.deepEqual(scan(v2, V1).items, [], "nothing is left to offer");
});

test("an edited note still gets a newer file's other changes, and an unedited note's items carry no marker", () => {
  const v = vaultFrom(bom(V1)), path = [...v.keys()].find((k) => k.endsWith("/A-100.md"))!;
  v.set(path, v.get(path)!.replace(/B_200 \[2\]/, "B_200 [9]"));
  const s = scan(v, [{ p: "A-100", line: "1", c: "B-200", q: "2" }, { p: "A-100", line: "2", c: "C-300" }, { p: "A-100", line: "3", c: "D-400", q: "6", u: "m" }, { p: "A-100", line: "4", c: "E-500" }]);
  assert.ok(s.items.some((i) => i.category === "LINE_CHANGED" && /line 3/.test(i.summary) && i.edited), "the line the file changed is offered");
  assert.ok(s.items.some((i) => i.category === "LINE_ADDED" && i.edited));
  assert.ok(s.items.filter((i) => i.pn !== "A-100").every((i) => !i.edited && !/edited since/.test(i.summary)));
});

test("a file that lists a part only as a child does not remove that part's lines", () => {
  const v = vaultFrom(bom(V1)), s = scan(v, [{ p: "TOP-1", line: "1", c: "A-100", cname: "ASSY A-100" }]);
  assert.ok(!s.items.some((i) => i.category === "LINE_REMOVED"), "A-100 has no lines in this file, so none can be missing");
  assert.deepEqual(cats(s), ["CATEGORY", "NEW_PART"], "A-100 was a top assembly with no category; seen here as a child it is offered one (D-0206)");
});

test("every update item says whether it adds data, changes a value or removes a line (D-0057)", () => {
  const v = vaultFrom(bom(V1));
  const s = scan(v, [{ p: "A-100", line: "1", c: "B-200", q: "3" }, { p: "A-100", line: "3", c: "D-400", q: "5", u: "m" }, { p: "A-100", line: "4", c: "E-500" }]);
  const kind = (c: string) => [...new Set(s.items.filter((i) => i.category === c).map((i) => i.kind))].join();
  assert.equal(kind("NEW_PART"), "add"); assert.equal(kind("LINE_ADDED"), "add"); assert.equal(kind("LINE_CHANGED"), "change"); assert.equal(kind("LINE_REMOVED"), "remove");
  const named = scan(v, V1.map((r) => (r.c === "B-200" ? { ...r, cname: "B RENAMED" } : r)));
  assert.equal(named.items.find((i) => i.category === "DESCRIPTION")!.kind, "change", "a new name replaces an existing one");
});

test("a note with no description gets one as an addition, and a manufacturer set that only gains pairs is an addition (D-0057)", () => {
  const v = vaultFrom(bom(V1)), bp = [...v.keys()].find((k) => k.endsWith("/B-200.md"))!;
  const noDesc = new Map(v); noDesc.set(bp, v.get(bp)!.replace(/^description: .*\n/m, ""));
  // removing the description changes the owned content, so the note is also marked edited; the item is still an addition
  const s1 = scan(noDesc, V1); const d = s1.items.find((i) => i.category === "DESCRIPTION" && i.pn === "B-200")!; assert.equal(d.kind, "add"); assert.equal(d.edited, true);
  const withMfr = new Map(v); withMfr.set(bp, v.get(bp)!.replace(/^(sourceRole: .*)$/m, "manufacturer1: ACME\nmfgPn1: ACM-1\n$1"));
  const stamped = withMfr.get(bp)!.replace(/^importHash: .*$/m, `importHash: ${bomOwnedHash(withMfr.get(bp)!)}`); withMfr.set(bp, stamped);
  assert.ok(!scan(withMfr, V1).items.some((i) => i.category === "MANUFACTURER" && i.kind === "add"), "the file offers no manufacturer pair the note lacks");
});

const earlierOf = (note: string): string[] => note.split("\n").filter((l) => /^- Revision /.test(l));
const A1: R[] = [{ p: "A-100", pr: "-A01", line: "1", c: "B-200", q: "2" }, { p: "A-100", pr: "-A01", line: "2", c: "C-300" }];
const A2: R[] = [{ p: "A-100", pr: "-A02", line: "1", c: "B-200", q: "3" }];

test("C2: a file that lists an older revision of an assembly already in the vault offers its lines as one addition (D-0058)", () => {
  const v = vaultFrom(bom(A2)), s = scan(v, [...A1, ...A2]);
  assert.deepEqual(cats(s), ["EARLIER_REVISIONS", "NEW_PART"], "C-300 appears only in the older revision, so it also gets a note"); const it = s.items.find((i) => i.category === "EARLIER_REVISIONS")!; assert.equal(it.kind, "add"); assert.equal(it.edited, false);
  assert.equal(it.after.split("\n").length, 2);
  const r = applyBomUpdate(s, { approved: new Set([it.id]), sourceName: "bom2.tsv", runDate: "2026-11-01T09:00:00" }), path = it.path, note = r.writes.find((w) => w.path === path)!.content;
  assert.equal(earlierOf(note).length, 2); assert.match(note, /Earlier revisions of this assembly/);
  assert.equal(bomOwnedHash(note), bomOwnedHash(v.get(path)!), "the body is not part of the stamp, so the note is not marked edited");
  const v2 = new Map(v); v2.set(path, note); assert.deepEqual(cats(scan(v2, [...A1, ...A2])), ["NEW_PART"], "a second scan offers no earlier-revision lines again");
});

test("C2: applying a new revision keeps the lines of the revision it replaces, and the file's own lines are not repeated (D-0058)", () => {
  const v = vaultFrom(bom(A1.map((r) => ({ ...r, pr: "-A01" }))));
  const s = scan(v, A2), rev = s.items.find((i) => i.category === "NEW_REVISION")!; assert.ok(rev);
  const r = applyBomUpdate(s, { approved: new Set([rev.id]), sourceName: "bom2.tsv", runDate: "2026-11-01T09:00:00" }), note = r.writes.find((w) => w.path === rev.path)!.content;
  const kept = earlierOf(note); assert.equal(kept.length, 2); assert.match(kept[0]!, /^- Revision "-A01", line 1: B-200 /); assert.match(kept[0]!, /replaced on 2026-11-01 by `bom2\.tsv`/); assert.match(kept[1]!, /line 2: C-300/);
  assert.doesNotMatch(note.split("## SysML")[1]!, /C_300|partC300/, "the replaced line is no longer structure");
  // the file lists both revisions: both items are approved, each line appears once
  const both = scan(v, [...A1, ...A2]), all = new Set(both.items.map((i) => i.id)); assert.deepEqual(cats(both), ["EARLIER_REVISIONS", "NEW_REVISION"]);
  const n2 = applyBomUpdate(both, { approved: all, sourceName: "bom2.tsv", runDate: "2026-11-01T09:00:00" }).writes.find((w) => w.path === rev.path)!.content;
  assert.equal(earlierOf(n2).length, 2);
});

test("C2: model-owned structure gets no earlier-revision items, and a note that already has the lines is unchanged (D-0058)", () => {
  const v = vaultFrom(bom([...A1, ...A2])); assert.deepEqual(scan(v, [...A1, ...A2]).items, []);
  const p = [...v.keys()].find((k) => k.endsWith("/A-100.md"))!, bare = new Map(v);
  bare.set(p, v.get(p)!.replace(/\n\*\*Earlier revisions of this assembly\*\*[\s\S]*?(?=\n## Source: EA)/, "\n"));
  assert.equal(scan(bare, [...A1, ...A2]).items.filter((i) => i.category === "EARLIER_REVISIONS").length, 1, "a note without the block is offered it");
  const owned = new Map(bare); owned.set(p, bare.get(p)!.replace(/^(importHash: .*)$/m, "$1\nbomOwns: [facts]"));
  assert.equal(scan(owned, [...A1, ...A2]).items.filter((i) => i.category === "EARLIER_REVISIONS").length, 0);
});

test("apply keeps Source lines the importer does not write, and refreshes the ones it does (D-0060)", () => {
  const v = vaultFrom(bom(V1)), path = [...v.keys()].find((k) => k.endsWith("/A-100.md"))!, note = v.get(path)!;
  assert.match(note, /- Source: buy/);
  const edited = new Map(v); edited.set(path, note.replace(/(\n- Source: buy)/, "$1\n- EA GUID: {ABC-123}\n- Hand note: keep me\n\nFree text paragraph in Source."));
  const s = scan(edited, V1.map((r) => (r.line === "1" ? { ...r, q: "9" } : r)));
  const r = applyBomUpdate(s, { approved: new Set(s.items.map((i) => i.id)), sourceName: "bom2.tsv", runDate: "2026-11-01T09:00:00" }), out = r.writes.find((w) => w.path === path)!.content;
  for (const k of ["EA GUID: {ABC-123}", "Hand note: keep me", "Free text paragraph in Source."]) assert.ok(out.includes(k), k);
  assert.match(out, /BOM source: bom2\.tsv/); assert.equal((out.match(/- BOM Part Number:/g) ?? []).length, 1, "the importer's own lines are replaced, not repeated");
});

test("a note written before the partNumber property is offered it as an addition and the stamp is unaffected (D-0065)", () => {
  const v = vaultFrom(bom(V1)), path = [...v.keys()].find((k) => k.endsWith("/B-200.md"))!, note = v.get(path)!;
  assert.match(note, /^partNumber: "B-200"$/m);
  const old = new Map(v); old.set(path, note.replace(/^partNumber: .*\n/m, ""));
  const s = scan(old, V1); assert.deepEqual(cats(s), ["PART_NUMBER"]); const it = s.items[0]!; assert.equal(it.kind, "add"); assert.equal(it.edited, false);
  const out = applyBomUpdate(s, { approved: new Set([it.id]), sourceName: "bom2.tsv", runDate: "2026-11-01T09:00:00" }).writes.find((w) => w.path === path)!.content;
  assert.match(out, /^tags: \[\]\npartNumber: "B-200"\n/m); assert.equal(bomOwnedHash(out), bomOwnedHash(note));
  const again = new Map(old); again.set(path, out); assert.deepEqual(scan(again, V1).items, []);
});

test("a note written before bomCategory gets it and bomRole as an addition; a changed value is a change; the stamp is unaffected (D-0072)", () => {
  const v = vaultFrom(bom(V1)), path = [...v.keys()].find((k) => k.endsWith("/B-200.md"))!, note = v.get(path)!;
  assert.match(note, /^bomCategory: /m); assert.match(note, /^bomRole: part$/m);
  const old = new Map(v); old.set(path, note.replace(/^bomCategory: .*\n/m, "").replace(/^bomRole: .*\n/m, ""));
  const s = scan(old, V1); assert.deepEqual(cats(s), ["CATEGORY"]); const it = s.items[0]!; assert.equal(it.kind, "add");
  const out = applyBomUpdate(s, { approved: new Set([it.id]), sourceName: "bom2.tsv", runDate: "2026-11-01T09:00:00" }).writes.find((w) => w.path === path)!.content;
  assert.match(out, /^bomCategory: .+\nbomRole: part$/m); assert.equal(bomOwnedHash(out), bomOwnedHash(note));
  const again = new Map(old); again.set(path, out); assert.deepEqual(scan(again, V1).items, []);
  assert.deepEqual(scan(new Map(v).set(path, note.replace(/^bomRole: .*$/m, "bomRole: unused")), V1).items, [], "a single file never changes a role");
  // D-0204: the file has no category for B-200, so its description-word guess never contests the category the note has
  const ch = new Map(v); ch.set(path, note.replace(/^bomCategory: .*$/m, "bomCategory: Fasteners")); assert.deepEqual(scan(ch, V1).items, []);
});

test("a redline sheet has no dates or part names for some lines: it never clears the dates a line has, and a part it gives no name for keeps its category (D-0074)", () => {
  const RL = ["0", "1", "2", "Structure", "Number", "Name", "CL1", "CL2", "New Rev", "Manufacturer", "Manufacturer Part Number", "Drawing Location", "Line Number", "Quantity", "Unit"];
  const cells = [RL,
    ["0", null, null, "0", "A-100", "ASSY A-100", "-A", "99", null, null, null, null, null, null, null],
    [null, "1", null, "1", "B-200", "PART B-200", "-A", "99", null, null, null, null, "1", "5", "ea"],
    [null, "1", null, "1", "C-300", null, "-A", "99", null, null, null, null, "2", "1", "ea"],
    [null, "1", null, "1", "D-400", "PART D-400", "-A", "99", null, null, null, null, "3", "5", "m"]];
  const grid = cells.map((r) => r.map((c) => (c === null ? null : { v: c })));
  const v = vaultFrom(bom(V1)), ap = [...v.keys()].find((k) => k.endsWith("/A-100.md"))!;
  assert.match(v.get(ap)!, /effectiveFrom = "2019-01-02"/);
  const s = scanBomUpdate(grid as never, opts(v, { sourceName: "rl.xlsx", runDate: "2026-11-01T09:00:00" }));
  assert.ok(s.items.length > 0, "the quantity change is found");
  assert.ok(!s.items.some((i) => /effective(From|To) "[^"]*" → ""/.test(i.summary)), "no item clears an effectivity date");
  assert.ok(!s.items.some((i) => i.category === "CATEGORY"), "no category item from a file that gives no name");
  const out = applyBomUpdate(s, { approved: new Set(s.items.map((i) => i.id)), sourceName: "rl.xlsx", runDate: "2026-11-01T09:00:00" }).writes.find((w) => w.path === ap)!.content;
  assert.match(out, /effectiveFrom = "2019-01-02"/, "the date is still on the line after the update is applied");
});

test("explicit denial blocks approval of a dependent new part without writing", () => {
  const v = vaultFrom(bom(V1)), s = scan(v, [...V1, { p: "A-100", line: "4", c: "E-500" }]);
  const line = s.items.find(i => i.category === "LINE_ADDED")!, part = s.items.find(i => i.category === "NEW_PART")!;
  assert.throws(() => applyBomUpdate(s, { approved: new Set([line.id]), denied: new Set([part.id]), sourceName: "bom2.tsv", runDate: "2026-12-06T12:00:00" }), /required note was denied/);
  assert.throws(() => closeApproval(s, new Set([part.id]), new Set([part.id])), /Conflicting BOM decision/);
  assert.throws(() => closeApproval(s, new Set(["unknown"])), /Unknown BOM decision/);
  const r = applyBomUpdate(s, { approved: new Set(), denied: new Set([part.id]), sourceName: "bom2.tsv", runDate: "2026-12-06T12:00:00" });
  assert.equal(r.writes.length, 1, "only the decision report is written");
  assert.match(r.report, /Denied \| NEW_PART/);
  assert.match(r.report, /Pending \| LINE_ADDED/);
});

test("exported BOM row evidence matches actual planner output without assuming every row applied",()=>{
 const v=vaultFrom(bom(V1)),rows=V1.map(r=>r.line==="1"?{...r,q:"3"}:r);
 const s=scanBomUpdate(parseDelimited(bom(rows)),opts(v,{revisionNotes:true,sourceName:"changed.tsv",runDate:"2026-11-01T09:00:00"}));
 assert.equal(s.result.status,"WRITE_READY");
 const approved=new Set(s.items.map(i=>i.id)),denied=new Set<string>();
 const evidence=bomPackageRowEvidence(s,approved,denied);
 assert.equal(evidence.rows.length,s.result.rowAudit!.length);
 const r=applyBomUpdate(s,{approved,denied,sourceName:"changed.tsv",runDate:"2026-11-01T09:00:00"}),next=new Map(v);
 for(const w of r.writes)next.set(w.path,w.content);
 const actual=reconcileImportEvidence(evidence,next);
 assert.equal(actual.length,evidence.rows.length);
 assert.deepEqual(actual.map(x=>x.row),evidence.rows.map(x=>x.row));
 assert.ok(actual.some(x=>x.status==="by-rule"));
 assert.deepEqual(evidence.decisions.map(x=>x.id).sort(),[...approved].sort());
});


test("record-only description export preserves denied and pending proposals with zero approved writes",()=>{
 const vault=vaultFrom(bom(V1)),before=[...vault],rows=V1.map(r=>r.c==="B-200"?{...r,cname:"RENAMED COMPONENT"}:r);
 const sc=scan(vault,rows),item=sc.items.find(i=>i.category==="DESCRIPTION"&&i.pn==="B-200")!;
 assert.ok(item);
 const grid=parseDelimited(bom(rows)),context={sourceName:"synthetic.tsv",sourceSha256:"a".repeat(64),actor:"pilot",at:"2026-12-08T12:00:00Z",vaultFingerprint:"b".repeat(64),importerVersion:"0.20.68"};
 const pending=bomDescriptionReviewExport(sc,grid,context,new Set(),new Set()),denied=bomDescriptionReviewExport(sc,grid,{...context,at:"2026-12-08T12:01:00Z"},new Set(),new Set([item.id]));
 const a=pending.observations.find(o=>o.proposalId===item.id)!,b=denied.observations.find(o=>o.proposalId===item.id)!;
 assert.equal(a.baseline,item.before);assert.equal(a.observed,"RENAMED COMPONENT");assert.equal(a.decision,"pending");assert.equal(b.decision,"denied");
 assert.equal(a.observationId,b.observationId);assert.notEqual(pending.fingerprint,denied.fingerprint);assert.equal(pending.authorizesWrite,false);
 assert.deepEqual([...vault],before);
 const other=bomDescriptionReviewExport(sc,grid,{...context,sourceSha256:"c".repeat(64)},new Set(),new Set());
 assert.notEqual(other.observations.find(o=>o.proposalId===item.id)!.observationId,a.observationId);
});
test("a category the file gives (a Subtype column) is still offered against a different one in the note (D-0204)", () => {
  const v = vaultFrom(bom(V1)), path = [...v.keys()].find((k) => k.endsWith("/B-200.md"))!, note = v.get(path)!;
  const ch = new Map(v); ch.set(path, note.replace(/^bomCategory: .*$/m, "bomCategory: Fasteners"));
  const text = bom(V1).split("\n").map((l, i) => l + "\t" + (i === 0 ? "Subtype" : l.includes("\tB-200\t") ? "Resistor" : "")).join("\n");
  const s = scanBomUpdate(parseDelimited(text), opts(ch, { sourceName: "bom2.tsv", runDate: "2026-11-01T09:00:00" }));
  const it = s.items.find((i) => i.category === "CATEGORY" && i.path === path)!;
  assert.ok(it, "the file's own category is offered"); assert.equal(it.kind, "change"); assert.match(it.after, /Resistor/);
});

test("D-0205: in revision notes a redline keeps the line dates; a line that differs is offered with a new CL2 value", () => {
  const rev = { revisionNotes: true };
  const v = new Map(buildBom(parseDelimited(bom(V1)), { ...opts(null), dates: true, ...rev }).files.filter((f) => f.path.startsWith("BOM/")).map((f) => [f.path, f.content!] as [string, string]));
  const rn = [...v.entries()].find(([, t]) => /^- BOM revision of: A-100$/m.test(t))!;
  assert.match(rn[1], /effectiveFrom = "2019-01-02"/, "the fixture's revision note has dates");
  const RL = ["0", "1", "2", "Structure", "Number", "Name", "CL1", "CL2", "New Rev", "Manufacturer", "Manufacturer Part Number", "Drawing Location", "Line Number", "Quantity", "Unit"];
  const g = (cl2: string, q: string) => [RL,
    ["0", null, null, "0", "A-100", "ASSY A-100", "-A", cl2, null, null, null, null, null, null, null],
    [null, "1", null, "1", "B-200", "PART B-200", "-A", "99", null, null, null, null, "1", q, "ea"],
    [null, "1", null, "1", "C-300", "PART C-300", "-A", "99", null, null, null, null, "2", "1", "ea"],
    [null, "1", null, "1", "D-400", "PART D-400", "-A", "99", null, null, null, null, "3", "5", "m"]].map((r) => r.map((c) => (c === null ? null : { v: c })));
  const same = scanBomUpdate(g("99", "2") as never, opts(v, { sourceName: "rl.xlsx", runDate: "2026-11-01T09:00:00", ...rev }));
  assert.ok(!same.items.some((i) => i.category === "LINE_CHANGED" && /effective/.test(i.before) && !/effective/.test(i.after)), "no item clears an effectivity date: " + JSON.stringify(same.items.map((i) => i.summary)));
  const cl2 = scanBomUpdate(g("98", "7") as never, opts(v, { sourceName: "rl.xlsx", runDate: "2026-11-01T09:00:00", ...rev }));
  assert.ok(cl2.items.some((i) => i.category === "NEW_CL2"), JSON.stringify(cl2.items.map((i) => i.category)));
  assert.ok(cl2.items.some((i) => i.category === "LINE_CHANGED" && i.kind === "change"), "the quantity change is offered with the new CL2 value");
});

test("BOM structure refresh retains redline working and exported records byte for byte",()=>{
 const rev={revisionNotes:true},v=new Map(buildBom(parseDelimited(bom(V1)),{...opts(null),dates:true,...rev}).files.filter(f=>f.path.startsWith("BOM/")).map(f=>[f.path,f.content!] as [string,string]));
 const [p,original]=[...v].find(([,t])=>/^- BOM revision of: A-100$/m.test(t))!;
 const evidence=["## Redline working copy — RDL-2612-0001","","```mdse-redline",JSON.stringify({kind:"redline-working-copy",flowGuid:"20261208120100000bbbbbbbbbbbbb",copyPath:"Redlines/synthetic.pdf"}),"```","","```mdse-redline-export",JSON.stringify({kind:"redline-export",flowGuid:"20261208120100000ccccccccccccc",exportFile:"A-100/A-100 DWG A RL1.pdf"}),"```"].join("\n");
 const note=original.replace("\n## SysML v2","\n"+evidence+"\n\n## SysML v2");assert.notEqual(note,original);v.set(p,note);
 const rows=V1.map(r=>r.line==="1"?{...r,q:"7"}:r),sc=scan(v,rows,rev);
 const out=applyBomUpdate(sc,{approved:new Set(sc.items.map(i=>i.id)),sourceName:"bom2.tsv",runDate:"2026-11-01T09:00:00",scopes:confirmAll(sc)}).writes.find(w=>w.path===p);
 assert.ok(out,"fixture must exercise a real BOM update");assert.ok(out.content.includes(evidence),"redline evidence must survive unchanged");
 assert.equal(MDSE.parse(out.content).meta.uid,MDSE.parse(note).meta.uid);
});

test("partial revision input cannot automatically replace existing structure; review retains before and after",()=>{
 const rev={revisionNotes:true},v=new Map(buildBom(parseDelimited(bom(V1)),{...opts(null),...rev}).files.filter(f=>f.path.startsWith("BOM/")).map(f=>[f.path,f.content] as [string,string]));
 const partial=[{...V1[0]!,q:"7"}],sc=scan(v,partial,rev);
 const changed=sc.items.find(i=>i.category==="LINE_CHANGED"&&i.pn==="A-100")!;
 const missing=sc.items.filter(i=>i.category==="LINE_REMOVED"&&i.pn==="A-100");
 assert.ok(changed);assert.equal(missing.length,2);
 assert.ok([changed,...missing].every(i=>!i.latest&&isReviewKind(i)));
 assert.equal(isReviewKind({...changed,latest:true}),true,"legacy metadata cannot authorize replacement");
 const automatic=new Set(sc.items.filter(i=>i.kind==="add").map(i=>i.id));
 const applied=applyBomUpdate(sc,{approved:automatic,sourceName:"partial.tsv",runDate:"2026-11-01T09:00:00"});
 assert.ok(!applied.applied.some(i=>i.category==="LINE_CHANGED"||i.category==="LINE_REMOVED"));
 const reviews=bomReviewItems(sc,new Set());
 assert.ok(reviews.some(i=>i.field.startsWith("LINE_CHANGED")&&i.previous===changed.before&&i.imported===changed.after));
 assert.ok(reviews.some(i=>i.field.startsWith("LINE_REMOVED")&&i.previous!==null&&i.imported===null));
 const before=v.get(changed.path)!;
 const after=applied.writes.find(w=>w.path===changed.path)?.content??before;
 assert.equal(MDSE.extractSysml(after),MDSE.extractSysml(before));
});

test("explicit BOM ownership is fail-closed; absence preserves legacy ownership",()=>{
 const n=(s:string)=>"---\nuid: synthetic\n"+s+"\n---\n# note\n";
 assert.deepEqual([...bomOwnsOf(n("description: example"))],["facts","structure"]);
 for(const declaration of ["bomOwns: []","bomOwns: null","bomOwns: [invalid]","bomOwns: [facts, facts]","bomOwns: [facts]\nbomOwns: [structure]","bomOwns:\n  - facts"])assert.equal(bomOwnsOf(n(declaration)).size,0,declaration);
 assert.deepEqual([...bomOwnsOf(n("bomOwns: [structure]"))],["structure"]);
});
test("revision-aware BOM updates respect facts, structure and fully model-owned notes",()=>{
 const rev={revisionNotes:true},seed=new Map(buildBom(parseDelimited(bom(V1)),{...opts(null),...rev}).files.filter(f=>f.path.startsWith("BOM/")).map(f=>[f.path,f.content] as [string,string]));
 const [path,old]=[...seed].find(([,t])=>/^- BOM revision of: A-100$/m.test(t))!;
 const rows=V1.map(r=>r.line==="1"?{...r,q:"7",pname:"REVISED SYNTHETIC ASSEMBLY"}:r);
 for(const owner of ["[facts]","[structure]","[]","null"]){
   const v=new Map(seed);v.set(path,old.replace(/^---\n/,"---\nbomOwns: "+owner+"\n"));
   const sc=scan(v,rows,rev),items=sc.items.filter(i=>i.path===path);
   if(owner!=="[structure]")assert.ok(!items.some(i=>/^LINE_/.test(i.category)),owner);
   if(owner!=="[facts]")assert.ok(!items.some(i=>i.category==="DESCRIPTION"),owner);
   assert.ok(sc.holds.some(h=>h.path===path&&h.code==="NOT_OWNED"),owner);
   if(owner==="[]"||owner==="null")assert.equal(items.length,0);
   const ap=applyBomUpdate(sc,{approved:new Set(sc.items.map(i=>i.id)),sourceName:"synthetic.tsv",runDate:"2026-12-17T10:00:00",scopes:confirmAll(sc)});
   const after=ap.writes.find(w=>w.path===path)?.content??v.get(path)!;
   if(owner!=="[structure]")assert.equal(MDSE.extractSysml(after),MDSE.extractSysml(v.get(path)!));
   if(owner==="[]"||owner==="null")assert.equal(after,v.get(path)!);
 }
});
test("revision apply rejects a proposal whose retained ownership no longer grants the area",()=>{
 const rev={revisionNotes:true},v=new Map(buildBom(parseDelimited(bom(V1)),{...opts(null),...rev}).files.filter(f=>f.path.startsWith("BOM/")).map(f=>[f.path,f.content] as [string,string]));
 const sc=scan(v,V1.map(r=>r.line==="1"?{...r,q:"7"}:r),rev),it=sc.items.find(i=>i.category==="LINE_CHANGED")!;
 assert.ok(it);
 sc.current.set(it.path,sc.current.get(it.path)!.replace(/^---\n/,"---\nbomOwns: [facts]\n"));
 assert.throws(()=>applyBomUpdate(sc,{approved:new Set([it.id]),sourceName:"synthetic.tsv",runDate:"2026-12-17T10:00:00"}),/BOM ownership/);
});

test("scope review pins one existing revision, exact members and source rows without permission to write",()=>{
 const rev={revisionNotes:true},v=new Map(buildBom(parseDelimited(bom(V1)),{...opts(null),...rev}).files.filter(f=>f.path.startsWith("BOM/")).map(f=>[f.path,f.content] as [string,string]));
 const rows=[{...V1[0]!,q:"7"}],grid=parseDelimited(bom(rows)),sc=scan(v,rows,rev);
 const targets=bomScopeTargets(sc);assert.equal(targets.length,1);
 const t=targets[0]!,context={sourceName:"synthetic.tsv",sourceSha256:"a".repeat(64),gridSha256:sha256Text(JSON.stringify(grid)),sheet:null,vaultFingerprint:"b".repeat(64),actor:"syntheticuser",at:"2026-12-18T08:00:00Z",importerVersion:"0.20.107"};
 const before=[...v],report=bomScopeReviewExport(sc,grid,context,t.path,"partial",t.label,"Partial supplier observation");
 assert.equal(report.authorizesWrite,false);assert.equal(report.authenticatedApproval,false);assert.equal(report.assessment,"partial");
 assert.equal(report.target.uid,t.uid);assert.equal(report.baselineNoteSha256,sha256Text(v.get(t.path)!));
 assert.equal(report.existingMembers.length,3);assert.equal(report.proposedMembers.length,1);assert.equal(report.sourceRows.length,1);
 assert.equal(report.proposals.filter(p=>p.category==="LINE_REMOVED").length,2);
 assert.deepEqual([...v],before);
 assert.throws(()=>bomScopeReviewExport(sc,grid,context,t.path,"complete","wrong","reason"),/Confirm the exact/);
 assert.throws(()=>bomScopeReviewExport(sc,parseDelimited(bom(V1)),context,t.path,"complete",t.label,"reason"),/changed scope source/);
 assert.throws(()=>bomScopeReviewExport(sc,grid,context,t.path,"complete",t.label," "),/justification/);
 const asserted=bomScopeReviewExport(sc,grid,context,t.path,"complete",t.label,"Confirmed source scope outside tool");
 assert.ok(["held","asserted-complete-unverified"].includes(asserted.assessment));assert.equal(asserted.authorizesWrite,false);
 sc.result.rowAudit![1]!.disposition="rejected";
 assert.equal(bomScopeReviewExport(sc,grid,context,t.path,"complete",t.label,"reason").assessment,"held");
 sc.result.rowAudit!.pop();
 assert.throws(()=>bomScopeReviewExport(sc,grid,context,t.path,"complete",t.label,"reason"),/row coverage/);
});


test("quantity preview targets exact existing line, preserves other note bytes and never applies",()=>{
 const rev={revisionNotes:true},v=new Map(buildBom(parseDelimited(bom(V1)),{...opts(null),...rev}).files.filter(f=>f.path.startsWith("BOM/")).map(f=>[f.path,f.content] as [string,string]));
 const rows=V1.map(r=>r.line==="1"?{...r,q:"7"}:r.line==="3"?{...r,q:"6.25"}:r),sc=scan(v,rows,rev);
 const changes=sc.items.filter(i=>i.category==="LINE_CHANGED");
 assert.equal(changes.length,2);
 for(const it of changes){
  const old=v.get(it.path)!,p=previewBomQuantityChange(sc,it.path,it.id,old);
  assert.equal(p.status,"preview",p.status==="held"?p.reason:"");
  if(p.status!=="preview")throw Error("unexpected hold");
  assert.equal(p.authorizesWrite,false);assert.equal(p.independentPreview,true);
  assert.equal(p.mode,it.key==="usage:1"?"count":"measured");
  assert.equal(p.newValue,it.key==="usage:1"?"7":"6.25");
  assert.equal(p.candidateNoteSha256,sha256Text(old.replace(p.before,()=>p.after)));
  assert.equal(p.baselineNoteSha256,sha256Text(old));
  assert.equal(previewBomQuantityChange(sc,it.path,it.id,old+"\n").status,"held");
  assert.equal(v.get(it.path),old);
 }
});
test("quantity preview holds pin changes, unit changes, missing rows, duplicates and unsupported removals",()=>{
 const rev={revisionNotes:true},v=new Map(buildBom(parseDelimited(bom(V1)),{...opts(null),...rev}).files.filter(f=>f.path.startsWith("BOM/")).map(f=>[f.path,f.content] as [string,string]));
 for(const rows of [V1.map(r=>r.line==="1"?{...r,cr:"-B99",q:"7"}:r),V1.map(r=>r.line==="3"?{...r,u:"mm",q:"7"}:r),V1.slice(0,1)]){
  const sc=scan(v,rows,rev),it=sc.items.find(i=>i.category==="LINE_CHANGED"||i.category==="LINE_REMOVED")!;
  assert.ok(it);assert.equal(previewBomQuantityChange(sc,it.path,it.id,v.get(it.path)!).status,"held");
 }
 const sc=scan(v,V1.map(r=>r.line==="1"?{...r,q:"7"}:r),rev),it=sc.items.find(i=>i.category==="LINE_CHANGED")!,old=v.get(it.path)!;
 const original=sc.result.rowAudit!;sc.result.rowAudit=original.filter(r=>r.target!==it.path);
 assert.equal(previewBomQuantityChange(sc,it.path,it.id,old).status,"held");
 sc.result.rowAudit=original;
 sc.current.set(it.path,old.replace(it.before,()=>it.before+"\n"+it.before));
 assert.equal(previewBomQuantityChange(sc,it.path,it.id,sc.current.get(it.path)!).status,"held");
});

test("DEC-043: a file confirmed complete changes and removes lines of that revision, keeps the earlier lines, and a repeat scan is clean",()=>{
 const rev={revisionNotes:true},v=revVault(V1),rows:R[]=[{...V1[0]!,q:"7"},V1[2]!],sc=scan(v,rows,rev),scopes=confirmAll(sc);
 assert.equal(scopes.length,1);assert.deepEqual([scopes[0]!.pn,scopes[0]!.changed,scopes[0]!.removed],["A-100",1,1]);
 const path=scopes[0]!.path,lines=sc.items.filter(isScopeLine),old=v.get(path)!;
 assert.match(lines.find(i=>i.category==="LINE_CHANGED")!.summary,/\(quantity "2" → "7"\)$/,"the person sees what changes");
 // review bullets from earlier imports: those of the applied lines close, another one stays
 v.set(path,old.replace("\n## SysML v2","\n> [!flagConflict] Import IMP-261201-100000-patexample: 3 value(s) to review\n> Source: `old.tsv`. Not changed by the import; resolve in the Workbench review.\n"+lines.map(i=>"> - "+i.category+" "+i.key+": `x` → `y`").join("\n")+"\n> - DESCRIPTION: `a` → `b`\n\n\n\n## SysML v2"));
 const s2=scan(v,rows,rev),r=applyBomUpdate(s2,{approved:new Set(s2.items.map(i=>i.id)),sourceName:"bom2.tsv",runDate:"2026-11-01T09:00:00",scopes:confirmAll(s2)}),note=r.writes.find(w=>w.path===path)!.content!;
 const sysml=MDSE.extractSysml(note)!;assert.match(sysml,/\[7\]/);assert.doesNotMatch(sysml,/C_300/);
 for(const i of lines)assert.ok(note.includes("previous member: "+JSON.stringify(i.before)),"the earlier line stays in the note");
 assert.match(note,/file confirmed complete for A-100 \| -A by syntheticuser/);
 assert.match(note,/patexample: 1 value\(s\) to review/);assert.match(note,/> - DESCRIPTION: /);assert.doesNotMatch(note,/> - LINE_/);
 assert.equal(MDSE.parse(note).meta.uid,MDSE.parse(old).meta.uid);
 assert.deepEqual(bomReviewItems(s2,new Set(),undefined,new Set(r.applied.map(i=>i.id))).filter(i=>i.field.startsWith("LINE_")),[]);
 const after=new Map(v);for(const w of r.writes)if(after.has(w.path)||w.path.startsWith("BOM/"))after.set(w.path,w.content!);
 assert.deepEqual(scan(after,rows,rev).items.filter(i=>/^LINE_/.test(i.category)),[]);
});
test("DEC-043: without the exact confirmation no line is changed or removed",()=>{
 const rev={revisionNotes:true},v=revVault(V1),sc=scan(v,[{...V1[0]!,q:"7"}],rev),good=confirmAll(sc)[0]!,run=(scopes?:any[])=>()=>applyBomUpdate(sc,{approved:new Set(sc.items.map(i=>i.id)),sourceName:"x.tsv",runDate:"2026-11-01T09:00:00",...(scopes?{scopes}:{})});
 assert.throws(run(),/need a confirmation/);assert.throws(run([{...good,path:"BOM/other.md"}]),/need a confirmation/);
 for(const bad of [{uid:"x"},{pn:"Z"},{revision:"-B"},{statement:"ok"},{baselineNoteSha256:"0".repeat(64)}])assert.throws(run([{...good,...bad}]),/does not match/);
 assert.doesNotThrow(run([good]));
 const id=sc.items.find(i=>i.category==="LINE_CHANGED")!.id;assert.deepEqual(usedBomScopes(sc,[good],new Set([id])).map(c=>[c.changed,c.removed]),[[1,0]]);assert.deepEqual(usedBomScopes(sc,[good],new Set()),[]);
});
test("DEC-043: redline, older, held and unread sources cannot be confirmed; another assembly's bad row does not block",()=>{
 const rev={revisionNotes:true},v=revVault(V1),target=(s:ReturnType<typeof scan>)=>s.items.find(isScopeLine)!.path;
 const older=scan(v,V1.map(r=>({...r,pr:"-A98",...(r.line==="1"?{q:"7"}:{})})),rev);
 assert.match(bomScopeBlocks(older,target(older)).join(),/file is older/);assert.throws(()=>confirmAll(older),/file is older/);
 const dup=scan(v,[...V1.slice(0,2),{...V1[0]!,q:"9"}],rev);assert.match(bomScopeBlocks(dup,target(dup)).join(),/could not be used/);
 const other=scan(v,[...V1.slice(0,2),{p:"Z-900",line:"1",c:"B-200",q:"1"},{p:"Z-900",line:"1",c:"B-200",q:"2"}],rev);
 assert.ok(other.result.rowAudit!.some(a=>a.disposition==="held"));assert.deepEqual(bomScopeBlocks(other,target(other)),[]);
 const sc=scan(v,V1.slice(0,1),rev),p=target(sc);assert.deepEqual(bomScopeBlocks(sc,p),[]);
 sc.result.summary.layout="redline" as never;assert.match(bomScopeBlocks(sc,p).join(),/redline/);sc.result.summary.layout="flat" as never;
 sc.result.rowAudit!.push({row:99,disposition:"rejected",reason:"no parent"});assert.match(bomScopeBlocks(sc,p).join(),/99/);sc.result.rowAudit!.pop();
 sc.holds.push({code:"CONFLICT",path:p,pn:"A-100",message:"held."});assert.match(bomScopeBlocks(sc,p).join(),/unresolved import holds/);
});
