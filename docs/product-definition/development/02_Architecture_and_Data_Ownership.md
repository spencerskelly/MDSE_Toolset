# Architecture and data ownership

Summary. The owning definitions are [Architecture](../04_Architecture.md), [Data contract](../05_Data_Contract.md) and [Storage authority and AI](../../STORAGE_AUTHORITY_AND_AI.md).

## Components

| Component | Source | Owns | Must not |
|---|---|---|---|
| Core | `tools/core` | Shared model, contracts, transactions and integrity | Depend on a user interface |
| Workbench | `tools/workbench` | Task entry, navigation, reviewed editing, flows and redlines | Approve or release |
| Importer | `tools/importer` | Offline source translation, reconciliation and packages | Overwrite conflicts silently |
| Testbench | `tools/testbench` | Test runs and evidence | Write model notes or definition history |
| Bootstrap | `tools/bootstrap` | Initialization, plugin activation and checks | Download or replace user settings |
| Scripts | `scripts` | Build, publication checks, deployment and packaging | Write to a remote without authorization |

The TypeScript sources are concatenated into single-file bundles in the order listed in each `build.mjs`. All top-level names share one scope, so use a unique prefix. Generated files under `dist` are committed and must be rebuilt with the source.

## Where data lives

| Data | Authority |
|---|---|
| Engineering definitions, relationships, changes and document register | Private Git vault |
| General documents, supplier files and published evidence | SharePoint |
| Native CAD and released drawings | PDM |
| Production BOM, purchasing and inventory | ERP |
| AI proposals and task history | Separate private AI repository and library; never approved data by itself |
| Transaction journals, drafts, caches and indexes | Local workstation; never shared authority |
| Toolset source | This repository; no engineering data |

## Shared operational records in a vault

| Path | Content | Rule |
|---|---|---|
| `_ops/Requests/` | Original submitted requests | Create-only |
| `_ops/Flows/` | Work records and proposals | Editable until applied; an applied Procedure proposal is locked |
| `_ops/DefinitionHistory/<uid>/` | Procedure version records, new in 0.20.171 | Create-only and hash-chained |
| `_ops/Transactions/` | Private transaction journal | Local only; not published |

## Procedure lineage design

`native_definition.ts` parses the typed section and checks member transitions. `native_lineage.ts` builds, reads and verifies version records and plans Undo, recovery, adoption of an outside edit and update of a changed reference. `flows.ts` freezes the source and history basis in the draft and plans both writes. `plugin.ts` recomputes the plan from the live vault and applies it through the existing guarded transaction. `validate-vault-publication.mjs` rechecks the history before publication. The full contract is in [native authoring](../workflows/Native_Definition_Authoring.md#procedure-version-history-020171-candidate).
