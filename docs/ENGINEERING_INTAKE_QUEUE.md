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

## Fifth experimental increment: existing import adapters

The manual review handoff now feeds the **existing** enhancement contract/preflight and revision-aware BOM comparison. It is not a new importer. The output is a read-only private preview; no accepted row is marked approved for import, no model writes or redlines are applied, no IDs are reserved in the vault, and no document-register import receipt is created.

```
node scripts/experimental/row-review.mjs mapping-template HANDOFF.json NEW-MAPPING.json
node scripts/experimental/row-review.mjs preview-enhancement HANDOFF.json MAPPING.json C:/MDSE_Local/Vault 2026-01-01T00:00:00.000Z NEW-PREVIEW.json
```

Fill the mapping request with the explicitly selected single-company namespace, dictionary and taxonomy versions. For each accepted part, choose canonical name, object type, BOM type/category, control method and the intended existing abstract Object UID. The preview uses the existing BOM revision split and category classification rules, checks listed category/type and target UID uniqueness, and reports exact PN/CL1 matches (including a moved note). Unmapped and ambiguous rows are held. A property must bind to a mapped accepted part with the exact printed subject PN, and explicitly select key, type, value and unit. Raw source values are retained; a differing proposed value requires a correction/re-review rather than silent replacement. No inferred revision or dictionary field. Classification hints are non-authoritative; the abstract UID check is existence/uniqueness only, not approved inheritance semantics. The current version strings are supplied by the operator, not validated dictionary/taxonomy version bindings.

The importer preflight is invoked on the existing enhancement schema and every candidate has `reviewStatus: proposed`. It deliberately reports REVIEW holds; no conversion to approved occurs. Evidence contains original reviewed row values and reported source assertions, not a verified source-byte hash. The report also identifies exact identity leads and unmapped rows. The draft is nested in the preview, not an import-ready package. A managed author/approval, dictionary constraints, native model checks and dependency reconciliation are still required.

The local vault snapshot reads Markdown and the marker, excludes internal Git/Obsidian/private-operation folders, records file paths and actual note-byte hashes, refuses symlinks and enforces size limits. It is a non-atomic read-only snapshot; it does not qualify schema compatibility or assert the completeness of authority. Use a stable, backed-up local vault, one namespace at a time. Read-only scanning does not authenticate users, confirm current permissions or replace the existing managed write preview/recheck. Keep preview outputs outside the vault and repository. No actual model update is produced.

For a reviewed BOM relationship, choose the original source assertion ID and original workbook or delimited BOM, not the extracted relationship table:

```
node scripts/experimental/row-review.mjs preview-original-bom HANDOFF.json SOURCE-ASSERTION-ID ORIGINAL.xlsx C:/MDSE_Local/Vault authorcode--- 2026-01-01T00:00:00.000Z NEW-BOM-PREVIEW.json "Original Sheet"
```

CSV/TSV omit the sheet argument. The actual source bytes must match a full-read source claim associated with an accepted BOM row; this does not prove the source is current/released. Reuse the bounded XLSX reader and select an exact sheet. Cached formulas, hidden/error rows and ambiguous sheets stop this adapter; resolve via native importer review. Then call the existing `scanRevisionUpdate` on the **entire original BOM/sheet**, rather than treating accepted extracted rows as complete source structure. Retain its row audit, findings, holds and proposals. No automatic apply, deletion, row-scope approval or source register mutation. Native importer preview and redline/ECO remain mandatory for actual controlled changes. Validation and document associations continue to route to their respective existing functions; no synthesized model relationship.

Quick checks: run the prior targeted Node tests plus `tools/importer/test/enhancement_contract.test.ts`. This is experimental source-only work, not an installed Workbench or production importer feature.

## Sixth experimental increment: live vault context, external AI remains manual

The local tool automatically reads **current** selected vault notes when preparing a context-enabled intake batch, including edits made since the last import and changes made after enqueueing. AI never receives direct vault access, credentials, scheduled jobs or write authority. Use a private queue and explicit approved engineering note roots and exact PN/UID selectors. The engineer must inspect the context and source package before transferring it to an approved AI account; roots and selectors are routing/scope controls, not proof of permission to disclose. Do not share restricted notes, secrets or external links without authorization.

