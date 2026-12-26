import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { deflateRawSync } from "node:zlib";
import MDSE from "../../core/src/mdse_core.js";
import { bomProductLine, bomClassify, bomTypeOfCategory, DEFAULT_PRODUCT_LINES, CATEGORY_RULES_PATH, DEFAULT_CATEGORY_RULES, renderCategoryRules, parseCategoryRules, bomNamedCategory, bomCategoryOf } from "../src/bom_category.ts";
import { buildBom, parseDelimited, detectLayout, parseBom, bomRevCompare, bomRevSchemeProblems, bomUnit, bomDate } from "../src/bom.ts";
import { bomOwnedHash } from "../../core/src/bom_own.ts";
import type { Grid } from "../src/bom.ts";
import { sha256Text } from "../src/sha256.ts";
import { ROOT } from "./harness.ts";
import { readFileSync } from "node:fs";

const require = createRequire(import.meta.url);
const { readXlsx } = require("../src/xlsx_reader.js");
const classes = JSON.parse(readFileSync(ROOT + "tools/core/src/classes.json", "utf8"));

const FLAT_HEAD = "Parent Part Number\tParent CL1\tParent CL2\tParent Part Name\tParent Source\tParent State\tLinenumber\tChild Part Number\tChild CL1\tChild CL2\tChild Name\tChild Source\tChild State\tSSC\tReference Designator\tCild Notes\tFrom\tTO\tAmount\tUnit\tParentCL1CL2";
const FLAT_ROWS = [
  "85001-002\t-N\t99\tCABLE ASSY SENSOR LEAD 5.00IN DEMOSTN\tbuy\tPRODUCTIONPREPARATION\t1\t85003\t-0\t99\tCONNECTOR HOUSING WIRE WIRE SHROUD 2PIN\tbuy\tPRODUCTIONPREPARATION\t\t\t\t2/Jan/19\t\t1\tea\t85001-002-N99",
  "85001-002\t-N\t99\tCABLE ASSY SENSOR LEAD 5.00IN DEMOSTN\tbuy\tPRODUCTIONPREPARATION\t3\t85007\t-0\t99\tCONTACT CRIMP FEM 20AWG DEMO\tbuy\tPRODUCTIONPREPARATION\t\t\t\t2/Jan/19\t\t2\tea\t85001-002-N99",
  "85001-002\t-N\t99\tCABLE ASSY SENSOR LEAD 5.00IN DEMOSTN\tbuy\tPRODUCTIONPREPARATION\t4\t85008-006-M\t-0\t01\tWIRE 20AWG RED DEMO\tbuy\tPRODUCTIONPREPARATION\t\t\t\t2/Jan/19\t\t0.559\tM\t85001-002-N99",
  "85001-002\t-N\t99\tCABLE ASSY SENSOR LEAD 5.00IN DEMOSTN\tbuy\tPRODUCTIONPREPARATION\t6\t85009-M\t-0\t99\tADHESIVE EPOxY DEMO GRAY\tbuy\tPRODUCTIONPREPARATION\t\t\t\t2/Jan/19\t\t0.887\tML\t85001-002-N99",
  "85001-002\t-N\t99\tCABLE ASSY SENSOR LEAD 5.00IN DEMOSTN\tbuy\tPRODUCTIONPREPARATION\t1001\t85001-91\t-M\t99\tDWG CABLE ASSY SENSOR LEAD DEMOSTN\tbuy\tPRODUCTIONPREPARATION\t\t\t\t2/Jan/19\t\t0\tea\t85001-002-N99",
  "85010-001\t-D\t99\tPCBA GREEN LED DEMOLAMP\tbuy\tPRODUCTIONPREPARATION\t1\t85011\t-B\t99\tASSY MICROCONTROLLER DEMOLAMP\tbuy\tPRODUCTIONPREPARATION\t\tU3\t\t2/Jan/19\t\t1\tea\t85010-001-D99",
  // the assembly 85011 has its own lines at revision -C99, but 85010-001 pins -B99: BOM-012
  "85011\t-C\t99\tASSY MICROCONTROLLER DEMOLAMP\tbuy\tPRODUCTIONPREPARATION\t1\t85003\t-0\t99\tCONNECTOR HOUSING WIRE WIRE SHROUD 2PIN\tbuy\tPRODUCTIONPREPARATION\t\t\t\t2/Jan/19\t\t1\tea\t85011-C99",
];
const flatText = [FLAT_HEAD, ...FLAT_ROWS].join("\n");
const baseOpts = { sourceName: "bom.tsv", fingerprint: "a".repeat(64), runDate: "2026-10-20T10:00:00", authorCode: "skellyspencer", classes, existing: null, pending: [] as Array<[string, string]> };
const byTitle = (files: Array<{ path: string; content: string }>, pn: string) => files.find((f) => f.path.startsWith("BOM/") && f.path.endsWith("/" + pn + ".md"))!;

