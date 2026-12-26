// Read-only checkpoint verification: exact clean HEAD on a live Git remote ref.
// Does not push, change refs, claim qualification or approve deployment.
import { execFileSync } from "node:child_process";
const [remote, branch] = process.argv.slice(2);
const run = (...args) => execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
try {
  if (!remote || !branch || remote.startsWith("-") || branch.startsWith("-")) throw new Error("Usage: node scripts/check-remote-checkpoint.mjs <remote> <branch>");
  run("check-ref-format", "refs/heads/" + branch);
  run("remote", "get-url", remote);
  if (run("status", "--porcelain", "--untracked-files=all")) throw new Error("Working tree is not clean");
  const local = run("rev-parse", "HEAD");
  const ref = "refs/heads/" + branch;
  const lines = run("ls-remote", "--exit-code", remote, ref).split("\n");
  const exact = lines.map(s => s.split("\t")).filter(([sha, name]) => name === ref && /^[0-9a-f]{40,64}$/.test(sha));
  if (exact.length !== 1 || exact[0][0] !== local) throw new Error("Remote branch does not equal committed HEAD");
  console.log(JSON.stringify({remote, branch, commit: local, sourceSynchronized: true, qualified: false}));
} catch (error) {
  console.error("Checkpoint not verified:", error.message);
  process.exitCode = 1;
}
