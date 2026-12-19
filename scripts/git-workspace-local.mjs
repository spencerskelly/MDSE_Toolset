// Provider-independent read-only local Git inspection.
import {execFileSync} from "node:child_process";
import path from "node:path";
import {realpathSync} from "node:fs";
const ensure=(ok,message)=>{if(!ok)throw Error(message);};
export function inspectLocalGit(vault) {
  const root = realpathSync(vault);
  const env = { ...process.env };
  for (const k of Object.keys(env)) if (/^GIT_(DIR|WORK_TREE|INDEX_FILE|COMMON_DIR|OBJECT_DIRECTORY|ALTERNATE_OBJECT_DIRECTORIES|CONFIG.*)$/i.test(k)) delete env[k];
  const run = (...args) => {
    try { return execFileSync("git", ["--no-optional-locks", "-c", "core.fsmonitor=false", "-C", root, ...args],
      { env, encoding: "utf8", timeout: 30000, maxBuffer: 4 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"], windowsHide: true }); }
    catch { throw Error("Local Git inspection failed; use a dedicated local vault clone"); }
  };
  const cleanPath = x => process.platform === "win32" ? x.toLowerCase() : x;
  ensure(cleanPath(realpathSync(run("rev-parse", "--show-toplevel").trim())) === cleanPath(root), "Select the Git worktree root");
  const normalized = cleanPath(root);
  for (const v of [process.env.OneDrive, process.env.OneDriveCommercial, process.env.OneDriveConsumer]) {
    if (!v) continue;
    const p = cleanPath(path.resolve(v));
    ensure(normalized !== p && !normalized.startsWith(p + path.sep), "Vault is inside a known OneDrive root");
  }
  ensure(!root.split(/[\\/]/).some(x => /^onedrive(?:$|[\s-])/i.test(x)), "Vault appears to be inside OneDrive");
  const branch = run("symbolic-ref", "--short", "HEAD").trim(), head = run("rev-parse", "HEAD").trim();
  const status = run("status", "--porcelain=v1", "-z", "--untracked-files=all"), clean = status === "";
  const fetchUrls = run("remote", "get-url", "--all", "origin").trim().split(/\r?\n/);
  const pushUrls = run("remote", "get-url", "--push", "--all", "origin").trim().split(/\r?\n/);
  ensure(run("rev-parse", "HEAD").trim() === head && run("symbolic-ref", "--short", "HEAD").trim() === branch &&
    run("status", "--porcelain=v1", "-z", "--untracked-files=all") === status,
    "Local workspace changed during inspection");
  return { branch, head, clean, fetchUrls, pushUrls };
}

