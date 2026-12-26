# Branch reconciliation — 0.20.175

This is a development-source consolidation; it is not team pilot acceptance or deployment. Starting from exact recovered 0.20.174, not an older repository baseline.

| Remote branch (reviewed head) | Disposition |
| --- | --- |
| main `ee0a365abb02b060f1ec7f198a1b07469f976497` | Prior integration ancestor; protected branch |
| work/recover-0.20.170 `2f02c097de59cdcf550900c3aeb1b75bdb7990a3` | Exact 0.20.174 base |
| work/engineering-intake-queue `37b240d984624c2e34db1bd8a9fdacdde7a99478` | Ancestor of docs/product-definition-refresh; source already recovered, including intake snapshot/migration progress and local companion |
| docs/product-definition-refresh `c2b05ba0d583270dc1030b8c788d0233e5087e45` | Reconciled as history parent. Of 85 changed paths relative to old main, 56 match the newer recovery tree byte-for-byte; 29 differ, including two historical documentation notices adopted and newer source/definitions retained or reconciled (including newer UID-bound intake integrity). Historical 0.20.127–129 changelog retained. |
| claude/project-thread-mxnrmr `94cc4e99dc15b02c7f0ab3d822a80ebb47bd26c0` | Reconciled as history parent. Earlier fictional defaults already ported at 0.20.171; newest family-word category hint and test incorporated. Generated distributions rebuilt at current versions rather than copied from the old branch. |

No old version counters, stale product directions, weaker intake context schema, or older generated runtime files overwrite the recovered tree. No private engineering data added. The local intake registration/protection requirements, read-only progress and explicit write gates remain unchanged.

## Last browser failure

CI run 51919821655 (0.20.174) reported 65 browser tests passed, one failed, four subtests passed. The Change reason textarea became hidden after a redraw because asynchronous native disclosure toggle events could be delivered after their elements were replaced. Record the actual DOM disclosure state synchronously before each redraw, scoped to the flow GUID, including consistent Expand all/Collapse all. Test rapid toggle/refresh in the same browser task. No test removed and no Procedure write guard modified.

## Local evidence

Paired runtime rebuild, strict TypeScript, 482 Workbench unit tests and 47 BOM tests passed. The targeted browser case passed on the first synchronous implementation; the final ref-based implementation preserves the same behavior without requiring DOM selectors in lightweight test hosts. Full final browser/CI and populated upgrade qualification remain to be observed. Generic staged disclosure screen: zero holds; no company data or private denylist used.

## Merge/qualification boundary

All branch history is to be connected without force-pushing or deleting refs. Exact paired development CI and full qualification required before integration into protected main under the existing repository policy. Source consolidation is distinct from operational acceptance; actual Windows/Obsidian, private populated vault and authenticated provider qualification remain unobserved. Subsequent Procedure version Apply stays held until desktop transaction, recovery and Undo evidence is obtained.
