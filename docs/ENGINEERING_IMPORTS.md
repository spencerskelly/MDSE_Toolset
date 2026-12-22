# Engineering imports

Open **Workspace → Imports**, or the **Engineering imports and reconciliation** command.

1. Prepare the source with the approved Importer HTML in the browser. BOM and BOM + sales use the revision-aware planner; QEAX uses the EA merge and ledger planner. Select approve/deny by item or category in the BOM planner. Removal candidates are not automatic deletion. Export a dependency-closed JSON package from the exact target vault snapshot. Standalone sales mutation is not implemented.
2. Select the package in Workbench. Original BOM, sales and/or QEAX files can be selected and hashed in bounded slices; every declared source must match exactly once before this interface permits approval. Renamed copies with matching bytes are acceptable. This UI check does not authenticate the source, preparer or approver, and is not a new persisted source receipt.
3. Review current versus proposed source-row or EA ledger coverage. Projection applies proposed note text only in memory; binary verification, post-write readback, semantic correctness, and fields outside existing witnesses are not certified. Review scalar fact findings separately. Filter decisions by category, status or path; filter add/replace note proposals. To change individual decisions, return to the existing planner and export a new package.
4. Confirm review of the entire dependency-closed group. Approve requires source matches and no validation issues. Denial does not require source byte matches; it records an explicit decision without engineering note writes. Existing governed host revalidates the target snapshot and records transaction/reconciliation evidence. No release authority or automatic deletion. If an operation fails, inspect history before re-exporting; no implicit retry.
5. Use import history to filter recorded decisions and inspect current versus historical source rows, facts, attachment states and transaction evidence.

Drawing/document intake is accessible in the same panel. Vault-wide, selected-part and selected-ECO scans reuse the existing revision-aware link planner and explicit Apply. Managed-file import and inventory/duplicate review use their existing dialogs; document history opens within Workspace. Document associations use their existing operations, not the BOM/EA package schema. A document scan is not a complete audit of all external source documents.

Source parsers and per-category decision editing remain in the approved standalone Importer, not duplicated in Workbench. The new Base Vault ignores _ops/ImportReceipts; existing Git vaults must review their local ignore policy before use. Private evidence must not be published. No live data migration in this increment.

## Pending capability — persistent BOM discrepancy review

D-0191 / BOM-079 requires cross-import retention of observed differences even when no authoritative change is accepted. Current per-import reports and decisions are evidence, not a complete cross-import discrepancy register. See [design and acceptance cases](BOM_OBSERVATION_REGISTER.md). Until implemented, retain original source files and all update/preview reports or reviewed packages privately; do not overwrite them. Pending capability, not available in 0.20.64.

## Vault-first Importer (0.20.65 candidate)

After author identification, select the working vault (read/write or read-only), or leave new ZIP mode selected. Select Import / reconcile data or Maintain toolset. The directory handle is retained in the current open Importer tab; successive BOM selections and Clear sources do not change it. Changing vault, source or author invalidates previous previews/decisions; preserve any needed report or package first. Existing contents are reread for each operation. Read-only folder access never uses a previous writable handle. File inventory fallback is not a live reconciliation target. ZIP mode is explicit. Existing vault toolset updates are optional and off by default; the separate maintenance route remains available. Browser reload, close, new HTML version or revoked permission may require selecting the folder again. This is session context only, not persistent authorization. No change to import translation, approval rules, discrepancy persistence (BOM-079 remains pending), or managed-vault write guards.


## Candidate hybrid placement review (maintainer / private pilot)

The `workspace-layout.0.2.candidate.json` profile is not active BOM routing. Existing notes retain their path and UID. From the source checkout, with approved Node 22+ and the vault closed to other writers:

```
node scripts/review-bom-classification.mjs "VAULT_PATH"
node scripts/review-hybrid-placement.mjs "VAULT_PATH"
```

Both commands are read-only and print private JSON containing PN, existing paths and UID values; redirect to an approved private review file outside the repository. The original classifier now accounts for the visible identity of unresolved notes before reporting uniqueness. The second command projects only unambiguous, explicitly paired recorded type/subtype candidates and recognized product families against existing candidate profile directories. It holds unresolved notes, identity/folder conflicts and ambiguous physical/module/document categories. It preserves master and CL1 revision grouping, does not propose file moves, and makes no authoritative classification. A suggestion is not an accepted destination; source evidence, approved taxonomy, links, containment and identity across the entire vault still require review. It scans legacy BOM/Parts only, not existing Structures, Concepts, or historical archives. No release package or runtime changes are implied.

Next: collect private review findings from representative sources, reconcile conflicting type/subtype and family mappings, then implement the approved import routing and separate reviewed existing-note migration. Do not apply a bulk move or import duplicate part definitions into the new tree.
