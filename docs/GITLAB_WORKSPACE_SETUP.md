# Internal GitLab — workstation and vault setup (candidate)

Owner selected GitLab on 2026-12-16/17 and subsequently confirmed GitHub must remain a fully supported alternative. This guide is the GitLab adapter; see GITHUB_WORKSPACE_SETUP.md for GitHub. D-0213 is the collaboration direction. This is a standalone source candidate; it is not an installed Workbench integration, an internal-server configuration, or a release approval.

## IT / project owner (one time)

- Use a **private** GitLab project for the engineering vault, separate from the public MDSE_v2 toolchain and engineering source-data repositories. Use corporate authentication and individual human accounts; no shared user or service token for human approval. Confirm GitLab version, tier, TLS and backup/restore. The first helper supports a standard HTTPS DNS hostname, not a subpath or custom HTTPS port.
- GitLab Premium/Ultimate is recommended for mandatory approval rules. Free tier cannot be assumed to enforce the required independent review. Configure Settings > Repository > Branch rules: protect main, Allowed to push and merge = No one, Allowed to merge = designated maintainers, force push disabled. Inspect group and wildcard protections too. Engineers normally Developer; limit Maintainer and Owner.
- Settings > Merge requests: require successful pipeline and all discussions resolved; at least one independent eligible approval, prohibit MR creator and committers from approval, prohibit per-MR overrides, remove approvals when new commits arrive. Confirm inherited restrictions and protected CI configuration; test enforcement rather than trusting a settings screenshot. Additional review thresholds by risk remain an owner decision.
- Admin-controlled identity registry: create .mdse-gitlab-identities.json in the separately reviewed initial main baseline. Protect changes with an admin approval policy; ordinary engineering publication excludes dotfiles. Bind instance DNS name + project ID + numeric GitLab user ID to the existing stable 13-character code; reserve historical aliases forever. Never reuse a departing person's code; set active false. Check collisions against existing person notes, all existing UID suffixes, AI codes and legacy records before adoption. Do not change old UIDs, use usernames as stable IDs, or put tokens in this file.

Synthetic example (replace the entire configuration with verified internal values; do not publish real employee mappings in the toolset repository):

    {
      "schema": 1,
      "instance": "gitlab.example.test",
      "projectId": 123,
      "authors": [
        {"userId": 101, "code": "engineera----", "previousCodes": [], "active": true},
        {"userId": 102, "code": "engineerb----", "previousCodes": [], "active": true}
      ]
    }

Keep existing SharePoint vaults read-only during migration: resolve unfinished journals on originating PCs, export personal drafts and settings, capture source and receipt hashes, preserve original vault UID and all IDs, establish reviewed Git baseline and clone outside sync. Keep rollback snapshot; do not merely change the collaboration marker.

## Engineer setup (once per computer)

Install Node 22+, Git and a current approved GitLab CLI (glab) through IT. Authenticate to the approved host in the system browser:

    glab auth login --hostname gitlab.example.test --web
    glab auth status --hostname gitlab.example.test

Verify credential storage is the OS keyring, TLS verification enabled and the correct corporate human account. Do not pass tokens on command lines, use insecure storage, disable certificate checks, use shared/service credentials, or set environment token overrides. Configure Git credential helper/SSH separately under IT policy. The helper pins the API host and HTTPS environment, but relies on the trusted installed glab and its local configuration; it is not an independent host attestation.

Clone the private project locally (example C:\MDSE\Vault), outside SharePoint/OneDrive. Map SharePoint external drawing/datasheet/document/source/redline roots in Workbench separately for each PC. Do not sync .git, .obsidian user settings or the vault through SharePoint. Verify external revision/hash and local availability; use immutable released versions or archive evidence, not only a mutable filename.

## Standalone helper

From the trusted toolchain checkout:

    node scripts/gitlab-workspace.mjs identity gitlab.example.test 123
    node scripts/gitlab-workspace.mjs policy gitlab.example.test 123
    node scripts/gitlab-workspace.mjs review gitlab.example.test 123 "C:\MDSE\Vault"

identity queries the current authenticated account and private project, reads the binding at the protected main commit (not a working-tree file), checks for duplicate IDs/codes and rechecks main. No cached identity or typed name is accepted. It returns a point-in-time observation; no runtime consumes it yet.

policy reads exact main protection, project merge settings, approval settings and rules. It reports findings (exit 2) or observations-match; unavailable tier/permissions is a finding. It cannot certify effective group/wildcard policy, reviewer eligibility or trusted CI. Complete live negative tests before enabling production.

review requires a clean local change branch, matching origin fetch and push URLs, exact published source SHA, and an unprotected source branch; finds an existing open MR or provides a new MR link. It does not create a branch, commit, push, create/approve/merge an MR, alter Git config, bypass journals, or certify the diff. Recheck actual current diff in GitLab. Local inspection rejects known OneDrive paths but cannot recognize all sync tools; IT must enforce the deployment location. The review helper is not a replacement for the existing guarded MDSE publication service.

Exit 1 = failed inspection; no action. Credentials and raw API error output are not printed. The helper runs glab outside the vault and strips common token override environment variables; trust the installed binaries, local OS and configuration. No offline authenticated result is fabricated.

## Daily operation and next integration

Start/resume independent change branch in the approved Git client; use Workbench for note edits and engineering review. Save a reviewed checkpoint, push to the change branch, use review to find/open its MR, request independent review in GitLab, merge only after CI and approval. Update local baseline after release, without automatically combining unapproved changes. Existing shared change-set branch proposal GOV-025 remains pending owner selection.

