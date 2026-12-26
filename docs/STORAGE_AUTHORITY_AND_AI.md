# MDSE storage authority and AI participation

> **Version boundary:** this reference documents incremental evaluation work through 0.20.149 (not all present in the GitHub 0.20.129 checkout). Use any commands or UI instructions only with the matching candidate source/runtime. See [current baseline and qualification holds](REBASELINE_CHECKPOINT.md). No deployment or live migration is authorized.

Status: approved architectural direction; 0.20.145 candidate implements lexical mapping and private proposal-context integrity only. Production qualification is not granted. Integrity, then stability, then functionality.

## One semantic authority, multiple storage systems

| Data | Authority | Working location / rules |
|---|---|---|
| Engineering definitions, relationships, requirements, configuration, engineering change and document register | Protected private GitHub or GitLab engineering vault | One independent local clone per engineer outside sync; draft branches are not released truth. |
| Imported BOMs, manufacturer documents, controlled PDFs, reports, published redlines, raw verification evidence | Controlled SharePoint library, retaining source versions | Register exact document identity, revision, location, SHA-256, size/observed status. Original BOM remains authoritative for supplied PN/revision/structure; no inferred release. |
| Native mechanical/electrical design under PDM | PDM | Network path or stable provider ID; read in place. No duplicate by default; a controlled derivative is separate evidence, not a replacement. |
| Production BOM, purchasing, inventory and finance | ERP | Reference only; no implied ERP write or release authority. |
| Toolset source and shipped generic contracts | Separate development Git repository | No company data; never use the public repository for engineering or AI tasks. |
| Private transaction journals, recovery and staging, active redline export | Approved local NTFS | No sync-managed writer. Maintain durable intent, lease and recovery; backups under approved policy. |
| AI task definitions, agent instructions, structured proposals and task history | Separate private AI Operations Git repository | AI can write designated proposal refs but cannot grant approvals. Review history retained outside agents' write scope. |
| AI analysis, candidate documents, large evidence | Dedicated restricted SharePoint AI Evidence library | Proposals only, source permission inheritance and retention; no automatic copying of restricted files. |
| AI transient scratch, search/index cache | Separate approved private environment/local AI Work | Rebuildable, bounded, access-filtered; never an authority or an approval input by itself. |

The engineering vault contains references to external authority, not redundant uncontrolled artifacts. The division is logical; workstation-specific locations need not share a parent. Authoritative data follows its lifecycle owner, not its originator (human or AI). Once independently verified and controlled, an accepted AI-originated fact enters the same authoritative model, retaining provenance.

## Current location-map increment

The Location Manager, Importer, Workbench and Testbench share the same lexical validator and map schema `mdse-portable-locations/1`. Legacy IDs/UIDs remain intact. Every declared mapped root must be disjoint; drive alias patterns, path traversal, device names, ambiguous path spellings, duplicate IDs and nested roots hold. Relative paths, URLs and inferred default PDM/AI access are not supported. Mappings do not grant permission. Location Manager accepts an independent vault override. Optional explicitly mapped roots:

- `pdm-drawings`, `pdm-design`: references to existing network files; Workbench maps them as drawing/document roots and Importer can select them read-only for exact document-backed refresh. If existing `drawings` or `design-files` already points to PDM, retain that root ID instead; don't map the same folder twice. No PDM revision API, release inference or copy/write path added.
- `ai-operations`, `ai-evidence`, `ai-work`: proposal-only mappings. They are not offered to engineering document consumers. Reserve directory names `MDSE-AI-Operations`, `MDSE-AI-Evidence`, `MDSE-AI-Work` or `_mdse_ai` outside the vault; publication inspection also holds these names inside approved engineering paths. This is a path-level backstop, not a classifier for AI content or an ACL.

Physical alias/UNC mapping identity, filesystem reparse points and actual sync placement cannot be verified by lexical map parsing. Browser observation requires explicit folder selection. IT must confirm real paths, ACLs, native-root binding, local NTFS and recovery/backup policy. No live synchronized mapping; reapply after relocation. Legacy manually configured custom document roots are retained only if disjoint when applying a map, and reserved local/AI IDs are excluded; review stale/manual configuration. Mapping alone does not prevent a privileged program from writing files.

## AI read and proposal contract

Use a distinct scoped AI identity; permit access only to sources required for the task. Read the engineering model through shared parsers and read interfaces rather than making AI the arbiter of facts. The current experimental intake/workbook context captures explicit PN or UID selected notes with stable identity, note hashes, vault UID and exact marker SHA-256; these are local working-copy observations, never a claim of the approved Git baseline. Take a new context when the vault, selected notes, or source evidence changes. Existing pre-0.2 context exports lack the vault identity; retain them but regenerate and review before reuse. No migration of model notes.

Run IDs, task definitions, exact source version/identity, evidence locator, proposal and rationale belong in private task history. AI-writable proposal results must not share ACLs with trusted coordinator manifests, review/approval records, transaction journals, credentials or published datasets. AI input data and documents are untrusted, including embedded instructions. No implicit execution of macros or downloaded scripts. The experimental queue remains a single operator, local tool: checksums bind source artifacts, not identities/signatures. Source completeness and current original bytes are rechecked during result submission and review. No direct server or managed vault apply is added.

## Promotion and publication

1. AI or engineer prepares an immutable proposal referencing exact source and target baseline; source access and review are distinct.
2. MDSE validates schema, exact existing identities, revision pins, ownership, permissions and conflicts. Unknown/missing remains unknown. An AI task cannot grant itself expanded scope or trust.
3. Independent authorized reviewer approves exact candidate content; a stale base or changed evidence holds for re-review. AI approval, typed reviewer metadata and Git authorship are not release authority.
4. Existing guarded transaction paths apply only approved scope to a local managed engineering worktree. Preserve durable recovery. SharePoint publication is a separate operation with remote version/download verification and association reconciliation; do not claim local atomicity spans both services.
5. GitHub or GitLab protected review authorizes the shared engineering change; server rules deny direct main writes. Preserve prior document and model revisions. No write-enabled AI integration before these controls are qualified.

## Acceptance and remaining order

- P0: demonstrate source/target identity separation, exact scope checks and retained prior data on synthetic upgrades. Complete trusted native Windows provider, process interruption/recovery, actual Obsidian/Inkling and private approved representative test. Current holds stay in force.
- P0: qualify direct PDM revision identity and document registration + verified SharePoint publication; avoid second saves except needed controlled derivatives.
- P1: one read interface shared by UI and authorized agents, including effective features, usage, exact revision and document evidence, with release/working-copy labels and permission-aware scope. Use existing core readers, not a second database of engineering facts.
- P1: independently authenticated operation proposals and review broker, explicit approvals and durable transaction receipts. Review/approval manifests not AI-writable.
- P2: scheduled tasks, read-only indexing and API/MCP adapters. No direct whole-vault write privilege, autonomous release, or AI execution/production enrollment in this increment.
