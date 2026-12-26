import test from "node:test";
import assert from "node:assert/strict";
import { planVaultUpdate, verifyVaultUpdatePlan, classifyBasePath, assertCompatibleVaultUpdate, applyVaultDeployment, verifyPinnedVaultRelease } from "../src/vault_update.ts";
import { buildBaseVault, allPayloads } from "../../base-vault/src/base_vault.ts";
import { sha256Text } from "../src/sha256.ts";
import { readFileSync } from "node:fs";
import { ROOT } from "./harness.ts";

const classes = JSON.parse(readFileSync(new URL("../../core/src/classes.json", import.meta.url), "utf8"));

const base = buildBaseVault({ root: ROOT, release: "0.0.0-dev", classes, plugins: allPayloads(ROOT) });
const when = "2026-10-19T21:40:00";
const asRead = (m: Map<string, string>) => async (p: string): Promise<string | null> => m.get(p) ?? null;
const apply = (m: Map<string, string>, files: Array<{ path: string; content: string }>): void => { for (const f of files) m.set(f.path, f.content); };

test("an empty folder gets the whole base vault, including the Workbench plugin and its hashes", async () => {
  const r = await planVaultUpdate({ base, read: asRead(new Map()), runDate: when });
  assert.equal(r.status, "WRITE_READY");
  assert.equal(r.summary.add, Object.keys(base).length);
  const get = (p: string): string => r.files.find((f) => f.path === p)!.content;
  assert.ok(r.files.some((f) => f.path === ".obsidian/plugins/mdse-workbench/main.js"));
  assert.deepEqual(JSON.parse(get(".obsidian/community-plugins.json")), ["mdse-bootstrap", "mdse-workbench", "mdse-testbench", "templater-obsidian", "advanced-canvas", "inkling"]);
  const lock = get(".obsidian/plugin-lock.yaml"), main = get(".obsidian/plugins/mdse-workbench/main.js");
  assert.ok(lock.includes(`main.js: ${sha256Text(main)}`), "lock carries the real hash");
  const testbench = get(".obsidian/plugins/mdse-testbench/main.js");
  assert.ok(lock.includes(`main.js: ${sha256Text(testbench)}`), "lock carries the Testbench hash");
  assert.doesNotMatch(lock, /PARTIAL|not_bundled/);
  assert.match(lock, /templates_folder":"99_System\/05_Templates"/);
  assert.match(get(".obsidian/plugins/templater-obsidian/data.json"), /"trigger_on_file_creation_mode": "none"/);
  assert.match(get("99_System/THIRD_PARTY_NOTICES.md"), /AGPL-3.0/);
  assert.ok(!JSON.parse(get(".obsidian/core-plugins.json")).includes("templates"));
});

test("updating an existing vault: controlled files replaced with a saved copy, yours merged or left, identity kept", async () => {
  const v = new Map(Object.entries(base));
  // an older release with the same vault schema: stale managed files and user edits
  v.set("99_System/05_Templates/Template - Requirement.md", "old template\n");
  v.set("99_System/03_Schemas/element-types.yaml", "old: schema\n");
  v.set(".obsidian/plugins/mdse-workbench/main.js", "// old build\n");
  v.set(".obsidian/community-plugins.json", JSON.stringify(["templater-obsidian"]));
  v.set(".obsidian/core-plugins.json", JSON.stringify(["file-explorer", "daily-notes"]));
  v.set(".obsidian/app.json", JSON.stringify({ newLinkFormat: "absolute", vimMode: true, alwaysUpdateLinks: true }));
  v.set(".gitignore", "my-private/\n.DS_Store\n");
  v.set("README.md", "# My own readme\n");
  v.set(".vault.yaml", "vault_uid: 20250101000000000\nvault_name: Acme\nauthor: pat\nmdse_release: 0.0.0-old\nschema: mdse-vault/0.1\n");
  v.set(".obsidian/plugins/mdse-workbench/data.json", '{"defaultFolder":"Projects/Views"}');
  v.set("10_Model/Charger.md", "my note\n"); v.set("Attachments/x.pdf", "pdf");
  const before = new Map(v);
  const r = await planVaultUpdate({ base, read: asRead(v), runDate: when });
  assert.equal(r.status, "WRITE_READY");
  const act = (p: string): string => r.rows.find((x) => x.path === p)!.action;
  assert.equal(act("99_System/05_Templates/Template - Requirement.md"), "replace");
  assert.equal(act("99_System/03_Schemas/element-types.yaml"), "replace");
  assert.equal(act(".obsidian/plugins/mdse-workbench/main.js"), "replace");
  assert.equal(act("README.md"), "left");
  const wrote = new Map(r.files.map((f) => [f.path, f.content]));
  // Every replaced/merged file, including the existing plugin, is backed up before replacement.
  assert.equal(wrote.get("99_System/11_Import/Update 2026-10-19 21.40/Replaced/99_System/05_Templates/Template - Requirement.md"), "old template\n");
  assert.equal(wrote.get("99_System/11_Import/Update 2026-10-19 21.40/Replaced/99_System/03_Schemas/element-types.yaml"), "old: schema\n");
  assert.equal(wrote.get("99_System/11_Import/Update 2026-10-19 21.40/Replaced/.obsidian/plugins/mdse-workbench/main.js"), "// old build\n");
  assert.ok(r.summary.backups >= 6, "plugin and merged settings must have retained recoverable originals");
  const firstMutation = r.files.findIndex((x) => !x.path.includes("/Replaced/"));
  assert.ok(firstMutation > 0 && r.files.slice(0, firstMutation).every((x) => x.path.includes("/Replaced/")),
    "all backups must precede any mutation");
  assert.equal(r.expected[".obsidian/plugins/mdse-workbench/main.js"], "// old build\n");
  assert.equal(r.expected["99_System/11_Import/Update 2026-10-19 21.40/Replaced/.obsidian/plugins/mdse-workbench/main.js"], null);
  assert.deepEqual(await verifyVaultUpdatePlan(r, asRead(v)), []);
  const edited = new Map(v); edited.set("99_System/03_Schemas/element-types.yaml", "edited after preview\n");
  assert.ok((await verifyVaultUpdatePlan(r, asRead(edited))).includes("99_System/03_Schemas/element-types.yaml"));
  const occupied = new Map(v); occupied.set("99_System/11_Import/Update 2026-10-19 21.40/Replaced/.obsidian/plugins/mdse-workbench/main.js", "existing backup");
  assert.ok((await verifyVaultUpdatePlan(r, asRead(occupied))).some((x) => x.includes("Replaced/.obsidian/plugins/mdse-workbench")),
    "never overwrite existing recovery archives");
  assert.deepEqual(JSON.parse(wrote.get(".obsidian/community-plugins.json")!), ["templater-obsidian", "mdse-bootstrap", "mdse-workbench", "mdse-testbench", "advanced-canvas", "inkling"]);
  assert.deepEqual(JSON.parse(wrote.get(".obsidian/core-plugins.json")!).slice(0, 2), ["file-explorer", "daily-notes"]);
  const app = JSON.parse(wrote.get(".obsidian/app.json")!); assert.equal(app.newLinkFormat, "shortest"); assert.equal(app.vimMode, true);
  const ig = wrote.get(".gitignore")!; assert.ok(ig.startsWith("my-private/\n.DS_Store\n")); assert.match(ig, /99_System\/22_Views\/\*/);
  const y = wrote.get(".vault.yaml")!; assert.match(y, /vault_uid: 20250101000000000/); assert.match(y, /vault_name: Acme/); assert.match(y, /mdse_release: 0\.0\.0-dev/); assert.match(y, /schema: mdse-vault\/0\.1/);
  assert.ok(wrote.has("99_System/11_Import/Vault Update 2026-10-19 21.40.md"));
  // never touched: notes, attachments, plugin settings, the readme
  for (const p of ["10_Model/Charger.md", "Attachments/x.pdf", ".obsidian/plugins/mdse-workbench/data.json", "README.md"]) assert.ok(!wrote.has(p), p);
  // applying it makes the next run a no-op, and nothing the user had is lost
  apply(v, r.files);
  for (const [p, t] of before) if (!wrote.has(p)) assert.equal(v.get(p), t, p);
  const again = await planVaultUpdate({ base, read: asRead(v), runDate: "2026-10-19T21:41:00" });
  assert.equal(again.status, "NO_CHANGES"); assert.equal(again.files.length, 0);
});

test("malformed JSON config is left alone, not overwritten", async () => {
  const v = new Map(Object.entries(base)); v.set(".obsidian/app.json", "{not json"); v.set(".obsidian/community-plugins.json", '{"a":1}');
  const r = await planVaultUpdate({ base, read: asRead(v), runDate: when });
  assert.equal(r.rows.find((x) => x.path === ".obsidian/app.json")!.action, "left");
  assert.equal(r.rows.find((x) => x.path === ".obsidian/community-plugins.json")!.action, "left");
  assert.ok(!r.files.some((f) => f.path.startsWith(".obsidian/app.json")));
});

test("file classes: what is controlled, merged or seeded", () => {
  const k = classifyBasePath;
  assert.equal(k("99_System/05_Templates/Template - Info.md"), "controlled"); assert.equal(k(".obsidian/plugin-lock.yaml"), "controlled");
  assert.equal(k(".obsidian/plugins/mdse-workbench/main.js"), "plugin"); assert.equal(k(".obsidian/plugins/mdse-workbench/data.json"), "seed");
  assert.equal(k("README.md"), "seed"); assert.equal(k("99_System/22_Views/README.md"), "seed"); assert.equal(k(".gitignore"), "lines-union"); assert.equal(k(".vault.yaml"), "vault-yaml");
});

test("preview conflicts detect additions and modified settings before Apply without a single write", async () => {
  const original = new Map(Object.entries(base));
  original.delete("99_System/05_Templates/Template - Requirement.md");
  original.set(".obsidian/app.json", JSON.stringify({ vimMode: true }));
  const plan = await planVaultUpdate({ base, read: asRead(original), runDate: "2026-10-19T22:01:04" });
  assert.equal(plan.expected["99_System/05_Templates/Template - Requirement.md"], null);
  assert.deepEqual(await verifyVaultUpdatePlan(plan, asRead(original)), []);
  original.set("99_System/05_Templates/Template - Requirement.md", "user made a note meanwhile");
  original.set(".obsidian/app.json", JSON.stringify({ vimMode: false }));
  const errors = await verifyVaultUpdatePlan(plan, asRead(original));
  assert.ok(errors.includes("99_System/05_Templates/Template - Requirement.md"));
  assert.ok(errors.includes(".obsidian/app.json"));
  assert.ok(errors.length >= 2);
});

test("storage read or permission errors abort planning and revalidation rather than claiming files are missing", async () => {
  const fail = async (path: string): Promise<string | null> => {
    if (path === ".obsidian/app.json") throw new Error("NotAllowedError: permission revoked");
    return null;
  };
  await assert.rejects(planVaultUpdate({ base, read: fail, runDate: when }), /permission revoked/);
  const good = await planVaultUpdate({ base, read: asRead(new Map()), runDate: when });
  await assert.rejects(verifyVaultUpdatePlan(good, fail), /permission revoked/);
});

const deploymentBase={".vault.yaml":"mdse_release: 1.2.0\nschema: mdse-vault/0.1\n",".obsidian/app.json":'{"newLinkFormat":"shortest"}\n',".obsidian/plugins/example/manifest.json":'{"version":"1.2.0"}\n',".obsidian/plugins/example/main.js":"new build\n"};
const meta={id:"TX-123-0123456789abcdef",actor:"fixture",context:"configuration",capability:"synthetic",at:"2026-12-07"};
function deploymentFixture(){
 const files=new Map([[".vault.yaml","mdse_release: 1.1.0\nschema: mdse-vault/0.1\n"],[".obsidian/app.json",'{"vimMode":true}'],[".obsidian/plugins/example/main.js","old build\n"]]);
 const read=asRead(files),host={read,record:async(p:string,s:string)=>{assert(!files.has(p));files.set(p,s);},compareWrite:async(p:string,e:string|null,n:string)=>{assert.equal(await read(p),e);files.set(p,n);}};
 return {files,host,plan:()=>assertCompatibleVaultUpdate({base:deploymentBase,read,runDate:when})};
}
test("deployment verifies full bundled configuration and retains complete intent",async()=>{
 const f=deploymentFixture(),p=await f.plan(),r=await applyVaultDeployment(f.host,deploymentBase,when,p,meta);
 assert.equal(r.state,"completed");assert.equal((await f.plan()).status,"NO_CHANGES");
 const intent=JSON.parse(f.files.get(".mdse/deployment-journal/"+meta.id+".intent.json")!);
 assert.ok(intent.operations.some((w:any)=>w.path===".obsidian/plugins/example/main.js"&&w.before==="old build\n"&&w.after==="new build\n"));
});
test("deployment rejects newer component and malformed governed configuration",async()=>{
 const f=deploymentFixture();f.files.set(".obsidian/plugins/example/manifest.json",'{"version":"2.0.0"}');
 await assert.rejects(f.plan(),/downgrade blocked/);
 f.files.delete(".obsidian/plugins/example/manifest.json");f.files.set(".obsidian/app.json","bad");
 await assert.rejects(f.plan(),/Malformed/);
});
test("deployment interruption preserves intervening edit and pending intent",async()=>{
 const f=deploymentFixture(),p=await f.plan(),write=f.host.compareWrite;
 f.host.compareWrite=async(path,e,n)=>{if(path===".obsidian/plugins/example/main.js"){f.files.set(".obsidian/app.json","external edit");throw Error("interrupted");}await write(path,e,n);};
 await assert.rejects(applyVaultDeployment(f.host,deploymentBase,when,p,meta),/held/);
 assert.equal(f.files.get(".obsidian/app.json"),"external edit");
 assert.ok(f.files.has(".mdse/deployment-journal/"+meta.id+".intent.json"));assert.ok(!f.files.has(".mdse/deployment-journal/"+meta.id+".receipt.json"));
});


test("new deployment intent pins unchanged configuration as well as changed targets",async()=>{
 const f=deploymentFixture();f.files.set(".obsidian/plugins/example/manifest.json",deploymentBase[".obsidian/plugins/example/manifest.json"]);
 await applyVaultDeployment(f.host,deploymentBase,when,await f.plan(),meta);
 const p=JSON.parse(f.files.get(".mdse/deployment-journal/"+meta.id+".intent.json")!);
 assert.equal(p.release.files.length,Object.keys(deploymentBase).length);
 const unchanged=p.release.files.find((w:any)=>w.path.endsWith("manifest.json"));
 assert.equal(unchanged.beforeHash,unchanged.afterHash);
 await verifyPinnedVaultRelease(deploymentBase,f.host.read,p.release.fingerprint,when);
 f.files.set(".obsidian/plugins/example/manifest.json",'{"version":"2.0.0"}');
 await assert.rejects(verifyPinnedVaultRelease(deploymentBase,f.host.read,p.release.fingerprint,when),/downgrade blocked/);
 await assert.rejects(verifyPinnedVaultRelease({...deploymentBase,".obsidian/app.json":"{}"},f.host.read,p.release.fingerprint,when),/payload differs/);
});

test("core-plugins.json in Obsidian's object form is merged, not held as malformed", async () => {
  const path = ".obsidian/core-plugins.json", base = { [path]: JSON.stringify(["file-explorer", "canvas", "bases"]) };
  const vault = JSON.stringify({ "file-explorer": true, canvas: false, sync: true, templates: false });
  const read = async (p: string) => (p === path ? vault : null);
  const plan = await planVaultUpdate({ base, read, runDate: "2026-12-14T01:00:00" });
  assert.equal(plan.rows[0]!.action, "merge");
  assert.deepEqual(JSON.parse(plan.files.find((f) => f.path === path)!.content), { "file-explorer": true, canvas: true, sync: true, templates: false, bases: true });
  const again = await planVaultUpdate({ base, read: async (p) => (p === path ? plan.files.find((f) => f.path === path)!.content : null), runDate: "2026-12-14T01:00:00" });
  assert.equal(again.status, "NO_CHANGES");
});

test("configuration deployment cannot relabel an older, newer, missing or duplicate schema",async()=>{
 for(const marker of [
   "mdse_release: 1.1.0\nschema: mdse-vault/0.0\n",
   "mdse_release: 1.1.0\nschema: mdse-vault/0.2\n",
   "mdse_release: 1.1.0\n",
   "mdse_release: 1.1.0\nschema: mdse-vault/0.1\nschema: mdse-vault/0.2\n"
 ]){
   const f=deploymentFixture();f.files.set(".vault.yaml",marker);const before=[...f.files];
   await assert.rejects(f.plan(),/explicit migration required/);
   await assert.rejects(planVaultUpdate({base:deploymentBase,read:f.host.read,runDate:when}),/explicit migration required/);
   assert.deepEqual([...f.files],before);
 }
});
test("preview pins unchanged vault marker even when only another managed file changes",async()=>{
 const f=deploymentFixture();f.files.set(".vault.yaml",deploymentBase[".vault.yaml"]);
 const plan=await f.plan();assert.equal(plan.expected[".vault.yaml"],deploymentBase[".vault.yaml"]);
 f.files.set(".vault.yaml","mdse_release: 1.2.0\nschema: mdse-vault/0.2\n");
 assert.ok((await verifyVaultUpdatePlan(plan,f.host.read)).includes(".vault.yaml"));
 await assert.rejects(applyVaultDeployment(f.host,deploymentBase,when,plan,meta),/explicit migration required/);
});

test("local offline default never activates Git on update, but an existing enabled Git entry is preserved",async()=>{
 const p=".obsidian/community-plugins.json",v=new Map(Object.entries(base));
 v.set(p,JSON.stringify(["obsidian-git","my-plugin"]));
 const r=await planVaultUpdate({base,read:asRead(v),runDate:"2026-12-22T18:00:00"});
 apply(v,r.files);
 const ids=JSON.parse(v.get(p)!);assert.ok(ids.includes("obsidian-git")&&ids.includes("my-plugin")&&ids.includes("mdse-workbench"));
});

test("existing software deployment pins configuration without requiring absent or replacing edited concept models",async()=>{
 const f=deploymentFixture(),absent="0_Concepts/A.md",edited="0_Concepts/B.md",payload={...deploymentBase,[absent]:"shipped A",[edited]:"shipped B"};
 f.files.set(edited,"engineer-owned B");
 const plan=await assertCompatibleVaultUpdate({base:payload,read:f.host.read,runDate:when});
 assert.ok(!plan.files.some(w=>w.path.startsWith("0_Concepts/")));
 const receipt=await applyVaultDeployment(f.host,payload,when,plan,meta);assert.equal(receipt.state,"completed");
 assert.equal(f.files.has(absent),false);assert.equal(f.files.get(edited),"engineer-owned B");
 const intent=JSON.parse(f.files.get(".mdse/deployment-journal/"+meta.id+".intent.json")!);
 assert.ok(intent.release.files.every((f:any)=>!f.path.startsWith("0_Concepts/")));
 await verifyPinnedVaultRelease(payload,f.host.read,intent.release.fingerprint,when);
});
