/* The Product BOM report (D-0148) on importer output: indented rows in BOM order, per-parent quantities, attributes read from the revision note and the part number's note. Synthetic part numbers (DAT-002). */
import test from "node:test";
import assert from "node:assert/strict";
import { buildBom, parseDelimited } from "../../importer/src/bom.ts";
import { buildIndex } from "../src/index.ts";
import { bomReport, bomReportCsv } from "../src/bom_report.ts";
import { classes } from "./harness.ts";
const HEAD = "Parent Part Number	Parent CL1	Parent CL2	Parent Part Name	Parent Source	Parent State	Linenumber	Child Part Number	Child CL1	Child CL2	Child Name	Child Source	Child State	SSC	Reference Designator	Cild Notes	From	TO	Amount	Unit	Manufacturer	Manufacturer Part Number";
const line = (pp: string, pn: string, ln: number, cp: string, cn: string, q: string, u = "ea", src = "buy", mfr = "", mpn = ""): string => `${pp}\tA\t01\t${pn}\tmake\tR\t${ln}\t${cp}\tA\t01\t${cn}\t${src}\tR\t\t\t\t\t\t${q}\t${u}\t${mfr}\t${mpn}`;
const ROWS = [
  line("3027904", "PC EDGE9kW 3B 480V", 1, "3047337", "ASSY CONTROL BOX", "1", "ea", "make"),
  line("3027904", "PC EDGE9kW 3B 480V", 2, "88159", "SCREW MACH 10-32 PPH", "4"),
  line("3027904", "PC EDGE9kW 3B 480V", 3, "3203770", "DWG CHARGER", "0"),
  line("3047337", "ASSY CONTROL BOX", 1, "88159", "SCREW MACH 10-32 PPH", "6", "ea", "buy", "ACME FASTENERS", "AF-1032"),
  line("3047337", "ASSY CONTROL BOX", 2, "88219-M", "WIRE 22AWG BLU", "0.559", "M"),
];
const vault = (): Map<string, string> => new Map(buildBom(parseDelimited([HEAD, ...ROWS].join("\n")), { sourceName: "b.tsv", fingerprint: "a".repeat(64), runDate: "2026-11-08T10:00:00", authorCode: "x", classes, existing: null, pending: [], revisionNotes: true }).files.map((f) => [f.path, f.content] as [string, string]));
const pathOf = (ix: ReturnType<typeof buildIndex>, name: string): string => [...ix.notes.values()].find((n) => n.name === name)!.path;

test("indented rows in BOM order, quantity per parent, a shared part listed under each parent, a document line is not a row", () => {
  const ix = buildIndex(vault(), { classes }), r = bomReport(ix, pathOf(ix, "3027904"));
  assert.deepEqual(r.rows.map((x) => `${x.level}|${x.partNumber}|${x.qty}${x.unit ? " " + x.unit : ""}`), ["0|3027904|null", "1|3047337|1", "2|88159|6", "2|88219-M|0.559 m", "1|88159|4"]);
  assert.equal(r.rows.some((x) => x.partNumber === "3203770"), false, "the importer keeps a document line out of the part usages (a drawing reference), so it is not a row");
  assert.equal(r.truncated, false);
});

test("attributes: make/buy and category from the part number's note, description from the part", () => {
  const ix = buildIndex(vault(), { classes }), r = bomReport(ix, pathOf(ix, "3027904")), by = (pn: string) => r.rows.find((x) => x.partNumber === pn)!;
  assert.equal(by("3047337").makeBuy, "make"); assert.equal(by("88159").makeBuy, "buy");
  assert.match(by("88159").description, /SCREW/); assert.ok(by("3047337").category !== "");
});

test("a usage naming a part with no note is a row marked not in vault; the depth cap is reported, not silent", () => {
  const v = vault(), ix0 = buildIndex(v, { classes });
  for (const n of [...ix0.notes.values()]) if (n.meta.partNumber === "88159" || n.name === "88159") v.delete(n.path);
  const ix = buildIndex(v, { classes }), r = bomReport(ix, pathOf(ix, "3027904"));
  const gone = r.rows.filter((x) => x.partNumber.includes("88159"));
  assert.ok(gone.length >= 2 && gone.every((x) => x.problem === "not in vault" && x.path === null));
  assert.equal(bomReport(ix, pathOf(ix, "3027904"), { maxDepth: 1 }).truncated, true);
});

test("the manufacturer and part number of a line are on its row", () => {
  const ix = buildIndex(vault(), { classes }), r = bomReport(ix, pathOf(ix, "3027904"));
  const screw = r.rows.find((x) => x.level === 2 && x.partNumber === "88159")!;
  assert.deepEqual(screw.sources, [{ manufacturer: "ACME FASTENERS", mpn: "AF-1032" }]);
});

test("CSV for Excel: byte-order mark, quoted fields, part numbers that Excel would change are kept as text", () => {
  const ix = buildIndex(vault(), { classes }), csv = bomReportCsv(bomReport(ix, pathOf(ix, "3027904")));
  assert.ok(csv.startsWith("﻿\"Level\",\"Part Number\""));
  assert.ok(csv.includes('="88159"'), "88159 would lose its zero in Excel");
  assert.ok(csv.includes('="3027904"'));
  assert.ok(!csv.includes('"="'), "a protected value is not also quoted");
  assert.equal(csv.split("\r\n").filter(Boolean).length, 6);   // header + 5 rows
  assert.ok(csv.includes('"0.559","m"'));
});
test("CSV: quotes and commas in a description do not break the row", () => {
  const r = { root: "x", truncated: true, documentLines: 0, rows: [{ level: 0, path: "x", partNumber: "A-1", description: 'CABLE, 3" "BLUE"', qty: null, unit: "", revision: "", category: "", makeBuy: "", sources: [], problem: "" as const }] };
  const csv = bomReportCsv(r);
  assert.ok(csv.includes('"CABLE, 3"" ""BLUE"""')); assert.ok(csv.includes("cut off"));
});

test("D-0182: pinned empty historical revision never expands a newer configuration",()=>{
 const v=vault(), ix0=buildIndex(v,{classes}), path=pathOf(ix0,"3047337 A"), current=v.get(path)!;
 const historical=current.replace(/    part def [^\n]+\{[\s\S]*?\n    \}/,m=>m.split("\n")[0]+"\n    }");
 v.set(path,historical);
 const other=path.replace(" A.md"," B.md"), oldId=/^id: (.*)$/m.exec(current)![1]!;
 v.set(other,current.replace(/^id: (.*)$/m,"id: OBJ-99998").replace(/^uid: (.*)$/m,"uid: synthetic-other").replace(/^revision: A$/m,"revision: B").replace(/^# .*$/m,"# 3047337 B").replaceAll(oldId.replace("-","_"),"OBJ_99998").replaceAll("P_3047337_A","P_3047337_B"));
 const ix=buildIndex(v,{classes}), r=bomReport(ix,path);
 assert.equal(r.rows.length,1);
});