Private context request example (synthetic only):

```json
{
  "schema": "mdse-intake-context-request/0.1",
  "vaultRoot": "C:/MDSE_Local/Vault",
  "approvedRoots": ["Engineering", "Structures"],
  "partNumbers": ["0001"],
  "uids": []
}
```

Exact PN selects Object/Document notes at all matching printed revisions within the approved roots; use explicit note UIDs for a narrower choice or non-part engineering data. No approximate PN matching or automatic link traversal. Missing matches are reported **in scope only**, not public proof that a part is absent. The adapter reuses the existing local snapshot reader, Core note parser and path exclusions. Selected note UID uniqueness is checked across the local snapshot; duplicate scoped PN/type/revision and malformed selected identity block the context. Limits: 100 selectors, 100 selected notes, 16 MiB selected content. Internal settings, operational/private folders and sensitive-looking paths are excluded; this is not a content redactor or a complete confidentiality check. Note content is preserved so YAML, SysML and manual body changes can be compared. No full-vault inventory or absolute vault root is exported.

```
node scripts/experimental/intake-queue.mjs enqueue-context QUEUE SOURCE OWNER REQUEST.json FILE...
node scripts/experimental/intake-queue.mjs next QUEUE OWNER
```

The task contains `vault-context.json` with selected note text, UID, PN/revision, status, relative path and byte hash. The manifest binds its exact digest, and the result template binds both manifest and context. AI should report already-present facts in a separate `alreadyPresent` list; each report references source evidence and exact context UID/hash. Proposed changes retain source evidence plus a comparison state and context references. The same exact target/field/value cannot be both a proposal and a reported match. These matches are **AI claims**, not machine proof of semantic equality; review every reported match and proposal. Never push a reported match as a change, assume a missing scoped target is new, infer latest revision, or override a manual value based on an older source.

On submit and immediately before review, the local tool rescans the current scoped context and compares the exact digest. Changed, moved, added or removed selected notes or an unverified read hold the batch. Unrelated changes outside the selected context do not invalidate it unless they create identity ambiguity. A stale returned result is preserved separately; no decision is recorded. Renew a held, undecided batch with `renew-context QUEUE BATCH OWNER`; it creates a linked queued successor with the same source fingerprints and leaves the old batch untouched. Run `next` to capture fresh context. A changed original source instead requires a new source-version batch. This is a local single-operator prototype; no concurrent queue or snapshot atomicity guarantee. Freshness checks are not managed-write locking; actual import still rechecks exact current target state and uses managed approval/redline rules.

For an external AI account that already reads authorized server documents and returns an XLSX review report, use the **same** context exporter without copying source files:

```
node scripts/experimental/intake-queue.mjs context-export REQUEST.json NEW-EXPORT.json
node scripts/experimental/intake-queue.mjs context-check REQUEST.json EXPORT.json RETURNED-CONTEXT-DIGEST
```

Keep the original export and private request, send only the inspected approved export, and ask AI to return the context digest separately with its workbook. Run context-check before staging the workbook; if held, regenerate and ask AI to compare again. This is a manual gate for the external workbook path, not proof AI actually used the context and not yet a mandatory workbook-adapter binding. No auto-upload or background AI. Existing queues without context retain the previous manual workflow and are not represented as context-checked.

Quick checks: targeted Node intake, register, workbook, edit round-trip and existing enhancement-contract tests. Source only; not an installed Workbench feature or operational release.

## Seventh experimental increment: context-bound workbook review and preview

The external workbook workflow now supports an explicit context-bound route, using the same request/export created above. Ask the external AI to return the exact context digest separately, and add these columns to each engineering table:

- `Context Comparison`: `already-present`, `differs`, `not-found-in-scope` or `unresolved`.
- `Context Note UID` and `Context Note SHA-256`: the exact exported note identity and byte hash when reporting a match or difference.

A missing or unresolved comparison is held. An absence claim is scoped only; a matching PN in the selected context prevents an unqualified absence claim. Exact identity and printed revision checks do not prove semantic equality. Reviewers must confirm a reported match (with a comment), revise, reject or hold it. Confirmed matches are counted separately and do not become change proposals.

