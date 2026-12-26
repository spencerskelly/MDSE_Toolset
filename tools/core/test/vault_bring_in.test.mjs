import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import MDSE from "../src/mdse_core.js";
import { buildExchangePackage, readExchangePackage, exchangeRelationships } from "../src/vault_exchange.ts";
import { planBringIn, renderBringInNote } from "../src/vault_bring_in.ts";
import { buildBom, parseDelimited } from "../../importer/src/bom.ts";
import { buildIndex } from "../../workbench/src/index.ts";

const classes = JSON.parse(readFileSync(new URL("../src/classes.json", import.meta.url), "utf8"));
const HEAD = "Parent Part Number\tParent CL1\tParent CL2\tParent Part Name\tParent Source\tParent State\tLinenumber\tChild Part Number\tChild CL1\tChild CL2\tChild Name\tChild Source\tChild State\tSSC\tReference Designator\tCild Notes\tFrom\tTO\tAmount\tUnit\tParent Rev";
const row = (n, pn, name) => ["TOP-1", "-A", "01", "TOP ASSEMBLY", "make", "PRODUCTION", String(n), pn, "-A", "01", name, "buy", "PRODUCTION", "", "", "", "", "", "1", "ea", "TOP-1-A01"].join("\t");
const bom = (rows, runDate) => new Map(buildBom(parseDelimited([HEAD, ...rows].join("\n")), { sourceName: "b.tsv", fingerprint: "a".repeat(64), runDate, authorCode: "skellyspencer", classes, existing: null, pending: [], revisionNotes: true }).files.filter((f) => f.path.endsWith(".md") && f.path.startsWith("BOM/")).map((f) => [f.path, f.content]));
const enc = new TextEncoder(), dec = new TextDecoder();
const REQ = (id, uid, title, sysml) => `---\ntype: Requirement\nid: ${id}\nuid: ${uid}\nstatus: Draft\ntags: []\n---\n# ${title}\n\nThe charger shall report state.\n` + (sysml ? "\n" + MDSE.renderSysmlSection(sysml) : "");
async function pack(notes, extra = []) {
  const files = [...[...notes].map(([path, t]) => ({ path, bytes: enc.encode(t) })), { path: ".vault.yaml", bytes: enc.encode("schema: mdse-vault/0.1\n") }, { path: "_ops/ImportReceipts/r.md", bytes: enc.encode("# r\n") }, ...extra];
  const p = await buildExchangePackage({ files, relationships: exchangeRelationships(buildIndex(notes, { classes })), vaultSchema: "mdse-vault/0.1", mdseRelease: "0.20.96", exportedAt: "2026-12-10T21:30:00", exportedBy: "skellyspencer", vaultUid: "old", contract: "# c\n" });
  return readExchangePackage(p.zip);
}
const opts = { packageName: "old-vault.mdse.zip", authorCode: "skellyspencer", runDate: "2026-12-11T08:00:00", classes };
const vaultOf = (m, extraPaths = []) => ({ files: m, allPaths: new Set([...m.keys(), ...extraPaths]) });

test("D-0209: bring-in into an empty vault adds every note byte for byte; config and records stay the target's; a repeat changes nothing", async () => {
  const notes = bom([row(1, "P1", "SCREW MACH 8-32"), row(2, "P2", "WIDGET TURBO")], "2026-11-08T10:00:00");
  notes.set("README.md", "# readme\n");
  const pkg = await pack(notes, [{ path: "Docs/a.pdf", bytes: new Uint8Array([1, 2, 3]) }]);
  const plan = await planBringIn(pkg, vaultOf(new Map([["99_System/23_Saved_Views/README.md", "# views\n"]])), opts);
  assert.deepEqual(plan.counts, { add: notes.size + 1, same: 0, conflict: 0, skipped: 2 }, "a README beside another README is not a name clash");
  assert.equal(plan.total, plan.entries.length);
  for (const [p, t] of notes) assert.equal(plan.writes.find((w) => w.path === p).content, t, p);
  assert.deepEqual([...plan.writes.find((w) => w.path === "Docs/a.pdf").bytes], [1, 2, 3]);
  const after = new Map(plan.writes.filter((w) => w.content).map((w) => [w.path, w.content]));
  const again = await planBringIn(pkg, { ...vaultOf(after, ["Docs/a.pdf"]), readBytes: async () => new Uint8Array([1, 2, 3]) }, opts);
  assert.deepEqual(again.counts, { add: 0, same: notes.size + 1, conflict: 0, skipped: 2 });
  assert.equal(again.writes.length, 0);
});

