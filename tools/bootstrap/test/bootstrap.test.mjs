import test from "node:test";
import assert from "node:assert/strict";
import Module, { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { inspectDeploymentJournal, deploymentTextHash, deploymentReleaseFingerprint, previewDeploymentTerminal, recordDeploymentTerminal } from "../../core/src/deployment_journal.ts";
import { bootstrapMain, allPayloads } from "../../base-vault/src/base_vault.ts";
import { buildBaseVault } from "../../base-vault/src/base_vault.ts";
import { deriveAuthorCode as importerDerive } from "../../importer/src/identity.ts";
import fs from "node:fs";

const here = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.join(here, "../../..");
const require = createRequire(import.meta.url);
const classes = JSON.parse(fs.readFileSync(path.join(ROOT, "tools/core/src/classes.json"), "utf8"));
const base = buildBaseVault({ root: ROOT, release: "0.0.0-dev", classes, plugins: allPayloads(ROOT) });

// A minimal stand-in for Obsidian so the plugin class loads.
class Plugin { constructor(app, manifest) { this.app = app; this.manifest = manifest; } addCommand() {} }
const origLoad = Module._load;
Module._load = function (req, ...r) { return req === "obsidian" ? { Plugin, Notice: class { constructor(m) { Notice.log.push(m); } }, Modal: class {}, Setting: class {} } : origLoad.call(this, req, ...r); };
const Notice = globalThis.__N ??= { log: [] }; Notice.log = [];
const shipped = base[".obsidian/plugins/mdse-bootstrap/main.js"];
const loadBootstrap = (loader=require,src=shipped) => {
  const m={exports:{}};
  new Function("module","require","crypto","TextEncoder",src)(m,loader,globalThis.crypto,TextEncoder);
  return m.exports;
};
const BS = loadBootstrap();

function fakeApp(files, enabled = []) {
  const f = new Map(Object.entries(files)), en = new Set(enabled), core = new Set(["file-explorer", "templates"]);
  return { f, en, app: {
    vault: { adapter: { exists: async (p) => f.has(p)||[...f.keys()].some(k=>k.startsWith(p+"/")), read: async (p) => f.get(p), write: async (p, t) => { f.set(p, t); }, mkdir: async () => {}, list:async(p)=>({files:[...f.keys()].filter(k=>k.startsWith(p+"/")&&!k.slice(p.length+1).includes("/")),folders:[]}),stat:async(p)=>f.has(p)?{type:"file",size:Buffer.byteLength(f.get(p))}:null } },
    workspace: { onLayoutReady: (fn) => fn() },
    plugins: { enabledPlugins: en, enablePluginAndSave: async (id) => { en.add(id); } },
    internalPlugins: { getPluginById: () => ({}), getEnabledPluginById: (id) => core.has(id), enablePlugin: async (id) => { core.add(id); }, disablePlugin: async (id) => { core.delete(id); } } }, core };
}
const H = () => loadBootstrap(()=>{throw Error("no obsidian");});

test("author code matches the importer's rule (MOD-002)", () => {
  const h = H();
  for (const n of ["Spencer Skelly", "Skelly, Spencer", "Madonna", "Jean-Luc Picard-Smith", "Bartholomew Featherstonehaugh"]) assert.equal(h.deriveAuthorCode(n), importerDerive(n), n);
  assert.equal(h.deriveAuthorCode("Spencer Skelly"), "skellyspencer");
});

test("the lock written by the base vault parses, and every shipped plugin verifies against it", async () => {
  const h = H(), lock = h.parseLock(base[".obsidian/plugin-lock.yaml"]);
  assert.deepEqual(Object.keys(lock.plugins), ["mdse-bootstrap", "mdse-workbench", "mdse-testbench", "templater-obsidian", "obsidian-git", "advanced-canvas", "inkling"]);
  assert.deepEqual(lock.requiredCorePlugins, ["bases", "canvas", "properties", "file-explorer", "command-palette"]);
  assert.deepEqual(lock.disabledCorePlugins, ["templates"]);
  assert.equal(lock.plugins["templater-obsidian"].settings.templates_folder, "99_System/05_Templates");
  assert.equal(lock.plugins["advanced-canvas"].settings, null);
  assert.equal(lock.plugins["inkling"].settings, null);
  assert.equal(lock.plugins["inkling"].version, "1.0.1");
  for (const [id, e] of Object.entries(lock.plugins)) {
    assert.equal(Object.keys(e.sha256).length, 3, id);
    assert.deepEqual(await h.verifyPlugin(async (p) => base[p] ?? null, id, e), [], id);
  }
  const lock2 = h.parseLock(base[".obsidian/plugin-lock.yaml"]);
  assert.deepEqual(await h.verifyPlugin(async (p) => p.endsWith("obsidian-git/main.js") ? "tampered" : base[p] ?? null, "obsidian-git", lock2.plugins["obsidian-git"]), ["main.js differs"]);
  assert.deepEqual(await h.verifyPlugin(async (p) => p.endsWith("styles.css") ? null : base[p] ?? null, "obsidian-git", lock2.plugins["obsidian-git"]), ["styles.css missing"]);
});

test("governed keys win, the person's other keys stay", () => {
  const h = H();
  const r = h.mergeGoverned({ templates_folder: "x", mine: 1 }, { templates_folder: "99_System/05_Templates", trigger_on_file_creation_mode: "none" });
  assert.deepEqual(r.next, { templates_folder: "99_System/05_Templates", mine: 1, trigger_on_file_creation_mode: "none" }); assert.ok(r.changed);
  assert.equal(h.mergeGoverned({ a: 1 }, { a: 1 }).changed, false);
});

test("run: complete release verification blocks repair when any locked plugin differs", async () => {
  const files={...base,".obsidian/plugins/obsidian-git/main.js":"tampered",".obsidian/plugins/templater-obsidian/data.json":JSON.stringify({templates_folder:"wrong",mine:5})};
  const {app,en,f,core}=fakeApp(files,["mdse-bootstrap"]);Notice.log=[];
  await new BS(app,{id:"mdse-bootstrap"}).run(true);
  assert.deepEqual([...en],["mdse-bootstrap"]);
  assert.deepEqual(Object.fromEntries(f),files);assert.ok(core.has("templates"));
  assert.match(Notice.log.join("\n"),/obsidian-git: main\.js differs/);
});
test("run: tampered Testbench is held before any activation or repair", async () => {
  const files={...base,".obsidian/plugins/mdse-testbench/main.js":"tampered"};
  const {app,en,f,core}=fakeApp(files,["mdse-bootstrap"]);Notice.log=[];
  await new BS(app,{id:"mdse-bootstrap"}).run(true);
  assert.deepEqual([...en],["mdse-bootstrap"]);
  assert.deepEqual(Object.fromEntries(f),files);
  assert.ok(core.has("templates"));
  assert.match(Notice.log.join("\n"),/mdse-testbench: main\.js differs/);
});
test("run: verified legacy release repairs governed keys and preserves user settings",async()=>{
 const files={...base,".obsidian/plugins/templater-obsidian/data.json":JSON.stringify({templates_folder:"wrong",mine:5})};
 const {app,en,f,core}=fakeApp(files,["mdse-bootstrap"]);Notice.log=[];
 await new BS(app,{id:"mdse-bootstrap"}).run(true);
 assert.ok(en.has("mdse-workbench")&&en.has("mdse-testbench")&&!en.has("obsidian-git")&&en.has("templater-obsidian"));
 const t=JSON.parse(f.get(".obsidian/plugins/templater-obsidian/data.json"));assert.equal(t.mine,5);assert.equal(t.templates_folder,"99_System/05_Templates");
 assert.ok(!core.has("templates"));
});
test("managed marker, lease and pending deployment block all repair side effects",async()=>{
 const id="TX-123-0123456789abcdef",op={path:".obsidian/app.json",before:"old",after:"new"};
 for(const extra of [{".mdse/workspace-coordination.json":"{}"},{".mdse/workspace-lease.json":"{}"},{[".mdse/deployment-journal/"+id+".intent.json"]:JSON.stringify({schema:1,kind:"vault-update",meta:{id,actor:"fixture"},operations:[op]})}]){
  const files={...base,...extra}, {app,en,f,core}=fakeApp(files,["mdse-bootstrap"]);Notice.log=[];
  await new BS(app,{id:"mdse-bootstrap"}).run(true);
  assert.deepEqual(Object.fromEntries(f),files);assert.deepEqual([...en],["mdse-bootstrap"]);assert.ok(core.has("templates"));assert.match(Notice.log.join("\n"),/held/);
 }
});
test("terminal deployment evidence permits legacy repair; malformed settings hold before mutation",async()=>{
 const id="TX-123-0123456789abcdef",root=".mdse/deployment-journal/"+id,op={path:".obsidian/app.json",before:"old",after:"new"};
 const extra={[root+".intent.json"]:JSON.stringify({schema:1,kind:"vault-update",meta:{id,actor:"fixture"},operations:[op]}),[root+".receipt.json"]:JSON.stringify({id,state:"completed",attempted:[op.path],verified:[op.path],conflicts:[]})};
 const {app,en}=fakeApp({...base,...extra},["mdse-bootstrap"]);
 await new BS(app,{id:"mdse-bootstrap"}).run(true);assert.ok(en.has("mdse-workbench"));
 const files={...base,...extra,".obsidian/plugins/templater-obsidian/data.json":"{invalid"};
 const bad=fakeApp(files,["mdse-bootstrap"]);Notice.log=[];
 await new BS(bad.app,{id:"mdse-bootstrap"}).run(true);
 assert.deepEqual(Object.fromEntries(bad.f),files);assert.deepEqual([...bad.en],["mdse-bootstrap"]);assert.match(Notice.log.join("\n"),/Malformed plugin settings preserved/);
});
test("read-only release inspection never repairs even in a managed vault",async()=>{
 const files={...base,".mdse/workspace-coordination.json":"{}"},f=fakeApp(files,["mdse-bootstrap"]);Notice.log=[];
 await new BS(f.app,{id:"mdse-bootstrap"}).run(true,true);
 assert.deepEqual(Object.fromEntries(f.f),files);assert.deepEqual([...f.en],["mdse-bootstrap"]);assert.match(Notice.log.join("\n"),/Locked plugin files verified/);
});
test("strict lock rejects missing hashes, duplicate fields and unsafe author paths",()=>{
 const h=H(),lock=base[".obsidian/plugin-lock.yaml"];
 assert.throws(()=>h.parseLock(lock.replace(/^      main\.js: [a-f0-9]{64}\n/m,"")),/Incomplete/);
 assert.throws(()=>h.parseLock(lock.replace("schema: 2","schema: 2\nschema: 2")),/Duplicate/);
 for(const name of ["../Outside","A/B","CON","Bad:Name"])assert.throws(()=>h.bootstrapPersonPath(name),/Unsafe/);
});

test("run: an author already in .vault.yaml is left alone", async () => {
  const Mdse = loadBootstrap(), files = { ...base, ".vault.yaml": "vault_uid: 1\nvault_name: A\nauthor: skellyspencer\n" };
  const { app, f } = fakeApp(files, ["mdse-bootstrap", "mdse-workbench", "mdse-testbench", "templater-obsidian", "obsidian-git", "advanced-canvas", "inkling"]);
  await new Mdse(app, { id: "mdse-bootstrap" }).ensureAuthor();
  assert.match(f.get(".vault.yaml"), /author: skellyspencer/);
});


test("shipped Bootstrap has deterministic shared reader and unbundled source cannot repair",async()=>{
 assert.equal(bootstrapMain(ROOT),shipped);
 assert(!shipped.includes("/* MDSE_SHARED_DEPLOYMENT_READER */ null"));
 const unbundled=loadBootstrap(()=>{throw Error("no obsidian");},fs.readFileSync(path.join(here,"../src/main.js"),"utf8"));
 const f=fakeApp(base,["mdse-bootstrap"]);
 await assert.rejects(unbundled.assertBootstrapWritable(f.app.vault.adapter),/Shared deployment reader missing/);
});
async function reviewedFixture(){
 const id="TX-123-0123456789abcdef",root=".mdse/deployment-journal",path=".obsidian/app.json",after=base[path],before="old";
 const files=[{path,bundledHash:deploymentTextHash(after),beforeHash:deploymentTextHash(before),afterHash:deploymentTextHash(after)}];
 const pin={schema:1,fingerprint:deploymentReleaseFingerprint(files),files};
 const records=new Map([[root+"/"+id+".intent.json",JSON.stringify({schema:1,kind:"vault-update",meta:{id,actor:"fixture"},operations:[{path,before,after}],release:pin})]]);
 const host={list:async()=>[...records.keys()].map(k=>k.slice(root.length+1)),read:async p=>records.get(p)??null,readTarget:async p=>base[p]??null,verifyPinnedRelease:async fp=>assert.equal(fp,pin.fingerprint),createExclusive:async(p,s)=>{assert(!records.has(p));records.set(p,s);}};
 const proposal=await previewDeploymentTerminal(host,id);
 await recordDeploymentTerminal(host,proposal,"reviewer-a","Synthetic recovery",async()=>{});
 return {id,root,records,host};
}
test("shared reviewed disposition has no deployment hold but never authorizes Bootstrap activation",async()=>{
 const x=await reviewedFixture(),files={...base,...Object.fromEntries(x.records)},f=fakeApp(files,["mdse-bootstrap"]);
 const h=H(),r=await h.inspectBootstrapDeployment(f.app.vault.adapter);
 assert.deepEqual(r.holds,await inspectDeploymentJournal(x.host));assert.deepEqual(r.reviewed,[x.id]);assert.equal(r.authorizesWrite,false);
 Notice.log=[];await new BS(f.app,{id:"mdse-bootstrap"}).run(true,true);
 assert.match(Notice.log.join("\n"),/Reviewed historical deployments: 1/);
 await new BS(f.app,{id:"mdse-bootstrap"}).run(true);
 assert.match(Notice.log.join("\n"),/separate coordinated repair\/activation approval required/);
 assert.deepEqual([...f.en],["mdse-bootstrap"]);assert.deepEqual(Object.fromEntries(f.f),files);assert.ok(f.core.has("templates"));
});
test("Bootstrap and shared reader both hold changed reviewed evidence and contradictory receipt",async()=>{
 const x=await reviewedFixture(),key=x.root+"/"+x.id+".intent.json",raw=x.records.get(key),h=H();
 const check=async()=>{
  const files={...base,...Object.fromEntries(x.records)},f=fakeApp(files,["mdse-bootstrap"]),status=await h.inspectBootstrapDeployment(f.app.vault.adapter);
  assert.deepEqual(status.holds,await inspectDeploymentJournal(x.host));assert.equal(status.holds.length,1);
  await new BS(f.app,{id:"mdse-bootstrap"}).run(true);
  assert.deepEqual(Object.fromEntries(f.f),files);assert.deepEqual([...f.en],["mdse-bootstrap"]);
 };
 x.records.set(key,raw+" ");await check();x.records.set(key,raw);
 x.records.set(x.root+"/"+x.id+".receipt.json",JSON.stringify({id:x.id,state:"completed",attempted:[".obsidian/app.json"],verified:[".obsidian/app.json"],conflicts:[]}));await check();
});

test("offline base pins Git plugin but leaves it inactive, including Bootstrap repair",async()=>{
 assert.ok(base[".obsidian/plugins/obsidian-git/main.js"]);
 assert.ok(!JSON.parse(base[".obsidian/community-plugins.json"]).includes("obsidian-git"));
 const files={...base,".vault.yaml":base[".vault.yaml"].replace("author: UNINITIALIZED","author: example------")};
 const {app,en}=fakeApp(files,["mdse-bootstrap"]);await new BS(app,{id:"mdse-bootstrap"}).run(true);
 assert.ok(en.has("mdse-workbench"));assert.ok(!en.has("obsidian-git"));
});
