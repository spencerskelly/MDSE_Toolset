import test from "node:test";
import assert from "node:assert/strict";
import { bomReviewItems, addImportReviewFlags, reviewBullet, isReviewKind } from "../src/bom_review.ts";
const item = (id: string, kind: "add" | "change" | "remove", extra = {}) => ({ id, kind, category: "DESCRIPTION", path: "BOM/A.md", pn: "A", summary: "A: description", before: "RES 10K", after: "RES 10K 1%", key: "", edited: false, ...extra });
const scan = (items: any[], holds: any[] = []) => ({ items, holds, unchanged: 0, result: {} as any, generated: new Map([["BOM/B.md", "generated B"]]), current: new Map(), replaced: new Map() }) as any;
test("changes and removals are review items unless denied; additions are not; review holds are included", () => {
  const s = scan([item("u1", "change"), item("u2", "add"), item("u3", "remove", { edited: true }), item("u4", "change", { baseUnknown: true })], [{ code: "CONFLICT", path: "BOM/B.md", pn: "B", message: "layout" }, { code: "OLDER_IN_FILE", path: "BOM/C.md", pn: "C", message: "older" }]);
  const r = bomReviewItems(s, new Set(["u4"]));
  assert.deepEqual(r.map((x) => [x.path, x.field, x.previousSource]), [["BOM/A.md", "DESCRIPTION", "earlier-import"], ["BOM/A.md", "DESCRIPTION", "edited"], ["BOM/B.md", "CONFLICT", "unknown"]]);
  assert.equal(r[2]!.imported, "generated B");
  assert.equal(isReviewKind(item("x", "add") as any), false);
});
test("one flag per note per import; an item already open is not added again, so a re-import changes nothing", () => {
  const note = "---\nuid: 1\n---\n# A\n\n\n\n## Source: EA\n\n- BOM source: x\n";
  const r = bomReviewItems(scan([item("u1", "change")]), new Set());
  const first = addImportReviewFlags([], new Map([["BOM/A.md", note]]), r, "IMP-261209-231500-spencerkelly", "T.xlsx");
  assert.equal(first.writes.length, 1); assert.equal(first.added.length, 1);
  const text = first.writes[0]!.content;
  assert.match(text, /> \[!flagConflict\] Import IMP-261209-231500-spencerkelly: 1 value\(s\) to review/);
  assert.ok(text.includes(reviewBullet(r[0]!))); assert.ok(text.indexOf("flagConflict") < text.indexOf("## Source: EA"));
  const again = addImportReviewFlags([], new Map([["BOM/A.md", text]]), r, "IMP-261210-080000-spencerkelly", "T.xlsx");
  assert.equal(again.writes.length, 0); assert.equal(again.added.length, 0);
  const withWrite = addImportReviewFlags([{ path: "BOM/A.md", content: note + "added\n" }], new Map(), r, "IMP-261209-231500-spencerkelly", "T.xlsx");
  assert.equal(withWrite.writes.length, 1); assert.ok(withWrite.writes[0]!.content.includes("added") && withWrite.writes[0]!.content.includes("flagConflict"));
});
test("item 10: with import records, the existing value is an earlier import only when it equals the last imported value", async () => {
  const { lastImportedValues, importedValueKey } = await import("../../core/src/import_receipt.ts");
  const rec = (id: string, at: string, entries: any[]) => ({ schema: 3, importId: id, actor: "spencerkelly", at, tool: "t", vaultMode: "sharepoint", sources: [], written: [], held: [], entries }) as any;
  const e = (action: string, imported: string | null, field = "DESCRIPTION") => ({ path: "BOM/A.md", uid: null, field, action, previous: null, imported, previousSource: null, at: null, detail: "" });
  const h = lastImportedValues([rec("IMP-261210-090000-spencerkelly", "2026-12-10T09:00:00-08:00", [e("review", "RES 10K")]), rec("IMP-261209-090000-spencerkelly", "2026-12-09T09:00:00-08:00", [e("added", "RES 1K"), e("not-written", "X", "PART")])]);
  assert.equal(h.get(importedValueKey("BOM/A.md", "DESCRIPTION")), "RES 10K", "the later record wins");
  assert.equal(h.has(importedValueKey("BOM/A.md", "PART")), false, "not-written values never count");
  // the note was edited by a person (stamp mismatch) but its value is what the last import offered and was accepted: earlier import
  assert.equal(bomReviewItems(scan([item("u1", "change", { edited: true })]), new Set(), h)[0]!.previousSource, "earlier-import");
  // the stamp matches but the value differs from the last import: a person changed it
  const other = new Map([[importedValueKey("BOM/A.md", "DESCRIPTION"), "RES 22K"]]);
  assert.equal(bomReviewItems(scan([item("u1", "change")]), new Set(), other)[0]!.previousSource, "edited");
  // no record for the field: the stamp decides
  assert.equal(bomReviewItems(scan([item("u1", "change", { baseUnknown: true })]), new Set(), new Map())[0]!.previousSource, "unknown");
});
test("item 14: long values that start alike are different bullets; bullets written before 0.20.88 are still recognised; the callout goes before the managed sections", async () => {
  const { legacyReviewBullet, reviewBulletOpen, addReviewCallout } = await import("../src/bom_review.ts");
  const head = "part def Charger {\n  attribute ratedPower : Real = 3000;\n  attribute ratedVoltage : Real = 48;\n  attribute";
  const a = { path: "M.md", field: "sysml", previous: head + " x = 1; }", imported: head + " x = 2; }", previousSource: null, detail: "" } as const;
  const b = { ...a, imported: head + " x = 3; }" };
  assert.notEqual(reviewBullet(a), reviewBullet(b));
  assert.match(reviewBullet(a), /\.\.\. #[0-9a-f]{8}`/);
  assert.ok(reviewBulletOpen("x\n" + legacyReviewBullet(a) + "\n", a), "an old-form bullet is still an open item");
  const note = "---\nid: M\n---\n# M\n\nEngineer text.\n\n\n\n## SysML v2\n\n```sysml\n```\n\n\n\n## Source: EA\n\n- x\n";
  const r = addReviewCallout(note, [a, a], "IMP-261210-110000-spencerkelly", "m.qeax");
  assert.equal(r.added.length, 1, "duplicates in one run are listed once");
  assert.ok(r.text.indexOf("[!flagConflict]") > r.text.indexOf("Engineer text.") && r.text.indexOf("[!flagConflict]") < r.text.indexOf("## SysML v2"));
  assert.equal(addReviewCallout(r.text, [a], "IMP-261210-120000-spencerkelly", "m.qeax").added.length, 0, "an open item is not listed again");
});
