#!/usr/bin/env node
// D-0213: standalone, read-only GitLab onboarding/identity/review candidate.
// No vault writes, Git mutations, credentials in output, or approval authority.
import { execFileSync } from "node:child_process";
import { homedir } from "node:os";
import path from "node:path";
import { realpathSync } from "node:fs";
import { pathToFileURL } from "node:url";

const oid = s => typeof s === "string" && /^[0-9a-f]{40}$/.test(s);
const id = n => Number.isSafeInteger(n) && n > 0;
const code = s => typeof s === "string" && /^[a-z][a-z-]{12}$/.test(s);
const ensure = (ok, message) => { if (!ok) throw Error(message); };
const enc = encodeURIComponent;
export const REGISTRY = ".mdse-gitlab-identities.json";

export function gitlabTarget(host, project) {
  ensure(typeof host === "string" && /^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/.test(host) &&
    host.includes(".") && !host.includes("..") && !host.endsWith(".") &&
    host.split(".").every(x => /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(x)), "Use an explicit lowercase GitLab DNS hostname (HTTPS, standard port)");
  ensure(typeof project === "string" && /^[1-9][0-9]*$/.test(project) && id(Number(project)), "Use the numeric GitLab project ID");
  return { host, projectId: Number(project), prefix: "projects/" + project };
}

export function parseGitlabRegistry(raw, target) {
  ensure(typeof raw === "string" && raw.length <= 1024 * 1024, "Identity registry is missing or oversized");
  let r;
  try { r = JSON.parse(raw); } catch { throw Error("Identity registry is not valid JSON"); }
  ensure(r && r.schema === 1 && r.instance === target.host && r.projectId === target.projectId &&
    Array.isArray(r.authors) && r.authors.length > 0, "Identity registry does not bind this GitLab project");
  const users = new Set(), codes = new Set();
  for (const a of r.authors) {
    ensure(a && id(a.userId) && typeof a.active === "boolean" && code(a.code) &&
      Array.isArray(a.previousCodes) && a.previousCodes.every(code), "Invalid author binding");
    ensure(!users.has(a.userId), "Duplicate GitLab user ID in identity registry");
    users.add(a.userId);
    for (const c of [a.code, ...a.previousCodes]) {
      ensure(!codes.has(c), "Duplicate current or historical author code");
      codes.add(c);
    }
  }
  return r.authors;
}

function projectUrl(project, target) {
  let u;
  try { u = new URL(project.web_url); } catch { throw Error("Project URL invalid"); }
  ensure(u.protocol === "https:" && u.hostname === target.host && !u.port && !u.username &&
    !u.password && !u.search && !u.hash && typeof project.path_with_namespace === "string" &&
    u.pathname === "/" + project.path_with_namespace &&
    project.path_with_namespace.split("/").every(x => /^[A-Za-z0-9_.-]+$/.test(x) && x !== "." && x !== ".."),
    "Project URL does not match the approved GitLab host");
  return u.href;
}

export async function gitlabIdentity(api, target) {
  const p = await api(target.prefix);
  ensure(p && p.id === target.projectId && p.visibility === "private" && p.default_branch === "main" &&
    p.archived === false, "Expected an active private GitLab project with main as default");
  const url = projectUrl(p, target);
  const user = await api("user");
  ensure(user && id(user.id) && user.state === "active" && user.bot !== true &&
    typeof user.username === "string" && user.username.length > 0, "An active human GitLab account is required");
  const access = Math.max(p.permissions?.project_access?.access_level ?? 0, p.permissions?.group_access?.access_level ?? 0);
  ensure(Number.isInteger(access) && access >= 30 && access <= 50, "GitLab Developer or higher project membership required");
  const main = await api(target.prefix + "/repository/branches/main");
  ensure(main?.name === "main" && main.protected === true && oid(main.commit?.id), "Main is not protected or its head is unavailable");
  const head = main.commit.id;
  const authors = parseGitlabRegistry(await api(target.prefix + "/repository/files/" + enc(REGISTRY) + "/raw?ref=" + head, true), target);
  const a = authors.find(x => x.userId === user.id);
  ensure(a?.active === true, "Current GitLab account has no active approved author binding");
  const check = await api(target.prefix + "/repository/branches/main");
  ensure(check?.protected === true && check.commit?.id === head, "Protected baseline changed; repeat identity check");
  return { schema: 1, host: target.host, projectId: target.projectId, projectUrl: url,
    userId: user.id, username: user.username, authorCode: a.code, previousCodes: [...a.previousCodes],
    accessLevel: access, baseline: head, observedAt: new Date().toISOString() };
}

