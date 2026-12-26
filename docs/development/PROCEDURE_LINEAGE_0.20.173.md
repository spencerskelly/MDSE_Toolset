# 0.20.173 — Procedure lineage continuation

> Record of the published branch up to 0.20.175. For later work read the current [status](../product-definition/development/05_Status_and_Roadmap.md); its preview-only design was replaced in 0.20.176.

Baseline: exact public 0.20.172 commit `59a9c36f2246d11dc4a93df81a9d96aa9435adb6`. All 21 flow updates retained; data outside the public tool repo remains untouched. Owner decisions A/B/C/D and the original 0.20.170 continuation remain in force.

## Implemented
- Exact checked VCS Procedure proposals are frozen at native-review handoff. Existing flow note contains original proposal bytes; desktop generic write and Undo refuse to replace/delete those bytes. Correct via a new flow.
- Schema 1 remains backward-compatible; schema 2 candidate adds a version and SHA-256 head to the same section. Deterministic Markdown version witness retains exact prior full note, proposed full note and saved proposal bytes, owner, locator and local author, with predecessor link. The source-level planner validates exact chain and rejects altered, missing, competing, stale and restored history. No timestamp or authenticated role is inferred. The witness is proposed, not written by the plugin.
- Existing active member order, withdrawn member content and exact reference context retained; new members append with consecutive canonical IDs and Active state. Source/proposal pins and original prose remain exact. Schema 1 legacy notes are never upgraded on read.
- Preview exposes the candidate version and witness; host explicitly denies writes under the lineage path. Existing first additive guarded encoding and unrelated flows retain their previous scope.

## Evidence and holds
- 21 focused synthetic tests passed; all three strict TypeScript targets and four policy suites passed. The broader regression detected a missing desktop runtime API export for proposal retention; export corrected and paired artifacts rebuilt; final Workbench 482, Bootstrap 15, Testbench 16 and Importer 315 tests passed, and all three generated artifact checks passed. Earlier script and core suites passed (one script skip). Focused tests exercise consecutive versions on the populated public fixture, immutable checked proposal, competing proposal and missing/changed history, source and proposal drift, old source restore, and guarded subsequent Apply denial. These simulate the paired writes in an in-memory map, not actual Obsidian or hardware.
- 0.20.172 GitHub development run 51914482857 completed source/policy/version checks but failed browser oracles: 48 passed, 18 failed, 4 subtests passed. Importer failures include old first-source and addition-application expectations; Workbench failures include old drawing wording and 15 selector/timeouts in evolved navigation. Treat all as open regression defects until verified; do not dismiss as outdated tests without behavior evidence. No merge.
- Local hash linkage is tamper-evident relative to retained anchors, not authenticated, and cannot detect wholesale rollback of note and all witnesses without a protected external checkpoint. No production or desktop acceptance. Existing first-additive Apply/Undo still needs actual staging qualification.

## Next
1. Reconcile browser oracle failures against approved task-first workflow behavior; fix product regressions, update only truly superseded assertions with equivalent or stronger user-outcome coverage.
2. In isolated Windows/Obsidian staging, qualify first additive and candidate paired revision transaction, failure between writes, recovery/redo, retained history with compensating Undo, stale competing drafts, reopen/restore and Git provider authorization. Explicitly design Undo without reclaiming IDs or deleting source/proposal witnesses. Only then enable subsequent guarded Procedure Apply.
3. Exact Verification→Procedure/Setup bindings, member/quantity/endpoint evidence, controlled nonpart persistence, authenticated owner issue/amendment. No automatic verdict, risk acceptance or fabricated part identity.

Read the owning [native authoring contract](../product-definition/workflows/Native_Definition_Authoring.md), [decision register](DECISION_REGISTER.md) and [flow closeout](FLOW_UPDATE_CLOSEOUT.md). Continue repository-first on the published development ref; no merge or release without review.