```
node scripts/experimental/review-workbook.mjs plan-context WORKBOOK.xlsx PRIVATE-ROOT ACTOR UTC NEW-PLAN.json REQUEST.json EXPORT.json DIGEST
node scripts/experimental/row-review.mjs review-context PLAN.json ASSIGNMENT.json DRAFT.json UTC NEW-RECEIPT.json REQUEST.json EXPORT.json DIGEST
node scripts/experimental/row-review.mjs collect-context PLAN.json ASSIGNMENT.json NEW-HANDOFF.json REQUEST.json EXPORT.json DIGEST RECEIPT.json
node scripts/experimental/row-review.mjs preview-enhancement-context HANDOFF.json MAPPING.json VAULT UTC NEW-PREVIEW.json REQUEST.json EXPORT.json DIGEST
node scripts/experimental/row-review.mjs preview-original-bom-context HANDOFF.json SOURCE-ID BOM.xlsx VAULT AUTHOR UTC NEW-PREVIEW.json REQUEST.json EXPORT.json DIGEST "Sheet"
```

Assignment, draft and mapping-template commands remain unchanged. Each bound review, collection and preview checks the original export and rereads the live selected notes; a changed request, changed scope, stale digest, or different preview vault blocks the operation. If stale, regenerate the context and workbook/plan, then re-review. The inventory-only register operation remains separate, since it does not assert engineering data was imported. Legacy context-free plans remain available and are not represented as context-checked. Prefer context-bound plans for AI-assisted engineering intake.

These are experimental local workflows, not managed write approval. A non-atomic read may still race with edits; native managed preview and transaction checks remain required. Property-only proposals on an already-present part may still require a mapped accepted part in the existing enhancement adapter. Native Workbench integration, direct routing of property-only updates, and register reconciliation from actual managed-import receipts remain open.

## Eighth experimental increment: managed receipt links and existing-part property preview

The existing private document register can now associate an exact full-read source observation with a native managed-import package. The adapter reuses Core's import-history and current reconciliation functions, rather than inventing a second import receipt. Run locally against the original vault and separate private register; output is private and must not be committed or sent to an AI account.

```
node scripts/experimental/document-register.mjs receipt-preview REGISTER VAULT PACKAGE-FINGERPRINT UTC
node scripts/experimental/document-register.mjs receipt-link REGISTER VAULT PACKAGE-FINGERPRINT UTC OBSERVATION-ID ACTOR PREVIEW-DIGEST
node scripts/experimental/document-register.mjs inspect REGISTER
```

Review the preview before linking one explicitly selected source observation. Use the same timestamp and exact preview digest for the link command. It rereads the structured intent, native decision, terminal transaction receipt and historical reconciliation, checks the original vault marker, and rechecks current targets and register head. The link stores source hash, package/transaction identity, hashes and locations of native evidence, historical/current limited row counts, original target paths and available current UID/location evidence at observation time. Current locations reached via historical UID witnesses are leads, not approval of a move or proof that the content still matches. Missing or changed target notes remain visible. A source version that has since changed can be linked historically, never to its new bytes by implication.

Only an exact full-read source SHA-256 uniquely matching a source in the native package is eligible. Inventory-reported hashes are leads only. Denied, conflicting, recovered without applied evidence, unresolved or legacy receipts are held. The standalone reader does not implement native retained-child parent-resolution inspection, so those cases remain held for native review. Marker changes, including legitimate vault configuration updates, require native investigation rather than overriding identity. Package-level receipt evidence is **not proof all rows/cells from a particular source were imported**; multi-source packages may not identify which source contributed each row. Even complete limited witnesses do not certify every field. Links are kept separate from the existing manually recorded processing status and do not increment imported-document counts or authorize any edit, release, archival, cleanup or file action. Register links are private audit observations, not signed/authoritative approval; preserve the original native receipts. Preview records are non-atomic read-only observations and must be refreshed after any changes.

