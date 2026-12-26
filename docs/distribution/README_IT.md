# IT setup, deployment and support

**Candidate status:** production use is not approved. GitHub and GitLab identity/review helpers are available, but desktop authentication integration, server-side validation, real Windows acceptance and migration remain open. Use a private test project and synthetic vault until the engineering release owner authorizes further scope.

## 1. Information required from IT

Complete the following before deploying to a team. Copy [IT_SETUP_TEMPLATE.md](IT_SETUP_TEMPLATE.md) outside the verified package, fill in the non-secret values, and distribute it through an approved internal channel. No corporate server details or credentials are bundled.

| Required input | IT value |
| --- | --- |
| Selected provider and HTTPS hostname (standard DNS/HTTPS port) | Pending |
| Provider version and subscription tier | Pending |
| Private vault repository/project ID, clone URL (GitHub owner/repo also) | Pending |
| Corporate authentication, MFA/SSO and approved credential storage | Pending |
| Network access, proxy and corporate certificate requirements | Pending |
| Admin, Developer, reviewer and release-authority groups | Pending |
| Approved Obsidian, Git, selected gh/glab CLI and Node.js 22+ installers | Pending |
| Local non-synced vault and package paths | Pending |
| SharePoint library names, logical roots and access permissions | Pending |
| Backup/restore, retention, support and change-approval contacts | Pending |
| Trusted CI runner and protected pipeline enforcement | Pending |

Obsidian minimum version is in base-vault/.obsidian/plugin-lock.yaml (1.13.0 in the current build). Verify actual supported desktop versions and extensions. The offline HTML does not need a web server or npm. Administrative commands use Node.js 22+ and included dependency modules, not a development checkout. Provider helpers require Git and the selected gh/glab CLI, with approved TLS trust and credential configuration. Do not disable TLS or use shared human accounts.

## 2. Package verification and distribution

Obtain the ZIP from the authorized engineering distribution channel; independently verify its published SHA-256. Extract to a short non-synced folder. From that folder run:

    node scripts/package-integrity.mjs

This checks the complete manifest inventory, including hidden files, byte counts and SHA-256. It detects changes against the supplied manifest; it does not authenticate a maliciously replaced manifest. Obtain the checksum through a trusted channel. Verify component versions and candidate status in package-manifest.json. Distribute the full verified package, not individual mixed-version files.

Retain previous packages and approval records. The manifest sourceCommit pins the toolset source; this is not the engineering vault commit. Do not put the deployment package itself in the engineering vault or its Git history. Review third-party plugin notice/source and license obligations before redistribution; base-vault contains the pinned plugin notices and bundled runtime.

## 3. Git hosting and access

Select GitHub or GitLab; both use the same independent publication validator. Do not require an account on both. The following GitLab configuration is retained; GitHub-specific configuration follows.

Create a private engineering vault project independent of the public toolset repository. Use corporate identities and least privilege; engineers normally have Developer, designated release authorities have Maintainer. Confirm the actual tier supports mandatory approvals (Premium/Ultimate recommended); do not assume GitLab Free can enforce independent approvals.

Protect main: no direct pushes, no force pushes; merge only through authorized maintainers after required independent approvals, successful trusted pipeline and resolved discussions. Disable MR author/committer self-approval and per-MR rule overrides where supported; reset approvals on changed commits. Review inherited/group and wildcard rules, protected CI definitions and actual negative tests. A successful helper policy observation is not proof of enforcement.

Provision a separate admin-reviewed initial baseline and protect the identity registry and workspace policy from ordinary engineering modifications. Use an appropriate independent control for these files, e.g. protected approval rules / Code Owners where available. Define a trusted server-side validator for UID/PN/revision collisions, approved paths, immutable receipts, exact reviewed changes and lifecycle integrity; the complete validator is not included yet. Do not permit production release until it is implemented and qualified.

### Stable identity registry

At the root of the approved main baseline, create .mdse-gitlab-identities.json with the schema below. Example values are synthetic; never deploy them as real identities.

    {
      "schema": 1,
      "instance": "gitlab.example.test",
      "projectId": 123,
      "authors": [
        {"userId": 101, "code": "engineera----", "previousCodes": [], "active": true}
      ]
    }

