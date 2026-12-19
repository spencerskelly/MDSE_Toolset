# Direct desktop mutation route review — candidate 0.20.117

Review basis: source candidate ae6e1ab54e2d4ba89a228d86d04de497b4e384c6. Scope is selected Workbench and Testbench desktop shell routes, not an exhaustive repository audit or qualification. No production write authorization.

| Route | Classification | Current / required treatment |
| --- | --- | --- |
| Workbench runNoteTransaction / Testbench runReportTransaction | Shared governed text | Retained intent, compare, independent target persistence; actual desktop qualification pending |
| Workbench managedDocumentService and redlineFileHost / Testbench writeEvidenceUnlocked | Shared binary | Exclusive creation, retained evidence and persistence checks; qualify actual indexing, external storage and recovery |
| Workbench openFlowGuide / Testbench openGuide | Generated shared text | Candidate routes managed changes through existing text transactions; exact matching generation ownership; no change for read-only existing guide |
| Workbench savePreview / editTarget | Saved canvas | Managed create/edit use retained text transactions and exclude Canvas from Markdown cache; terminal review supports saved Canvas. Native autosave remains external; qualify actual editor. |
| Workbench writePreview / editPreview / removePreview / discovery cleanup | Scratch canvas | Unique session-owned preview paths, ignored/untracked verification for coordinated workspaces, no automatic deletion. No engineering journal or durability claim. Old previews retained for explicit reviewed local cleanup. |
| Personal settings / personal identity adapter | Private settings and identity | Separate from shared mutation; verify local-only placement, safe replace and recoverability; not publication authority |
| Workbench flow database / Testbench run database | Private draft or governed legacy local data | Existing checkpoints; verify durable local replacement and recovery separately, do not let draft saves bypass shared mutation holds |
| Workbench file cache | Rebuildable local cache | Verify scope and safe replacement; cache loss must not be treated as engineering record loss |
| Legacy SharePoint local logs | Compatibility only | Existing local readback path does not establish shared durability. No new SharePoint enrollment |
| Other application / CLI / importer / external editor routes | Unreviewed here | Continue complete inventory and independent qualification; no blanket assurance |

Do not bind native Windows provider based on this inventory. A filesystem flush is not proof of cross-host atomicity or power-loss behavior. Do not expand scratch operations into shared engineering records simply to reuse an existing transaction API. Saved canvas handling now excludes canvas files from the Markdown cache. Obsidian may independently autosave open canvases; standard-user desktop qualification remains required.

Candidate source tests cover generated-guide ownership; actual managed desktop integration and failure injection are still acceptance work.

## Browser regression correction (0.20.117)

Development run 50450313354 rejected the candidate after four canvas integration failures. Existing tests assumed startup/unload swept old previews, used fixed preview names, or placed arbitrary editable canvases inside the scratch-only folder. Update the browser oracle to verify session-specific names, retention and refusal of foreign previews, use the saved-view folder for ordinary canvases, and use a current-session identity for synthetic discovery. Preserve all relationship, discovery, canvas inclusion, save and undo assertions. No relaxation of ownership or publication gates. Retest before publishing runtime; real Obsidian qualification remains separate.
