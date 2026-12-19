import test from "node:test";
import assert from "node:assert/strict";
test("new offline vaults target Git, and legacy or ambiguous markers require reviewed migration (D-0213)", async () => {
  const { withCollaboration, initVaultFiles } = await import("../src/run.ts");
  const base = { ".vault.yaml": "# id\nvault_uid: UNINITIALIZED\nvault_name: UNINITIALIZED\nauthor: UNINITIALIZED\nmdse_release: x\n" };
  const options = { runDate: "2026-12-10T08:00:00", vaultName: "V", code: "patexample", release: "1" };
  const f = initVaultFiles(base, options).find(x => x.path === ".vault.yaml")!;
  assert.match(f.content, /^vault_name: V\ncollaboration: git$/m);
  assert.equal(withCollaboration("vault_uid: x\n", "git"), "vault_uid: x\ncollaboration: git\n");
  assert.equal(withCollaboration(f.content, "git"), f.content);
  assert.throws(() => initVaultFiles(base, {...options, collaboration:"sharepoint"}), /retired/);
  assert.throws(() => withCollaboration("vault_uid: x\ncollaboration: sharepoint\n", "git"), /migration/);
  assert.throws(() => withCollaboration("collaboration: git\ncollaboration: sharepoint\n", "git"), /migration/);
});
