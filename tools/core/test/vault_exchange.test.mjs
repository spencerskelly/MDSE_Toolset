import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import MDSE from "../src/mdse_core.js";
import { buildExchangePackage, readExchangePackage, exchangeRelationships, exchangeNoteOf, exchangeProperties, exchangeExcluded, exchangeUnzip, EXCHANGE_FORMAT } from "../src/vault_exchange.ts";
import { vaultMigrationPath, compareVaultSchema, vaultSchemaOf, CURRENT_VAULT_SCHEMA } from "../src/vault_migrations.ts";
import { buildBom, parseDelimited } from "../../importer/src/bom.ts";
import { buildIndex } from "../../workbench/src/index.ts";

const classes = JSON.parse(readFileSync(new URL("../src/classes.json", import.meta.url), "utf8"));
const HEAD = "Parent Part Number\tParent CL1\tParent CL2\tParent Part Name\tParent Source\tParent State\tLinenumber\tChild Part Number\tChild CL1\tChild CL2\tChild Name\tChild Source\tChild State\tSSC\tReference Designator\tCild Notes\tFrom\tTO\tAmount\tUnit\tParent Rev";
const row = (n, pn, name) => ["TOP-1", "-A", "01", "TOP ASSEMBLY", "make", "PRODUCTION", String(n), pn, "-A", "01", name, "buy", "PRODUCTION", "", "", "", "", "", "1", "ea", "TOP-1-A01"].join("\t");
export function bomVault() {
  const r = buildBom(parseDelimited([HEAD, row(1, "P1", "SCREW MACH 8-32"), row(2, "P2", "WIDGET TURBO")].join("\n")), { sourceName: "b.tsv", fingerprint: "a".repeat(64), runDate: "2026-11-08T10:00:00", authorCode: "skellyspencer", classes, existing: null, pending: [], revisionNotes: true });
  return new Map(r.files.filter((f) => f.path.endsWith(".md")).map((f) => [f.path, f.content]));
}
const enc = new TextEncoder();
async function exported(extra = []) {
  const notes = bomVault(), ix = buildIndex(notes, { classes });
  const files = [...[...notes].map(([path, t]) => ({ path, bytes: enc.encode(t) })),
    { path: ".vault.yaml", bytes: enc.encode("schema: mdse-vault/0.1\n") }, { path: "99_System/06_Config/BOM Categories.md", bytes: enc.encode("# x\n") },
    { path: "Docs/drawing.pdf", bytes: new Uint8Array([37, 80, 68, 70, 0, 255]) }, { path: ".obsidian/app.json", bytes: enc.encode("{}") },
    { path: "_ops/Transactions/t.json", bytes: enc.encode("{}") }, { path: "_ops/ImportReceipts/r.md", bytes: enc.encode("# r\n") }, ...extra];
  return { notes, ix, pkg: await buildExchangePackage({ files, relationships: exchangeRelationships(ix), vaultSchema: "mdse-vault/0.1", mdseRelease: "0.20.96", exportedAt: "2026-12-10T21:30:00", exportedBy: "skellyspencer", vaultUid: "v1", contract: "# contract\n" }) };
}

test("D-0209: export carries every shared file byte for byte, leaves local and tool files out, and lists notes and relationships", async () => {
  const { notes, pkg } = await exported();
  const m = pkg.manifest;
  assert.equal(m.format, EXCHANGE_FORMAT); assert.equal(m.formatVersion, 1); assert.equal(m.vaultSchema, "mdse-vault/0.1");
  assert.equal(m.counts.notes, [...notes.keys()].filter((p) => p.startsWith("BOM/")).length, "every BOM note is a governed note; the Findings report is not");
  assert.deepEqual(m.files.filter((f) => f.path.startsWith(".obsidian") || f.path.startsWith("_ops/Transactions")), []);
  assert.equal(m.files.find((f) => f.path === "Docs/drawing.pdf").role, "attachment");
  assert.equal(m.files.find((f) => f.path === ".vault.yaml").role, "config");
  assert.equal(m.files.find((f) => f.path === "_ops/ImportReceipts/r.md").role, "record");
  const zip = await exchangeUnzip(pkg.zip);
  for (const [p, t] of notes) assert.equal(new TextDecoder().decode(zip.get("files/" + p)), t, p);
  assert.deepEqual([...zip.get("files/Docs/drawing.pdf")], [37, 80, 68, 70, 0, 255]);
  const top = pkg.notes.find((n) => n.title === "TOP-1 -A");
  assert.equal(top.properties.revision, "-A"); assert.deepEqual(top.properties.tags, []);
  assert.match(top.sysml, /part widgetTurbo : OBJ_\d+::P_P2__A/); assert.match(top.sourceText, /^- BOM revision of: TOP-1/);
  const rel = new TextDecoder().decode(zip.get("relationships.csv")).split("\r\n");
  assert.equal(rel[0], "from_uid,from_id,kind,to_uid,to_id,to_symbol,label,via,detail");
  const p2a = pkg.notes.find((n) => n.title === "P2 -A");
  assert.ok(rel.some((l) => l.startsWith(top.uid + "," + top.id + ",hasPart," + p2a.uid + "," + p2a.id)), "the structure line is a hasPart row between uids");
  const csv = new TextDecoder().decode(zip.get("notes.csv")).split("\r\n");
  assert.match(csv[0], /^uid,id,type,subtype,status,title,path,.*\bbomType\b/);
});