For an existing part with a confirmed matching identity but new property data, use the existing mapping request's new optional `existingUid` on that property row instead of `partRowId`. This route requires a context-bound accepted difference, exact UID/PN and byte-hash binding, unique existing Object identity including its CL1, and a mapped key from Core's existing approved property binding pilot. It checks value types, frontmatter representation, scope, existing legacy value, category compatibility, conflicts between proposed rows, and preserves the prior value. Dedicated or unsupported fields and unit-bearing/numeric properties remain held for their own governed mappings. It emits `existingPropertyUpdates` separately from the enhancement draft; no synthetic part candidate or new schema is required. Exact already-current values produce no update. Each update remains a proposed impact review, not an approved routine or controlled change. Native managed property edit/approval and redline/ECO routing are still required.

Quick verification: targeted Node suites include receipt matching, stale register/target state, historical source versions, incomplete row coverage, a moved target's UID lead, and context-bound existing-property mapping. Source-only experimental increment; not an installed Workbench feature or operational release.

## Ninth experimental increment: hand off original BOM to existing Workbench import review

Use the original context-bound BOM preview, then create and fill the explicit selection template:

```
node scripts/experimental/row-review.mjs preview-original-bom-context HANDOFF.json SOURCE-ID ORIGINAL.xlsx VAULT AUTHOR UTC NEW-PREVIEW.json REQUEST.json EXPORT.json DIGEST "Sheet"
node scripts/experimental/row-review.mjs native-bom-selection PREVIEW.json NEW-SELECTION.json
node scripts/experimental/row-review.mjs native-bom-package HANDOFF.json SOURCE-ID ORIGINAL.xlsx VAULT AUTHOR UTC SELECTION.json NEW-PACKAGE.json REQUEST.json EXPORT.json DIGEST "Sheet"
```

For CSV/TSV omit the sheet. Review the **entire** source preview, not only AI-extracted rows, including findings, holds, full proposal details and `nativeNewPartEligibleIds`. Fill `selectedIds` explicitly (empty by default); optional `deniedIds` are native proposal IDs for wrong-source items. Other items remain pending. Keep the original preview timestamp and context/session. There are no automatic approvals; selection is a preparation decision only. Unknown, duplicate, conflicting or denied dependencies and stale preview/context/target state are blocked.

This initial adapter only permits creation of new Object/Document part identities and their initially imported revision notes: a new PN not represented anywhere in the current read snapshot, a previously unused file path, and an addition generated by the native revision BOM planner. All dependency-closed items must meet the same restriction. Existing parts, existing notes, new revisions of known PNs, and changes/removals of existing structures are excluded and remain in native review and redline/ECO routing as appropriate. No assertion of released status or wholesale source completion. The importer planner generates notes and row witnesses, and Core creates/verifies the existing native `bom-update` package with the exact original source hash, marker hash and native note snapshot fingerprint. Source selection and intake/context checksums are retained in the native proposal report. No vault mutation or new approval engine.

Open **Workbench → Engineering imports → Select exported package** and select the generated native JSON. Select the actual original source for the existing byte-match check; read native findings and projected coverage. Only the existing native managed approval and transaction path can apply the group; no separate intake apply command is provided. The current Workbench implementation requires a desktop managed/enrolled workspace and explicit configured publication scope; do not bypass its hold. A local unenrolled vault can be used for preparing/previewing this package, but cannot apply through this particular native route until enrolled and qualified. Native import history remains the transaction authority; after a verified decision, the separate private register receipt link can record exact observed source bytes. When native logs are stored in a separate local log root, the experimental register reader currently holds missing transaction evidence rather than bypassing it.

The actual existing Workbench source validator, source matcher and coverage projection were exercised with synthetic native package output; no plugin runtime source/artifact changes were needed. Native desktop apply, directory durability, browser and Windows qualification are still pending. Existing-part property proposals remain review-only, not native approval-compatible package writes; use the existing governed property editor after impact assessment, and route part/system changes through redline/ECO. This adapter does not claim that the native UI has embedded intake/task management yet.

## Tenth experimental increment: standalone local pilot receipts and whole-source review

The existing approved Importer supports direct writes for an isolated, non-Git, unenrolled local vault. The existing Workbench managed package path, by contrast, requires an enrolled desktop workspace; the installed enrollment administrator currently explicitly requires a committed Git baseline and reviewed shared policy. Do not hand-create enrollment markers, initialize Git just to bypass a hold, or disable journal/lease protections. The local pilot should use the existing Importer directly for the actual initial local BOM scan/review/import, then register its local run receipt. The context-enabled intake previews can still inform that independent native review; the native package handoff from increment 9 is preparation-only on an unenrolled vault. This increment does not add a Git-independent managed-write provider.

