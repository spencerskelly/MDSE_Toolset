import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { gitlabTarget, parseGitlabRegistry, gitlabIdentity, gitlabPolicy, gitlabReview, inspectLocalGit, REGISTRY } from "./gitlab-workspace.mjs";
const host = "gitlab.example.test", target = gitlabTarget(host, "123");
const head = "a".repeat(40), change = "b".repeat(40), url = "https://" + host + "/engineering/vault";
const base = { schema: 1, instance: host, projectId: 123, authors: [
  { userId: 1, code: "engineera----", previousCodes: ["oldauthor----"], active: true },
  { userId: 2, code: "engineerb----", previousCodes: [], active: true }
] };
const p = { id: 123, visibility: "private", default_branch: "main", archived: false, web_url: url,
  path_with_namespace: "engineering/vault", http_url_to_repo: url + ".git",
  ssh_url_to_repo: "git@" + host + ":engineering/vault.git", permissions: { project_access: { access_level: 30 } },
  only_allow_merge_if_pipeline_succeeds: true, only_allow_merge_if_all_discussions_are_resolved: true };
const main = { name: "main", protected: true, commit: { id: head } };
const source = { name: "eco/test", protected: false, commit: { id: change } };
const local = { branch: "eco/test", head: change, clean: true, fetchUrls: [p.ssh_url_to_repo], pushUrls: [p.ssh_url_to_repo] };
function mock(overrides = {}) {
  const map = { "projects/123": p, user: { id: 1, username: "renamed", state: "active", bot: false },
    "projects/123/repository/branches/main": main,
    ["projects/123/repository/files/" + encodeURIComponent(REGISTRY) + "/raw?ref=" + head]: JSON.stringify(base),
    "projects/123/repository/branches/eco%2Ftest": source,
    "projects/123/merge_requests?scope=all&state=opened&source_branch=eco%2Ftest&target_branch=main&per_page=100": [],
    "projects/123/protected_branches/main": { name: "main", allow_force_push: false, push_access_levels: [{access_level:0}], merge_access_levels:[{access_level:40}] },
    "projects/123/approvals": {merge_requests_author_approval:false, merge_requests_disable_committers_approval:true,
      disable_overriding_approvers_per_merge_request:true,reset_approvals_on_push:true,selective_code_owner_removals:false},
    "projects/123/approval_rules?per_page=100": [{rule_type:"regular", approvals_required:1, protected_branches:[{name:"main"}]}],
    ...overrides };
  return async endpoint => { if (!(endpoint in map) || map[endpoint] instanceof Error) throw Error("unavailable"); return structuredClone(map[endpoint]); };
}
test("target rejects unsafe or ambiguous endpoints and project identifiers", () => {
  for (const x of ["https://gitlab.example.test", "gitlab.example.test:443", "evil.test/path", "x..y", "x.-y.test"]) assert.throws(() => gitlabTarget(x,"123"));
  assert.throws(() => gitlabTarget(host,"0123"));
  assert.throws(() => gitlabTarget(host,"a/b"));
});
test("registry binds instance/project and reserves historical codes", () => {
  assert.equal(parseGitlabRegistry(JSON.stringify(base),target).length,2);
  assert.throws(() => parseGitlabRegistry(JSON.stringify({...base,projectId:124}),target),/bind/);
  const dup = structuredClone(base); dup.authors[1].previousCodes=["oldauthor----"];
  assert.throws(() => parseGitlabRegistry(JSON.stringify(dup),target),/Duplicate/);
  dup.authors[1].previousCodes=[]; dup.authors[1].userId=1;
  assert.throws(() => parseGitlabRegistry(JSON.stringify(dup),target),/Duplicate/);
});
test("authenticated stable numeric ID resolves renamed account; unknown, bot, public and unprotected fail", async () => {
  const a = await gitlabIdentity(mock(),target);
  assert.equal(a.authorCode,"engineera----"); assert.equal(a.username,"renamed");
  assert.equal(a.baseline,head);
  for (const u of [{id:3,username:"other",state:"active"},{id:1,username:"bot",state:"active",bot:true}])
    await assert.rejects(gitlabIdentity(mock({user:u}),target));
  await assert.rejects(gitlabIdentity(mock({"projects/123":{...p,visibility:"public"}}),target));
  await assert.rejects(gitlabIdentity(mock({"projects/123/repository/branches/main":{...main,protected:false}}),target));
  const disabled=structuredClone(base); disabled.authors[0].active=false;
  await assert.rejects(gitlabIdentity(mock({["projects/123/repository/files/"+encodeURIComponent(REGISTRY)+"/raw?ref="+head]:JSON.stringify(disabled)}),target),/active approved/);
});
test("main movement between registry read and confirmation holds identity", async () => {
  const api=mock(); let n=0;
  await assert.rejects(gitlabIdentity(async e => e.endsWith("/branches/main") && ++n===2 ?
    {...main,commit:{id:change}} : api(e),target),/baseline changed/);
});
test("policy reports observations, not authorization; missing settings and unsafe push hold", async () => {
  const a=await gitlabIdentity(mock(),target);
  const pass=await gitlabPolicy(mock(),target,a); assert.equal(pass.status,"observations-match");
  const bad=await gitlabPolicy(mock({"projects/123/approvals":Error("tier"),"projects/123/protected_branches/main":
    {name:"main",allow_force_push:true,push_access_levels:[{access_level:30}],merge_access_levels:[{access_level:40}]} }),target,a);
  assert.equal(bad.status,"review-required"); assert.ok(bad.findings.length>=3);
});
test("review links only clean exact published change; dirty, wrong remote, protected branch, stale heads hold", async () => {
  const a=await gitlabIdentity(mock(),target);
  const r=await gitlabReview(mock(),target,a,local);
  assert.equal(r.status,"review-link-only"); assert.match(r.url,/merge_requests\/new/);
  for(const bad of [{...local,clean:false},{...local,branch:"main"},{...local,pushUrls:["https://wrong.test/vault.git"]},{...local,head}])
    await assert.rejects(gitlabReview(mock(),target,a,bad));
  const mrPath="projects/123/merge_requests?scope=all&state=opened&source_branch=eco%2Ftest&target_branch=main&per_page=100";
  const mr={iid:4,sha:change,source_project_id:123,target_project_id:123,source_branch:"eco/test",target_branch:"main",state:"opened"};
  const existing=await gitlabReview(mock({[mrPath]:[mr]}),target,a,local);
  assert.equal(existing.mergeRequest.url,url+"/-/merge_requests/4");
  await assert.rejects(gitlabReview(mock({[mrPath]:[{...mr,sha:head}]}),target,a,local),/head changed/);
});

