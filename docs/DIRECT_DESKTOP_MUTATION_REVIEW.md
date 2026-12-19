# Direct desktop mutation route review — candidate 0.20.118

Review basis: source candidate ae6e1ab54e2d4ba89a228d86d04de497b4e384c6. Scope is selected Workbench and Testbench desktop shell routes, not an exhaustive repository audit or qualification. No production write authorization.

| Route | Classification | Current / required treatment |
| --- | --- | --- |
| Workbench runNoteTransaction / Testbench runReportTransaction | Shared governed text | Retained intent, compare, independent target persistence; actual desktop qualification pending |
| Workbench managedDocumentService and redlineFileHost / Testbench writeEvidenceUnlocked | Shared binary | Exclusive creation, retained evidence and persistence checks; qualify actual indexing, external storage and recovery |
| Workbench openFlowGuide / Testbench openGuide | Generated shared text | Candidate routes managed changes through existing text transactions; exact matching generation ownership; no change for read-only existing guide |
| Workbench savePreview / editTarget | Saved canvas | Managed create/edit use retained text transactions and exclude Canvas from Markdown cache; terminal review supports saved Canvas. Native autosave remains external; qualify actual editor. |
| Workbench writePreview / editPreview / removePreview / discovery cleanup | Scratch canvas | Unique session-owned preview paths, ignored/untracked verification for coordinated workspaces, no automatic deletion. No engineering journal or durability claim. Old previews retained for explicit reviewed local cleanup. |
| Personal settings / personal identity adapter | Private settings and identity | Separate from shared mutation; verify local-only placement, safe replace and recoverability; not publication authority |
| Workbench flow database / Testbench run database | Private draft or governed legacy local data | Desktop vault DB checkpoints use exclusive creation and file flush; primary replacement uses verified same-directory staging and baseline recheck. No parent directory flush claim; legacy personal/browser adapter unchanged. No change to shared gates. |
| Workbench file cache | Rebuildable local cache | Verify scope and safe replacement; cache loss must not be treated as engineering record loss |
| Legacy SharePoint local logs | Compatibility only | Existing local readback path does not establish shared durability. No new SharePoint enrollment |
| Workbench publishReviewObservation | Governed per-owner shared binary | Managed exclusive creation or verified ignored sibling staging, retained full images and independent target checks before receipt. Legacy readback only. |
| Other application / CLI / importer / external editor routes | Unreviewed here | Continue complete inventory and independent qualification; no blanket assurance |

Do not bind native Windows provider based on this inventory. A filesystem flush is not proof of cross-host atomicity or power-loss behavior. Do not expand scratch operations into shared engineering records simply to reuse an existing transaction API. Saved canvas handling now excludes canvas files from the Markdown cache. Obsidian may independently autosave open canvases; standard-user desktop qualification remains required.

Candidate source tests cover generated-guide ownership; actual managed desktop integration and failure injection are still acceptance work.

Local desktop database replacement preserves uncertain `.tmp` staging files for inspection; content-addressed checkpoints remain the recovery authority. No automatic reset or cleanup. Same-directory rename is not a cross-host compare-and-swap or power-loss proof.

Managed observation shards remain append-only at the application layer. Existing owner checks and transaction metadata remain. Sibling staging is ignored/untracked and verified before rename; failure preserves evidence and does not authorize repair. This is not a cross-host CAS or a change to GitLab authentication.

## Browser regression correction (0.20.117)

Development run 50450313354 rejected the candidate after four canvas integration failures. Existing tests assumed startup/unload swept old previews, used fixed preview names, or placed arbitrary editable canvases inside the scratch-only folder. Update the browser oracle to verify session-specific names, retention and refusal of foreign previews, use the saved-view folder for ordinary canvases, and use a current-session identity for synthetic discovery. Preserve all relationship, discovery, canvas inclusion, save and undo assertions. No relaxation of ownership or publication gates. Retest before publishing runtime; real Obsidian qualification remains separate.

## Database regression correction (0.20.118)

Run 50451285642 failed the Workbench and Testbench standalone draft lifecycle tests: the third positional baseline argument was interpreted as an existing optional exclusive-create flag. Preserve the two-argument write contract; guarded desktop replacement is a distinct optional `compareWrite(path, expected, bytes)` capability. No relaxation of baseline/readback checks. Extend standalone real-filesystem draft lifecycle tests to run against both legacy and staged desktop hosts, and check adapter argument count and capability precedence. Candidate remains unpaired until retest passes.

Second run 50452256523 passed standalone and source tests, but two Testbench browser tests stopped at local DB startup: the simulated desktop exposed only read-side Node modules. The updated browser fixture implements the local database file-descriptor and path surface, refuses any non-local write or directory flush, and checks that replacement staging is actually flushed and renamed. Real filesystem tests remain separate. No change to production gating or storage semantics; retest required.

Run 50454042306 passed 65 browser tests and the Testbench report/evidence submission path, but the final local DB persistence assertion timed out. The synthetic Node path object omitted `sep`, so nested checkpoint directory validation could not split path components correctly. Supply the POSIX separator and surface `localDbSaveError` with recent synthetic filesystem operations rather than masking it as a timeout. This is a test-fixture correction; actual retest required, no production gate change.

## Personal settings (0.20.119)

Workbench and Testbench use one shared settings session. Writes are serialized, the loaded JSON baseline is checked twice before host save, identity is rechecked, and the returned stored JSON is independently compared after save. Preserve unknown top-level fields and hold subsequent writes on stale or uncertain state until restart/review. Retain existing Obsidian loadData/saveData and legacy personal adapter; this is semantic readback, not atomic filesystem replacement, file/directory durability, Git identity authority or migration. Actual host qualification remains outstanding.
