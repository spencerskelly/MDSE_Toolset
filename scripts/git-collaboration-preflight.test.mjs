import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { collaborationPreflight } from "./git-collaboration-preflight.mjs";

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), "mdse-git-preflight-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const git = (...args) => execFileSync("git", ["-C", dir, ...args], {encoding:"utf8", stdio:["ignore","pipe","pipe"]}).trim();
  git("init", "-b", "shared");
  git("config", "user.name", "Synthetic fixture");
  git("config", "user.email", "fixture@example.invalid");
  git("config", "commit.gpgsign", "false");
  writeFileSync(join(dir,"record.md"),"base");
  git("add","record.md"); git("commit","-m","base");
  const base=git("rev-parse","HEAD");
  git("branch","tracking",base);
  git("branch","--set-upstream-to=tracking","shared");
  return {dir,git,base};
}
test("clean cached upstream is not evidence of remote freshness or authorization", t => {
  const f=fixture(t), report=collaborationPreflight(f.dir);
  assert.equal(report.localPreflightClear,true);
  assert.equal(report.branch,"shared");
  assert.equal(report.ahead,0); assert.equal(report.behind,0);
  assert.equal(report.remoteFreshness,"unknown"); assert.equal(report.mutationAuthorized,false);
  assert.equal(f.git("status","--porcelain"),"");
});
test("untracked, staged and unstaged content block preflight without being modified", t => {
  const f=fixture(t);
  writeFileSync(join(f.dir,"new.md"),"new");
  assert.equal(collaborationPreflight(f.dir).dirty,true);
  f.git("add","new.md");
  assert.equal(collaborationPreflight(f.dir).localPreflightClear,false);
  writeFileSync(join(f.dir,"record.md"),"edited");
  const before=f.git("status","--porcelain");
  assert.equal(collaborationPreflight(f.dir).dirty,true);
  assert.equal(f.git("status","--porcelain"),before);
});
test("ahead, behind, divergent and missing upstream are distinguished", t => {
  const f=fixture(t);
  f.git("commit","--allow-empty","-m","local");
  const local=f.git("rev-parse","HEAD");
  assert.equal(collaborationPreflight(f.dir).ahead,1);
  f.git("switch","tracking"); f.git("commit","--allow-empty","-m","other");
  f.git("switch","shared");
  let r=collaborationPreflight(f.dir);
  assert.equal(r.ahead,1); assert.equal(r.behind,1); assert.match(r.blockers.join(),/diverged/);
  assert.equal(f.git("rev-parse","HEAD"),local);
  f.git("reset","--hard",f.base);
  r=collaborationPreflight(f.dir); assert.equal(r.behind,1); assert.match(r.blockers.join(),/behind/);
  f.git("branch","--unset-upstream"); assert.match(collaborationPreflight(f.dir).blockers.join(),/upstream/);
  f.git("switch","--detach"); assert.match(collaborationPreflight(f.dir).blockers.join(),/Detached/);
});
test("real merge conflict preserves both unmerged index and worktree", t => {
  const f=fixture(t);
  writeFileSync(join(f.dir,"record.md"),"local");
  f.git("commit","-am","local");
  f.git("switch","tracking");
  writeFileSync(join(f.dir,"record.md"),"other");
  f.git("commit","-am","other"); f.git("switch","shared");
  assert.throws(()=>f.git("merge","tracking"));
  const before=f.git("ls-files","--unmerged");
  const r=collaborationPreflight(f.dir);
  assert.equal(r.unmerged,true); assert.ok(r.operations.includes("MERGE_HEAD"));
  assert.equal(r.localPreflightClear,false);
  assert.equal(f.git("ls-files","--unmerged"),before);
});
