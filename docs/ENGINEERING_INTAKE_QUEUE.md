# Engineering intake queue — first experimental increment

Purpose: prepare explicit suspected duplicate file sets, route them to an external approved AI, and collect individual engineering review decisions. Local single-operator evaluation only. No AI provider, automatic scheduling, authenticated identity, vault writer or server cleanup is implemented. No source files are altered. Do not place private queues inside Git, the toolset, a synchronized directory or the engineering vault.

Use Node 22 or later, canonical local paths and a separate private queue directory. Select files that may be related, including old versions; files with different contents are all retained. Unsupported types and oversized batches are held outside the queue. No ZIP extraction, macro execution or document parsing. AI must be approved for the selected private data.

From the repository:
```
node scripts/experimental/intake-queue.mjs init C:/MDSE/PrivateQueue
node scripts/experimental/intake-queue.mjs enqueue C:/MDSE/PrivateQueue C:/MDSE/Intake engineer1 a.xlsx b.xlsx
node scripts/experimental/intake-queue.mjs next C:/MDSE/PrivateQueue engineer1
node scripts/experimental/intake-queue.mjs inbox C:/MDSE/PrivateQueue engineer1
```

Next creates an exclusive batch ai directory containing copied bytes, manifest, exact duplicate groups, instructions and JSON result template. Give only this folder to the approved AI. Return its result as a separate JSON file and run submit QUEUE BATCH RESULT. An incomplete preparation is held; no automatic reset. A repeated identical source set is rejected. Owners are local labels, not authentication. Never upload queue data or output to public GitHub.

Morning review: inbox QUEUE OWNER lists each batch state. Open result.json; prepare a decision JSON with batchId, resultSha256 (SHA-256 of retained result.json), and decisions [{id,action,comment}]. Actions accept-proposal, reject, revise, hold. Run review QUEUE BATCH OWNER DECISIONS. All items require explicit disposition. Review is an immutable candidate record, not release, deletion or import authorization. Source file dispositions and engineering proposals stay separate. For revised values, retain the original result and create a later reviewed candidate; the first increment does not implement revision/resubmission.

Future: workbook/inventory adapters, grouping by exact PN/revision, approved abstract/dictionary context and enhancement-contract conversion, visual inbox and edits, resumable leases and worker adapters, private scheduled AI processing with limits and audit, validated transactional enhancement writer, separate IT-authorized file disposition plan with fresh hashes, access/reference/retention checks and recovery. Overnight processing needs an actual approved scheduler and AI connection; this CLI does not schedule or call AI. Use only synthetic fixtures in this repo.

Test: node --test scripts/intake-queue.test.mjs. The tool is experimental and excluded from operational ZIP until promotion.


## Second experimental increment: permanent-register and editing foundations

These are independent **private local evaluation** utilities, not installed Workbench features. They do not change the vault format, operational version, managed-write policy, source files, SharePoint permissions, or released engineering data. The journal is a durable prototype for review and eventual governed promotion, not an approved shared vault record. Do not register real engineering information in this public repository. Use an approved private folder, outside the toolset, source tree, vault and synchronized folders; ensure OS access controls and backups. Actor labels and review references are not authenticated approval.

### Document register

Use Node 22+ (local evaluation). Example with synthetic names:

```
node scripts/experimental/document-register.mjs init C:/MDSE_Local/DocumentRegister
node scripts/experimental/document-register.mjs intake-manifest C:/MDSE_Local/DocumentRegister C:/MDSE_Local/Queue/batch-example/ai/manifest.json test-root engineer1 2026-01-01T00:00:00.000Z
node scripts/experimental/document-register.mjs inspect C:/MDSE_Local/DocumentRegister
node scripts/experimental/document-register.mjs append C:/MDSE_Local/DocumentRegister events.json
```

