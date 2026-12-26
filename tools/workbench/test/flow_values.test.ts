/* What a flow says back when an engineer submits: empty fields, impossible dates and an ECO link without a number. */
import test from "node:test";
import assert from "node:assert/strict";
import * as F from "../src/flows.ts";
import {planWorkRequest} from "../src/work_requests.ts";

const author = "skellyspencer", now = new Date("2026-12-26T12:00:00Z");
const start = (id: string): { d: F.FlowDef; r: F.FlowRecord } => { const d = F.flowDef(id)!; return { d, r: F.startFlow(d, null, "", author, now, []) }; };
const sec = (d: F.FlowDef, field: string): F.FlowSection => F.flowSections(d).find((s) => s.blocks.some((b) => b.fields?.some((f) => f.id === field)))!;
const fill = (d: F.FlowDef, r: F.FlowRecord, s: F.FlowSection): void => { for (const b of s.blocks) for (const f of b.fields ?? []) if (f.req && f.kind !== "read" && !r.vals[f.id]) r.vals[f.id] = f.kind === "date" ? "2026-12-01" : f.kind === "select" ? f.opts!.find((o) => o)! : "text"; };

test("only real calendar dates are accepted, and a date already passed cannot lie ahead", () => {
  for (const v of ["2026-12-26", "2028-02-29"]) assert.ok(F.isFlowDate(v), v);
  for (const v of ["zzz junk", "2026-02-30", "2026-13-01", "26-12-2026", "", "0001-01-01"]) assert.ok(!F.isFlowDate(v), v);
  const { d, r } = start("TRP"), s = sec(d, "u.date");
  fill(d, r, s);
  for (const [v, want] of [["zzz junk", /Test date: Enter a real date/], ["2027-03-01", /Test date: This date is in the future/]] as [string, RegExp][]) {
    r.vals["u.date"] = v; const out = F.submitSection(d, r, s.key, author, now);
    assert.ok("error" in out); assert.match(out.error, want); assert.deepEqual([...F.fieldProblems(d, r, s, now).keys()], ["u.date"]);
  }
  r.vals["u.date"] = "2026-12-26"; assert.ok("rec" in F.submitSection(d, r, s.key, author, now));
});

test("a target date may lie ahead, stays optional and is still checked when given", () => {
  const { d, r } = start("ISS"), s = sec(d, "r.due"); fill(d, r, s);
  assert.ok("rec" in F.submitSection(d, r, s.key, author, now));
  r.vals["r.due"] = "2027-06-30"; assert.ok("rec" in F.submitSection(d, r, s.key, author, now));
  r.vals["r.due"] = "soon"; assert.ok("error" in F.submitSection(d, r, s.key, author, now));
});

test("no ECO link is assumed, and an existing ECO needs its number", () => {
  const { d, r } = start("ISS"), s = sec(d, "rs.eco"); assert.equal(r.vals["rs.eco"], "");
  fill(d, r, s); assert.ok("rec" in F.submitSection(d, r, s.key, author, now));
  r.vals["rs.eco"] = "Add to an existing ECO";
  const out = F.submitSection(d, r, s.key, author, now); assert.ok("error" in out); assert.match(out.error, /ECO number: Enter the ECO number/);
  r.vals["rs.econo"] = "ECO-00001"; assert.ok("rec" in F.submitSection(d, r, s.key, author, now));
});

test("a section submitted before these checks stays submitted", () => {
  const { d, r } = start("ISS"), s = sec(d, "r.due"); fill(d, r, s);
  const saved = F.submitSection(d, r, s.key, author, now); assert.ok("rec" in saved);
  const old = structuredClone(saved.rec); old.vals["r.due"] = "end of June"; old.sub[s.key]!.hash = F.flowHash(F.sectionContent(d, old, s));
  assert.equal(F.sectionState(d, old, s), "submitted");
});

test("a request names what is missing", () => {
  const input = { description: "", pn: "", revision: "", partWording: "", urgency: "Routine", urgencyReason: "", neededBy: "", recipient: "", values: {} };
  const ask = (x: Partial<typeof input>): string => planWorkRequest("ISS", { ...input, ...x }, author, new Map(), now).problems.join();
  assert.match(ask({}), /what needs to be done/);
  assert.match(ask({ description: "Check it", urgency: "Urgent" }), /why this is urgent/);
  assert.match(ask({ description: "Check it", neededBy: "2001-01-01" }), /in the past/);
  assert.equal(ask({ description: "Check it", pn: "NOT-IN-VAULT", neededBy: "2027-01-10" }), "");
});
