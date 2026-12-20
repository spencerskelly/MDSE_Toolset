# Candidate acceptance protocol

Baseline: toolset 0.20.27, Workbench 0.17.21, Testbench 0.2.4. Source and measured evidence are recorded in [register.json](register.json). This register is an implementation review, not a release approval. It covers the alignment decisions D-0174 through D-0190, not the complete historical ruleset. No private engineering data belongs in this repository.

## Gates and execution

- **Pilot gates** (17): required before admitting a limited managed-vault pilot. First execute against disposable vaults on supported desktops with synthetic data. A controlled, sanitized representative dataset can be used privately for qualification; no live production vault.
- **Production gates** (9): additional prerequisites for operational use; includes authority and approval integration, automated shared-branch lifecycle, complete source coverage, independent parser/model checks, and configuration-specific verification.
- **Implementation status** is separate from **acceptance status**. A partial implementation or green CI run does not establish acceptance. A known gap blocks its gate until the requirement is implemented and tested or explicitly changed by the owner.

The review branch workflow `acceptance-candidate.yml` runs the existing full repository test suite, version checks, file type policy, browser/oracle and fixture checks, 50k synthetic index benchmark and the existing independent parser fixture job. It is read-only, and publishes only synthetic test evidence as CI artifacts. The parser job is a fixture gate, not private model certification. The earlier candidate synchronization workflow is a smaller gate and publishes generated code on the review branch only.

Run from a clean checkout with the pinned Node version, Python test dependencies and Chromium installed:
```sh
node scripts/check-acceptance.mjs
npm test
npm run benchmark:index -- 50000
node scripts/check-acceptance.mjs --require-pilot
node scripts/check-acceptance.mjs --require-production
```
The last two commands are intentionally nonzero until their gates pass. Register validation checks evidence metadata and trace references; it does not authenticate the reviewer or verify a private evidence artifact.

## Private desktop procedure

1. Record candidate source and artifact hashes, desktop OS, Obsidian version, test operator and UTC start time in a private acceptance record. Install only compatible candidate versions in an empty disposable vault. Keep a known-good copy and verify Git excludes local journals, DBs and receipts.
2. Run the register procedures in order appropriate to the fixture. Use two distinct owner identities, two clones, a disposable remote, synthetic BOM/QEAX/attachment records, and interrupted-operation fixtures. Test the managed marker with all other writers stopped; exercise unsupported paths and fail-closed behavior. Do not claim external edits are excluded.
3. Collect before/after note hashes, source row and ledger counts, transaction IDs, unresolved findings, screenshots, and baseline/candidate memory and elapsed times privately. Independently rescan source records; a write receipt alone is insufficient.
4. Record each gate's result, reviewed source SHA, reviewer, date, private evidence reference and failure details. Do not put actual filenames, part numbers, product names, private source hashes or screenshots in the public register. Use an opaque evidence reference only. Reassess all impacted gates after source changes.
5. Review blocking defects, exclusions and open decisions with the owner. No automatic merge, automatic branch creation, enrollment, publication or rollout. A passing register is a prerequisite, not authorization.

## Current priorities and constraints

- Close P0 integrity gaps before activating collaboration mutation: independently controlled workspace, durable recovery, no external writer assumption, source-bound identity and approval checks.
- Confirm package export and application in the actual browser/desktop workflow; test platform-specific fsync and error handling.
- Reconcile full BOM and EA source coverage, not merely generated note content. Verify revision effectivity, alternative manufacturer qualification and connector/package semantics.
- Verify privacy policy D-0174. The existing tracked-file extension gate does not detect identifiers inside code, fixtures, documentation or Git history. Some candidate examples may have reused discussion identifiers; review and sanitize them before release and assess prior history exposure separately. No history rewrite without explicit owner authorization.
- Measure representative private datasets and target hardware; 10k/50k synthetic benchmarks do not establish actual UI performance.
- Resolve D-0176 approval authority and actor authentication, shared branch rollover and merge scope, and D-0190 legacy reports and exact configuration-specific verification before production.

No new production functionality or tool version increment is introduced by this acceptance-only increment.


### Qualification correction follow-up (0.20.28)

Create the disposable fixture from the built candidate: `node scripts/create-desktop-acceptance-fixture.mjs`. It creates a new OS temporary directory, two synthetic vault clones, local bare remote, baseline/update TSVs and installed plugin artifacts with hashes in fixture.json. Check configured owner codes and publication scope manually. The local file remote is deliberately unsuitable for production synchronization; network tests require a separately approved disposable remote. No user vault is modified. The local private-identifier audit requires an explicit private denylist outside the repository and only prints aggregate findings; it is not a history or binary scan. The 0.20.27 baseline remains historical, not an acceptance pass for 0.20.28. Browser/desktop and 50k benchmark outcomes must be recorded against the new source; keep all gates open until actual evidence is reviewed.


