# Data contract

Stable note UIDs and part/revision identity are independent of paths. SysML v2 text is authoritative for supported semantic relationships; YAML supports filtering and operational metadata, not conflicting semantic authority. Preserve user-owned content and provenance.

Machine-readable schemas, class tables, relationship definitions, mapping rules and generated language references are versioned alongside source. The existing detailed vault/exchange contract is to be carried forward at docs/VAULT_DATA_CONTRACT.md and reconciled with this Product Definition. Preserve exact schema and version identifiers; require explicit version/migration handling for changed meanings. Unknown versions hold rather than silently convert.

Immutable shared receipts must be distinguished from private journals, caches and drafts. Publication scope remains a release blocker until reconciled. External supporting files require logical roots, correct revisions and provenance; do not embed secrets or personal paths in shared records.

No new vault ID, part numbering scheme or schema version is introduced merely by changing development repositories.

Configuration deployment does not perform schema migration. Existing schema markers must be valid and match the bundled schema before any configuration update; preserve user bytes and use an explicitly qualified migration for older or newer schema. Redline export retains the editable working copy until reviewed cleanup because external editors do not honor the workspace lease.

## Vault layout and external evidence

The target initial base organizes Concepts (reusable abstract Object definitions only), Structures, Use Cases, Requirements, Functions, Designs and Validation. Existing QEAX skeleton/BOM/Parts vaults remain supported by reviewed migration, preserving identity and all user records; no path rename may implicitly change semantics. Named external roots support binary documents, CAD/source archives, intake and sourcing observations, with immutable source-byte verification, controlled external ownership and provenance. Private folder profiles and source records are never distributed.

## Guarded transaction and property invariants

Workbench note edits and importer writes use shared transaction invariants: preflight, durable verified intent, exact original baseline and target fingerprint before every write, guarded mutation, readback, conflict-preserving recovery, actor and transaction identity, capability limits and terminal outcome. Undo is a new guarded transaction; numbered allocations remain voided. Never overwrite unexpected content or reverse verified source silently after a failed completion receipt. Do not claim cross-process compare-and-delete or multi-file atomicity. Git vault private recovery evidence under ignored _ops/Transactions/ is not committed; preserve existing local-app-data evidence until reviewed recovery/migration.

Canonical keys, types, approved values and legacy diagnostics are governed by the common property registry. Part and ECO adapters preserve owner/context guards, unchanged legacy values and user content; refuse ambiguous target YAML and unsupported edits. Preview and guarded apply are mandatory; draft dictionary entries confer no write permission.

## Local databases, shared shards and run reports

Private indexes must be reconstructable from vault records; only explicitly kept draft state may contain data not present in those records. Test rebuilding and recovering drafts. Local SQLite files never enter Git or become shared model authority; shared operational shards are separately controlled by type and owner code. Read compatible shards and report provenance, repeated observations, duplicate IDs and unreadable sources without silently resetting/merging. Publication is explicit, validates schema, owner and original bytes, and preserves recovery evidence. Review-observation shards are not approval evidence or model authority.

Testbench local index at .mdse/testbench.db retains reconstructable runs, steps, requirements, evidence and equipment, plus kept unsaved drafts. Import records are vault files, not authoritative local databases. A Testbench report is a non-model note without type/UID at <report folder>/<run ID>/<run ID>.md, default Test Reports, ID TRP-yymm-nnnn. YAML stores result/unit/case/requirements; body contains setup, steps with evidence, conclusion and SHA-256 evidence table. A fenced mdse-run record supports readback. Report format and recovery must preserve existing identities and state.
