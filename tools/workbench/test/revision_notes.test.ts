/* The importer's revision notes (D-0127, D-0135) read by the Workbench: links resolve, the chain and the impact view work on real importer output. */
import test from "node:test";
import assert from "node:assert/strict";
import { buildBom, parseDelimited } from "../../importer/src/bom.ts";
import { buildIndex } from "../src/index.ts";
import * as P from "../src/edit_plm.ts";
import * as E from "../src/edit_eco.ts";
import * as V from "../src/views.ts";
import { classes } from "./harness.ts";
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
const built = (): Map<string, string> => {
  const r = buildBom(parseDelimited(flatText), { sourceName: "bom.tsv", fingerprint: "a".repeat(64), runDate: "2026-10-20T10:00:00", authorCode: "skellyspencer", classes, existing: null, pending: [], revisionNotes: true });
  return new Map(r.files.map((f) => [f.path, f.content]));
};

test("importer revision notes: usages and specializations resolve, the chain lists every CL1, the ECO impact climbs through revision notes", () => {
  const f = built(), ix = buildIndex(f, { classes });
  const unresolved = ix.edges.filter((e) => (e.kind === "hasPart" || e.kind === "specializes") && !e.to);
  assert.deepEqual(unresolved.map((e) => `${e.kind} ${e.toSymbol}`), [], "every part usage and specialization points at a note");
  assert.ok(ix.edges.some((e) => e.kind === "specializes"), "a revision note specializes its part number's note");
  const pn = [...ix.notes.values()].find((n) => n.name === "85011")!;
  assert.deepEqual(P.plmRevisionChain(ix, pn).map((n) => n.name), ["85011", "85011 -B", "85011 -C"]);
  const b = [...ix.notes.values()].find((n) => n.name === "85011 -B")!;
  const impact = E.ecoImpact(ix, [b.path]);
  assert.ok(impact.some((x) => x.partNumber === "85010-001"), "85010-001 pins 85011 at -B99, so it is above the -B note");
  const c = [...ix.notes.values()].find((n) => n.name === "85011 -C")!;
  assert.equal(E.ecoImpact(ix, [c.path]).length, 0, "nothing pins -C99");
});

test("a revision note takes its category from its part number's note, and parts under an assembly can be listed by category (D-0141)", () => {
  const ix = buildIndex(built(), { classes });
  const rev = [...ix.notes.values()].find((n) => n.name === "85011 -C")!, pn = [...ix.notes.values()].find((n) => n.name === "85011")!;   // D-0172: CL1 -0 has no revision note, so a lettered revision is used
  assert.ok(String(pn.meta.bomCategory ?? "") !== "", "the part number note carries the category");
  assert.equal(V.bomCategoryOfNote(ix, rev.path), String(pn.meta.bomCategory));
  const top = [...ix.notes.values()].find((n) => n.name === "85001-002 -N")!, r = V.bomByCategory(ix, top.path);
  assert.ok(r.rows.length > 0 && r.categories.reduce((a, c) => a + c.count, 0) === r.rows.length, "every part is in exactly one category");
});