Use the actual folder returned by the intake queue, logical external root label, and observed timestamp. The manifest adapter verifies the prepared manifest and the copied source bytes; it does not claim a fresh server read. Repeat with the same manifest, actor, root and timestamp for an unchanged batch. A new event ID is not a new document definition. Register private event batches as JSON arrays: each event contains `id,type,actor,at,data` with an immutable unique event ID, operator label and UTC ISO timestamp. The `event-id` command provides a new ID. The following type-specific data is supported:

| Event | Data |
| --- | --- |
| document | documentId, number (nullable), title, kind |
| revision | revisionId, documentId, literal (nullable), state (unknown/draft/development/review/released/superseded/obsolete), releaseEvidence (required for released) |
| inventory | root, relativePath, reportSha256, sourceId, sheetRow, reportedAccess, reportedSha256, reportedSize, family, sourceIdentity (reported only; not byte verification) |
| observe | root (named logical root), relativePath, revisionId (nullable), access (located/full/partial/inaccessible), sha256 (null unless full bytes read), size, official and restricted (yes/no/unknown), lastOpenedAt and lastOpenEvidence (null if unknown) |
| processed | observationId, stage (extracted/reviewed/imported/deferred), reference (receipt or decision evidence) |
| incoming / outgoing | revisionId, observations (array of observation event IDs), stakeholder, eventDate, baseline (required for newly issued/shared), evidence, status (received for incoming; issued/shared/historical-unconfirmed for outgoing) |
| disposition | observationId, targetObservationId, action (retain/duplicate-link-candidate/archive-candidate/link-verified), basis (exact-bytes/reviewed-equivalence), reference, approvedBy (nullable where no review needed) |

An observation binds a logical source location and historical fingerprint, not master identity. Associate later via a fresh observation with reviewed revisionId; unknown access/official status is held, not assumed safe. The register rejects duplicate engineering revision labels for a registered document, conflicting reused event IDs, and stale or ambiguous locations. Registration does not validate the authority of a human-entered receipt or approval reference. The manifest adapter gives unknown classifications until reviewed by an operator; register IDs are candidate local identities, not allocated MDSE note UIDs. No import, issuance or receipt requires an ECO merely to be registered.

The JSON inspection view reports current locations, all observations, identical-byte candidates, matching imported observations for the same known revision and hash (reuse leads only), confirmed-by-operator processing records, incoming/outgoing events, and stale disposition references separately. Reported imported status is based on a user-recorded receipt, not a verified vault transaction. No deletion, relocation, archive execution, link creation or link resolution occurs. Protected official/restricted/unknown locations and issued artifacts cannot receive a consolidation candidate. Same-content/different-bytes requires explicit reviewed-equivalence evidence; verified target and revision are required. Archive candidates additionally require evidenced last-open over two years ago and identical bytes already observed at the target; modified dates are not a substitute. A link-verified event records a manual attestation, NOT a system verification of SharePoint access or underlying action. Subsequent source observations make prior disposition plans stale. Authorization, real permission/retention/history verification and execution remain separate from this prototype.

Records are hash-chained, exclusive-create batches with fsync and readback; index rebuilt on inspect. A partial/corrupt journal or a retained append lock is a hold; back up and inspect manually, never discard history to clear it. No shared/multiuser support, authenticated user binding, directory-durability qualification, protected vault writes, automatic scheduling or integration with operational ZIP. Keep the private register itself backed up until approved migration into the guarded vault record format exists. Hash chaining detects accidental corruption, not a privileged rewrite of the entire journal.

### Excel-compatible working-copy round trip

This first adapter accepts mapped scalar fields from a **trusted future vault-export adapter** or synthetic JSON. It exports an Excel-readable CSV and separate baseline. For example input:

```json
{"vaultId":"demo-vault","actor":"engineer1","records":[{"uid":"synthetic-object","field":"description","revision":"A","impact":"routine","value":"001"},{"uid":"synthetic-object","field":"rating","revision":"A","impact":"controlled","value":10}]}
```

