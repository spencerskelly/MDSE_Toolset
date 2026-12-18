import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { localLogsMode, localLogBase, localTransactionRoot, readWithLocalLogs, localLogCreate } from "../src/local_logs.ts";
import { transactionEvidenceStore } from "../src/transaction_evidence.ts";
const sp = "vault_uid: V20261209abcdef\ncollaboration: sharepoint\n";
test("only SharePoint vaults keep logs on the PC", () => {
  assert.equal(localLogsMode(sp), "sharepoint");
  assert.equal(localLogsMode("vault_uid: x\ncollaboration: git\n"), "vault");
  assert.equal(localLogsMode("vault_uid: x\n"), "vault");
  assert.equal(localTransactionRoot(fs, path, "/home/u", {}, "linux", "vault_uid: x\n"), null);
});
test("per-platform base folder", () => {
  assert.equal(localLogBase(path.win32, "C:\\Users\\u", { LOCALAPPDATA: "C:\\Users\\u\\AppData\\Local" }, "win32"), "C:\\Users\\u\\AppData\\Local");
  assert.equal(localLogBase(path.posix, "/Users/u", {}, "darwin"), "/Users/u/Library/Application Support");
  assert.equal(localLogBase(path.posix, "/home/u", { XDG_DATA_HOME: "/data" }, "linux"), "/data");
});
test("the local pseudo-root holds the shared evidence store; a vault without uid is refused", async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "mdse-logs-"));
  const local = localTransactionRoot(fs, path, home, {}, "linux", sp);
  assert.ok(local.startsWith(fs.realpathSync(home)) && fs.existsSync(path.join(local, "_ops", "Transactions")));
  const store = transactionEvidenceStore(fs, path, local);
  assert.deepEqual(store.inspect(), []);
  localLogCreate(fs, path, local, "_ops/Transactions/TX-1-1111111111111111/prepared.json", new TextEncoder().encode("{}"));
  assert.throws(() => localLogCreate(fs, path, local, "_ops/Transactions/TX-1-1111111111111111/prepared.json", new TextEncoder().encode("{}")), /EEXIST/);
  assert.throws(() => localLogCreate(fs, path, local, "Parts/A.md", new Uint8Array(1)), /Invalid local log/);
  assert.equal(store.inspect()[0].state, "review", "an unfinished local log is found by the same store");
  const got = await readWithLocalLogs(fs, path, local, "_ops/Transactions/TX-1-1111111111111111/prepared.json", async () => "vault", (b) => new TextDecoder().decode(b));
  assert.equal(got, "{}");
  assert.equal(await readWithLocalLogs(fs, path, local, "Parts/A.md", async () => "vault", () => "x"), "vault");
  assert.throws(() => localTransactionRoot(fs, path, home, {}, "linux", "collaboration: sharepoint\n"), /no vault_uid/);
});