Use a disposable synthetic local evaluation vault and a verified backup, a short path not synced with OneDrive/SharePoint, actual registered author, and approved existing Importer. Close other applications editing the vault while importing, use its existing work-folder/recovery controls, review every addition and hold, and inspect the post-write check. Do not apply replacements or part/system changes through a new bypass. Retain the original BOM, run report, and native schema-3 import record. If an interrupted run or durability failure occurs, preserve evidence and use the existing recovery workflow, not deletion or marker editing.

Register the actual original source's bytes using the same named root and relative path as the private inventory. The operator must confirm that the selected local source directory represents that logical root. This reads but never modifies the source; maximum 512 MiB. Unknown protection status remains unknown, existing protection preserved; changed content gets a new observation and no guessed revision/processing status. Identical current bytes reuse the observation.

```
node scripts/experimental/document-register.mjs observe-local REGISTER ROOT SOURCE-FOLDER RELATIVE-PATH ACTOR UTC
node scripts/experimental/document-register.mjs receipt-preview REGISTER VAULT IMP-YYMMDD-HHMMSS-AUTHOR UTC
node scripts/experimental/document-register.mjs receipt-link REGISTER VAULT IMP-YYMMDD-HHMMSS-AUTHOR UTC OBSERVATION-ID ACTOR PREVIEW-DIGEST
```

The existing receipt commands now also accept a native schema-3 local import ID. They reuse Core receipt/history validation, require the exact receipt hash in a retained written Importer run report, and match the source's actual observed SHA-256. A local receipt link records the run ID, receipt/report hashes, written/held counts and current target path/UID/hash observations where available. It does **not** prove managed transaction completion, a historical note-byte baseline, current data equality, or complete row/cell coverage. Missing report evidence, invalid receipt, non-local receipt mode and unmatched/ambiguous source identity are held. A historical local receipt remains local evidence if the vault is later migrated. No production release, file movement or implicit imported count.

For source completion, prepare a separate review assessment for the specific full-read observation:

```
node scripts/experimental/document-register.mjs assessment-template REGISTER OBSERVATION-ID ACTOR UTC > PRIVATE-ASSESSMENT.json
node scripts/experimental/document-register.mjs append REGISTER PRIVATE-ASSESSMENT.json
node scripts/experimental/document-register.mjs inspect REGISTER
```

Fill the template before append. Set `scope` to `partial` or `entire-source`, explain the coverage review basis, and account for each relevant page/row/section/fact at a unique explicit locator. Each item has `locator`, `disposition`, `reference` and `reason`. Use `imported` with a linked receipt ID for **this exact observation** (human must verify the item was actually covered, not infer from a package); `already-present` with the inspected target/value evidence reference; `retain-reference` with the verified retained artifact observation ID; `not-applicable` with reason; or `deferred` / `unresolved` with reason. The last three may use null reference. Complete review remains an explicit human scope/content assertion, not machine certification of every cell or authenticated release approval. The register shows `reviewed-complete` only for a full-source assessment with no open items and no superseded retained-reference observation. Partial/deferred/unresolved assessment stays open. New source bytes have a new review; later assessments can reopen the same source. Prior assessments remain in the append-only journal. No automatic import count elevation, file deletion or archive authorization.

This is a private local command-line increment. Actual Windows/desktop local import, managed no-Git provider, native Workbench intake UI, and production qualification remain pending. The existing operational package was not changed.

## Eleventh experimental increment: exact stakeholder publication snapshot

The first publication adapter reuses the existing Workbench Product BOM report and native CSV writer. It creates an Excel-compatible CSV, not a native XLSX workbook, editable exchange, Word file or PDF. It is an experimental local CLI, not an installed Workbench command or an authorization to release a design.

```
node scripts/experimental/stakeholder-publication.mjs bom-draft VAULT REQUEST.json NEW-DRAFT
node scripts/experimental/stakeholder-publication.mjs retain VAULT DRAFT ARCHIVE-ROOT REVIEWED-DIGEST UTC
node scripts/experimental/stakeholder-publication.mjs verify ARCHIVE-ROOT ISSUE-ID
node scripts/experimental/stakeholder-publication.mjs record REGISTER ARCHIVE-ROOT ISSUE-ID REQUEST.json
```

