# GitHub workspace setup — candidate

GitHub and GitLab are supported target providers, not dependencies of the model. Select one explicitly per vault deployment. Use a separate private engineering repository; public development source must never contain proprietary data. The shared Git publication validator, numbering, UIDs, SysML and storage contracts are unchanged. See GITLAB_WORKSPACE_SETUP.md for the alternative.

## IT policy

Pin hostname, owner/repository and immutable numeric repository ID; use corporate human identities and approved gh/Git/Obsidian/Node installation. Private repository plan/version must support required enforcement. Require PR-only protected main, no admin or PR bypass, no force pushes/deletion, required independent approvals, dismissal on changed commits, last-push independence, resolved conversations and strict required checks pinned to trusted GitHub Apps. Ensure review eligibility and committer independence through actual policy and negative tests. Protect runner/validator and policy outside the candidate repository. Verify rulesets and inherited controls separately; initial helper checks classic branch protection, not every effective ruleset. No automatic provider fallback.

Registry at approved main: .mdse-github-identities.json. Synthetic example: {"schema":1,"instance":"github.example.test","repositoryId":123,"authors":[{"userId":101,"code":"engineera----","previousCodes":[],"active":true}]}. Never publish real mappings in the toolset. Reserve current and historical codes; migration between hosts must reconcile existing UID suffixes, preserve MDSE codes and old approval evidence. Numeric account IDs are provider scoped, never equate a GitHub ID to a GitLab ID.

## Read-only commands

    gh auth login --hostname github.example.test
    node scripts/github-workspace.mjs identity github.example.test engineering/vault 123
    node scripts/github-workspace.mjs policy github.example.test engineering/vault 123
    node scripts/github-workspace.mjs review github.example.test engineering/vault 123 C:\\MDSE\\Vault
    node scripts/github-workspace.mjs approval github.example.test engineering/vault 123 4 bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb

Identity resolves the active human account from protected main; review requires clean exact published source and approved origin; approval observes latest qualifying exact-commit review IDs and required successful app-pinned check runs. Results are non-authoritative, no automatic approval/merge. Unsupported policy, unavailable permissions, incomplete API pages or changed evidence holds. The helper relies on independently managed gh and credential configuration; no tokens on command lines. Actual host, account, ruleset-only deployments, merge-result checks, protected validator app and two-user negative tests remain unqualified. The validator is shared: see the trusted-runner publication validator in the GitLab guide. GitHub docs: https://docs.github.com/en/rest/pulls/reviews and https://docs.github.com/en/rest/branches/branch-protection.

## Shared provider interface

`workspaceProvider(config, api)` in `scripts/git-workspace-provider.mjs` is the provider-neutral host integration entrypoint. It requires explicit schema 1 configuration (`provider: github`, host, repository and numeric repositoryId), and a separately supplied authenticated API transport for that exact host. It normalizes identity observations while preserving provider/host scope, rechecks them before and after policy/review/approval inspection, and never grants write or merge authority. It is not wired to the desktop yet.

The shared publication validator includes candidate number allocation history and master checks; see the number allocation publication checks in GITLAB_WORKSPACE_SETUP.md. GitHub uses exactly the same validator and approved publication scope as GitLab.

Offline numbered IDs (0.20.149 evaluation source only; unavailable in the 0.20.129 runtime): the administrative candidate [reconciliation workflow](OFFLINE_ID_PUBLICATION.md) prepares a reviewed detached commit against the latest protected target. Final IDs are established at publication; exact PN/CL1 and UID are never reassigned. The same trusted-runner and fresh-target approval requirements apply on both providers. No provider workflow is automatically enabled.
