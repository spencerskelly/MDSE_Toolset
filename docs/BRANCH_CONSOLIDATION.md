# Historical branch reconciliation — 0.20.126

> **Historical branch review.** Do not recreate or merge retired refs based on this record. Verify the current remote and read the [current checkpoint](REBASELINE_CHECKPOINT.md).

Review base: 0d4526a1221d490143eaa17e147b795d4a89de39. This is a source/history reconciliation, not release authorization. No shipped runtime, vault schema, generated plugins or package version changes in this merge.

## Already incorporated (ancestor of main)

| Branch | Ancestor |
| --- | --- |
| rebaseline/source-import | 31736c4be01050d1d338b6542e2bd40e1d95ffc1 |
| work/rebaseline-lifecycle-integrity | c3518a940bc1319e08cede0547be91a4f87869a6 |
| rebaseline/pending-desktop-binding | dcfaaa68573eb5a211f4f9a1e60bf7269dbbf25a |
| rebaseline/pending-numbering-validation | d527f44a9489736119ab512b9972b5129f5baa33 |
| investigation/windows-provider/actual-root-020121 | 92bb83fedec576ec510de76e8dfcc2c03a0e67f6 |
| investigation/windows-provider/paired-020112 | d0a9fca4a11a00484f9ec9853a98f48c820d1345 |
| investigation/windows-provider/paired-020120 | 9834dee61598108c94d0da2fb526eff2afe8038f |

## Divergent heads, manually resolved onto current main

| Branch | Tip | Resolution |
| --- | --- | --- |
| rebaseline/pending-binary-capture | 18f84f09a68b0d9894d934fc186326a2a69a1363 | Retained binary target verification, exclusive creation, redline check and tests are present; keep newer explicitly bound desktop directory port. |
| rebaseline/pending-guide-transactions | 203ac35adeded1a7734734c3f20d8fefc458f989 | Generated guide ownership checks, managed note/report transaction route and regression present. |
| rebaseline/pending-canvas-integrity | 12967f4568a08f299600731bd10735d3fe025beb | Saved canvas transactions, isolated scratch session, Markdown-cache exclusion and evidence tests present; keep later runtime API exports. |
| rebaseline/pending-local-db-integrity | e8e1e2756d08121be9866a38f0297f954db23305 | Both commits reviewed. Keep staged local DB compareWrite (preserves legacy host interface), managed shared shard persistence and tests, scoped directory port and expanded API exports. |
| investigation/windows-provider/current-020109 | 81f3c2f81e241b5abf39be3c3636e08e47fd870a | Dedicated read-only native investigation, scripts and policy tests carried forward; current-source boundary now uses committed interfaces rather than patching production source. |
| investigation/windows-provider/paired-020118 | 356e7cf05b7206f724cfd5f3c2458c6d6db53652 | Both commits reviewed. Restore missing wrong-size, wrong-content, absent target, verified sibling replacement and post-replacement refusal tests, and Windows local draft/shard test invocation. Historical successful evidence is already in WINDOWS_HOST_TRUST.md. |

Review method: compare each divergent branch from its merge base; inspect unique commit patches and match added implementation/test lines to current files. Differences in old versions, expanded runtime export lists, scoped host calls, revised local compareWrite interface, progressively expanded route inventory and superseded documentation were deliberately resolved to current main. Keep all historic commits as merge parents rather than overwriting current files with old snapshots. No claim of formal behavioral equivalence beyond inspected source and test evidence.

## Validation and branch retirement

The recovered tests require the deliberate native investigation against this exact reconciliation commit. Before main merge, require successful current-source synthetic Node-API/Core and same-binary Electron checks, review the exact diff, and verify current main is unchanged. No fixture addon is authorized for a real vault. Full main qualification run 50599895097 failed 19 Windows Core cases (8 unbound host, 11 EPERM); source, parser, macOS and package/Windows extraction passed. This remains a separate operational blocker, not waived or fixed by historical branch reconciliation. Do not distribute a new team ZIP on the basis of this history merge. After merge verify all 13 original tips are ancestors of main and no remaining source changes were lost; retain refs until verification. Private pilot and documentation/tool inventory gaps remain tracked in issues #8 and #9.