The draft request has schema `mdse-stakeholder-bom-request/0.1`, exact `rootUid`, literal CL1 `revision`, explicit `approvedRoots` (vault-relative engineering folders), `actor`, and ISO UTC `at`. Select an actual revision, not the latest/default master. Unpinned revision-controlled rows, ambiguous part/model identity, unresolved or cyclic structure, incomplete or unsafe quantities, out-of-scope source notes and unsafe spreadsheet cells are held. Specification masters are permitted for referenced members. Native quantities are per parent and zero-quantity document lines are omitted and counted. Review content and status; the adapter does not determine whether any part or system is formally released.

The draft contains BOM.csv and a private draft manifest including selected source note UID/revision/path/hash and vault note snapshot/marker digests. Inspect the CSV and manifest, then explicitly supply its draft digest. Retain re-reads and regenerates from the live vault and rejects any difference (even unrelated note changes may require refreshing). Choose an existing private archive root separate from both vault and toolset; it creates an exclusive ISS-ID directory, never overwriting prior output. The retained artifact and private manifest are independently verifiable by checksum. Keep archive access and backup policy under organizational control; checksums and exclusive creation are not signed records, OS-enforced immutability or atomic multi-file transactions. A partial folder from an interrupted operation needs investigation, not an overwrite. Share only the reviewed BOM.csv if authorized; manifests contain internal data and are not stakeholder deliverables.

Retention is **not** distribution. The designated engineer actually shares the exact retained artifact using the approved channel, then records the event. First create/select the document and revision in the existing register. The record request fields are `eventId`, `revisionId`, `rootLabel` (the logical archive root), `actor`, `at` (recording UTC), `eventDate` (actual distribution UTC), `stakeholder`, `evidence` (actual distribution evidence reference), `status` (shared or issued), `retainedSha256`, and `sharedSha256` (digest of the actual shared bytes, confirmed by the engineer). Verify both digests against the retained manifest/artifact. The adapter checks archive bytes again, reuses the existing register observation and outgoing event types, protects the issued artifact location as official, and preserves a reference to exact artifact and vault baseline evidence. Exact repeat event is idempotent. It does not transmit or independently verify delivery, authenticate the actor, approve release, require an ECO for documentation issuance, or authorize changes to the model or file cleanup. A later vault update does not change the historically retained copy.

Synthetic tests exercise native report byte equivalence, stale draft, tampered artifact, explicit scope/revision, retention without distribution, actual-share assertion and register reconciliation. Native UI, Windows/desktop qualification, Word/Excel working-copy edit integration and other stakeholder publication templates remain pending.

## Twelfth experimental increment: Excel working-copy edits from the current local vault

Use the existing read-only edit exchange with a native XLSX transport. The first mapped pilot is deliberately limited to existing Object part fields supported by the native Workbench `planSetPartFields`: level, sourcing, makeBuy, businessLine, and (master only) objectType and partCategory. Select exact note UIDs and explicit approved engineering roots; no user-supplied change-impact classification, arbitrary fields, new identities or BOM/relationship edits. Legacy/complex property representations, duplicate model/part identity, unsupported revision scope and unapproved paths require native review. Core's property-validation and native combined-note plan are reused. This is not a general spreadsheet importer or a second vault writer.

```
node scripts/experimental/edit-workbook.mjs export VAULT REQUEST.json NEW-PRIVATE-DIR
node scripts/experimental/edit-workbook.mjs preview VAULT SESSION-DIR EDITED.xlsx ACTOR SESSION-DIGEST
```

The request schema is `mdse-edit-workbook-request/0.1`, with `actor`, `approvedRoots` (vault-relative engineering folders), and `selection` (array of objects, each with exact `uid` and `fields` array). Use one selection per note. The tool reads current values and writes a private session.json and working.xlsx in a new directory outside the repository and vault. Preserve the original session and record its displayed SHA-256 session digest independently. A workbook carries the original baseline digest. The manifest includes note identity, revision, original location and byte hash, and vault marker digest. Review only, not a signature/authentication or release.