```
node scripts/experimental/edit-roundtrip.mjs export mapped-fields.json C:/MDSE_Local/EditSession
node scripts/experimental/edit-roundtrip.mjs preview C:/MDSE_Local/EditSession/baseline.json C:/MDSE_Local/EditSession/working.csv current-mapped-fields.json
```

Open working.csv in Excel and keep its six headers. Record, UID, field and revision are read-only identifiers; sort/reorder is supported. Edit the value (use text: for strings, number: for numbers, bool:true/false or null:), preserving the prefix, which also avoids leading-zero conversion and formula interpretation. A changed value with keep or set is proposed. To clear an existing value, explicitly set operation to clear and value to null:. Missing rows are reported, never deleted. Unsupported new rows are rejected; creation/deletion of model elements and relationship edits need a later mapped proposal contract. Keep baseline.json unchanged in private storage. Provide the current fields with the same vault and identities at preview time. Preview checks baseline, compares original/current/edited, identifies already-current, changed, missing, stale or conflicting rows, and routes eligible changes to routine-review, impact-review, or redline-or-eco. Both current and baseline mappings must indicate routine for routine route; controlled dominates. The input mapping is not an authority or permission: the future guarded vault adapter must derive it from approved field semantics and verify real actor authority, not trust self-declared values. No automatic write or release. A stakeholder snapshot is not an editable package.

Word section/table editing, native XLSX, automatic model extraction, UI, linked proposal enhancement, guarded commit and real redline/ECO creation remain follow-on work. All formats should converge on one reviewed change contract. Document release and incoming data recording remain independent of ECO; a proposed technical change to a part/system is always routed through redline/ECO. Routine metadata updates still need managed attribution and validation.

Quick verification:
```
node --test scripts/intake-queue.test.mjs scripts/document-register.test.mjs scripts/edit-roundtrip.test.mjs
```

## Third experimental increment: external AI workbook review

The workbook adapter reads a conventional `.xlsx` review report and preserves every nonempty row from nine required tables: Source Documents, Parts, Properties, BOM Relationships, Validation, Document Associations, Conflicts, Duplicate Candidates, and Missing Information. It reuses the importer XLSX reader with expansion/coordinate bounds. It does not execute formulas, macros, external links, or read files mentioned in a report. Cached formulas, unsupported/missing evidence, unknown child revisions, uncertain quantities, conflicts and proposed file dispositions are held for review. Additional report columns are retained as evidence, not inferred as approved engineering fields. Unknown worksheets are not imported. The table contract is explicit, not a generic inventory importer.

Example (private directory must already exist):

```
node scripts/experimental/review-workbook.mjs plan C:/MDSE_Local/AI/review.xlsx test-root engineer1 2026-01-01T00:00:00.000Z C:/MDSE_Local/review-plan.json
node scripts/experimental/review-workbook.mjs register C:/MDSE_Local/DocumentRegister C:/MDSE_Local/review-plan.json
node scripts/experimental/review-workbook.mjs review-template C:/MDSE_Local/review-plan.json engineer1 C:/MDSE_Local/decisions.json
node scripts/experimental/review-workbook.mjs task C:/MDSE_Local/review-plan.json TASK-ID
node scripts/experimental/review-workbook.mjs review C:/MDSE_Local/review-plan.json C:/MDSE_Local/decisions.json 2026-01-02T00:00:00.000Z C:/MDSE_Local/receipt.json
```

Initialize the private register first. `register` adds **inventory assertions**, not observed byte hashes, document revisions, completed imports or approved releases. Each assertion includes logical root, relative path, report hash, report-local source ID, row, reported access, reported hash/size, family and source identity when present. Even a full-read report claim is not independent local verification. The same report/root/source ID is idempotent; reusing an identity with different data is rejected. A later report can create a new assertion, and inspection separates inventory claims from actual observations. A new verified observation is still required for any disposition candidate. Keep report and register private and backed up.

