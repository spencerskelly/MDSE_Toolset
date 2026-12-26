# Qualification register

Results observed on 2026-12-26 on Linux with Node 22.24.0 and Python 3.13. They cover source-level behavior with synthetic or public fixtures. They are not desktop, provider or production qualification.

## Results for 0.20.176

| Suite | Passed | Failed | Skipped |
|---|---:|---:|---:|
| Workbench | 513 | 0 | 0 |
| Importer | 319 | 0 | 0 |
| Core, Testbench, Bootstrap, scripts and migration | 537 | 0 | 1 |
| Browser, parser and policy tests | 91 | 0 | 0 |

The type check, generated-file checks, golden charger fixture and Importer browser smoke check pass. Everything below this section describes the source ZIP versions up to 0.20.175.

GitHub qualification, first run on 2026-12-26 (run 51927115474, commit `8b4a5fa`):

| Job | Result |
|---|---|
| Browser, fixtures and smoke; type check; Workbench; Importer and Bootstrap; data policy; package on Linux and Windows | pass |
| Windows native tests | Importer 320, Workbench 513 and Testbench 16 pass. In Core 245 pass and 19 fail. They are the same 19 as on `main` 0.20.126: managed writes on Windows are not qualified (OPEN-03, issue 3) |
| macOS native tests | 1 Workbench test failed because the test expected an unresolved temporary path. Test corrected |
| Rules and Core | Stopped: the pinned hash of `RULESET.md` was not updated for DEC-043. Pin updated |
| Independent SysML v2 parser | Not run: Maven Central refused the download (HTTP 429) |
| Windows addon experiment, frozen 0.20.65 | Cannot run: it checks out MDSE_v2, which is now private |

These are automated runners, not a desktop with Obsidian. Later runs are listed on pull request 15.

## Automated source-level results

| Suite | 0.20.170 rerun | 0.20.171 | 0.20.172 | 0.20.174 | 0.20.175 | Failed | Skipped |
|---|---:|---:|---:|---:|---:|---:|---:|
| Workbench | 481 | 497 | 507 | 508 | 508 | 0 | 0 |
| Testbench | 16 | 16 | 16 | 16 | 16 | 0 | 0 |
| Importer | 315 | 315 | 315 | 318 | 319 | 0 | 0 |
| Core | 264 | 264 | 264 | 264 | 264 | 0 | 0 |
| Bootstrap | 15 | 15 | 15 | 15 | 15 | 0 | 0 |
| Scripts | 234 | 235 | 235 | 235 | 235 | 0 | 1 |
| **Total passed** | **1,325** | **1,342** | **1,352** | **1,356** | **1,357** | **0** | **1** |

These also passed: golden charger fixture; guide, location, rule, language, relationship and EA path checks; Workbench, Testbench and Importer build freshness; version check; staged disclosure screen, which is limited and does not replace human review.

In 0.20.171, three existing test files were changed because approved behavior changed: `engineering_definition.test.ts` and `public_buck_fixture.test.ts` now expect the version record beside the note, and `navigation_shell.test.ts` supplies the two new guard functions to its stub.

In 0.20.174, `bom_update.test.ts` and `import_check.test.ts` were changed because approved behavior changed: three tests that apply changed or removed lines now supply the DEC-043 confirmation. New tests: three in `bom_update.test.ts`, one in `bom_intake.test.ts`, and `test_bom_scope_browser.py`. They use fictional BOMs. A real BOM export has not been tried.

## Failing checks up to 0.20.175 (all pass in 0.20.176)

Both existed in 0.20.170 and were not run in its original verification. Neither got worse in 0.20.171, 0.20.172 or 0.20.174. In 0.20.174 and 0.20.175 the same 18 browser tests fail and 50 pass.

| Check | Result | Cause | Status |
|---|---|---|---|
| Browser and parser tests, `npm run test:oracles` | 49 passed, 18 failed. The same 18 fail in 0.20.170 (48 passed). | 16 are in `test_workbench_plugin.py`. In the 13 that stop waiting for "No model note selected", the test expects the older start screen and navigation. The other 5 failures, including 2 in `test_importer_browser.py`, were not investigated in depth; at least one expects older wording. | Open. Product defects behind these tests are not excluded. |
| Type check, `npm run check:types` | 15 errors: 10 in the shared check and 5 in the Testbench shell | Mostly strict optional-value typing | Open. The errors are the same in all three versions. |