Open working.xlsx in Excel, save an edited copy, and change only operation/value cells. The current pilot retains the existing typed text contract: e.g. `text:OTS` for a new sourcing value; `clear` and `null:` for deliberate field removal where native rules allow it. A blank is not a deletion. Reordering rows is supported; missing rows are shown and never delete data. Do not replace the baseline marker, header, UID, field, revision or record ID. Preserve the single sheet and literal text; formulas, hidden/merged rows or columns, errors, strikethrough, linked/active content and non-text cells are held. The generated workbook uses native XLSX packaging and text-formatted cells, not a renamed CSV. The existing bounded workbook reader, Core ZIP writer and original CSV comparison logic are reused. Excel-specific escapes and unsupported control text are held rather than silently transformed.

Preview re-reads the actual local vault rather than expecting a manually fabricated current values JSON. It checks session and marker, current part UID/ID/PN/CL1 and the approved roots; moves of a uniquely identified note within scope can resolve by UID. It compares original, proposed and latest field values; manual changes produce conflicts or already-current findings. Missing rows remain open. Native planner receives only changed, valid values grouped on each selected note; any invalid proposal or unresolved conflicting/missing row for that part holds its native preview. Coupled category checks are done by the native planner, not a competing validation table. Proposed note digest and current note path/hash are evidence only. All valid proposals route to impact review; no automatic routine-versus-controlled inference. Engineer must use existing Workbench governed property editing and redline/official ECO where the edit changes a part or system. No write, delivery, change authorization, or installed runtime integration. Refresh preview after further vault edits; it is read-only, not atomic with any later applied write.

Synthetic targeted tests exercise generated workbook content, binding, formula/duplicate row rejection, live vault read, native-planner preview, invalid enum hold, manual-edit conflict, already-current state, scope, and original session digest. An independent openpyxl open/edit/save and native reader return also succeeded. This does not qualify actual Microsoft Excel/Windows UI or native managed application. Word, richer data types and other model-element mappings remain pending.

## Thirteenth experimental increment: Word working copy for requirement wording

Reuse the original edit comparison and existing Workbench `planSetRequirementText`. This pilot supports existing Requirement definitions with one unambiguous, nonempty native SysML definition doc comment, not arbitrary Word documents, Markdown sections, multiple/nested doc comments, new requirements, V&V procedures or stakeholder releases. Use only the authorized working-copy workflow; requirement changes are conservatively classified as controlled and routed to redline or official ECO. No independent writer or automatic approval.

```
node scripts/experimental/edit-word.mjs export VAULT REQUEST.json NEW-PRIVATE-DIR
node scripts/experimental/edit-word.mjs preview VAULT SESSION-DIR EDITED.docx ACTOR SESSION-DIGEST
```

The request schema is `mdse-edit-word-request/0.1`, with `actor`, `approvedRoots` (vault-relative engineering folders), and `selection` (array of unique exact requirement UIDs, maximum 500). The tool reads current native definition wording, identity and revision, and creates private session.json and working.docx outside the repository/vault. Preserve the original session and record its digest independently. Word includes a baseline marker and a two-column table with human requirement ID, stable UID and revision on the left and editable plain wording on the right. Edit only the wording; use ordinary paragraphs or line breaks. Reordered complete rows are supported, missing rows are visible and never mean deletion, unknown or duplicate row mappings are rejected. Do not alter the marker, instructions, identity column or header. Save an edited copy.

The Word reader is intentionally limited to the generated table layout. Resolve tracked changes in Word before staging, and do not use merged cells, numbering, hyperlinks, fields, embedded media, direct hidden/strike formatting, text styles, comments, custom XML, linked or active content in the working copy. The tool rejects unsupported structures rather than guessing which wording to use. It does not preserve arbitrary Word formatting. Shared ZIP bounds and existing Core ZIP packaging are reused; no external resources are loaded. Native Word and Excel working copies remain separate from retained publications.