test("flat BOM: one note per part number, parent-owned usages, pinned revision, units kept", () => {
  const r = buildBom(parseDelimited(flatText), baseOpts);
  assert.equal(r.status, "WRITE_READY");
  const notes = r.files.filter((f) => f.path.startsWith("BOM/")), pns = notes.map((f) => /BOM Part Number: (.+)/.exec(f.content)![1]).sort();
  assert.deepEqual(pns, ["85001-002", "85001-91", "85003", "85007", "85008-006-M", "85009-M", "85010-001", "85011"]);   // 85003 once, however many parents
  const a = byTitle(r.files, "85001-002").content;
  assert.match(a, /^type: Object$/m); assert.match(a, /^subtype: part$/m); assert.match(a, /^id: OBJ-\d{5}$/m); assert.match(a, /^uid: \d{17}skellyspencer$/m);
  assert.match(a, /attribute revision = "-N99";/);
  assert.match(a, /part connectorHousingWireWireShroud2pin : OBJ_\d{5}::P_85003 \{\n\s+attribute line = 1;\n\s+attribute childRevision = "-099";/);
  assert.match(a, /: OBJ_\d{5}::P_85007 \[2\] \{/);                                       // discrete count -> multiplicity
  assert.match(a, /attribute quantity = 0\.559;\n\s+attribute unit = "m";/);              // measured -> quantity + raw unit
  assert.match(a, /attribute unit = "mL";/);                                              // case kept
  assert.doesNotMatch(a, /85001-91 \{|P_85001_91/);                                       // drawing line is not a usage
  assert.doesNotMatch(a, /^(hasPart|references):/m, "relationships are SysML text, not YAML (BOM-025)");
  const dwg = byTitle(r.files, "85001-91").content; assert.match(dwg, /^type: Document$/m); assert.match(dwg, /item def D_85001_91;/);
  assert.match(a, /ref item \w+ : DOC_\d{5}::D_85001_91;/);                              // the drawing is a SysML reference usage
  // leading zeros survive
  assert.match(byTitle(r.files, "85003").content, /BOM Part Number: 85003/);
  assert.equal(r.summary.drawings, 1);
});

test("pinned child revision that is not the child's latest: flagConflict on the parent, older users listed on the child (BOM-011/012)", () => {
  const r = buildBom(parseDelimited(flatText), baseOpts);
  const parent = byTitle(r.files, "85010-001").content, child = byTitle(r.files, "85011").content;
  assert.doesNotMatch(parent, /\[!flag/, "D-0098: no flag; the latest revision is always the one the property shows");
  assert.match(parent, /attribute childRevision = "-C99";/); assert.match(parent, /\*\*Older revision usages\*\*/); assert.match(parent, /called at revision "-B99"/);
  assert.doesNotMatch(child, /older revision|85010-001/, "a child note names no assembly above it (D-0063)");
  assert.match(child, /attribute revision = "-C99";/);                                    // latest wins the properties (BOM-007)
  assert.equal(r.summary.conflicts, 0);
});

test("explicit BOM CURRENT designation selects authoritative revision and consolidates pinned usage", () => {
  const withCurrent = flatText.replace("85011\t-C\t99\tASSY MICROCONTROLLER DEMOLAMP\tbuy\tPRODUCTIONPREPARATION", "85011\t-C\t99\tASSY MICROCONTROLLER DEMOLAMP\tbuy\tCURRENT");
  const r = buildBom(parseDelimited(withCurrent), baseOpts);
  const parent = byTitle(r.files, "85010-001").content;
  assert.match(parent, /^noteReview: \["\[\[Old Revision Usage\]\]"\]$/m);
  assert.match(parent, /\*\*Older revision usages\*\*/);
  assert.doesNotMatch(parent, /\[!flagConflict\] Pins 85011/);
  assert.equal(r.summary.conflicts, 0);
  const index = r.files.find((f) => f.path === "99_System/11_Import/Old Revision Usage.md");
  assert.ok(index);
  assert.match(index.content, /\[\[85010-001\]\]/);
  assert.match(index.content, /85011 pinned "-B99"/);
});

test("the latest revision is the highest by revision order, and the part is imported with the other revisions named (D-0047)", () => {
  const extra = "85005\t-C\t99\tTANK\tbuy\tP\t1\t85012\t-0\t99\tTANK EXP\tbuy\tP\t\t\t\t\t\t1\tea\t85005-C99\n85006\t-C\t99\tTANK2\tbuy\tP\t1\t85012\tA\t01\tTANK EXP\tbuy\tP\t\t\t\t\t\t1\tea\t85006-C99";
  const r = buildBom(parseDelimited(flatText + "\n" + extra), baseOpts);
  const t = byTitle(r.files, "85012").content;
  assert.match(t, /attribute revision = "A01";/);                                           // the placeholder -099 ranks below a real revision
  assert.match(t, /Revisions in the BOM: "-099", "A01"; the latest is "A01"/);
  assert.match(byTitle(r.files, "85005").content, /called at revision "-099"/);       // the assembly that pins the placeholder lists it as an older revision (D-0098)
  assert.ok(r.findings.some((f) => f.code === "REV_SELECTION" && f.message.startsWith("85012")));
  assert.equal(r.summary.skippedParts, 0);
  assert.deepEqual([["-099", "A01"], ["A01", "B02"], ["-V01", "-V02"], ["A02", "A10"], ["Z99", "A01"]].map(([a, b]) => bomRevCompare(a!, b!)), [-1, -1, -1, -1, -1]);
});

test("units are standard, ZST is dropped, dates are YYYY-MM-dd text, states are not written, the description is YAML (D-0047)", () => {
  assert.deepEqual(["ea", "Piece", "Piece (ZST)", "M", "Meter", "Milliliters", "ML", "ZST", "Null", "x", "Furlong"].map((u) => bomUnit(u).unit), ["ea", "ea", "ea", "m", "m", "mL", "mL", "", "", "", "Furlong"]);
  assert.equal(bomUnit("Furlong").known, false);
  assert.deepEqual(["2/Jan/19", "10/Mrz/24", "4/Nov/21", "2024-03-10", "n/a"].map(bomDate), ["2019-01-02", "2024-03-10", "2021-11-04", "2024-03-10", "n/a"]);
  const a = byTitle(buildBom(parseDelimited(flatText), baseOpts).files, "85001-002").content;
  assert.doesNotMatch(a, /lifecycleState|PRODUCTIONPREPARATION/);
  assert.match(a, /^description: CABLE ASSY SENSOR LEAD 5\.00IN DEMOSTN$/m);
  assert.match(a, /attribute effectiveFrom = "2019-01-02";/, "D-0172 (BOM-045): dates are imported by default");
  assert.doesNotMatch(byTitle(buildBom(parseDelimited(flatText), { ...baseOpts, dates: false }).files, "85001-002").content, /effectiveFrom|effectiveTo/, "...and left out when asked");
});

test("a line that appears twice in one assembly keeps the first and flags the other with flagValue (D-0047)", () => {
  const second = FLAT_ROWS[2]!.replace("\t0.559\t", "\t0.700\t");
  const r = buildBom(parseDelimited([FLAT_HEAD, ...FLAT_ROWS, second].join("\n")), baseOpts);
  const a = byTitle(r.files, "85001-002").content;
  assert.match(a, /attribute quantity = 0\.559;/); assert.doesNotMatch(a, /attribute quantity = 0\.7;/);
  assert.match(a, /> \[!flagValue\] Line 4 has two sets of values/); assert.match(a, /quantity 0\.700 m/);
  assert.ok(r.findings.some((f) => f.code === "DUP_LINE" && f.level === "warn"));
  const same = buildBom(parseDelimited([FLAT_HEAD, ...FLAT_ROWS, FLAT_ROWS[2]!].join("\n")), baseOpts);
  assert.ok(!same.findings.some((f) => f.code === "DUP_LINE"), "an identical repeat is dropped silently");
});

test("D-0098: an exact repeat of a line is dropped even when its dates differ; the same child at another revision is history, not a flag", () => {
  const dup = FLAT_ROWS[2]!.replace("2/Jan/19", "5/Mar/20");                                    // same child, revision, quantity, unit: only the date differs
  const r1 = buildBom(parseDelimited([FLAT_HEAD, ...FLAT_ROWS, dup].join("\n")), baseOpts);
  assert.ok(!r1.findings.some((f) => f.code === "DUP_LINE"));
  assert.ok(r1.findings.some((f) => f.code === "DUP_LINE_IDENTICAL" && /^1 repeated line/.test(f.message)));
  assert.doesNotMatch(byTitle(r1.files, "85001-002").content, /\[!flag/);
  // 85010-001 line 1 uses 85011 at -B99 and again at -A99 with other dates; 85011's latest is -C99
  const hist = FLAT_ROWS[5]!.replace("\t-B\t99\t", "\t-A\t99\t").replace("2/Jan/19", "1/Jan/18");
  const r2 = buildBom(parseDelimited([FLAT_HEAD, ...FLAT_ROWS, hist].join("\n")), baseOpts), p = byTitle(r2.files, "85010-001").content;
  assert.ok(!r2.findings.some((f) => f.code === "DUP_LINE")); assert.ok(r2.findings.some((f) => f.code === "DUP_LINE_REVISIONS"));
  assert.doesNotMatch(p, /\[!flag/, "no flag");
  assert.equal(p.match(/attribute childRevision = /g)!.length, 1); assert.match(p, /attribute childRevision = "-C99";/, "the property is the latest revision");
  assert.match(p, /called at revision "-B99"/); assert.match(p, /called at revision [^;]*"-A99"/);                    // older revisions in use are listed in the assembly's body
  // quantity differing is still a real conflict, and the callout shows the dates (D-0172, BOM-024)
  const q = buildBom(parseDelimited([FLAT_HEAD, ...FLAT_ROWS, FLAT_ROWS[2]!.replace("\t0.559\t", "\t0.700\t")].join("\n")), baseOpts);
  assert.match(byTitle(q.files, "85001-002").content, /\[!flagValue\]/); assert.match(byTitle(q.files, "85001-002").content, /, from 2019-01-02/);
});

test("blank part number + manufacturer part number is an alternate of the line above, not a part", () => {
  const head = "Parent Part Number\tParent CL1\tParent CL2\tParent Part Name\tLinenumber\tChild Part Number\tChild CL1\tChild CL2\tChild Name\tManufacturer\tManufacturer Part Number\tAmount\tUnit";
  const rows = ["PC-0\tA\t1\tFRAME\t1\tPC-100\tA\t1\tPLATE\tCIRCLE AW\tAW 250\t2\tea", "PC-0\tA\t1\tFRAME\t\t\t\t\t\tEATON B-LINE\tAW250\t\t", "PC-0\tA\t1\tFRAME\t\t\t\t\t\tOTHER\tX1\t\t"];
  const r = buildBom(parseDelimited([head, ...rows].join("\n")), baseOpts);
  const plate = byTitle(r.files, "PC-100").content, frame = byTitle(r.files, "PC-0").content;
  assert.match(plate, /^manufacturer1: CIRCLE AW$/m); assert.match(plate, /^mfgPn1: AW 250$/m); assert.match(plate, /^manufacturer2: EATON B-LINE$/m); assert.match(plate, /^mfgPn2: AW250$/m); assert.match(plate, /^manufacturer3: OTHER$/m); assert.match(plate, /^mfgPn3: X1$/m);
  assert.match(frame, /: OBJ_\d{5}::P_PC_100 \[2\] \{/); assert.equal(r.summary.usages, 1);   // 2 occurrences, not 3
  assert.equal(r.files.filter((f) => f.path.startsWith("BOM/")).length, 2);
});

test("generated notes pass the vault validator and re-import into a vault that has them changes nothing", () => {
  const r = buildBom(parseDelimited(flatText), baseOpts);
  for (const f of r.files.filter((x) => x.path.startsWith("BOM/"))) assert.deepEqual(MDSE.validate(f.content, classes), [], f.path);
  const ex = { hasVault: true, files: new Map(r.files.map((f) => [f.path, f.content] as [string, string])) };
  const again = buildBom(parseDelimited(flatText), { ...baseOpts, existing: ex });
  assert.equal(again.files.filter((f) => f.path.startsWith("BOM/")).length, 0);
  assert.equal(again.summary.existing, 8);
  const ids = r.files.filter((f) => f.path.startsWith("BOM/")).map((f) => /^id: (\S+)/m.exec(f.content)![1]); assert.equal(new Set(ids).size, ids.length);
});

test("ids and uids continue after the vault's and after pending EA files", () => {
  const pending: Array<[string, string]> = [["x.md", "---\ntype: Object\nid: OBJ-00041\nuid: 20240101000000000someoneelse-\n---\n"]];
  const r = buildBom(parseDelimited(flatText), { ...baseOpts, pending });
  const ids = r.files.filter((f) => f.path.startsWith("BOM/Parts")).map((f) => /^id: (\S+)/m.exec(f.content)![1]).sort();
  assert.equal(ids[0], "OBJ-00042");
});

test("EA to BOM join is a report: names containing the part number count, nothing is linked", () => {
  const r = buildBom(parseDelimited(flatText), { ...baseOpts, eaTitles: ["85011 Micro", "Charger", "85003 housing", "85003 housing copy"] });
  assert.equal(r.summary.eaMatched, 1);
  assert.ok(r.findings.some((f) => f.code === "EA_AMBIGUOUS")); assert.ok(r.findings.some((f) => f.code === "EA_JOIN"));
});

test("a sheet with no usable header is refused with a reason", () => {
  const r = buildBom(parseDelimited("a,b\n1,2"), baseOpts);
  assert.equal(r.status, "FAILED"); assert.match(r.problems[0]!, /No header row/);
  assert.equal(detectLayout(parseDelimited("a,b\n1,2")).layout, null);
});

// ---- xlsx ------------------------------------------------------------------------------------------------------------
function zipOf(entries: Record<string, string>, deflate: boolean): Uint8Array {
  const enc = new TextEncoder(), parts: Uint8Array[] = [], central: Uint8Array[] = []; let off = 0;
  const w16 = (n: number) => [n & 255, (n >> 8) & 255], w32 = (n: number) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255];
  for (const [name, text] of Object.entries(entries)) {
    const raw = enc.encode(text), data = deflate ? new Uint8Array(deflateRawSync(raw)) : raw, nm = enc.encode(name), crc = MDSE.crc32(raw) >>> 0, m = deflate ? 8 : 0;
    const local = Uint8Array.from([...w32(0x04034b50), ...w16(20), ...w16(0), ...w16(m), ...w16(0), ...w16(0), ...w32(crc), ...w32(data.length), ...w32(raw.length), ...w16(nm.length), ...w16(0), ...nm]);
    parts.push(local, data);
    central.push(Uint8Array.from([...w32(0x02014b50), ...w16(20), ...w16(20), ...w16(0), ...w16(m), ...w16(0), ...w16(0), ...w32(crc), ...w32(data.length), ...w32(raw.length), ...w16(nm.length), ...w16(0), ...w16(0), ...w16(0), ...w16(0), ...w32(0), ...w32(off), ...nm]));
    off += local.length + data.length;
  }
  const cd = central.reduce((n, c) => n + c.length, 0);
  const end = Uint8Array.from([...w32(0x06054b50), ...w16(0), ...w16(0), ...w16(central.length), ...w16(central.length), ...w32(cd), ...w32(off), ...w16(0)]);
  const all = [...parts, ...central, end], out = new Uint8Array(all.reduce((n, p) => n + p.length, 0)); let p = 0; for (const a of all) { out.set(a, p); p += a.length; }
  return out;
}
const colName = (i: number) => String.fromCharCode(65 + i);
/** rows of cells: a string, a number, or {runs:[[text, strike]]} */
function xlsxOf(rows: Array<Array<string | number | { runs: Array<[string, boolean]> } | null>>, deflate = true): Uint8Array {
  const shared: string[] = [];
  const sheetRows = rows.map((r, ri) => `<row r="${ri + 1}">${r.map((c, ci) => {
    if (c === null || c === "") return "";
    const ref = colName(ci) + (ri + 1);
    if (typeof c === "number") return `<c r="${ref}"><v>${c}</v></c>`;
    const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
    const si = typeof c === "string" ? `<si><t xml:space="preserve">${esc(c)}</t></si>` : `<si>${c.runs.map(([t, s]) => `<r><rPr>${s ? "<strike/>" : ""}<sz val="11"/></rPr><t xml:space="preserve">${esc(t)}</t></r>`).join("")}</si>`;
    shared.push(si); return `<c r="${ref}" t="s"><v>${shared.length - 1}</v></c>`;
  }).join("")}</row>`).join("");
  return zipOf({
    "[Content_Types].xml": "<Types/>", "xl/workbook.xml": '<workbook><sheets><sheet name="BOM" sheetId="1" r:id="rId1"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels": '<Relationships><Relationship Id="rId1" Type="x" Target="worksheets/sheet1.xml"/></Relationships>',
    "xl/sharedStrings.xml": `<sst>${shared.join("")}</sst>`, "xl/worksheets/sheet1.xml": `<worksheet><sheetData>${sheetRows}</sheetData></worksheet>`,
  }, deflate);
}
const gridOf = async (bytes: Uint8Array): Promise<Grid> => (await readXlsx(bytes)).sheets[0].rows;

test("xlsx: the same flat BOM reads from a compressed or stored workbook, text kept as text", async () => {
  const table = [FLAT_HEAD, ...FLAT_ROWS].map((l) => l.split("\t"));
  for (const deflate of [true, false]) {
    const g = await gridOf(xlsxOf(table, deflate)), r = buildBom(g, baseOpts);
    assert.equal(r.status, "WRITE_READY"); assert.equal(r.files.filter((f) => f.path.startsWith("BOM/")).length, 8);
    assert.match(byTitle(r.files, "85003").content, /BOM Part Number: 85003/);
  }
  const wb = await readXlsx(xlsxOf([["a", 1.5], ["b"]]));
  assert.equal(wb.sheets[0].rows[0][1].v, "1.5"); assert.equal(wb.sheets[0].name, "BOM");
});

const RL_HEAD = ["0", "1", "2", "Structure", "Number", "Name", "CL1", "CL2", "New Rev", "Manufacturer", "Manufacturer Part Number", "Drawing Location", "Line Number", "Quantity", "Unit"];
test("redline xlsx: unstruck text is current, struck text is the previous value; blank-number rows are alternates", async () => {
  const rows = [RL_HEAD,
    ["0", null, null, "0", "3000010", "BRACKET ASSY", "B", "03", null, null, null, "ECO-9104/Station A", null, null, null],
    [null, "1", null, "1", { runs: [["85013", true], ["3000011", false]] }, "SUPPORT AW", "A", "02", "x", "CIRCLE AW", "AW 250", null, "8", "4.318", "Meter"],
    [null, null, null, null, null, null, null, null, null, "EATON B-LINE", "AW250", null, null, null, null],
    [null, "1", null, "1", { runs: [["07777", true]] }, "GONE", "A", "01", null, null, null, null, "10", "1", "Piece"],
    [null, "1", null, "1", "3000012", "NUT", "A", "01", null, null, null, null, "11", "2", "Piece"]];
  const g = await gridOf(xlsxOf(rows)), p = parseBom(g);
  assert.equal(p.layout, "redline"); assert.equal(p.usages.length, 2);
  assert.equal(p.usages[0]!.child, "3000011"); assert.equal(p.usages[0]!.prevChild, "85013"); assert.equal(p.usages[0]!.alternates.length, 1);
  assert.ok(p.findings.some((f) => f.code === "LINE_REMOVED" && f.message.includes("07777")));
  const sk = p.skipped.find((s) => s.code === "LINE_REMOVED")!; assert.ok(sk, "the struck-out line is kept as a skipped row (D-0059)"); assert.match(sk.cells, /struck: 07777/); assert.match(sk.cells, /GONE/);
  const r = buildBom(g, baseOpts), top = byTitle(r.files, "3000010").content;
  assert.match(top, /: OBJ_\d{5}::P_3000011 \{\n\s+attribute line = 8;\n\s+attribute childRevision = "A02";\n\s+attribute quantity = 4\.318;\n\s+attribute unit = "m";/);
  assert.match(top, /\[2\]/); assert.match(top, /was 85013 before this release/);
  assert.doesNotMatch(top, /Drawing location:|attribute drawingLocation/, "D-0172 (BOM-072): an ECO number is not a drawing location");
  assert.match(top, /^bomEco: \["ECO-9104"\]$/m); assert.match(top, /- Drawing Location \(row 2\): ECO-9104\/Station A/); assert.match(top, /attribute revision = "B03";/);
  assert.match(byTitle(r.files, "3000011").content, /^manufacturer1: CIRCLE AW$/m);
  assert.match(byTitle(r.files, "3000011").content, /dependency from OBJ_\d{5}::P_3000011 to OBJ_\d{5}::P_85013; \/\/ supersedes/);   // the renumbered part says what it replaces, in SysML (BOM-023)
  assert.match(byTitle(r.files, "3000011").content, /^aliases: \["85013"\]$/m);   // D-0068: the replaced number is an alias, so the old number finds the new part
  assert.match(byTitle(r.files, "85013").content, /No BOM lists this part number; it is named as the previous number of 3000011/);   // the old number gets a note, so the reference resolves
});

test("the stored importer fingerprint helper is available to the BOM path", () => { assert.equal(sha256Text("a").length, 64); });

import { scanSysml } from "../../workbench/src/sysml_scan.ts";
test("the Workbench scanner reads a BOM block: usages with pinned revision, quantity and unit as properties", () => {
  const note = byTitle(buildBom(parseDelimited(flatText), { ...baseOpts, dates: true }).files, "85001-002").content;
  const block = /```sysml\n([\s\S]*?)```/.exec(note)![1]!, s = scanSysml(block);
  assert.deepEqual(s.warnings ?? [], []);
  const def = s.defs[0]!; assert.equal(def.name, "P_85001_002"); assert.equal(def.usages.length, 5);   // four parts and the drawing reference
  const wire = def.usages.find((u: any) => u.type?.endsWith("P_85008_006_M"))!;
  assert.deepEqual((wire as any).props.map((p: any) => [p.name, p.value]), [["line", "4"], ["childRevision", "-001"], ["quantity", "0.559"], ["unit", "m"], ["effectiveFrom", "2019-01-02"]]);
});

// The three real redlines that the first version could not read (header below a preamble, level column with no header, "Part Number", "Unit" as the quantity, "UOM").
const cell = (v: string) => ({ v });
const grid = (rows: string[][]): Grid => rows.map((r) => r.map((v) => (v === "" ? null : cell(v))));
test("redline variants: preamble rows, unlabelled level column, Part Number, UOM, Unit as quantity", () => {
  // three-row preamble style: three preamble rows, headers 0..6 + 7, 'Part Number', 'CL 1', 'CL 2', 'Unit' (quantity) and 'Unit Of Measure'
  const gridA = grid([["ConfigSpec"], ["View"], ["Life Cycle State"], [""],
    ["Update Drawing", "0", "1", "2", "", "", "Part Number", "CL 1", "CL 2", "Part Name", "Line Number", "Unit", "Unit Of Measure"],
    ["REV B03", "0", "", "", "", "", "100", "A", "01", "TOP ASSY", "", "", ""],
    ["", "", "1", "", "", "", "200", "A", "01", "SUB ASSY", "1", "2", "Piece"],
    ["", "", "", "2", "", "", "300", "A", "01", "WASHER", "1", "8", "Piece"]]);
  assert.equal(detectLayout(gridA).layout, "redline");
  const a = parseBom(gridA); assert.equal(a.findings.filter((f) => f.level === "error").length, 0);
  assert.deepEqual(a.usages.map((u) => [u.parent, u.child, u.amount, u.unit]), [["100", "200", "2", "Piece"], ["200", "300", "8", "Piece"]]);
  // unlabelled level style: header on row 2, level columns with no header, the structure level just left of Number, 'UOM', misspelt 'Manufacturer Part Nubmer'
  const gridB = grid([[""],
    ["New Rev", "", "", "", "", "", "Number", "CL1", "CL2", "Name", "Line Number", "Find Number", "Quantity", "UOM", "Manufacturer", "Manufacturer Part Nubmer"],
    ["REV D04", "0", "", "", "", "0", "100", "C", "03", "TOP", "", "", "", "", "", ""],
    ["", "", "1", "", "", "1", "    200", "B", "02", "PANEL", "3", "", "1", "Piece", "", ""],
    ["", "", "", "2", "", "2", "        300", "A", "01", "WIRE", "1", "", "29.573", "Milliliters", "ACME", "W-1"]]);
  const b = parseBom(gridB); assert.equal(b.layout, "redline");
  assert.deepEqual(b.usages.map((u) => [u.parent, u.child, u.amount, u.unit, u.ownSrc?.mpn ?? ""]), [["100", "200", "1", "Piece", ""], ["200", "300", "29.573", "Milliliters", "W-1"]]);
  // no level header style: the level columns have no header at all; only 'Structure Level' names the level
  const d3 = grid([["New Rev", "", "", "", "Structure Level", "Number", "CL1", "CL2", "Name", "Line Number", "Quantity", "Unit"],
    ["", "0", "", "", "0", "100", "B", "01", "TOP", "", "", ""], ["", "", "1", "", "1", "200", "B", "01", "SUB", "1", "2", "Piece"]]);
  assert.equal(parseBom(d3).usages.length, 1);
});

test("redline: a 'Part Name' column is the description of the part and of its revision note", () => {
  const g = grid([["Update Drawing", "0", "1", "", "Part Number", "CL 1", "CL 2", "Part Name", "Line Number", "Unit", "Unit Of Measure"],
    ["", "0", "", "0", "100", "A", "01", "TOP ASSY", "", "", ""], ["", "", "1", "1", "200", "A", "01", "WASHER FLAT", "1", "2", "Piece"]]);
  const r = buildBom(g, { ...baseOpts, revisionNotes: true });
  const rev = r.files.find((f) => /\/200 A\.md$/.test(f.path))!.content;
  assert.match(rev, /^description: WASHER FLAT$/m);
});

test("a second BOM that disagrees with a part already in the vault says so and leaves the note as it is", () => {
  const head = ["New Rev", "0", "1", "Structure Level", "Number", "CL1", "CL2", "Name", "Line Number", "Quantity", "Unit"];
  const g = (qty: string): Grid => grid([head, ["", "0", "", "0", "100", "A", "01", "TOP", "", "", ""], ["", "", "1", "1", "200", "A", "01", "WIRE", "1", qty, "Meter"]]);
  const first = buildBom(g("1.5"), baseOpts); assert.equal(first.status, "WRITE_READY");
  const existing = { hasVault: true, files: new Map(first.files.filter((f) => f.path.endsWith(".md")).map((f) => [f.path, f.content] as [string, string])) };
  const second = buildBom(g("2.5"), { ...baseOpts, existing });
  const f = second.findings.find((x) => x.code === "EXISTING_DIFFERS");
  assert.ok(f, "the disagreement is reported"); assert.match(f!.message, /100 is already in the vault/); assert.match(f!.message, /1\.5 m in the vault, .*2\.5 m here/); assert.match(f!.message, /use "Update an existing vault from a BOM"/, "the message names the way to change the note");
  assert.equal(second.files.filter((x) => x.path.startsWith("BOM/")).length, 0, "nothing is rewritten");
  const same = buildBom(g("1.5"), { ...baseOpts, existing });
  assert.equal(same.findings.some((x) => x.code === "EXISTING_DIFFERS"), false);
});

test("an all-x end marker row is skipped, and a part number is always a quoted string (D-0046)", () => {
  const marker = Array(FLAT_HEAD.split("\t").length).fill("x").join("\t");
  const r = buildBom(parseDelimited([FLAT_HEAD, ...FLAT_ROWS, marker].join("\n")), baseOpts);
  assert.ok(r.findings.some((f) => f.code === "END_MARKER"));
  assert.ok(!r.files.some((f) => /\/x\.md$/.test(f.path)), "no part note named x");
  assert.match(byTitle(r.files, "85003").content, /attribute partNumber = "85003";/);
});

test("an assembly already in the vault is not re-read: no repeat flags, only a comparison when the revision is the same (BOM-026)", () => {
  const first = buildBom(parseDelimited(flatText), baseOpts);
  const existing = { hasVault: true, files: new Map(first.files.filter((f) => f.path.endsWith(".md")).map((f) => [f.path, f.content] as [string, string])) };
  const dup = FLAT_ROWS[2]!.replace("\t0.559\t", "\t0.700\t");
  const again = buildBom(parseDelimited([FLAT_HEAD, ...FLAT_ROWS, dup].join("\n")), { ...baseOpts, existing });
  assert.equal(again.files.filter((f) => f.path.startsWith("BOM/")).length, 0, "nothing new to write");
  assert.ok(!again.findings.some((f) => f.code === "DUP_LINE" || f.code === "QTY_ZERO"), "no per-line findings for notes already in the vault");
  const other = buildBom(parseDelimited([FLAT_HEAD, ...FLAT_ROWS.map((r) => r.replace(/^85001-002\t-N\t99/, "85001-002\t-N\t98"))].join("\n")), { ...baseOpts, existing });
  assert.ok(other.findings.some((f) => f.code === "EXISTING_OTHER_REV" && /Update an existing vault from a BOM/.test(f.message)));
});

test("the findings note lists every row of a code, with no cap (BOM-027, D-0161)", () => {
  const rows = Array.from({ length: 60 }, (_, i) => `ASM-${i}\tA\t01\tASM\tbuy\tP\t1\tPT${i}\tA\t01\tPART\tbuy\tP\t\t\t\t\t\t0\tea\tx`);
  const r = buildBom(parseDelimited([FLAT_HEAD, ...rows].join("\n")), baseOpts);
  const note = r.files.find((f) => f.path.startsWith("99_System/11_Import/BOM Findings"))!.content;
  assert.equal((note.match(/\| QTY_ZERO \|/g) ?? []).length, 60);
  assert.doesNotMatch(note, /more with this code/);
  assert.equal(r.findings.filter((f) => f.code === "QTY_ZERO").length, 60);
});

test("every BOM note carries an import stamp whose hash covers only what the importer owns (BOM-031)", () => {
  const r = buildBom(parseDelimited(flatText), baseOpts);
  const notes = r.files.filter((f) => f.path.startsWith("BOM/"));
  assert.ok(notes.length > 3);
  for (const f of notes) {
    assert.match(f.content, /^importSource: bom\.tsv$/m); assert.match(f.content, /^importedOn: 2026-10-20$/m);
    const h = /^importHash: ([0-9a-f]{16})$/m.exec(f.content)?.[1]; assert.ok(h, f.path);
    assert.equal(bomOwnedHash(f.content), h, "the stamp is recomputable from the note as written");
    assert.equal(MDSE.validate(f.content, classes).length, 0, f.path);
  }
  const n = notes.find((f) => f.path.endsWith("/85001-002.md"))!.content, h = bomOwnedHash(n);
  // a person's edits to prose, status, tags and a callout do not change the hash ...
  const edited = n.replace("status: Draft", "status: Approved").replace("tags: []", "tags: [reviewed]").replace(/\n\n\n\n## Source: EA/, "\n\nMy own note about this part.\n\n\n\n## Source: EA");
  assert.notEqual(edited, n); assert.equal(bomOwnedHash(edited), h);
  // ... a change to the description, a manufacturer property or the SysML does
  assert.notEqual(bomOwnedHash(n.replace(/^description: .*$/m, "description: Something else")), h);
  assert.notEqual(bomOwnedHash(n.replace("attribute partNumber", "attribute partNumberX")), h);
  // the same BOM imported again stamps the same hash; a different run date changes only importedOn
  const again = buildBom(parseDelimited(flatText), { ...baseOpts, runDate: "2026-11-01T09:00:00" });
  const n2 = again.files.find((f) => f.path.endsWith("/85001-002.md"))!.content;
  assert.match(n2, /^importedOn: 2026-11-01$/m); assert.equal(bomOwnedHash(n2), h);
});

/* ---- BOM-037: one part number at one revision named two ways on the same side ---- */
const nameRow = (p: string, pname: string, line: string, c: string, cname: string, crev = "-A01"): string => [p, "-A", "99", pname, "buy", "X", line, c, crev.slice(0, 2), crev.slice(2), cname, "buy", "X", "", "", "", "", "", "1", "ea", p + "-A99"].join("\t");
const nameOpts = (existing: Map<string, string> | null, update = false) => ({ sourceName: "n.tsv", fingerprint: "a".repeat(64), runDate: "2026-10-23T10:00:00", authorCode: "skellyspencer", classes, existing: existing ? { hasVault: true, files: existing } : null, pending: [] as Array<[string, string]>, ...(update ? { update: true } : {}) });
const nameGrid = (rows: string[]) => parseDelimited([FLAT_HEAD, ...rows].join("\n"));

test("a part number at one revision named two ways as a child keeps the first name and raises NAME_CONFLICT (BOM-037)", () => {
  const r = buildBom(nameGrid([nameRow("A-1", "ASSY A-1", "1", "B-2", "NAME ONE"), nameRow("X-1", "ASSY X-1", "1", "B-2", "NAME TWO"), nameRow("Z-1", "ASSY Z-1", "1", "B-2", "NAME TWO")]), nameOpts(null));
  const f = r.findings.filter((x) => x.code === "NAME_CONFLICT");
  assert.equal(f.length, 1); assert.equal(f[0]!.level, "warn");
  assert.match(f[0]!.message, /^B-2 revision "-A01" is named "NAME ONE" \(row 2\) and also "NAME TWO" \(2 more rows\) as a child; the first name was used/);
  const note = r.files.find((x) => /\/B-2\.md$/.test(x.path))!.content;
  assert.match(note, /^description: NAME ONE$/m); assert.doesNotMatch(note, /NAME TWO/);
});

test("names that differ only in case or spacing, or between the parent and child side, are not a conflict (BOM-037)", () => {
  const r = buildBom(nameGrid([nameRow("A-1", "ASSY A-1", "1", "B-2", "Name  One"), nameRow("X-1", "ASSY X-1", "1", "B-2", "NAME ONE"), nameRow("B-2", "B-2 ASSEMBLY", "1", "C-3", "PART C")]), nameOpts(null));
  assert.deepEqual(r.findings.filter((x) => x.code === "NAME_CONFLICT"), []);
});

test("a part number already in the vault raises no NAME_CONFLICT in an import, but does in an update scan (BOM-037, BOM-026)", () => {
  const rows = [nameRow("A-1", "ASSY A-1", "1", "B-2", "NAME ONE"), nameRow("X-1", "ASSY X-1", "1", "B-2", "NAME TWO")];
  const first = buildBom(nameGrid(rows), nameOpts(null)), vault = new Map(first.files.map((f) => [f.path, f.content] as [string, string]));
  assert.equal(first.findings.filter((x) => x.code === "NAME_CONFLICT").length, 1);
  assert.deepEqual(buildBom(nameGrid(rows), nameOpts(vault)).findings.filter((x) => x.code === "NAME_CONFLICT"), []);
  assert.equal(buildBom(nameGrid(rows), nameOpts(vault, true)).findings.filter((x) => x.code === "NAME_CONFLICT").length, 1);
});

/* ---- BOM-038: lines of an assembly at an older revision are kept, never dropped without a decision ---- */
const earlyRow = (p: string, pr: string, l: string, c: string, q = "1"): string => [p, pr.slice(0, 2), pr.slice(2), "ASSY " + p, "buy", "X", l, c, "-A", "99", "PART " + c, "buy", "X", "", "", "", "2/Jan/19", "", q, "ea", p + pr].join("\t");
const earlyRows = [earlyRow("A-1", "-A01", "1", "B-2"), earlyRow("A-1", "-A01", "2", "C-3", "4"), earlyRow("A-1", "-A01", "3", "D-4"), earlyRow("A-1", "-A02", "1", "B-2", "5"), earlyRow("A-1", "-A02", "2", "E-5")];
const earlyOpts = (extra: object = {}) => ({ sourceName: "e.tsv", fingerprint: "a".repeat(64), runDate: "2026-10-23T10:00:00", authorCode: "skellyspencer", classes, existing: null, pending: [] as Array<[string, string]>, earlierRevisions: "keep" as const, ...extra });

test("lines of an assembly at an older revision are kept in the note body, not in the SysML structure (BOM-038)", () => {
  const r = buildBom(parseDelimited([FLAT_HEAD, ...earlyRows].join("\n")), earlyOpts());
  const note = r.files.find((f) => /\/A-1\.md$/.test(f.path))!.content;
  assert.match(note, /^\*\*Earlier revisions of this assembly\*\*$/m);
  assert.match(note, /^- Revision "-A01", line 2: C-3 \(PART C-3\) at revision "-A99", quantity 4 ea, from 2019-01-02 \(row 3\)$/m);
  assert.equal((note.match(/^- Revision "-A01", line /gm) ?? []).length, 3);
  assert.equal((note.match(/attribute line = /g) ?? []).length, 2, "the SysML block holds only the latest revision's lines");
  assert.equal(MDSE.validate(note, classes).length, 0);
  const f = r.findings.find((x) => x.code === "EARLIER_REV_KEPT")!; assert.equal(f.level, "info"); assert.match(f.message, /^A-1: 3 line\(s\) of earlier revision\(s\) "-A01" are kept/);
  assert.equal(r.findings.some((x) => /DROPPED|NOT_ADDED/.test(x.code)), false);
  const vault = new Map(r.files.map((x) => [x.path, x.content] as [string, string]));
  assert.equal(buildBom(parseDelimited([FLAT_HEAD, ...earlyRows].join("\n")), earlyOpts({ existing: { hasVault: true, files: vault } })).files.filter((x) => x.path.startsWith("BOM/")).length, 0, "a repeat import changes nothing");
});

test("dropping earlier-revision lines is a choice, and it is counted (BOM-038)", () => {
  const r = buildBom(parseDelimited([FLAT_HEAD, ...earlyRows].join("\n")), earlyOpts({ earlierRevisions: "drop" }));
  assert.doesNotMatch(r.files.find((f) => /\/A-1\.md$/.test(f.path))!.content, /Earlier revisions of this assembly\*\*/);
  const f = r.findings.find((x) => x.code === "EARLIER_REV_DROPPED")!; assert.equal(f.level, "warn"); assert.match(f.message, /^A-1: 3 line\(s\) of earlier revision\(s\) "-A01" were skipped, as chosen/);
});

test("an assembly already in the vault gets a warning that its earlier-revision lines were not added, never silence (BOM-038, BOM-026)", () => {
  const first = buildBom(parseDelimited([FLAT_HEAD, earlyRows[3]!, earlyRows[4]!].join("\n")), earlyOpts());
  const vault = new Map(first.files.map((x) => [x.path, x.content] as [string, string]));
  const r = buildBom(parseDelimited([FLAT_HEAD, ...earlyRows].join("\n")), earlyOpts({ existing: { hasVault: true, files: vault } }));
  const f = r.findings.find((x) => x.code === "EARLIER_REV_NOT_ADDED")!; assert.equal(f.level, "warn"); assert.match(f.message, /A-1: the file has 3 line\(s\)/);
});

/* ---- BOM-028: manufacturer data is added from every line that uses the part ---- */
const MFR_HEAD = "Parent Part Number\tParent CL1\tParent CL2\tParent Part Name\tParent Source\tParent State\tLinenumber\tChild Part Number\tChild CL1\tChild CL2\tChild Name\tChild Source\tChild State\tSSC\tReference Designator\tCild Notes\tFrom\tTO\tAmount\tUnit\tManufacturer\tManufacturer Part Number";
const mfrRow = (p: string, l: string, c: string, m: string, mpn: string): string => [p, "-A", "99", "ASSY " + p, "buy", "X", l, c, "-A", "99", "PART " + c, "buy", "X", "", "", "", "", "", "1", "ea", m, mpn].join("\t");
const mfrAlt = (p: string, m: string, mpn: string): string => [p, "-A", "99", "ASSY " + p, "buy", "X", "", "", "", "", "", "", "", "", "", "", "", "", "", "", m, mpn].join("\t");

test("manufacturer data from every line that uses a part is added, first line first, exact repeats once (BOM-028, D-0056)", () => {
  const rows = [mfrRow("A-1", "1", "B-2", "ACME", "ACM-1"), mfrAlt("A-1", "ALPHA", "ALP-1"), mfrRow("X-1", "1", "B-2", "BETA", "BET-9"), mfrAlt("X-1", "GAMMA", "GAM-7"), mfrRow("Z-1", "1", "B-2", "acme", "acm-1")];
  const r = buildBom(parseDelimited([MFR_HEAD, ...rows].join("\n")), { sourceName: "m.tsv", fingerprint: "a".repeat(64), runDate: "2026-10-23T10:00:00", authorCode: "skellyspencer", classes, existing: null, pending: [] as Array<[string, string]> });
  const note = r.files.find((f) => /\/B-2\.md$/.test(f.path))!.content;
  const got = note.split("\n").filter((l) => /^(manufacturer|mfgPn)\d+:/.test(l));
  assert.deepEqual(got, ["manufacturer1: ACME", "mfgPn1: ACM-1", "manufacturer2: ALPHA", "mfgPn2: ALP-1", "manufacturer3: BETA", "mfgPn3: BET-9", "manufacturer4: GAMMA", "mfgPn4: GAM-7"]);
  assert.equal(MDSE.validate(note, classes).length, 0);
});

test("rows that are skipped keep their content in the findings note, not capped at 40 (D-0059)", () => {
  const rows = Array.from({ length: 50 }, (_, i) => `\tA\t01\tORPHAN-NAME-${i}\tbuy\tP\t1\tP-${i}\tA\t01\tPART ${i}\tbuy\tP\t\t\t\t\t\t2\tea\tx`);
  const r = buildBom(parseDelimited([FLAT_HEAD, ...FLAT_ROWS, ...rows].join("\n")), baseOpts);
  const note = r.files.find((f) => f.path.startsWith("99_System/11_Import/BOM Findings"))!.content;
  assert.match(note, /## Skipped rows/); assert.equal((note.split("## Source row accounting")[0]!.match(/\| ROW_NO_PARENT \| [^|\n]*Parent Part Name: ORPHAN-NAME-\d+/g) ?? []).length, 50, "every skipped row is listed with its content");
  assert.match(note, /Child Part Number: P-49/);
  const clean = buildBom(parseDelimited([FLAT_HEAD, ...FLAT_ROWS].join("\n")), baseOpts);
  assert.doesNotMatch(clean.files.find((f) => f.path.startsWith("99_System/11_Import/BOM Findings"))!.content, /Skipped rows/);
});

test("a row on line 1xx beside line xx is an ordinary line (D-0138)", () => {
  const row = (line: string, child: string, q: string, parent = "ASM-1") => `${parent}\tA\t01\tASM\tbuy\tP\t${line}\t${child}\tA\t01\tNAME ${child}\tbuy\tP\t\t\t\t\t\t${q}\tea\tx`;
  const rows = [row("1", "P-1", "2"), row("2", "P-2", "1"), row("101", "P-1ALT", "2"), row("150", "P-150", "1")];
  const r = buildBom(parseDelimited([FLAT_HEAD, ...rows].join("\n")), baseOpts), asm = byTitle(r.files, "ASM-1").content;
  assert.equal(r.findings.filter((f) => f.code === "ALT_BY_LINE").length, 0);
  assert.match(asm, /P_1ALT/, "line 101 is a usage"); assert.match(asm, /P_150/);
  assert.equal(r.summary.alternates, 0);
});

test("a part is sorted into a folder by level and category, and carries bomCategory, bomRole, level and makeBuy (D-0072, D-0122)", () => {
  const H = "Parent Part Number\tParent CL1\tParent CL2\tParent Part Name\tParent Source\tParent State\tLinenumber\tChild Part Number\tChild CL1\tChild CL2\tChild Name\tChild Source\tChild State\tSSC\tReference Designator\tCild Notes\tFrom\tTO\tAmount\tUnit\tParentCL1CL2";
  const row = (p: string, pn: string, l: string, c: string, cn: string, cs: string): string => [p, "-A", "01", pn, "make", "PRODUCTION", l, c, "-A", "01", cn, cs, "PRODUCTION", "", "", "", "", "", "1", "ea", p + "-A01"].join("\t");
  const g = parseDelimited([H, row("TOP-1", "CHARGER ASSY", "1", "CAB-1", "CBL ASSY 3M", "make"), row("TOP-1", "CHARGER ASSY", "2", "SCR-1", "SCREW M4", "buy"), row("CAB-1", "CBL ASSY 3M", "1", "ODD-1", "THINGAMAJIG", "")].join("\n"));
  const r = buildBom(g, baseOpts), f = (pn: string) => r.files.find((x) => x.path.endsWith(`/${pn}.md`))!;
  assert.equal(f("TOP-1").path, "BOM/Parts/Assembly/TOP-1.md", "a top assembly that is no product line has no category folder (D-0206)");
  assert.equal(f("CAB-1").path, "BOM/Parts/Assembly/Wire & Cable/CAB-1.md", "D-0208: the folder is the type; parts and assemblies share the type folders");
  assert.equal(f("SCR-1").path, "BOM/Parts/Part/Standard Hardware/SCR-1.md");
  assert.match(f("CAB-1").content, /^bomCategory: Cable Assembly$/m); assert.match(f("CAB-1").content, /^bomType: Wire & Cable$/m);
  assert.equal(f("ODD-1").path, "BOM/Parts/Part/Uncategorized/ODD-1.md");
  const prop = (pn: string, k: string): string => new RegExp(`^${k}: (.*)$`, "m").exec(f(pn).content)?.[1] ?? "";
  assert.deepEqual([["TOP-1", "assembly", "make"], ["CAB-1", "assembly", "make"], ["SCR-1", "part", "buy"], ["ODD-1", "part", "other"]].map(([pn]) => [pn, prop(pn!, "level"), prop(pn!, "makeBuy")]), [["TOP-1", "assembly", "make"], ["CAB-1", "assembly", "make"], ["SCR-1", "part", "buy"], ["ODD-1", "part", ""]], "BOM-061 (D-0172: a blank source writes no makeBuy), BOM-042");
  assert.doesNotMatch(f("TOP-1").content, /^bomCategory:/m); assert.match(f("TOP-1").content, /^bomRole: final$/m);
  assert.match(f("CAB-1").content, /^bomRole: sub$/m); assert.match(f("SCR-1").content, /^bomRole: part$/m);
  assert.ok(r.findings.some((x) => x.code === "CATEGORIES" && /Uncategorized 1/.test(x.message)));
});

test("a product family name from Company Terms is not offered as a category keyword (BOM-063, D-0174)", () => {
  const H = FLAT_HEAD + "\tCategory", row = (pn: string, cn: string): string => ["TOP-1", "-A", "01", "TOP ASSEMBLY", "make", "PRODUCTION", "1", pn, "-A", "01", cn, "buy", "PRODUCTION", "", "", "", "", "", "1", "ea", "TOP-1-A01", "Oddments"].join("\t");
  const grid = parseDelimited([H, row("W-1", "WIDGET DKA LEFT"), row("W-2", "WIDGET DKA RIGHT")].join("\n"));
  const words = (pending: Array<[string, string]>): string => buildBom(grid, { ...baseOpts, pending }).findings.find((x) => x.code === "CATEGORY_WORDS")!.message;
  assert.match(words([]), /widget 2/); assert.doesNotMatch(words([]), /dka/, "a default family name is skipped");
  assert.match(words([["99_System/06_Config/Company Terms.md", "- Charger words: OTHER\n"]]), /dka 2/, "the vault's own list decides");
});

test("a category column, the BOM-063 keywords and the source column set the folder, bomCategory and makeBuy (BOM-061, BOM-062, BOM-063)", () => {
  const H = "Parent Part Number\tParent CL1\tParent CL2\tParent Part Name\tParent Source\tParent State\tLinenumber\tChild Part Number\tChild CL1\tChild CL2\tChild Name\tChild Source\tChild State\tSSC\tReference Designator\tCild Notes\tFrom\tTO\tAmount\tUnit\tParentCL1CL2" + "\tChild Category";
  const row = (pn: string, cn: string, src: string, cat: string): string => ["TOP-1", "-A", "01", "TOP ASSEMBLY", "make", "PRODUCTION", "1", pn, "-A", "01", cn, src, "PRODUCTION", "", "", "", "", "", "1", "ea", "TOP-1-A01", cat].join("\t");
  const g = parseDelimited([H, row("BRK-1", "BRKT 2MM", "Buy", ""), row("ENC-1", "ENCL TOP", "make", ""), row("SCH-1", "SCH MAIN", "buy", ""), row("FW-1", "FIRMWARE IMAGE", "buy", ""), row("CAT-1", "THINGAMAJIG", "buy", "screw"), row("CAT-2", "THINGAMAJIG", "Fab", "Nonsense")].join("\n"));
  const r = buildBom(g, baseOpts), f = (pn: string) => r.files.find((x) => x.path.endsWith(`/${pn}.md`))!;
  const prop = (pn: string, k: string): string => new RegExp(`^${k}: (.*)$`, "m").exec(f(pn).content)?.[1] ?? "";
  assert.deepEqual(["BRK-1", "ENC-1", "FW-1", "CAT-1", "CAT-2"].map((pn) => prop(pn, "bomCategory")), ["Bracket Mount", "Enclosure Housing", "Firmware Software", "Screw", "Nonsense"]);
  assert.equal(f("SCH-1").path, "BOM/Documents/SCH/SCH-1.md", "D-0172 (BOM-069): a schematic line is a document, not a part"); assert.match(f("SCH-1").content, /^type: Document$/m); assert.match(f("SCH-1").content, /^docType: SCH$/m);
  assert.equal(f("CAT-1").path, "BOM/Parts/Part/Standard Hardware/CAT-1.md", "a category column outranks the words and ignores case; its subtype gives the type folder (D-0208)");
  assert.deepEqual(["BRK-1", "ENC-1", "CAT-2"].map((pn) => prop(pn, "makeBuy")), ["buy", "make", "other"], "BOM-061: Buy is read as buy; an unknown source is other");
  assert.equal(f("CAT-2").path, "BOM/Parts/Part/Uncategorized/CAT-2.md", "D-0141/D-0208: a category the BOM names is kept as bomCategory as written; with no known type the folder is Uncategorized");
  assert.ok(r.findings.some((x) => x.code === "CATEGORY_NEW" && /Nonsense/.test(x.message)), "a category not in the list is reported");
  assert.ok(r.findings.some((x) => x.code === "MAKEBUY_OTHER" && /"Fab" 1/.test(x.message)), "the other source values are reported");
});

test("a Subtype column is the category column and Type is kept as bomType (D-0204, BOM-062)", () => {
  // the layout of the all-BOMs export: Business Line, Type and Subtype classify the child part
  const H = "Business Line\tType\tSubtype\tParent Part Number\tParent CL1\tParent CL2\tParent Part Name\tParent Source\tParent State\tLinenumber\tChild Part Number\tChild CL1\tChild CL2\tChild Name\tChild Source\tChild State\tSSC\tReference Designator\tChild Notes\tFrom\tTO\tAmount\tUnit\tParentCL1CL2";
  const row = (type: string, sub: string, pn: string, cn: string): string => ["EVSE", type, sub, "TOP-1", "A", "01", "TOP ASSEMBLY", "make", "PRODUCTION", "1", pn, "A", "01", cn, "buy", "PRODUCTION", "", "", "", "", "", "1", "ea", "TOP-1A01"].join("\t");
  const g = parseDelimited([H, row("Mechanical", "Enclosure / Housing", "HSG-1", "DEMO HOUSING CPL"), row("Electronic Component", "Resistor", "R-1", "RES 10K 0603"), row("Standard Hardware", "Screw", "S-1", "PLASTIC SCREW 3X10")].join("\n"));
  const r = buildBom(g, baseOpts), f = (pn: string) => r.files.find((x) => x.path.endsWith(`/${pn}.md`))!;
  assert.equal(f("HSG-1").path, "BOM/Parts/Part/Mechanical/HSG-1.md", "D-0208: the file's Type is the folder, not the word HOUSING (Connector)"); assert.match(f("HSG-1").content, /^bomCategory: Enclosure Housing$/m);
  assert.equal(f("R-1").path, "BOM/Parts/Part/Electronic Component/R-1.md");
  assert.equal(f("S-1").path, "BOM/Parts/Part/Standard Hardware/S-1.md"); assert.match(f("S-1").content, /^bomCategory: Screw$/m);
  assert.match(f("HSG-1").content, /^bomType: Mechanical$/m);
  assert.match(f("R-1").content, /^bomType: Electronic Component$/m);
  assert.doesNotMatch(f("TOP-1").content, /^bomType:/m, "a parent the file gives no Type for gets none");
  // D-0208: the all-BOMs subtypes are the table; the older category names (and a Demo Station BOM's column) are also names
  assert.equal(bomNamedCategory("Cable ASM", DEFAULT_CATEGORY_RULES), "Cable Assembly");
  assert.equal(bomNamedCategory("Bracket / Mount", DEFAULT_CATEGORY_RULES), "Bracket Mount");
  assert.equal(bomNamedCategory("Crimp", DEFAULT_CATEGORY_RULES), "Termination");
  assert.equal(bomTypeOfCategory("Cable ASM", DEFAULT_CATEGORY_RULES), "Wire & Cable");
});

test("the vault's own category list sorts the parts; a bad list is ignored with a warning (D-0076)", () => {
  const H = "Parent Part Number\tParent CL1\tParent CL2\tParent Part Name\tParent Source\tParent State\tLinenumber\tChild Part Number\tChild CL1\tChild CL2\tChild Name\tChild Source\tChild State\tSSC\tReference Designator\tCild Notes\tFrom\tTO\tAmount\tUnit\tParent Rev";
  const row = (p: string, pn: string, l: string, c: string, cn: string): string => [p, "-A", "01", pn, "make", "PRODUCTION", l, c, "-A", "01", cn, "buy", "PRODUCTION", "", "", "", "", "", "1", "ea", p + "-A01"].join("\t");
  const g = parseDelimited([H, row("TOP-1", "CHARGER ASSY", "1", "GRM-1", "GIZMO WIDGET")].join("\n"));
  const find = (r: { files: Array<{ path: string }> }, pn: string): string => r.files.find((x) => x.path.endsWith(`/${pn}.md`))!.path;
  const rt = parseCategoryRules(renderCategoryRules());
  assert.deepEqual(rt.rules, DEFAULT_CATEGORY_RULES, "the shipped file reads back to the built-in table");
  const vault = (text: string) => ({ ...baseOpts, existing: { hasVault: true, files: new Map([[CATEGORY_RULES_PATH, text]]) } });
  assert.equal(find(buildBom(g, baseOpts), "GRM-1"), "BOM/Parts/Part/Uncategorized/GRM-1.md");
  assert.equal(bomNamedCategory("door", DEFAULT_CATEGORY_RULES), "Enclosure Housing", "D-0208: the older names Panel, Lid and Door are also names");
  assert.equal(bomCategoryOf("SCREW MACH 8-32 CONE WASHER"), "Screw", "D-0144: the earliest word decides"); assert.equal(bomCategoryOf("WASHER K-LOCK NUT"), "Washer");
  const own = buildBom(g, vault(renderCategoryRules([{ category: "Widgets", words: ["WIDGET"] }, ...DEFAULT_CATEGORY_RULES])));
  assert.equal(find(own, "GRM-1"), "BOM/Parts/Part/Uncategorized/GRM-1.md", "D-0208: a subtype with no [Type] has no type folder");
  const typed = buildBom(g, vault(renderCategoryRules([{ category: "Widgets", type: "Mechanical", words: ["^GIZMO"] }, ...DEFAULT_CATEGORY_RULES])));
  assert.equal(find(typed, "GRM-1"), "BOM/Parts/Part/Mechanical/GRM-1.md", "a vault line `- Widgets [Mechanical]: ^GIZMO` places by the first word");
  assert.match(own.files.find((x) => x.path.endsWith("/GRM-1.md"))!.content, /^bomCategory: Widgets$/m);
  const bad = buildBom(g, vault("# x\n- Widgets: WIDGET\n- Bad/Name: FOO\n- Empty: \n"));
  assert.equal(find(bad, "GRM-1"), "BOM/Parts/Part/Uncategorized/GRM-1.md", "one bad line and none of the file is used");
  assert.ok(bad.findings.some((x) => x.code === "CATEGORY_RULES_BAD" && x.level === "warn" && /Bad\/Name/.test(x.message)));
  assert.equal(parseCategoryRules("nothing here").rules, null);
  assert.ok(parseCategoryRules("- Uncategorized: FOO").problems.length === 1 && parseCategoryRules("- Parts: A").rules === null, "words need two characters");
});

test("a first import writes the category list when the vault has none, and leaves a list the vault has (BOM-044, D-0145)", () => {
  const H = "Parent Part Number\tParent CL1\tParent CL2\tParent Part Name\tParent Source\tParent State\tLinenumber\tChild Part Number\tChild CL1\tChild CL2\tChild Name\tChild Source\tChild State\tSSC\tReference Designator\tCild Notes\tFrom\tTO\tAmount\tUnit\tParent Rev";
  const g = parseDelimited([H, ["TOP-1", "-A", "01", "TOP ASSEMBLY", "make", "PRODUCTION", "1", "SCR-1", "-A", "01", "SCREW M4", "buy", "PRODUCTION", "", "", "", "", "", "1", "ea", "TOP-1-A01"].join("\t")].join("\n"));
  const none = buildBom(g, { ...baseOpts, existing: { hasVault: true, files: new Map<string, string>() } }), own = "# mine\n- Widgets: SCREW\n";
  assert.equal(none.files.find((x) => x.path === CATEGORY_RULES_PATH)?.content, renderCategoryRules());
  assert.ok(none.findings.some((x) => x.code === "CATEGORY_RULES_WRITTEN"));
  assert.ok(!buildBom(g, baseOpts).files.some((x) => x.path === CATEGORY_RULES_PATH), "a new vault gets the list from the Base Vault, not from the BOM");
  const have = buildBom(g, { ...baseOpts, existing: { hasVault: true, files: new Map([[CATEGORY_RULES_PATH, own]]) } });
  assert.ok(!have.files.some((x) => x.path === CATEGORY_RULES_PATH) && have.files.some((x) => x.path.includes("/Widgets/")), "the vault's own list is used and not rewritten");
});

test("revisions follow the letter and running-number scheme; anything else is REV_SCHEME (BOM-018, D-0123)", () => {
  assert.deepEqual(bomRevSchemeProblems(["A01", "B02", "B03", "C04"]), [], "the owner's example");
  assert.deepEqual(["A01", "B03", "B02", "C04"].sort(bomRevCompare), ["A01", "B02", "B03", "C04"]);
  assert.match(bomRevSchemeProblems(["A01", "B02", "C02"])[0]!, /C02 follows B02 but its number is not higher/, "the number does not reset or stand still");
  assert.match(bomRevSchemeProblems(["A01", "-A02"])[0]!, /-A02 is not a letter and two digits/);
  assert.match(bomRevSchemeProblems(["Z99", "A01"]).join(), /^$/, "a placeholder is not checked");
  assert.match(bomRevSchemeProblems(["B100"])[0]!, /past Z or 99/);
  assert.match(bomRevSchemeProblems(["AA01"])[0]!, /past Z or 99/);
  const H = "Parent Part Number\tParent CL1\tParent CL2\tParent Part Name\tParent Source\tParent State\tLinenumber\tChild Part Number\tChild CL1\tChild CL2\tChild Name\tChild Source\tChild State\tSSC\tReference Designator\tCild Notes\tFrom\tTO\tAmount\tUnit\tParent Drawing Location";
  const row = (p: string, l: string, c: string, cl1: string, cl2: string): string => [p, "A", "01", "TOP ASSEMBLY", "make", "PRODUCTION", l, c, cl1, cl2, "PART " + c, "buy", "PRODUCTION", "", "", "", "", "", "1", "ea", ""].join("\t");
  const r = buildBom(parseDelimited([H, row("TOP-1", "1", "X-1", "B", "02"), row("TOP-1", "2", "X-1", "C", "02")].join("\n")), baseOpts);
  assert.ok(r.findings.some((x) => x.code === "REV_SCHEME" && x.level === "warn" && /X-1/.test(x.message) && /C02 follows B02/.test(x.message)));
});

import { bomSplitRev, bomRevisionInventory } from "../src/bom.ts";
test("revision inventory: CL1 and CL2 come from the columns, every named revision is listed, a gap stays a gap (D-0129, BOM-048)", () => {
  assert.deepEqual(bomSplitRev("B03"), { cl1: "B", cl2: "03" });
  assert.deepEqual(bomSplitRev("-B99"), { cl1: "-B99", cl2: "" }, "a legacy label is not guessed at");
  const u = (parent: string, parentRev: string, pc1: string, pc2: string, child: string, childRev: string, cc1: string, cc2: string) => ({ parent, parentRev, parentCl1: pc1, parentCl2: pc2, child, childRev, childCl1: cc1, childCl2: cc2 });
  const inv = bomRevisionInventory({
    parents: [{ pn: "ASM", rev: "A01", cl1: "A", cl2: "01" }],
    usages: [u("ASM", "A01", "A", "01", "SCR", "-B99", "-B", "99"), u("ASM", "C04", "C", "04", "SCR", "-B01", "-B", "01"), u("ASM", "C05", "C", "05", "SCR", "", "", ""), u("TOP", "A01", "A", "01", "ASM", "B02", "B", "02")],
  });
  assert.deepEqual(inv.get("ASM")!.map((r) => [r.cl1, r.cl2]), [["A", ["01"]], ["B", ["02"]], ["C", ["04", "05"]]], "B is listed because TOP pins B02; D is not, because no row names it");
  assert.deepEqual(inv.get("SCR")!.map((r) => [r.cl1, r.cl2]), [["-B", ["01", "99"]]], "two revisions under one legacy CL1");
  assert.deepEqual(inv.get("ASM")!.find((r) => r.cl1 === "A")!.labels, ["A01"]);
  assert.deepEqual(inv.get("TOP")!.map((r) => r.cl1), ["A"]);
  assert.equal(inv.has(""), false);
});
test("the readers carry CL1 and CL2 separately", () => {
  const p = parseBom(parseDelimited(flatText));
  const x = p.usages.find((v) => v.parent === "85010-001")!;
  assert.deepEqual([x.parentCl1, x.parentCl2, x.childCl1, x.childCl2], ["-D", "99", "-B", "99"]);
  assert.deepEqual(p.parents.filter((v) => v.pn === "85011").map((v) => [v.cl1, v.cl2]), [["-C", "99"]]);
});

test("revision notes (D-0127, D-0135): a part number note without structure, a note per CL1 with it, pins typed by the pinned revision", () => {
  const r = buildBom(parseDelimited(flatText), { ...baseOpts, revisionNotes: true });
  assert.equal(r.status, "WRITE_READY");
  const by = (name: string): string => r.files.find((f) => f.path.split("/").pop() === name + ".md")?.content ?? "";
  const pn = by("85011"), b = by("85011 -B"), c = by("85011 -C");
  assert.ok(pn && b && c, "the part number's note and a note for each CL1 the BOM names");
  assert.doesNotMatch(pn, /^\s*part \w+ : /m, "no structure in the part number's note");
  assert.doesNotMatch(pn, /attribute revision/);
  assert.doesNotMatch(pn, /^description:/m);
  assert.match(c, /part def P_85011__C :> \w+::P_85011 \{/);
  assert.match(c, /^revision: "?-C"?$/m);
  assert.match(c, /^description: ASSY MICROCONTROLLER DEMOLAMP$/m);
  assert.match(c, /part \w+ : \w+::P_85003 \{/, "D-0172 (BOM-073): the child pins -0, which is not a revision, so it is typed by the part number's note");
  assert.equal(by("85003 -0"), "", "no revision note for -0");
  assert.match(b, /part def P_85011__B :> /);
  assert.doesNotMatch(b, /^\s*part \w+ : /m, "-B is only pinned by 85010-001: it has a note and no lines");
  assert.match(by("85010-001"), /^bomRole: /m);
  const top = by("85010-001 -D");
  assert.match(top, /part \w+ : \w+::P_85011__B \{/, "85010-001 pins -B99, so the usage is typed by the -B note");
  assert.match(top, /attribute childRevision = "-B99";/);
  assert.equal(r.findings.some((f) => /^EARLIER_REV_|REV_REVIEW_INDEX/.test(f.code)), false, "no earlier-revision findings in this mode");
  assert.equal(r.files.some((f) => f.path.endsWith("Old Revision Usage.md")), false);
  const ids = r.files.map((f) => /^id: (\S+)$/m.exec(f.content)?.[1]).filter(Boolean);
  assert.equal(new Set(ids).size, ids.length, "every note has its own id");
});

test("revision notes: several CL2 values under one CL1 are compact body lines", () => {
  const row = (cl2: string, line: string, child: string): string => { const c = FLAT_ROWS[0]!.split("\t"); c[0] = "ASM"; c[1] = "B"; c[2] = cl2; c[3] = "ASSEMBLY"; c[6] = line; c[7] = child; c[8] = "A"; c[9] = "01"; c[10] = "PART " + child; return c.join("\t"); };
  const head = FLAT_HEAD.split("\t").length;
  const t = [FLAT_HEAD, row("02", "1", "C1"), row("03", "1", "C1"), row("03", "2", "C2")].join("\n");
  const r = buildBom(parseDelimited(t), { ...baseOpts, revisionNotes: true });
  assert.ok(head > 10);
  const note = r.files.find((f) => f.path.endsWith("ASM B.md"))?.content ?? "";
  assert.match(note, /^CL2 value 02: seen in/m); assert.match(note, /^CL2 value 03: seen in/m); assert.doesNotMatch(note, /^### CL2 /m);
  assert.match(note, /^revision: "?B"?$/m, "the definition revision is CL1 only");
  const sysml = note.slice(note.indexOf("part def"));
  assert.equal((sysml.match(/^\s+part \w+ : /gm) ?? []).length, 2, "the structure is the latest CL2 value's lines");
  const c1 = r.files.find((f) => f.path.endsWith("C1 A.md"))?.content ?? "";
  assert.match(c1, /^CL2 value 01: seen in/m, "one CL2 value: listed in the body, no section");
  assert.doesNotMatch(c1, /^### CL2/m);
});
test("a named category is a valid Windows folder name, also after the 60-character cut", () => {
  assert.equal(bomNamedCategory("Misc.", DEFAULT_CATEGORY_RULES), "Misc");
  const long = "A".repeat(59) + " B";
  assert.equal(bomNamedCategory(long, DEFAULT_CATEGORY_RULES), "A".repeat(59), "no trailing space after the cut");
});

test("D-0206: only an assembly that starts with a product line is a Product, filed under its line; the vault file can list more lines", () => {
  assert.equal(bomProductLine("ALPHALINE 1kW 2BAY2MOD 120VAC"), "AlphaLine");
  assert.equal(bomProductLine("SYSTEM BRX100 120VAC 60HZ 10A"), "BRX");
  assert.equal(bomProductLine("CRX-800 DEMO SERVER CE"), "CRX");
  assert.equal(bomProductLine("DRX100N 120VAC"), "DRX");
  assert.equal(bomProductLine("CABLE ASSY OUTPUT 5FT ERX"), null, "a cable for a product line is not the product");
  assert.equal(bomProductLine("KIT SPARES DRX300"), null);
  assert.equal(bomProductLine("BRXB HOUSING"), null, "a word that only starts with the letters is not the line");
  const H = "Parent Part Number\tParent CL1\tParent CL2\tParent Part Name\tParent Source\tParent State\tLinenumber\tChild Part Number\tChild CL1\tChild CL2\tChild Name\tChild Source\tChild State\tSSC\tReference Designator\tCild Notes\tFrom\tTO\tAmount\tUnit\tParentCL1CL2";
  const row = (p: string, pn: string, l: string, c: string, cn: string): string => [p, "-A", "01", pn, "make", "PRODUCTION", l, c, "-A", "01", cn, "make", "PRODUCTION", "", "", "", "", "", "1", "ea", p + "-A01"].join("\t");
  const g = parseDelimited([H, row("KIT-1", "BRX150 120VAC ADK CE", "1", "SYS-1", "SYSTEM BRX150 120VAC"), row("SYS-1", "SYSTEM BRX150 120VAC", "1", "HSG-1", "DEMO HOUSING CPL"), row("HSG-1", "DEMO HOUSING CPL", "1", "S-1", "SCREW M4"), row("TOP-9", "DEMO HOUSING CPL TOP", "1", "S-1", "SCREW M4")].join("\n"));
  const r = buildBom(g, baseOpts), f = (pn: string) => r.files.find((x) => x.path.endsWith(`/${pn}.md`))!;
  assert.equal(f("KIT-1").path, "BOM/Parts/Product/BRX/KIT-1.md"); assert.equal(f("SYS-1").path, "BOM/Parts/Product/BRX/SYS-1.md", "a product one level down is a Product too");
  assert.match(f("KIT-1").content, /^level: product$/m); assert.match(f("KIT-1").content, /^bomCategory: BRX$/m);
  assert.equal(f("TOP-9").path, "BOM/Parts/Assembly/TOP-9.md", "a top assembly that is no product goes in Assembly itself, not in a word-guessed folder");
  assert.ok(r.findings.some((x) => x.code === "PRODUCT_LINES"));
  const rules = parseCategoryRules(renderCategoryRules().replace(/^- Product lines: .*$/m, "- Product lines: AlphaLine, BRX, Lotus"));
  assert.deepEqual(rules.productLines, ["AlphaLine", "BRX", "Lotus"]);
  assert.equal(parseCategoryRules(renderCategoryRules()).productLines?.length, DEFAULT_PRODUCT_LINES.length, "the vault file carries the list");
  assert.equal(parseCategoryRules(renderCategoryRules().replace(/^- Product lines: .*$/m, "- Product lines: BRX/150")).rules, null, "a bad list is refused, as a bad rule is");
});

test("D-0206: a line split over rows only by reference designator is one line; a different part on the same line is still a conflict", () => {
  const H = "Parent Part Number\tParent CL1\tParent CL2\tParent Part Name\tParent Source\tParent State\tLinenumber\tChild Part Number\tChild CL1\tChild CL2\tChild Name\tChild Source\tChild State\tSSC\tReference Designator\tCild Notes\tFrom\tTO\tAmount\tUnit\tParentCL1CL2";
  const row = (l: string, c: string, rd: string, q = "2"): string => ["P-1", "-A", "01", "PCBA X", "make", "PRODUCTION", l, c, "-A", "01", "PART " + c, "buy", "PRODUCTION", "", rd, "", "", "", q, "ea", "P-1-A01"].join("\t");
  const r = buildBom(parseDelimited([H, row("11", "C-1", "C2"), row("11", "C-1", "C3"), row("12", "F-1", "F1"), row("12", "G-1", "F2")].join("\n")), baseOpts);
  const p = r.files.find((x) => x.path.endsWith("/P-1.md"))!.content;
  assert.match(p, /attribute refDes = "C2, C3";/);
  assert.ok(r.findings.some((x) => x.code === "DUP_LINE_REFDES"));
  assert.equal(r.findings.filter((x) => x.code === "DUP_LINE").length, 1, "only the line with two different parts is a conflict");
});

test("D-0208: Demostation is a product line under its spellings; ASSY before a line is skipped; a type-only line and ^first words", () => {
  assert.equal(bomProductLine("ASSY DMO STN NT CE"), "Demostation");
  assert.equal(bomProductLine("DMO STN ADK CE"), "Demostation");
  assert.equal(bomProductLine("ASSY TOP DMO STN CE"), null, "a sub-assembly named for the product is not the product");
  assert.equal(bomProductLine("ASSY BMID 12V"), "BMID");
  const lines = parseCategoryRules(renderCategoryRules().replace(/^- Product lines: .*$/m, "- Product lines: AlphaLine, Demostation (DMO STN, DEMO STATION), Lotus")).productLines!;
  assert.deepEqual(lines, ["AlphaLine", "Demostation (DMO STN, DEMO STATION)", "Lotus"]);
  assert.equal(bomProductLine("DEMO STATION 120V", lines), "Demostation");
  const r = parseCategoryRules("- Resistor [Electronic Component]: ^RES\n- [Mechanical]: ^BRKT\n").rules!;
  assert.deepEqual(bomClassify("RES 10K 0603", r), { category: "Resistor", type: "Electronic Component" });
  assert.deepEqual(bomClassify("BRKT 2MM", r), { category: "Uncategorized", type: "Mechanical" }, "a type-only line gives the folder, not a subtype");
  assert.deepEqual(bomClassify("CHIP RES 10K", r), { category: "Resistor", type: "Electronic Component" }, "a first-word word later in the text still counts, after the plain words");
});