Map immutable numeric user IDs, not usernames/email, to the stable 13-character MDSE code. Match existing author codes and aliases, scan historical note UID suffixes and AI codes for collisions, never recycle a departed person's code, mark inactive instead of deleting historical evidence. Do not put tokens in the registry. Commit only in the internal project with separately reviewed admin authorization.

From the extracted package directory:

    glab auth login --hostname GITLAB_HOST
    node scripts/gitlab-workspace.mjs identity GITLAB_HOST PROJECT_ID
    node scripts/gitlab-workspace.mjs policy GITLAB_HOST PROJECT_ID

The helper uses approved glab authentication, requires a standard HTTPS hostname, checks protected main identity binding and observes project policies. It does not configure GitLab, sign in for someone else or authorize desktop writes. It strips common token override environment variables. Verify credential/keyring settings and TLS manually. An unavailable approval-policy API or nonzero exit is a hold.

For an existing MR, use `node scripts/gitlab-workspace.mjs approval GITLAB_HOST PROJECT_ID MR_IID REVIEWED_SHA` to observe mandatory rules, independent registry-bound reviewers and exact-head successful MR pipeline. This never approves or merges and is not a server-side validator or proof that approval is bound to SHA. Unsupported/hidden rules or different pipeline SHA hold. Confirm actual GitLab version and tier and run live negative tests.

## 4. Storage boundaries

- Each engineer has a separate local Git clone. Do not put a vault, .git, personal databases, credentials or local recovery journals in a synced SharePoint folder.
- PDM owns CAD and revision-controlled drawing originals; SharePoint owns other external documents, datasheets, validation originals and approved exports. Assign consistent logical root names; local mappings can differ. Preserve immutable revisions or archive evidence; confirm references/hash and access.
- Backup local drafts/settings and recovery evidence separately. Back up the internal repository and the supporting file store with retention and restore testing. Never assume Git stores ignored .mdse data.
- Keep .mdse local/ignored and protect private backup/recovery paths. Verify no private journal, credential or scratch files are staged. Immutable import receipts are intended to be committed; current publication scope conflicts with that requirement and is a release blocker, not a reason to weaken exclusions blindly.

## 5. Initial vault and workspace enrollment

Generate a new offline vault through the Importer only for authorized evaluation or approved baseline preparation; base-vault is an uninitialized template with sample notes. Do not copy it over an existing vault. For migration, freeze old writes, take a verified backup including hidden and ignored data, resolve interrupted operations on originating PCs, preserve all note UIDs, code history, receipts, redlines and external file references. Do not simply flip a legacy SharePoint marker.

For an approved initialized private Git baseline, IT creates and separately reviews .mdse-workspace.json at its root. Synthetic example (actual UID must match .vault.yaml):

    {"schema":1,"mode":"managed","vaultUid":"20261207000000000aaaaaaaaaaaaa","enrollmentId":"enrollment-000001"}

All clones use the approved shared policy. The command generates the local schema-2 marker; do not manually create it. Close Obsidian and every other writer/sync/Git process. Use real authorized actor code and approval reference in place of placeholders; save plans outside the package and vault.

    node scripts/workspace-enrollment.mjs preview "VAULT_PATH" ADMIN_CODE APPROVAL_REF
    node scripts/workspace-enrollment.mjs apply "VAULT_PATH" "APPROVED_PLAN_JSON" ADMIN_CODE APPROVAL_REF
    node scripts/workspace-enrollment.mjs inspect "VAULT_PATH"

Save the exact JSON output of preview as APPROVED_PLAN_JSON and independently approve it before apply. On Windows PowerShell use UTF-8 without BOM (PowerShell 7: redirect JSON with Out-File -Encoding utf8); never edit plan bytes/fields to pass a stale check. The local marker, lease and journal stay ignored/untracked. A blocked durability check, stale plan or unresolved journal is a hold. No automatic retry or bypass. The command records an asserted administrative actor/reference, not an authenticated GitLab approval.

## 6. Controlled updates and activation

