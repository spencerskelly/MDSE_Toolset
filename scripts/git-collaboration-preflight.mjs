// Read-only Git collaboration preflight. Local tracking refs are NOT remote freshness evidence.
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

export function collaborationPreflight(cwd) {
  const git = (...args) => execFileSync("git", ["--no-optional-locks", "-C", cwd, ...args], {
    encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 32 * 1024 * 1024
  }).trimEnd();
  const optional = (...args) => { try { return git(...args); } catch { return null; } };
  if (git("rev-parse", "--is-inside-work-tree") !== "true") throw Error("A Git working tree is required");
  const root = git("rev-parse", "--show-toplevel");
  const head = optional("rev-parse", "--verify", "HEAD");
  const branch = optional("symbolic-ref", "--quiet", "--short", "HEAD");
  const upstream = branch ? optional("rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{upstream}") : null;
  const upstreamHead = upstream ? optional("rev-parse", "--verify", "@{upstream}") : null;
  const counts = head && upstreamHead ? git("rev-list", "--left-right", "--count", "HEAD...@{upstream}").split(/\s+/).map(Number) : null;
  const status = git("status", "--porcelain=v1", "-z", "--untracked-files=all", "--ignore-submodules=none");
  const dirty = status.length > 0;
  // Unmerged index stages are independent of status display and filename syntax.
  const unmerged = git("ls-files", "--unmerged", "-z").length > 0;
  const operations = ["MERGE_HEAD", "CHERRY_PICK_HEAD", "REVERT_HEAD", "rebase-merge", "rebase-apply", "sequencer", "BISECT_START"]
    .filter(name => {
      const path = git("rev-parse", "--path-format=absolute", "--git-path", name);
      return existsSync(path);
    });
  const blockers = [];
  if (!head) blockers.push("No initial commit");
  if (!branch) blockers.push("Detached HEAD");
  if (!upstreamHead || !counts || counts.length !== 2 || counts.some(n => !Number.isSafeInteger(n) || n < 0)) blockers.push("No comparable upstream");
  if (dirty) blockers.push("Local changes require review");
  if (unmerged) blockers.push("Unmerged index entries");
  if (operations.length) blockers.push("Git operation in progress");
  if (counts?.[1] > 0) blockers.push(counts[0] > 0 ? "Local and upstream history diverged" : "Local branch is behind cached upstream");
  return { root, branch, head, upstream, upstreamHead, ahead: counts?.[0] ?? null,
    behind: counts?.[1] ?? null, dirty, unmerged, operations, blockers,
    localPreflightClear: blockers.length === 0, remoteFreshness: "unknown", mutationAuthorized: false };
}
import { existsSync } from "node:fs";
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const report = collaborationPreflight(process.argv[2] ?? process.cwd());
    console.log(JSON.stringify(report, null, 2));
    process.exitCode = report.localPreflightClear ? 0 : 2;
  } catch (e) {
    console.error("Git preflight unavailable:", e.message);
    process.exitCode = 1;
  }
}