The plan retains the row, its evidence links and blocking findings. Tasks group by family, table and candidate/held status, with separate conflict and duplicate subjects. A task decision of `accept-proposal` means all rows in that candidate task are proposed for later validation; use `revise`, `hold` or `reject` with a comment when needed. Held tasks cannot be accepted. Pending and omitted decisions remain pending. A new receipt is bound to the exact plan checksum and retained separately; this is not a signature or authenticated approval. If evidence needs correction, retain the old report/plan/receipt and prepare a new report. No receipt authorizes a vault write, data release, or server action.

This remains a local CLI, outside the operational ZIP. Next: engineer-facing row-level review, classification and source-to-model mapping, actual current-vault comparison and managed transactional write/redline routing, with receipts returned to the register. No scheduling or live SharePoint access is included.

Quick verification (synthetic workbooks only):
```
node --test scripts/intake-queue.test.mjs scripts/document-register.test.mjs scripts/edit-roundtrip.test.mjs scripts/review-workbook.test.mjs
```

## Fourth experimental increment: manual engineer review

AI is entirely outside the vault. The coordinator selects the work, the engineer checks their approved AI account, and a human explicitly brings the completed workbook back to the local intake adapter. No automatic task polling, scheduling, credentials, API connections, agent access or modification of vault content is included. Do not send restricted data to an unapproved AI account.

Assign one reviewer label per family in a private assignment request. Missing or blank assignments remain unassigned. The assignment binds to the exact review plan. It is a routing aid, not authentication or an access control boundary: the full plan contains all extracted families and may only be given to a reviewer authorized for all of its contents. Scoped handoff and authenticated ownership need later implementation.

```
node scripts/experimental/row-review.mjs assignment-template PLAN.json NEW-REQUEST.json
node scripts/experimental/row-review.mjs assign PLAN.json REQUEST.json coordinator 2026-01-01T00:00:00.000Z NEW-ASSIGNMENT.json
```

Edit NEW-REQUEST.json to fill in reviewer labels; leave unknown assignments blank. Open `scripts/experimental/row-review.html` directly in a local browser supporting file inputs and local Web Crypto (no web hosting required). Select the exact plan and assignment, enter the assigned label, search or filter rows, inspect extracted values and reported evidence, then save each row decision. Accept as proposal is allowed only on candidate rows; rejected, held and correction-requested rows need a comment. Corrections are requests, not silent edits to source evidence. Save the decision draft to private storage; you can resume from the same plan and assignment. The CLI independently validates the browser's output; alternatively generate an empty draft using the `draft PLAN ASSIGNMENT REVIEWER NEW-DRAFT` command and edit its explicit row decisions.

```
node scripts/experimental/row-review.mjs review PLAN.json ASSIGNMENT.json DRAFT.json 2026-01-02T00:00:00.000Z NEW-RECEIPT.json
node scripts/experimental/row-review.mjs collect PLAN.json ASSIGNMENT.json NEW-HANDOFF.json RECEIPT1.json RECEIPT2.json
```

Collect reconciles all non-source rows (including unassigned, pending, accepted, rejected, held and correction-requested). Only one receipt per reviewer per collection is supported; later re-review needs an explicitly selected replacement draft/receipt and retained prior record. No implicit last-write-wins across reviewers or assignment revisions. Accepted rows retain original values, source assertions and review reference with an explicit downstream route: controlled-change assessment for parts/BOM relationships, dictionary/impact review for properties, verification mapping or document association review. The output schema is an intermediate proposal handoff, NOT an enhancement package, imported BOM, authorization, signature or release. Real engineering inputs must be mapped using existing enhancement and BOM contracts, approved classification, source revision and current vault comparison; the managed writer and redline/ECO rules still decide application. Assignments and decisions are labels only, not proof of reviewer identity. Keep all results in private storage and retain the original source workbook and earlier versions.

The offline page is intentionally separate from the installed Workbench until guarded application, native UI integration and qualification. No runtime version change or operational ZIP inclusion. Test the experimental Node workflow with the above targeted test command; browser-specific qualification remains separate.
