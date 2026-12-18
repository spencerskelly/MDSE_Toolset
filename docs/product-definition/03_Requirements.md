# Cross-cutting requirements

Initial rebaseline requirements; detailed semantic constraints and existing IDs must be reconciled with the imported contracts and compatibility inventory. Do not interpret this table as permission to delete unlisted approved functionality.

| ID | Requirement | Verification |
|---|---|---|
| MDSE-DAT-001 | Existing supported vaults shall upgrade without losing engineering records, UIDs, revision pins or relationships. Unsupported migrations shall stop without silent relabeling. | Migration/regression fixtures and populated-vault comparison |
| MDSE-DAT-002 | Writes shall preserve user-owned content and prevent silent data corruption; interrupted operations shall be recoverable or safely held. | Failure injection, native durability and recovery tests |
| MDSE-DAT-003 | Imports shall disposition every source record, retain provenance, and not silently overwrite conflicting values. Repeated imports shall be idempotent where inputs and target state are unchanged. | Import fixtures and conflict/reimport tests |
| MDSE-MOD-001 | SysML v2 semantics and stable machine-readable contracts shall govern supported model constructs; unsupported semantics shall be flagged. | Contract checks, relationship tests and independent parser |
| MDSE-PLM-001 | Part definitions and specified CL1 revision usages shall retain identity; CL2 shall not silently change fit/form/function semantics. | BOM/revision fixtures |
| MDSE-PLM-002 | Redlines shall preserve original drawings and trace to verified source revision and evidence. | Redline and interrupted export tests |
| MDSE-VER-001 | Verification shall preserve test evidence and trace applicable test cases to requirements. | Testbench workflow and persistence tests |
| MDSE-COL-001 | Managed collaboration shall bind actor identity to authorized GitLab account and require independent approval of exact changes. | Two-user negative/positive tests and protected project policy |
| MDSE-OPS-001 | Operational, IT source and qualification deliverables shall identify the same source/version and be independently verifiable. | Package integrity, build provenance and clean-room build |
| MDSE-OPS-002 | Local private state and external supporting documents shall be separated from controlled shared model content. | Ignore/receipt policy, path tests and restore exercise |
| MDSE-SEC-001 | No credentials or real engineering records shall be committed to the development repository. | Secret/data scanning and review |
| MDSE-UX-001 | Routine engineering work should not require users to understand Git internals. | Representative user workflow pilot |

Quality targets for performance, maintainability and interaction capability will be measured against a pinned baseline; do not invent thresholds without a benchmark. Critical integrity and security holds block release.
