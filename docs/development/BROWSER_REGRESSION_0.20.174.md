# 0.20.174 — task-first browser reconciliation

## Baseline and scope

Exact published 0.20.173 commit `d6674ee02dde52ff201c2aff1d79cc0a50d81bf7`. The preceding development CI run 51917842031, job 160517816348, reported 18 browser failures and 48 passing cases. The browser oracles had lagged the approved task-first navigation and several subsequent integrity decisions. No older archive was substituted.

## Implemented

- Keep My work as the default and Tools & model context collapsed initially; retain its explicitly expanded state across panel redraws.
- Selecting a Work type no longer implicitly pins the active model note. Returning from task navigation follows the active note only when the engineering view is unpinned and not editing. Starting work prefers the already-pinned context over a different globally active note.
- Retain the open Change planning disclosure for the current flow across redraws; a different flow starts collapsed. Existing planning gates and separate exact Change proposal/Review authorization remain intact.
- Clear the previous vault's work-folder rows during vault switch and reject stale asynchronous work-folder rendering. No alteration to stored run data or ordered promotion authorization.
- Browser oracles now enter the actual task-first navigation, retain exact relationship/edit/apply evidence, check Undo retains reserved numbered ID/UID rather than deleting/recycling an identity, enforce exact unconfirmed drawing link handling, and distinguish BOM proposal preview from explicitly invoked legacy local apply. Work-folder checks wait for the actual vault-selection operation to complete, not an arbitrary delay.
- Rebuild paired runtime artifacts; no engineering data, vault migration, or Procedure lineage writer introduced.

## Local qualification evidence

- Rebuilt all four runtime distributions; strict TypeScript check passed; Workbench source suite 482 passed, zero failed.
- Chromium Workbench browser oracles: 19 passed. Importer initial reconciliation run 15 passed, 2 failed; the two previously failing Importer cases passed in the targeted post-fix run. The complete Importer suite on the final generated version and remote development CI are still to be observed.
- These are synthetic browser tests with a simulated Obsidian host, not actual desktop qualification. Local Chromium runtime is not the pinned CI browser. No operational vault touched.

## Continuation

Read [Procedure lineage checkpoint](PROCEDURE_LINEAGE_0.20.173.md), [decision register](DECISION_REGISTER.md) and [continuation](CONTINUATION.md). Browser and source qualification are not Windows/Obsidian qualification. Keep draft PR #14 on the recovery branch; do not merge until outstanding gates are resolved. Qualify Procedure revision transaction + recovery/Undo on a disposable desktop vault before enabling the guarded subsequent revision. Preserve immutable proposals and witnesses, all original vault bytes outside explicitly authorized changes, and no production approval inference.
