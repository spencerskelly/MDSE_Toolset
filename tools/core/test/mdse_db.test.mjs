import test from "node:test";
import assert from "node:assert/strict";
import { MdseDb, saveDbFile } from "../src/mdse_db.ts";
import { loadSqlJsNode } from "../src/sqljs_node.ts";

const SQL = await loadSqlJsNode();
const v1 = { name: "t", version: 1, tables: [
  { name: "items", columns: ["id TEXT PRIMARY KEY", "label TEXT"] },
  { name: "drafts", kept: true, columns: ["id TEXT PRIMARY KEY", "json TEXT", "gone TEXT"] }] };
const v2 = { name: "t", version: 2, tables: [
  { name: "items", columns: ["id TEXT PRIMARY KEY", "label TEXT", "extra TEXT"] },
  { name: "drafts", kept: true, columns: ["id TEXT PRIMARY KEY", "json TEXT", "saved_at TEXT"] }] };

test("a new file has the schema and round-trips through its bytes", () => {
  const db = new MdseDb(SQL, v1);
  assert.equal(db.opened, "new");
  db.put("items", { id: "a", label: "A" });
  const gen = db.generation, bytes = db.export();
  assert.equal(db.dirty, true, "exporting is not saving (ADP-004)");
  db.markSaved(gen);
  assert.equal(db.dirty, false);
  const again = new MdseDb(SQL, v1, bytes);
  assert.equal(again.opened, "opened");
  assert.deepEqual(again.all("SELECT * FROM items"), [{ id: "a", label: "A" }]);
  assert.equal(again.meta("schema_version"), "1");
});

test("a new schema version keeps the kept rows for the columns that still exist and drops derived rows", () => {
  const db = new MdseDb(SQL, v1);
  db.put("items", { id: "a", label: "A" });
  db.put("drafts", { id: "d1", json: "{}", gone: "x" });
  const m = new MdseDb(SQL, v2, db.export());
  assert.equal(m.opened, "migrated");
  assert.deepEqual(m.all("SELECT * FROM items"), []);
  assert.deepEqual(m.all("SELECT * FROM drafts"), [{ id: "d1", json: "{}", saved_at: null }]);
  assert.equal(m.meta("schema_version"), "2");
});

test("an unreadable file is replaced, not trusted", () => {
  const db = new MdseDb(SQL, v1, new TextEncoder().encode("not a database"));
  assert.equal(db.opened, "reset");
  assert.deepEqual(db.all("SELECT * FROM items"), []);
});

test("transactions roll back as a whole; clearDerived leaves kept tables alone", () => {
  const db = new MdseDb(SQL, v1);
  db.put("drafts", { id: "d", json: "{}" });
  assert.throws(() => db.tx(() => { db.put("items", { id: "x", label: "X" }); throw new Error("stop"); }));
  assert.deepEqual(db.all("SELECT * FROM items"), []);
  db.put("items", { id: "y", label: "Y" });
  db.clearDerived();
  assert.equal(db.all("SELECT * FROM items").length, 0);
  assert.equal(db.all("SELECT * FROM drafts").length, 1);
});

test("rows written through reused statements survive an export, and writing continues after it", () => {
  const db = new MdseDb(SQL, v1);
  for (let i = 0; i < 50; i++) db.put("items", { id: "a" + i, label: "A" + i });
  const bytes = db.export();
  db.put("items", { id: "b", label: "after export" });
  db.put("items", { id: "a1", label: "replaced" });
  assert.equal(db.all("SELECT count(*) AS n FROM items")[0].n, 51);
  assert.equal(db.one("SELECT label FROM items WHERE id = 'a1'").label, "replaced");
  assert.equal(new MdseDb(SQL, v1, bytes).all("SELECT count(*) AS n FROM items")[0].n, 50);
  db.close();
});

test("ADP-004: a failed write leaves the database dirty and the next save writes the latest contents", async () => {
  const db = new MdseDb(SQL, v1);
  db.put("drafts", { id: "d1", json: "{\"a\":1}" });
  await assert.rejects(saveDbFile(db, async () => { throw new Error("disk full"); }), /disk full/);
  assert.equal(db.dirty, true, "still unsaved after the failure");
  db.put("drafts", { id: "d1", json: "{\"a\":2}" });
  let written = null;
  assert.equal(await saveDbFile(db, async (b) => { written = b; }), true);
  assert.equal(db.dirty, false);
  assert.deepEqual(new MdseDb(SQL, v1, written).all("SELECT json FROM drafts"), [{ json: "{\"a\":2}" }]);
  assert.equal(await saveDbFile(db, async () => { throw new Error("not called"); }), false, "nothing to save");
});

test("ADP-004: overlapping saves run one at a time and a change made during a save is saved next", async () => {
  const db = new MdseDb(SQL, v1), order = [];
  db.put("items", { id: "a", label: "A" });
  let release; const gate = new Promise((r) => { release = r; });
  const first = saveDbFile(db, async () => { order.push("first start"); await gate; order.push("first end"); });
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(order, ["first start"]);
  db.put("items", { id: "b", label: "B" });   // changed while the first save is still writing
  let second = null;
  const next = saveDbFile(db, async (b) => { order.push("second"); second = b; });
  release(); await first; await next;
  assert.deepEqual(order, ["first start", "first end", "second"]);
  assert.equal(db.dirty, false);
  assert.deepEqual(new MdseDb(SQL, v1, second).all("SELECT id FROM items ORDER BY id"), [{ id: "a" }, { id: "b" }]);
});

test("protected draft database refuses corrupt, empty, foreign or version-mismatched bytes",()=>{
 assert.throws(()=>new MdseDb(SQL,v1,new Uint8Array(),true),/original bytes preserved/);
 assert.throws(()=>new MdseDb(SQL,v1,new TextEncoder().encode("bad"),true),/original bytes preserved/);
 const d=new MdseDb(SQL,v1);d.put("drafts",{id:"d",json:"{}",gone:"keep"});const bytes=d.export();
 assert.throws(()=>new MdseDb(SQL,v2,bytes,true),/migration review/);
 assert.throws(()=>new MdseDb(SQL,{...v1,name:"foreign"},bytes,true),/identity/);
 const reopened=new MdseDb(SQL,v1,bytes,true);
 assert.equal(reopened.all("SELECT * FROM drafts")[0].gone,"keep");
});
test("protected database refuses missing kept table even with matching metadata",()=>{
 const d=new MdseDb(SQL,v1);d.run("DROP TABLE drafts");
 assert.throws(()=>new MdseDb(SQL,v1,d.export(),true),/Kept table schema mismatch/);
});
test("kept state excludes derived changes but includes draft modifications",()=>{
 const d=new MdseDb(SQL,v1,null,true),before=d.keptState();
 d.put("items",{id:"x",label:"X"});assert.equal(d.keptState(),before);
 d.put("drafts",{id:"d",json:"draft"});assert.notEqual(d.keptState(),before);
});
