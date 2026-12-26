# Development workflow

A green development run is not a qualified release. Do not reduce notification noise by disabling tests, allowing failures, or hiding known defects.

## Normal work

1. Inspect the live protected main, active reviewed development branch and latest local evaluation checkpoint. Start from the appropriate pinned baseline; use a focused work/ or docs/ branch. Do not assume the newest candidate is published. Group related source, tests, component versions, lockfile, generated artifacts and documentation into one coherent change. Avoid repeated intermediate pushes.
2. In a local checkout use Node from .nvmrc, Python 3.12, npm ci, python -m pip install -r testing/requirements.txt, python -m playwright install chromium, npm run build, npm test, node scripts/smoke-importer-browser.mjs. Run the acceptance/constraint checks and review staged changes with python scripts/check-public-data.py; when company-informed use the private local denylist. Resolve failures before publishing when possible. Use disposable synthetic fixtures only.
3. Push once per coherent increment. Development validation rebuilds before testing, runs unit/type/version/reference/browser/fixture checks and Linux package smoke, and screens the exact index. Newer pushes cancel obsolete runs. On the temporary rebaseline branch only, a separate least-privilege publisher fast-forwards the exact tested paired commit if generated files changed. No force push; no credential-bearing build job. On ordinary work branches, commit generated files locally; a source-only successful run is not qualification.
4. Open or update a PR. Review the development run, changes and known holds. Do not request review for a stale/incomplete candidate. No independent qualification workflows run on PR synchronization, including bot commits. Repository-owned work branches receive push validation. External fork contributions are not automatically qualified: maintainer reviews source first and validates a trusted candidate without granting fork write access.

## Full qualification

At a coherent milestone, create a branch qualification/<version-or-milestone> pointing to the exact paired candidate commit (not a new commit with changed source). Alternatively run Candidate qualification manually on the selected branch after the workflow is available on main. The qualification branch push runs one workflow with version and committed-artifact preflight followed by existing source/parser, native Windows/macOS, packaging and Windows ZIP extraction gates. Main pushes also run it. All required jobs must pass; skipped/cancelled/failed gates block the automated qualification gate. Never use a moving qualification ref to claim older evidence applies to new bytes. Review the exact commit and ensure the PR is up to date with main before merge. Configure required checks and review in GitHub branch protection; exact qualification evidence must be reviewed even when GitHub associates the run with a separate branch. The integration cannot configure repository protection.

Known release blocker: actual Windows managed-write durability and trusted Obsidian/Inkling operation (issue #3). Native tests remain unchanged and required for qualification. Independent parser dependency provisioning may fail because of upstream rate limits; classify as infrastructure failure, rerun deliberate qualification once the dependency is available, never count a missing parser run as passing. Private representative-data fidelity, security, actual GitHub/GitLab two-user authorization, operational deployment and IT acceptance remain separate.

Do not merge or release merely because development validation succeeds. Do not trigger repeated full qualifications on a known blocked unchanged candidate. The qualification workflow has read-only permissions, no release action and no automatic retry loop.

## Notifications

GitHub notification preferences are personal settings; this process reduces redundant workflow runs without suppressing legitimate failures. Use Actions and the PR as the status/evidence source. Keep actionable failure notifications enabled. No repository automation can guarantee a specific number of emails. During cutover the old default branch may not yet expose manual dispatch; use qualification/* for deliberate runs.


For a specific native provider investigation, use an immutable `investigation/windows-provider/<milestone>` branch. This runs only the current-source synthetic Windows/Node-API/Core/lease/private-stage and pinned Electron experiment, with a read-only token and detached temporary worktree. It does not run the known failing production Windows suite on each development push, replace native qualification, publish any provider to operational packages, or authorize installation. Historical frozen provider experiments remain in full qualification until current-source evidence is reviewed.

When adding a helper referenced by the Obsidian shell, check its explicit runtime API export list as part of the same source change (Workbench build.mjs WB API, Testbench equivalent). Run the existing shell export-coverage test before a coherent push wherever a local checkout is available. A failed API check is a genuine development failure; do not waive it or publish stale generated code. Correct it within the same unreleased component version.

Development validation also checks an IT source ZIP from the same exact paired checkout. It verifies archive integrity and the independent extracted source build using already cached pinned npm dependencies; no additional workflow trigger. This evaluation archive is not a qualification record or authorized operational package. Retain it through approved channels only after reviewing disclosure and licenses; Actions artifacts expire.

After both package checks pass, development CI assembles and verifies a separate qualification evidence candidate ZIP (no additional automatic workflow). It records the actual paired identity and development scope; mandatory unrun qualification/security checks remain open. The evidence is not a signed attestation or an approved release. Retain verified artifacts in an authorized channel; do not rely on expiring CI artifacts.

During cutover, work-branch development validation also checks the latest paired-runtime ancestor shared with the integration branch. This catches shipped-source changes (including comment-only edits) requiring a component version increment before promotion. An older diverged work branch still needs reconciliation against the latest integration head before promotion. Do not relax the version gate or edit generated runtime by hand. Keep documentation-only corrections in docs where possible.

## Current rebaseline handoff

See [REBASELINE_CHECKPOINT.md](REBASELINE_CHECKPOINT.md) for the exact tested runtime, CI references, protected branch boundary, known limitations and next implementation order. Check live refs and CI before changing them; do not treat a source checkpoint as approval.

## First team evaluation artifact

Development now uploads an operational evaluation ZIP and SHA-256 only when the paired runtime is the exact committed checkout; source-only builds do not become distributable candidates. The lifecycle work branch additionally runs Windows ZIP extraction and the isolated administrative smoke against that same artifact. Inspect the completed run once, not each intermediate job. Use the operational ZIP for a disposable synthetic pilot only after both jobs pass; IT source and qualification evidence remain separate. This does not activate native code or change acceptance gates. Full qualification is still deliberate and required before consolidation into protected main.

## Repository-first checkpoint completion

The public development repository is the canonical source for code, generic engineering decisions, workflow definitions and qualification/evidence summaries. Update [the decision index](development/DECISION_REGISTER.md) and [continuation](development/CONTINUATION.md) alongside changes. Every coherent completed milestone requires a screened committed source, approved remote branch push, verified remote commit SHA, and package provenance. Run `node scripts/check-remote-checkpoint.mjs origin <branch>` after push in a clean checkout. This is a proof of exact source publication, not qualification or authorization to merge. No release from local-only checkouts; a recovery ZIP/bundle is allowed when blocked but must be labeled unsynchronized. Record the reason and exact predecessor; never skip confidentiality or protected branch review to satisfy the push rule. Maintain public source separate from actual engineering vault and evidence.