// Exact-rule observations only, not a proof of effective group/wildcard rules or merge authorization.
export async function gitlabPolicy(api, target, identity) {
  const p = await api(target.prefix);
  ensure(p?.id === target.projectId && projectUrl(p, target) === identity.projectUrl, "Project changed");
  const findings = [];
  const check = (ok, name) => { if (!ok) findings.push(name); };
  check(p.visibility === "private" && p.default_branch === "main", "Private/default branch configuration not confirmed");
  check(p.only_allow_merge_if_pipeline_succeeds === true, "Successful pipeline not required");
  check(p.only_allow_merge_if_all_discussions_are_resolved === true, "Resolved discussions not required");
  let b = null, approvals = null, rules = null;
  try { b = await api(target.prefix + "/protected_branches/main"); } catch { findings.push("Exact protected main rule unavailable"); }
  if (!b) check(false, "Exact protected main rule not verified");
  if (b) {
    check(b.name === "main" && b.allow_force_push === false, "Force-push disabled not confirmed");
    check(Array.isArray(b.push_access_levels) && b.push_access_levels.length > 0 &&
      b.push_access_levels.every(x => x.access_level === 0 && !x.user_id && !x.group_id && !x.deploy_key_id),
      "Direct push denied not confirmed");
    check(Array.isArray(b.merge_access_levels) && b.merge_access_levels.some(x => x.access_level === 40 || x.access_level === 50) &&
      b.merge_access_levels.every(x => [0, 40, 50].includes(x.access_level) && !x.user_id && !x.group_id && !x.deploy_key_id),
      "Maintainer-only merge rule not confirmed; verify custom roles/groups separately");
  }
  try { approvals = await api(target.prefix + "/approvals"); } catch { findings.push("Mandatory approval settings unavailable (tier or permissions)"); }
  if (!approvals) check(false, "Approval settings not verified");
  if (approvals) {
    check(approvals.merge_requests_author_approval === false, "MR author may approve");
    check(approvals.merge_requests_disable_committers_approval === true, "Committers may approve");
    check(approvals.disable_overriding_approvers_per_merge_request === true, "MR approval rule overrides not disabled");
    check(approvals.reset_approvals_on_push === true && approvals.selective_code_owner_removals === false, "Full reset on push not confirmed");
  }
  try { rules = await api(target.prefix + "/approval_rules?per_page=100"); } catch { findings.push("Approval rules unavailable (tier or permissions)"); }
  if (!rules) check(false, "Approval rule response not verified");
  if (rules) {
    const applicable = Array.isArray(rules) && rules.length < 100 && rules.some(r =>
      ["regular", "any_approver"].includes(r.rule_type) && Number.isInteger(r.approvals_required) &&
      r.approvals_required >= 1 &&
      (r.applies_to_all_protected_branches === true ||
        (Array.isArray(r.protected_branches) && (r.protected_branches.length === 0 ||
          r.protected_branches.some(x => x.name === "main")))));
    check(applicable, "No observable mandatory approval rule covering main");
  }
  return { status: findings.length ? "review-required" : "observations-match",
    findings, limitation: "Not effective-policy certification: verify overlapping group/wildcard rules, role assignments, approval eligibility, pipeline trust and real negative tests on GitLab." };
}