test("local Git inspection checks actual worktree root, dirty state and exact remotes", () => {
  const root=mkdtempSync(path.join(tmpdir(),"mdse-gitlab-"));
  try {
    const git=(...a)=>execFileSync("git",["-C",root,...a],{stdio:"pipe"});
    git("init","-b","eco/test");
    git("config","user.name","Synthetic Test");
    git("config","user.email","synthetic@example.test");
    git("remote","add","origin",p.ssh_url_to_repo);
    writeFileSync(path.join(root,"test.md"),"# Synthetic\n");
    git("add","test.md");git("-c","commit.gpgsign=false","commit","-m","Synthetic baseline");
    const good=inspectLocalGit(root);
    assert.equal(good.branch,"eco/test");assert.equal(good.clean,true);
    assert.deepEqual(good.fetchUrls,[p.ssh_url_to_repo]);assert.deepEqual(good.pushUrls,[p.ssh_url_to_repo]);
    writeFileSync(path.join(root,"test.md"),"# Changed\n");
    assert.equal(inspectLocalGit(root).clean,false);
    mkdirSync(path.join(root,"nested"));
    assert.throws(()=>inspectLocalGit(path.join(root,"nested")),/worktree root/);
  } finally {rmSync(root,{recursive:true,force:true});}
});
