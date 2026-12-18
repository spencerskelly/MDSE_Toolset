# Data contract

Stable note UIDs and part/revision identity are independent of paths. SysML v2 text is authoritative for supported semantic relationships; YAML supports filtering and operational metadata, not conflicting semantic authority. Preserve user-owned content and provenance.

Machine-readable schemas, class tables, relationship definitions, mapping rules and generated language references are versioned alongside source. The existing detailed vault/exchange contract is to be carried forward at docs/VAULT_DATA_CONTRACT.md and reconciled with this Product Definition. Preserve exact schema and version identifiers; require explicit version/migration handling for changed meanings. Unknown versions hold rather than silently convert.

Immutable shared receipts must be distinguished from private journals, caches and drafts. Publication scope remains a release blocker until reconciled. External supporting files require logical roots, correct revisions and provenance; do not embed secrets or personal paths in shared records.

No new vault ID, part numbering scheme or schema version is introduced merely by changing development repositories.

Configuration deployment does not perform schema migration. Existing schema markers must be valid and match the bundled schema before any configuration update; preserve user bytes and use an explicitly qualified migration for older or newer schema. Redline export retains the editable working copy until reviewed cleanup because external editors do not honor the workspace lease.