## Version-pinned desktop qualification — 0.20.30

**Feature freeze.** Use [qualification-build.json](qualification-build.json) to identify the exact eight generated artifacts. Candidate run 47898529257 passed and generated artifacts are pinned at commit `4160d49ae3ef5bec5a566b4e6598d947f60dc905`. Workbench 0.17.24 and Testbench 0.2.5 must be installed together for this fixture. The subsequent qualification-only commit corrects the stale-undo browser assertion; it must not change any artifact bytes. The expanded suite is not qualified until the new acceptance run passes.

From a separate checkout of the review branch at the qualification-procedure commit (not an existing engineering vault), using Node 22 and Git:

```sh
node scripts/verify-qualification-build.mjs --create-fixture
```

The verifier requires the pinned commits in local Git history, compares every generated artifact to its exact pinned Git blob, checks component versions, and prints SHA-256 values. If any byte differs, stop; do not update the pin to accommodate drift. Use a checkout without CRLF conversion. The script then creates two new synthetic vaults in a temporary folder, without network access or changes to any existing vault.

### Desktop operator checklist

| Step | Action | Required evidence |
|---|---|---|
| 1 | Confirm pinned artifact verification and fixture creation. | SHA-256 manifest, source/artifact commit, fixture.json. |
| 2 | Open operator-a as a new vault in Obsidian; allow the installed community plugins only in this disposable vault. | Desktop OS, Obsidian version, plugin versions, startup errors. |
| 3 | Confirm Workbench panel and Testbench commands; set distinct local owner codes; leave automatic synchronization disabled. | Settings and startup observations, no production endpoint. |
| 4 | Browse model notes, aliases, tables, where-used and canvas; edit a synthetic note and check stale undo refusal. | Index metrics, original/edited content, context retention, no lost edit. |
| 5 | Use baseline/update synthetic TSVs to exercise BOM preview, individual decisions, export and Workbench package review. | Source counts, decisions, target preimages, receipt and reconciliation; note any blocked or unsupported paths. |
| 6 | Exercise managed document creation and reuse; test a stale target and an interrupted transaction in a separate disposable copy. | Document hashes, lease diagnostics, journal and recovery observation. No journal removal. |
| 7 | Exercise Testbench with synthetic case/evidence; attempt to overwrite a submitted result. | Case/configuration identity, evidence hash, original retained. |
| 8 | Open operator-b and verify independent local settings and compatible builds. | Distinct owner codes, same installed artifacts. Local file remote is not a supported production synchronization endpoint. |
| 9 | Close and reopen each vault; record unresolved issues and private evidence. | Reproducible failure steps and register gate IDs. |

Do not use live vaults or actual engineering files in this first qualification session. Do not confuse the operator checklist with the complete 26-gate register. All gates remain pending until reviewed against source-bound evidence; the configured local user codes are not authenticated identities. Preserve original evidence and keep live Git mutations disabled.

## Superseding integrity correction — 0.20.31 (not qualified)

Native Windows run 47901704681 reported 25 core test failures: 19 Git root/isolated-stage failures and six directory fsync failures. macOS native regression and standard CI passed on the older 0.20.30 checkout. Native filesystem identity replaces spelling-only comparison; explicit directory capability checks refuse durable managed writes before journal/target creation where flush is unsupported. Existing directory flushes remain mandatory. The Windows managed-write path is **not qualified**; do not skip positive durability tests, swallow EPERM, use a legacy vault to bypass the guard, or label the readback-only path power-loss safe. Testbench managed write entrypoints receive the same early capability guard; this is not a durable Testbench transaction implementation.

The 0.20.30 pin remains historical; do not use it to qualify 0.20.31. Generate new artifact pins only after source, artifact and platform evidence are reviewed. Read-only review may still use cooperative leases; the lease is not a power-loss durable journal. Evaluate a separately provisioned, persistent Windows journal backend (e.g., native SQLite VFS with synchronous=FULL and validated recovery) before enabling managed writes. Prove journal survival, ordering, pre/postimages, crash recovery and target reconciliation on actual supported Windows storage, including power interruption assumptions. No automatic migration or downgrade.


## Consolidated implementation review — 0.20.42

See [the consolidated qualification plan](CONSOLIDATED-QUALIFICATION.md) and updated [route/gap register](application-write-paths.json). The earlier 0.20.30 artifact pin and 0.20.27 acceptance baseline remain historical. The new source review does not mark any gate passed. Use disposable fixtures only; do not start managed Windows writes or production rollout.

For the release-control portion of AC-018 and related pilot UX, collaboration and data-policy gates, use the [release review pilot protocol](RELEASE_REVIEW_PILOT.md). It supplements, not replaces, the existing acceptance register; do not mark AC-018 passed based on a synthetic test or a summary displayed in Workbench.