Save local drafts/runs and take a verified complete vault snapshot. Test on a disposable populated copy first. Close Obsidian and stop all other writers. Verify managed enrollment, no outstanding operations, compatible versions and the package inventory. Review required private ignore patterns; existing update backups/report paths under 99_System/11_Import must be ignored/untracked in Git where the planner requires them. Keep those records in the private backup. Do not commit them.

    node scripts/toolset-deploy.mjs preview "VAULT_PATH" update ADMIN_CODE APPROVAL_REF
    node scripts/toolset-deploy.mjs apply "VAULT_PATH" "APPROVED_PLAN_JSON" ADMIN_CODE APPROVAL_REF --closed

The preview is saved and approved outside the vault and package. For activation, create a distinct preview using mode activate and separately approve/apply it using the same apply syntax. Never reuse an update preview for activation. The guarded deployment tool uses the verified bundled base payload; it does not update existing engineering notes, personal databases, per-user settings or Git refs. Review the precise plan. Verify readback, Bootstrap version/activation status and plugin locks before reopening Obsidian. Coordinate governed tracked plugin/schema updates through the approved Git branch/review process; local update is not release approval.

Windows native durability limitations can block Apply. Do not bypass the guard, delete a journal, or replace the existing vault with a fresh base to clear it. Escalate and preserve recovery evidence. Review/interrupted enrollment commands are documented by running the enrollment command with no arguments; recovery needs separate authorization.

## 7. Acceptance and support checklist

Before allowing real engineering work: verify exact package/version; test clean and upgraded vaults; test two independent accounts/clones, renamed/inactive identity, direct-main denial, self-review denial, stale-review reset, CI enforcement and branch collisions; confirm supported offline import/export, reviewed import, drawing revision/hash, redline and Testbench recovery; validate local draft isolation, backups and restore on actual Windows desktops. Record results with source and artifact hashes. Engineering release owner must explicitly authorize deployment. Until identity integration is complete, do not claim user attribution is enforced in the desktop plugins.

Record support incidents privately with package version/source commit, OS, operation, journal status and error. Never send credentials or proprietary engineering files to the public toolset repository.

### Candidate server-side publication inspection

The source package now includes `scripts/validate-vault-publication.mjs`, a read-only pinned-commit validator for path scope and selected identity invariants. See `docs/GITLAB_WORKSPACE_SETUP.md` in the source package. Install and pin the validator outside the untrusted merge request repository; keep the independent policy and report private. Passing these checks is not production release approval. Full receipt, lifecycle, ledger and effective server enforcement remain open.

### GitHub alternative (candidate)

Use a private engineering repository on GitHub or a qualified GitHub Enterprise host, distinct from the public toolset. Pin the numeric repository ID and exact owner/repository. Require protected main, PR reviews, dismissal of stale approvals, last-push independent approval, conversation resolution, no admin/PR bypass, no force pushes/deletion, strict required checks from explicitly trusted GitHub Apps. Verify effective rulesets and inherited settings; the helper initially observes classic protection and holds ruleset-only or unavailable policy. Private repository plan/version must support enforcement. In the admin-reviewed main baseline create `.mdse-github-identities.json` with `{"schema":1,"instance":"github.example.test","repositoryId":123,"authors":[{"userId":101,"code":"engineera----","previousCodes":[],"active":true}]}` (synthetic values only). Preserve existing MDSE codes if switching hosts; never reuse historical codes. Run `gh auth login --hostname GITHUB_HOST` then `node scripts/github-workspace.mjs identity GITHUB_HOST OWNER/REPO REPOSITORY_ID`, `policy` with the same arguments, or `approval GITHUB_HOST OWNER/REPO REPOSITORY_ID PR_NUMBER REVIEWED_SHA`. These are read-only observations, not write or merge authorization. Trusted pipeline/app, rulesets, review eligibility and actual two-user negative tests remain required. See the source package's GitHub setup guide.

### Workstation account binding diagnostic (both providers)

Run `node scripts/git-workspace-binding.mjs VAULT_ROOT INDEPENDENT_LOCAL_CONFIG_JSON` from the verified package. The config stays outside the vault and contains schema 1, a provider configuration as described in the setup guides, and expected schema 1 with vaultUid, enrollmentId, userId and authorCode pins. Supply via an approved internal IT channel, never credentials. Checks live provider identity, origin fetch/push URLs, protected main tracking, exact committed vault identity and enrollment and repeats the observations. Does not enroll the workstation, authenticate Git transport for pushes or authorize application writes. Dirty engineering drafts are observed, not modified. Actual protected config installation, provider policy and desktop integration remain open.