`npm test` therefore stops at `check:types`. Run the suites separately, as listed in [continuation](09_Continuation.md).

## Procedure lineage coverage

| Requirement | Evidence | Level |
|---|---|---|
| Subsequent guarded revision | `native_lineage.test.ts`, `procedure_lineage_host.test.ts`, `test_procedure_history_browser.py` | Source, built plugin on a disk vault, browser |
| Stable member identity | `native_lineage.test.ts` | Source |
| Withdrawn content kept; no reuse or resurrection | `native_lineage.test.ts`; browser test proves an undone `step-0004` leads to `step-0005` | Source, browser |
| Predecessor, reference pins and order preserved | `native_lineage.test.ts` | Source |
| Protection of history after Apply | `native_lineage.test.ts`, host test, publication check test | Source, built plugin |
| Stale and conflicting proposals rejected | `native_lineage.test.ts`, host test | Source, built plugin |
| Reviewed adoption of an outside edit (0.20.172) | `native_lineage.test.ts`, host, browser and publication check tests | Source, built plugin on a disk vault, browser |
| Reviewed update of a changed reference (0.20.172) | `native_lineage.test.ts`, host and browser tests | Source, built plugin on a disk vault, browser |
| Local vault on Windows can apply, undo, adopt and update; a Git vault refuses without changes | `procedure_lineage_host.test.ts`, with the Windows folder-flush failure simulated on Linux | Simulation only |
| Walkthrough form steps | Both sessions were driven in the built plugin with a generated vault and the example notes. The Importer, file, PowerShell and Obsidian steps were not. | Browser, not a repeatable test |
| Guarded recovery and restoration | `native_lineage.test.ts`, host and browser tests | Source, built plugin, browser |
| Populated data and older workflows preserved | Public fixture and full regression; browser test compares every other fixture note byte for byte | Source, browser |

The built-plugin and browser tests use a stub of the Obsidian API. They are not Obsidian.

## Known limits

- A reference to a retired, deleted or replaced note cannot be removed or pointed elsewhere (rest of OPEN-14). Reordering existing steps is not supported.
- On Windows this version refuses to write to a Git or managed vault, because no trusted write provider is supplied (OPEN-03). Test vaults must stay without Git.
- A 0.20.171 Workbench holds history written by 0.20.172. Use one version per vault.
- Browser tests depend on panel refresh timing. Under parallel load two passed only when repeated alone: the Procedure history test and an Importer staged-run test.
- A desktop interruption between the version record and the note can leave a mixed transaction journal. The existing journal rule then blocks all managed writes, including history recovery, and no user interface resolves it.
- The history chain is not a signature. See [native authoring](../workflows/Native_Definition_Authoring.md#procedure-version-history-020171-candidate).
- Publication protection works only when `_ops/DefinitionHistory` is in the IT-approved roots.
- An open preview closes when the panel refreshes about 1.5 seconds after a save. Open the preview again.
- The recovered 0.20.170 source links to documents that earlier exports did not include, so 29 links are broken. Examples are `IDENTITY_TRANSITION.md`, `OFFLINE_ID_PUBLICATION.md` and `WINDOWS_PROVIDER_PACKAGING.md`. Their content was not reconstructed or guessed.

## Not performed

| Qualification | Status |
|---|---|
| Actual Obsidian on Windows, including NTFS durability, Apply, Undo and recovery | Never run |
| Populated upgrade and restore on a desktop | Never run |
| Protected GitHub and GitLab with two users, denial and collisions | Never run |
| PDM, SharePoint and SMB integration | Never run |
| Online part number allocation | Never run |
| Independent external SysML parser | Never run |
| Physical hardware, calibration and test outcomes | Never run |
| IT, security and engineering production authorization | Not granted |

The 26 acceptance gates in `testing/acceptance/register.json` are unchanged and pending.