test("D-0209: old-vault notes do not interfere with re-imported parts; references follow the vault's parts and taken ids are renumbered", async () => {
  const old = bom([row(1, "P1", "SCREW MACH 8-32"), row(2, "P2", "WIDGET TURBO")], "2026-11-08T10:00:00");
  const p2a = [...old].find(([p]) => p.endsWith("/P2 -A.md"))[1], p2aSym = /^primarySymbol: (\S+)$/m.exec(p2a)[1];
  old.set("Requirements/Report state.md", REQ("REQ-00001", "20261108110000000skellyspencer", "Report state", `package REQ_00001 {\n    requirement def R { subject s : ${p2aSym}; }\n}`));
  const fresh = bom([row(1, "A5", "GIZMO ONE"), row(2, "A6", "GIZMO TWO"), row(3, "P2", "WIDGET TURBO"), row(4, "P1", "SCREW MACH 8-32")], "2026-12-01T09:00:00");
  fresh.set("Requirements/Other.md", REQ("REQ-00001", "20261201100000000skellyspencer", "Other", null));
  const plan = await planBringIn(await pack(old), vaultOf(fresh), opts);
  const req = plan.entries.find((e) => e.path === "Requirements/Report state.md");
  assert.equal(req.outcome, "add"); assert.match(req.reason, /REQ-00001 is taken in this vault, renumbered REQ-00002/);
  for (const e of plan.entries.filter((x) => x.path.startsWith("BOM/"))) assert.equal(e.outcome, "conflict", e.path);
  assert.ok(plan.entries.some((e) => /P2 -A\.md$/.test(e.path) && /references to it point there/.test(e.reason)));
  const text = plan.writes.find((w) => w.path === "Requirements/Report state.md").content;
  const freshSym = /^primarySymbol: (\S+)$/m.exec([...fresh].find(([p]) => p.endsWith("/P2 -A.md"))[1])[1];
  assert.notEqual(freshSym, p2aSym, "the fresh import numbered the part differently");
  assert.match(text, /^id: REQ-00002$/m); assert.match(text, /package REQ_00002 \{/);
  assert.ok(text.includes("subject s : " + freshSym), "the reference now names the vault's own part");
});

test("D-0209: a notes-only package from another team becomes MDSE notes; unknown types are conflicts; a repeat changes nothing", async () => {
  const lines = [
    { type: "Requirement", title: "Shall charge at 80 A", properties: { owner: "Team B", tags: ["power"] }, userText: "From Team B's tracker." },
    { type: "Widget", title: "Nope" },
    { type: "Requirement", title: "Has SysML", sysml: "package X {\n    requirement def Y;\n}" },
  ];
  const manifest = { format: "mdse-exchange", formatVersion: 1, vaultSchema: "mdse-vault/0.1", counts: { notes: 3 } };
  const zip = MDSE.zip([["manifest.json", enc.encode(JSON.stringify(manifest))], ["notes.jsonl", enc.encode(lines.map((l) => JSON.stringify(l)).join("\n"))]]);
  const pkg = await readExchangePackage(zip);
  assert.equal(pkg.notesOnly, true);
  const o = { ...opts, packageName: "team-b.mdse.zip" };
  const plan = await planBringIn(pkg, vaultOf(new Map()), o);
  assert.deepEqual(plan.counts, { add: 2, same: 0, conflict: 1, skipped: 0 });
  assert.match(plan.entries.find((e) => e.source === "notes.jsonl line 2").reason, /"Widget" is not an MDSE class/);
  const w = plan.writes.find((x) => x.path === "Imported/team-b/Requirement/Shall charge at 80 A.md");
  assert.ok(w, plan.writes.map((x) => x.path).join());
  assert.match(w.content, /^uid: 20261211080000000skellyspencer$/m); assert.match(w.content, /^id: REQ-00001$/m);
  assert.match(w.content, /^tags: \[power\]$/m); assert.match(w.content, /^importSource: team-b\.mdse\.zip$/m);
  assert.deepEqual(MDSE.validate(w.content, classes).filter((x) => x.code !== "BAD_SUBTYPE"), []);
  assert.equal(MDSE.extractSysml(plan.writes.find((x) => /Has SysML/.test(x.path)).content).trimEnd(), "package X {\n    requirement def Y;\n}");
  const again = await planBringIn(pkg, vaultOf(new Map(plan.writes.map((x) => [x.path, x.content]))), o);
  assert.deepEqual(again.counts, { add: 0, same: 2, conflict: 1, skipped: 0 });
});

test("D-0209: schema — older packages are carried forward by the registry, newer ones refused", async () => {
  const notes = bom([row(1, "P1", "SCREW MACH 8-32")], "2026-11-08T10:00:00");
  const pkg = await pack(notes);
  await assert.rejects(planBringIn({ ...pkg, manifest: { ...pkg.manifest, vaultSchema: "mdse-vault/0.2" } }, vaultOf(new Map()), opts), /newer than this toolset/);
  const steps = [{ from: "mdse-vault/0.0", to: "mdse-vault/0.1", decision: "D-test", describe: "rename makeBuy", file: (path, text) => ({ path, text: text.replace(/^oldKey:/m, "makeBuy:") }) }];
  const older = { ...pkg, manifest: { ...pkg.manifest, vaultSchema: "mdse-vault/0.0" } };
  const f = [...older.files.keys()].find((p) => p.endsWith("/P1.md"));
  older.files = new Map(older.files); older.files.set(f, enc.encode(dec.decode(older.files.get(f)).replace(/^makeBuy:/m, "oldKey:")));
  const plan = await planBringIn(older, vaultOf(new Map()), { ...opts, steps });
  assert.deepEqual(plan.migrations, ["mdse-vault/0.0 → mdse-vault/0.1 (D-test)"]);
  assert.match(plan.writes.find((w) => w.path === f).content, /^makeBuy: buy$/m);
  assert.throws(() => renderBringInNote({ type: "Requirement", title: "x", uid: "u", id: "REQ-00001", properties: { "bad key": 1 } }, opts), /cannot be a frontmatter key/);
});

test("numbered allocation is shared, immediate and deterministic across multiple prefix batches",async()=>{
 const {allocateIds}=await import("../../importer/src/identity.ts");
 const highest=new Map([["OBJ",119],["REQ",7]]);
 const request=(key,prefix,created)=>({key,prefix,created,guid:key});
 const first=allocateIds([request("c","OBJ","2026-01-02"),request("a","OBJ","2026-01-01"),request("b","REQ","2026-01-01")],highest);
 assert.deepEqual([...first.values()],["OBJ-00120","OBJ-00121","REQ-00008"]);
 assert.equal(allocateIds([request("d","OBJ","2026-01-03")],highest).get("d"),"OBJ-00122");
});

test("notes-only repeat and conflicted rows do not consume sequence numbers; subtype prefix is governed",async()=>{
 const makePkg=async(lines)=>{
  const manifest={format:"mdse-exchange",formatVersion:1,vaultSchema:"mdse-vault/0.1",counts:{notes:lines.length}};
  return readExchangePackage(MDSE.zip([["manifest.json",enc.encode(JSON.stringify(manifest))],["notes.jsonl",enc.encode(lines.map(x=>JSON.stringify(x)).join("\n"))]]));
 };
 const one={type:"Requirement",subtype:"functional",title:"Existing"};
 const first=await planBringIn(await makePkg([one]),vaultOf(new Map()),opts);
 const files=new Map(first.writes.map(w=>[w.path,w.content]));
 const more=await planBringIn(await makePkg([one,{type:"Requirement",subtype:"functional",title:"Blocked",path:"Clash.md"},{type:"Requirement",subtype:"functional",title:"Next"},{type:"Requirement",subtype:"standard",title:"Standard"}]),vaultOf(new Map([...files,["Clash.md","# unrelated"]])),opts);
 const next=more.writes.find(w=>w.path.endsWith("/Next.md"));
 assert.equal(MDSE.parse(next.content).meta.id,"REQ-00002");
 assert.equal(MDSE.parse(more.writes.find(w=>w.path.endsWith("/Standard.md")).content).meta.id,"STD-00001");
 assert.equal(more.counts.same,1);assert.equal(more.counts.conflict,1);
});