### Signed binding review (source candidate)

`reviewSignedWorkspaceBinding` in `scripts/git-workspace-binding-trust.mjs` is a review-only API, not a signing/installation tool. It accepts a canonical JSON manifest and detached Ed25519 signature, independently supplied reviewer key and exact manifest/root/policy/marker pins, an explicit review clock, and a fresh workstation binding observation. Both providers use the same schema; expiry is mandatory (maximum 30 days). IT must establish independent key provenance and ACLs, revocation and protected configuration installation before any production binding. Never copy an unsigned diagnostic output into a permission file. The utility always returns `authorizesWrite:false` and `authorizesMerge:false`.

The shared publication validator now includes controlled part and ECO number allocation history checks. Approve the range and initial register in a separate administrative baseline; a change branch cannot rewrite the number policy or consumed allocations. Imported/legacy unregistered numbers are review findings, not an automatic backfill. New controlled allocations must match the approved range and ledger. Keep `_ops/Numbering` explicitly in the trusted publication scope where approved. Full lifecycle, receipt and actual server enforcement remain outstanding for both providers.

## Mandatory continuity checkpoint before deployment

From the verified operational package, with all applications, Git jobs and sync writers closed: `node scripts/vault-checkpoint.mjs create <vault> <new-private-backup-folder> --closed`. Then `node scripts/vault-checkpoint.mjs verify <backup>`; retain the manifest SHA-256 independently. Offline Apply now requires `--closed --backup <backup>` and an exact current complete checkpoint. Restore only to a fresh folder using `node scripts/vault-checkpoint.mjs restore <backup> <new-vault-folder>`. Review restored Git enrollment and identities before use. No public repository, synced live vault or shared user backup destination. A byte checkpoint includes hidden local files and Git metadata but not external SharePoint originals, databases/logs outside the vault, unsaved memory, ACLs, alternate streams or independent disaster/power-loss qualification. Use approved backup retention and test restores. A new checkpoint is required for a later changing Apply, including activation.

Use full canonical local paths for checkpoint, deployment and restore. An abbreviated DOS 8.3 path, junction or symbolic-link alias is held; select the actual directory rather than bypass the check.

### Distributed authority and AI scope

Provision each Git working copy and active transaction/redline export on approved local NTFS outside OneDrive/SharePoint synchronization; private Git release protection remains required. Network PDM sources are read/reference-only; SharePoint documents are remotely verified and approved through separate publication. Optional AI Operations Git, AI Evidence SharePoint and AI Work folders must be independently scoped and separate from all engineering roots. AI cannot write review/approval records, credentials, authoritative paths or transaction journals. Location maps contain private paths; maintain them outside the vault and verify physical aliases/ACLs and actual hosting before enabling controlled operations. No lexical check qualifies local NTFS or SharePoint durability. Windows managed-write holds remain in effect.

Offline numbered IDs: the administrative candidate [reconciliation workflow](../OFFLINE_ID_PUBLICATION.md) prepares a reviewed detached commit against the latest protected target. Final IDs are established at publication; exact PN/CL1 and UID are never reassigned. The same trusted-runner and fresh-target approval requirements apply on both providers. No provider workflow is automatically enabled.


### Portable document access qualification

Publish an internal shared root-ID/folder-boundary list (not personal paths); each user's private Workspace Location Manager map binds those IDs to their own mapped drive, UNC share or SharePoint sync directory for the same vault UID. Use distinct PDM and SharePoint root boundaries. Preserve previous root IDs and relative paths when relocating; do not repoint to unrelated folders. Test with two Windows users and differing drive/local prefixes, an exact revision-controlled drawing and a manufacturer datasheet shared by multiple PNs. Run the Workbench **Verify shared document references** audit on each PC and verify in-app drawing and external opens. Unmap or deny access and change a synthetic source at equal size/mtime: opens and inline views must hold, including after a prior successful view. Test PDM revisions, network reconnect and SharePoint hydration; ensure data.json/location maps and physical paths are never staged. Permission-controlled sources remain permission-controlled. An audit does not authenticate provider identity or guarantee access for other users.