Preview re-reads the live vault, verifies the session/marker, exact UID/ID/revision/SysML symbol and scope, compares original/proposed/current wording, and identifies conflicts or already-current values. Requirement removals, blank text and unsupported comment delimiters are held. Native planner generates a candidate note in memory only; re-indexing must recover the exact proposed wording and replacing the doc-comment span with a placeholder must leave all other note bytes unchanged. Unsupported transformations remain held. Preview includes proposed wording and current/proposed note hashes, not permission to apply. Use existing Workbench requirement edit and required impact/change process. Refresh after later edits; no atomic application, automatic AI vault access, or authenticated approval.

42 targeted tests passed including native requirement planner, exact text, no mutation, conflicts, baseline identity, missing rows and tracked-content holds. Independent python-docx open/edit/save and native reader return succeeded. Actual Microsoft Word on Windows, wider Word content, Workbench UI and managed application are not qualified by these tests.

## Fourteenth experimental increment: one private pilot review page

The existing offline row-review page is extended, rather than creating a second approval UI or storage system. One local command assembles a new private HTML review snapshot from the existing intake queue, document register and selected Office working-copy sessions:

```
node scripts/experimental/pilot-workspace.mjs build PRIVATE-REQUEST.json NEW-REVIEW.html
```

The private request uses schema `mdse-pilot-workspace-request/0.1`; specify `reviewer` (existing label), `register`, `queue`, `vault` (canonical, separate private local roots), and `office` (array, empty if no returns). Each selected Office entry has a distinct short `label`, `kind` (xlsx or docx), `sessionDir` (private original session folder), `returnedFile` (actual edited copy outside the vault), and original reviewed `sessionSha256`. Up to 20 selected sessions per page. Choose a new private HTML location outside the repository, vault, queue and register; do not put it in a published/synced folder without data-owner authorization. The file embeds private register information and actual reviewed field values. Reviewer labels filter queue assignments only; they are not an authenticated access boundary. Do not distribute a full register page as an individual engineer's restricted data view.

Open the generated HTML locally. The existing assigned-row review and decision-draft editor remain available; no new row-decision path. The top section shows:

- My AI queue: existing recorded state for the requested owner only, not live AI account status. Check the approved AI account separately, stage the result using the existing queue and refresh the page. Queued/preparation-held/context-held/awaiting-review/review-recorded are distinct.
- Document register: verified observations vs reported-only inventory, current source-review status, processing and linked evidence, official/restricted protections, revision identity and recorded source locations. Neither inventory nor a receipt alone is whole-source completion.
- Duplicate candidates and dispositions: current recorded matching fingerprints, retained targets and stale disposition flags; no file removal/link/archive operation is exposed.
- Incoming/outgoing: actual recorded event, stakeholder, baseline, evidence and exact historical observation, with current-vs-historical marker.
- Office edits: recompute selected native XLSX/DOCX previews against a read of the current local vault before page preparation. Individual bad/stale session is held; valid sessions still shown. Display actual original/current/proposed values, statuses, native planner evidence and route; no automatic apply.
- Receipt links: current versus historical exact-source observation; use existing native Importer / Workbench Engineering imports for the authoritative history.

The page is a read-only point-in-time projection (apart from its pre-existing row decision draft download). It uses existing register replay, queue inbox and Office preview functions; no new database, duplicate approvals, automatic AI read/polling, file action, publication or vault write. Register head and queue state are rechecked before generation, but reads are not a transaction and selected Office observations are not atomic with a subsequent write. Refresh by generating a new page after changes. Snapshot checksum detects accidental corruption, not a signature or permission. The HTML escapes embedded data, uses text DOM rendering, and has no network connection; it must be protected with the same access policy as the source records.

The current source workspace does not include the full paired runtime/build artifacts. This increment deliberately does not modify the installed Workbench; the eventual integration point is the existing Workbench Engineering imports / document and drawing intake panel, alongside the existing My work queue and native receipt review. Do not adopt another Workbench plugin or new runtime writer. Before promotion, rebuild the full paired runtime with matching versions and shell exports and qualify the UI/desktop local and managed paths.

Quick verification: synthetic projection tests cover reviewer queue scoping, historical issued artifacts, duplicate grouping, successful vs held Office session, no register write, and safe literal embedding. 43 targeted tests passed. Inline script syntax check passed; attempted Chromium smoke was blocked by the installed launcher referencing a missing executable. No browser interaction, installed Workbench or Windows qualification claimed.