export async function gitlabReview(api, target, identity, local) {
  ensure(local && local.clean === true && local.branch && oid(local.head), "Clean local branch and exact commit required");
  ensure(/^[A-Za-z0-9][A-Za-z0-9._/-]{0,180}$/.test(local.branch) &&
    !local.branch.includes("..") && !local.branch.includes("//") && !local.branch.endsWith("/") &&
    !/^(main|master|trunk|release|production)(\/|$)/i.test(local.branch), "Use an unprotected change branch");
  const p = await api(target.prefix);
  ensure(p?.id === target.projectId && projectUrl(p, target) === identity.projectUrl &&
    p.visibility === "private", "Project changed");
  const urls = [p.http_url_to_repo, p.ssh_url_to_repo].filter(x => typeof x === "string" && x.length);
  ensure(local.fetchUrls?.length === 1 && local.pushUrls?.length === 1 &&
    urls.includes(local.fetchUrls[0]) && urls.includes(local.pushUrls[0]), "Origin fetch/push does not match the selected project");
  const remote = await api(target.prefix + "/repository/branches/" + enc(local.branch));
  ensure(remote?.name === local.branch && remote.protected === false && remote.commit?.id === local.head,
    "Published source branch does not match the exact local commit");
  const query = "?scope=all&state=opened&source_branch=" + enc(local.branch) + "&target_branch=main&per_page=100";
  const matches = await api(target.prefix + "/merge_requests" + query);
  ensure(Array.isArray(matches) && matches.length < 100, "MR listing incomplete");
  const m = matches.filter(x => x.source_project_id === target.projectId && x.target_project_id === target.projectId &&
    x.source_branch === local.branch && x.target_branch === "main");
  ensure(m.length <= 1, "Multiple matching merge requests; review in GitLab");
  let mr = null;
  if (m.length) {
    ensure(id(m[0].iid) && m[0].sha === local.head && m[0].state === "opened", "Existing MR head changed; inspect GitLab");
    mr = { iid: m[0].iid, url: identity.projectUrl + "/-/merge_requests/" + m[0].iid };
  }
  const current = await gitlabIdentity(api, target);
  ensure(current.userId === identity.userId && current.authorCode === identity.authorCode &&
    current.baseline === identity.baseline, "Account or protected baseline changed; repeat review");
  const after = await api(target.prefix + "/repository/branches/" + enc(local.branch));
  ensure(after?.protected === false && after.commit?.id === local.head, "Source head changed; repeat review");
  return { status: "review-link-only", authorCode: identity.authorCode, baseline: identity.baseline,
    sourceBranch: local.branch, sourceHead: local.head, mergeRequest: mr,
    url: mr?.url ?? identity.projectUrl + "/-/merge_requests/new?merge_request%5Bsource_branch%5D=" +
      enc(local.branch) + "&merge_request%5Btarget_branch%5D=main",
    limitation: "Review and approve the actual current diff in GitLab. This is not a publication, approval, or atomic attestation." };
}

function gitlabApi(target) {
  // Do not run glab from the vault (it may contain a local glab configuration).
  // Require IT-managed, TLS-verified glab installation/configuration; no tokens on command lines.
  const env = { ...process.env };
  for (const k of Object.keys(env)) if (/^(GITLAB_TOKEN|GITLAB_ACCESS_TOKEN|OAUTH_TOKEN|GLAB_TOKEN|CI_JOB_TOKEN|GITLAB_REPO|GLAB_CONFIG_DIR|DEBUG|GLAB_DEBUG|GITLAB_DEBUG|CI|GITLAB_CI)$/i.test(k)) delete env[k];
  Object.assign(env, { GITLAB_HOST: target.host, GITLAB_API_HOST: target.host, GLAB_API_PROTOCOL: "https" });
  return async (endpoint, raw = false) => {
    let out;
    try { out = execFileSync("glab", ["api", "--hostname", target.host, "--method", "GET", endpoint],
      { cwd: homedir(), env, encoding: "utf8", timeout: 30000, maxBuffer: 2 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"], windowsHide: true }); }
    catch { throw Error("GitLab read failed; check approved glab installation, account, permissions, TLS and connectivity"); }
    if (raw) return out;
    try { return JSON.parse(out); } catch { throw Error("Invalid GitLab API response"); }
  };
}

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

async function main(args) {
  const [command, host, project, vault, ...extra] = args;
  ensure(["identity", "policy", "review"].includes(command) && !extra.length &&
    (command === "review" ? !!vault : vault === undefined),
    "Usage: node scripts/gitlab-workspace.mjs identity|policy <host> <project-id>; review <host> <project-id> <vault-root>");
  const target = gitlabTarget(host, project), api = gitlabApi(target);
  const identity = await gitlabIdentity(api, target);
  const result = command === "identity" ? identity : command === "policy" ?
    await gitlabPolicy(api, target, identity) : await gitlabReview(api, target, identity, inspectLocalGit(vault));
  console.log(JSON.stringify(result, null, 2));
  if (result.status === "review-required") process.exitCode = 2;
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main(process.argv.slice(2)).catch(e => { console.error("MDSE GitLab: " + e.message); process.exitCode = 1; });
}