The new-vault browser control now offers Git only; new vault generation rejects an explicit SharePoint mode. Existing legacy SharePoint markers and personal recovery behavior are retained until reviewed migration. An offline generated Git marker is not an authenticated identity. Next: integrate GitLab identity resolution into Bootstrap, Workbench and Testbench with per-mutation guards; offline Importer preview/export actor is a proposal, desktop verifies it. Retire SharePoint identity UI only after legacy migration and recovery path exist. Add protected GitLab CI validator for canonical UID, PN/revision, SysML and cross-branch claim checks; enforce approval evidence server-side. Preserve controlled redline export. Package together with versions and generated artifacts only after rebuild and testing.

Relevant references: https://docs.gitlab.com/cli/auth/login/ ; https://docs.gitlab.com/cli/api/ ; https://docs.gitlab.com/api/repository_files/ ; https://docs.gitlab.com/api/merge_request_approvals/ ; https://docs.gitlab.com/user/project/merge_requests/approvals/settings/ ; https://docs.gitlab.com/user/project/repository/branches/protection_rules/ .

## Verified build and outstanding integration gates

Toolset 0.20.104 / Importer 0.20.103 (build ede37c97c2) passed the full repository npm test suite and separate browser smoke in [review branch rebuild 50005425520](https://github.com/spencerskelly/MDSE_v2/actions/runs/50005425520). This does not authenticate a real GitLab account or qualify installed desktop operation. The legacy SharePoint identity UI still exists for old vault recovery; do not use it for new deployment. Existing Git runtime still reads the shared author marker; the new helper is not yet a runtime write gate. A private project, host/version/tier and real user mappings are required to qualify the next increment.

## Exact-head approval observation (read-only)

    node scripts/gitlab-workspace.mjs approval gitlab.example.test 123 4 bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb

Use the actual MR IID and SHA of the reviewed diff (not a value copied blindly from current HEAD). Checks project policy, source and MR head, applicable mandatory rules, independent active registry-bound approvers, resolved discussions, and successful MR pipeline for that exact source SHA. Repeats the observation and protected baseline checks. Unsupported fields, hidden groups, rule overrides, differing pipeline SHA (including merged-result pipelines), missing approvals or changed evidence hold. Uses GET only; no approval, push or merge. GitLab approval-state data is not an independent SHA-bound approval receipt; committer exclusion and pipeline trust require effective policy and live tests. Result always denies write/merge authority. See https://docs.gitlab.com/api/merge_request_approvals/ and https://docs.gitlab.com/api/merge_requests/. Verify actual installed version/tier before use.

## Trusted-runner publication validator (candidate)

`node scripts/validate-vault-publication.mjs <trusted-repo> <base-sha> <head-sha> <independent-policy-json>` reads only pinned commit/tree/blob objects, not candidate working-tree content. Policy must be supplied outside the candidate repository by an independently managed runner. Example policy (synthetic): `{"schema":1,"roots":["Parts","Changes"],"extensions":[".md"]}`. Reuse the existing publication scope checks for every introduced linear commit, and inspect both complete Markdown snapshots for UID, ID, primary-symbol, part-master, part/revision and ECO collisions, partial identities, unsafe path aliases and established identity removal/change. Changed governed notes use the existing Core note validator. Exit 0 means only these checks passed; 2 means held; 1 means inspection unavailable. Results may contain private paths; keep logs internal. No migration exceptions, full model conformance, lifecycle/receipt/ledger validation or actual server enforcement yet. Do not run candidate-supplied validators or trust a candidate-provided pipeline or policy. Protect runner configuration and validate the exact current main and candidate SHA again before merge. Production activation remains blocked.

## Shared provider interface

`workspaceProvider(config, api)` in `scripts/git-workspace-provider.mjs` accepts explicit schema 1 configuration (`provider: gitlab`, host and numeric projectId) and an independently supplied authenticated API transport. No cross-provider fallback, no portable numeric account IDs, no write/merge authority. See the GitHub guide for the equivalent alternative.

## Number allocation publication checks (candidate)

The shared validator now checks the existing Workbench number policy/register format at every introduced commit, preserving allocation order and identity fields; removal, rewriting, reuse, nonmonotonic new part allocations, unapproved range changes and issued-to-voided without a reason hold. Only the existing issued-to-voided transition is permitted in this pilot. At final head require issued records to correspond to a master and new controlled masters (ECO, explicitly Assigned part or part in an approved range) to have issued ledger entries; voided/reserved numbers may not be used by a part or ECO. A registered note may be relocated without rewriting its historical allocation path; new allocations must match the current path. Legacy/unregistered imported numbers outside the approved range and established unregistered numbers are counted, not silently allocated. Reconciliation, approved initial policy changes, backfills, reserved-to-issued workflow and full receipt/lifecycle enforcement need separate reviewed work. Use independent publication roots that explicitly permit `_ops/Numbering`; do not broadly permit local `_ops` evidence. Same checks for GitHub and GitLab.

Offline numbered IDs (0.20.149 evaluation source only; unavailable in the 0.20.129 runtime): the administrative candidate [reconciliation workflow](OFFLINE_ID_PUBLICATION.md) prepares a reviewed detached commit against the latest protected target. Final IDs are established at publication; exact PN/CL1 and UID are never reassigned. The same trusted-runner and fresh-target approval requirements apply on both providers. No provider workflow is automatically enabled.
