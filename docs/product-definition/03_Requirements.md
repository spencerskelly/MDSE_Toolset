# Cross-cutting requirements

Initial rebaseline requirements; detailed semantic constraints and existing IDs must be reconciled with the imported contracts and compatibility inventory. Do not interpret this table as permission to delete unlisted approved functionality.

| ID | Requirement | Verification |
|---|---|---|
| MDSE-DAT-001 | Existing supported vaults shall upgrade without losing engineering records, UIDs, revision pins or relationships. Unsupported migrations shall stop without silent relabeling. | Migration/regression fixtures and populated-vault comparison |
| MDSE-DAT-002 | Writes shall preserve user-owned content and original submitted request evidence (with attributed later changes), and prevent silent data corruption; interrupted operations shall be recoverable or safely held. | Failure injection, native durability and recovery tests |
| MDSE-DAT-003 | Imports shall disposition every source record, retain provenance, and not silently overwrite conflicting values. Repeated imports shall be idempotent where inputs and target state are unchanged. | Import fixtures and conflict/reimport tests |
| MDSE-MOD-001 | SysML v2 semantics and stable machine-readable contracts shall govern supported model constructs; unsupported semantics shall be flagged. | Contract checks, relationship tests and independent parser |
| MDSE-PLM-001 | Part definitions, immutable assigned PN and specified CL1 revision pins shall retain identity; CL2 shall not silently change fit/form/function semantics. | BOM/revision fixtures |
| MDSE-PLM-002 | Redlines shall preserve original drawings and trace to verified source revision and evidence. | Redline and interrupted export tests |
| MDSE-VER-001 | Verification shall preserve test evidence and trace applicable test cases to requirements. | Testbench workflow and persistence tests |
| MDSE-COL-001 | Managed collaboration shall bind actor identity to the authorized GitHub or GitLab account, reconcile new provisional numbered IDs against the current protected target without changing established IDs, UIDs or PNs, and require independent approval of exact changes. | Two-user offline collision, negative/positive approval tests and protected project policy |
| MDSE-OPS-001 | Operational, IT source and qualification deliverables shall identify the same source/version and be independently verifiable. | Package integrity, build provenance and clean-room build |
| MDSE-OPS-002 | Local private state and external supporting documents shall be separated from controlled shared model content. | Ignore/receipt policy, path tests and restore exercise |
| MDSE-SEC-001 | No company data, real engineering records, private AI data or credentials shall enter the development repository or its publication channels. | Secret/data scanning and review |
| MDSE-UX-001 | Routine engineering work shall be discoverable by task and context, with direct start or an optional request entry into the same applicable workflow and traceable handoff of intent, urgency and context. Preserve editable work inputs separately from live authoritative facts and historical search wording. Without requiring knowledge of Git or component internals, expose the next critical or applicable conditional step, optional functions on demand, honest progress and a safe resume/return path. No UI shortcut may bypass an integrity or approval gate. | Representative task pilot, context/draft recovery and negative gate tests |
| MDSE-PLM-003 | Document discovery and managed association shall respect master/revision identity, external source authority, content fingerprints and original-file retention; ambiguous candidates require review. | Document discovery/association fixtures and representative controlled source |
| MDSE-PLM-004 | Controlled release shall preserve approved change scope and unfinished flow continuity, with traceable release and applicable external system handoff. | Release workflow and ERP handoff acceptance |
| MDSE-DAT-004 | Property constraints and gate deferrals shall preserve legacy content, reject invalid values and make outstanding review visible. | Property validation and gate workflow tests |
| MDSE-COL-002 | Shared records shall preserve owner/type identity, detect incompatible or duplicate records and exclude local drafts. | Shared shard and access tests |
| MDSE-UX-002 | Indexing and engineering queries shall preserve result correctness under realistic data volumes and edits, with performance evaluated on supported desktops. | Synthetic and representative-data benchmarks |

Quality targets for performance, maintainability and interaction capability will be measured against a pinned baseline; do not invent thresholds without a benchmark. Critical integrity and security holds block release.
