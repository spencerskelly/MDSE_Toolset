# Security and trust boundaries

Threats: unintended writes, path traversal, symlink substitution, stale approval, spoofed author metadata, dependency compromise, accidental disclosure and interrupted filesystem operations. Review threat coverage for each changed trust boundary.

Use least privilege, corporate authentication, approved credential stores and verified TLS. Git metadata alone is not authenticated approval. GitHub or GitLab account-to-author binding, branch protection, independent approval, stale approval reset, exact-commit validation and server-side integrity checks require qualification. No shared credentials; no tokens in vault or release files.

Browser importer is offline by design; managed vault write policy must not be bypassed. External network access, third-party code, Obsidian plugin permissions, AI-assisted workflows and telemetry must be inventoried and reviewed by IT. No claim of absence of network traffic without source and runtime evidence.

Controls for dependency scanning, secret detection, licenses, SBOM and build provenance are release deliverables, not assumed implemented. Windows durability failures are holds; do not weaken or bypass safeguards.

## Collaboration identity and publication

The selected private GitHub or GitLab repository is the target authority for shared engineering models and authenticated review of the exact approved change; protected main records the released vault baseline. Only authorized roles may approve/merge; author cannot be sole approver. Enforce this server-side, including direct-write denial and stale-approval policy; configure reviewer count/roles/branch topology with IT. Jira is tracking only; retain historical approval evidence.

Each user uses a separate local Git clone outside sync roots; new vaults target collaboration: git. SharePoint/OneDrive hold supporting files only. Legacy SharePoint modes/identities require reviewed migration; never flip the marker silently. Importer, Bootstrap, Workbench and Testbench must bind a stable unique author code to the authenticated account on the selected provider while preserving existing UIDs and codes. Typed names, local Git name/email, shared vault author values and local person selections are not authentication. Missing, ambiguous or mismatched identity blocks governed publication. Retain historical person notes; local drafts, settings and recovery are private. Obsidian trust is local. GitHub/GitLab desktop integration and the legacy migration are unqualified targets.

## Development data boundary

The development repository may be opened as a plain Obsidian documentation workspace but must not be initialized as an MDSE vault. Apply the [public data policy](../PUBLIC_DATA_POLICY.md) to all development branches, logs, issues, fixtures, artifacts and exports, regardless of visibility. Do not import actual company engineering information, protected source IDs, private ledgers, credentials, or reconstructable derived records into this repository. Use synthetic fixtures and reviewed non-proprietary abstractions; real engineering ingestion and equivalence evaluation occur only in authorized private/local storage. Screening is a backstop, not a confidentiality guarantee. A standard/parser pass does not authorize release or certify fidelity of private imported data.

## Legacy author and template allocation transition

The existing UID format, person notes and codes remain readable. Authentication and allocation are distinct: historical EA author mapping and AI provenance are not proof of current actor identity. Author codes, timestamp rules, source namespaces, fallback mappings, template allocation and any retained local-model tokens must be reconciled against the authenticated account on the selected provider binding before new controlled allocation is authorized. Use deployment-specific approved mappings, not private names or source-specific identifiers in public instructions. AI-only provenance codes retain the lower-case tool-name (maximum 11 letters) plus ai, hyphen-padded to 13 characters convention; they never grant human approval.

## Signed workstation configuration review

The candidate review utility verifies an Ed25519 signed, bounded, canonical JSON deployment-binding manifest against an independently supplied public key, exact digest, root identity and enrollment metadata hashes. It checks provider-scoped account, author code, vault, enrollment, and a maximum 30-day review window against a supplied read-only binding observation. The host must independently establish key provenance, clock, observation freshness, ACLs and trusted installation; a supplied signature alone grants no write authority. No credentials or real employee identities belong in development or operational packages.

AI service identities are distinct, scoped to task sources and proposal stores. Keep review authorization, native trust, credentials and transaction/recovery state beyond AI's write permissions. All AI-produced data remains untrusted until validated and independently authorized. Mapping and checksum checks are not authentication, physical storage qualification or data-loss-prevention controls. See [storage and AI architecture](../STORAGE_AUTHORITY_AND_AI.md).

### Owner-controlled native definition and verification plan boundaries
[Native definition authoring](workflows/Native_Definition_Authoring.md) distinguishes local guarded Draft writes from controlled nonpart authorization and owner-only plan issue/amendments. Local author matches are not authentication. Procedure version records are hash-chained evidence, not signatures; protected Git history is the control against coordinated rewriting. No issue, amendment, delegated approval, publication or release until qualified protected authority and exact evidence.