test("D-0209: reading a package checks format, hashes and counts", async () => {
  const { pkg } = await exported();
  const back = await readExchangePackage(pkg.zip);
  assert.equal(back.notes.length, pkg.manifest.counts.notes); assert.equal(back.notesOnly, false);
  assert.equal(back.files.size, pkg.manifest.files.length);
  // tamper one file
  const zip = await exchangeUnzip(pkg.zip), entries = [...zip];
  const i = entries.findIndex(([p]) => p.endsWith("drawing.pdf")); entries[i] = [entries[i][0], new Uint8Array([1, 2, 3])];
  await assert.rejects(readExchangePackage(MDSE.zip(entries)), /does not match its hash/);
  const m = JSON.parse(new TextDecoder().decode(zip.get("manifest.json")));
  await assert.rejects(readExchangePackage(MDSE.zip([["manifest.json", enc.encode(JSON.stringify({ ...m, formatVersion: 2 }))], ["notes.jsonl", zip.get("notes.jsonl")]])), /format version 2 is not supported/);
  await assert.rejects(readExchangePackage(MDSE.zip([["manifest.json", enc.encode(JSON.stringify({ ...m, format: "other" }))], ["notes.jsonl", zip.get("notes.jsonl")]])), /Unknown package format/);
});

test("D-0209: an attachment can be listed with its hash but left out of the ZIP", async () => {
  const { pkg } = await exported([{ path: "Docs/big.pdf", bytes: null, size: 10, sha256: "b".repeat(64) }]);
  const f = pkg.manifest.files.find((x) => x.path === "Docs/big.pdf");
  assert.deepEqual([f.included, f.bytes, f.sha256], [false, 10, "b".repeat(64)]);
  assert.equal(pkg.manifest.counts.attachmentsListedOnly, 1);
  assert.equal((await readExchangePackage(pkg.zip)).files.has("Docs/big.pdf"), false);
});

test("D-0209: frontmatter values, exclusions and the schema registry", () => {
  assert.deepEqual(exchangeProperties('---\na: "x: y"\nb: [p, "q"]\nc:\n  - one\n  - two\nd:\ne: 3\n---\n'), { a: "x: y", b: ["p", "q"], c: ["one", "two"], d: "", e: "3" });
  assert.equal(exchangeNoteOf("x.md", "# plain\n"), null);
  for (const p of [".git/HEAD", ".obsidian/workspace.json", ".mdse/db", "_ops/Transactions/a", "99_System/22_Views/v.canvas", "a/Thumbs.db"]) assert.equal(exchangeExcluded(p), true, p);
  for (const p of [".vault.yaml", ".gitignore", "99_System/22_Views/README.md", "_ops/ImportReceipts/r.md", "BOM/x.md"]) assert.equal(exchangeExcluded(p), false, p);
  assert.equal(CURRENT_VAULT_SCHEMA, "mdse-vault/0.1");
  assert.deepEqual(vaultMigrationPath("mdse-vault/0.1"), []);
  assert.throws(() => vaultMigrationPath("mdse-vault/0.2"), /newer than this toolset/);
  assert.throws(() => vaultMigrationPath("mdse-vault/0.0"), /No migration step from mdse-vault\/0.0/);
  const steps = [{ from: "mdse-vault/0.1", to: "mdse-vault/0.2", decision: "D-x", describe: "a" }, { from: "mdse-vault/0.2", to: "mdse-vault/1.0", decision: "D-y", describe: "b" }];
  assert.deepEqual(vaultMigrationPath("mdse-vault/0.1", "mdse-vault/1.0", steps).map((s) => s.decision), ["D-x", "D-y"]);
  assert.ok(compareVaultSchema("mdse-vault/0.10", "mdse-vault/0.9") > 0);
  assert.equal(vaultSchemaOf("mdse_release: 1\nschema: mdse-vault/0.1\n"), "mdse-vault/0.1");
});
