# Collect engineering data

Status: **owner-agreed direction; 0.20.154 guided workflow candidate (collection from 0.20.153)**. Related tasks: [Import BOM](Import_BOM.md), Document (DOC), Specify (SPC), Change (CHG). This is a reusable Workbench function, not a new persisted flow type or release process.

## Purpose and authority

Essential BOM collection ends after the classified, dependency-closed import is applied and verified. Further enrichment is optional and repeatable. From the import receipt screen choose **Collect documents and parameters for BOM items**, or from Workspace choose **Collect engineering data**. Use the same function to revisit an existing exact part, assembly/product structure, or all unique concrete PN notes. No files move, no new PN/UID/revision, no automatic note creation, no inferred latest CL1, no modification of BOM-owned data. Use contextual note opening in a new tab, BOM and where-used. The evidence source remains authority for its actual contents; engineering determines applicability and approves individual additions. Release/approval and Git publication remain separate.

Preferred storage: documents and datasheets in mapped SharePoint folders; controlled CAD/drawings may remain in mapped PDM/network storage. Use existing references instead of file duplication. AI scratch packages and returns stay private, outside approved engineering data; use only the approved organizational AI account. Do not send engineering content automatically. A package is not a release or executable change. All captures and associations are bounded; scale with reviewed batches, not an unreviewed write across the vault.

## Workflow and step classification

C = critical to this optional milestone; K = conditional; V = value-add; S = system-generated/verified. A skipped enrichment stage does not block BOM verification.

| Step | Class | Behavior |
| --- | --- | --- |
| Choose scope | C/S | Exact part/CL1, exact direct structure, last-applied BOM witnesses, or entire vault. A master with no direct structure does not resolve to an arbitrary revision. Hold unresolved, duplicate, absent or non-concrete identities; expose scope findings. |
| Discover evidence | V; S inventory | Search authorized mapped sources read-only. Drawings/engineering docs match exact internal PN and applicable CL1 filename; manufacturer datasheet may match exact manufacturer ordering code independent of internal CL1. A filename is a candidate, not proof. |
| Review association | C if linking; S fingerprint and unchanged preimage | Select individual associations; inspect actual document identity, revision and applicability. Preserve existing links; no current-drawing designation, automatic supersession, redline association or overwrites. |
| Apply links | C explicit authorization; S guarded compare/readback | Append exact mdse-file blocks on existing notes only, via existing transaction and publication policy. No source-file copy/write/delete. |
| Prepare AI evidence | V; C selected evidence if used; S exact request and manifest | Choose 1–20 concrete parts and up to 100 linked, supported, fingerprint-pinned source associations. Reconstruct current inherited parameter model; collect exact bytes from authorized mapped roots. Export private request, manifest, evidence and instructions only after explicit export approval. Importer capture remains a compatible fallback. |
| AI review outside vault | V; K if using AI | Engineer extracts private ZIP and supplies instructions, request, manifest and exact evidence files in approved AI account. The self-contained instructions define exact identity, declared units/types, evidence matching, operation/hold rules, conflict handling, output JSON filename/schema, and self-check. AI returns Part_Refresh_Proposals.json with precise source evidence; do not add fields or values directly. No autonomous service, upload or credentials. |
| Reconcile and review | C if applying proposals; S revalidation | Load original request, manifest, exact original evidence files and return JSON. Review identity, inherited declaration, current and proposed value, unit, locator, conditions, confidence and rationale; select only eligible additions. Correction, local-field, conditional, conflicting or insufficient evidence held for separate engineering decision. |
| Prepare/apply/verify | C explicit selected review and authorization; S preimage comparison, transaction and readback | Generate existing reviewed part-refresh handoff; exact source/model proof reconstructed. Apply using existing guarded writer; transaction evidence and guarded undo retained. The result is collected draft/development engineering data, not released specifications. |
| Revisit | V | Re-run any scope, add missing documents or propose missing values. Existing engineering assignments are not reset. |

## Field classification and custody

| Field(s) | Class | Authority / rule |
| --- | --- | --- |
| Scope mode, exact target, requested BOM context | C | Engineer selection; imported witness paths pinned by UID and ID. |
| PN, CL1, UID, ID, native model symbol, note path, current status, classification, model/source SHA | S | Read resolved model/source. No editing or reassignment in collection. |
| Existing document refs, manufacturer/MPN and BOM usage | S | Read exact existing engineering/source note; no normalization that changes ordering codes. |
| Source root, relative path, kind, candidate PN/MPN, candidate revision and match basis | S; C review | Named root only; engineer inspects applicability. A master family association or vendor datasheet filename does not establish document version or CL1. |
| Link selection and applicability confirmation | C if linking | Individual review; no default approvals or batch overwrite. |
| Source SHA-256, size, modified time, mapped root identity, actor and added date | S | Exact stable source read, preview and recheck. Source bytes never copied by association. |
| Source location map | K/C for Workbench capture | Current vault UID, exact configured named roots, nonoverlap; map hash in private manifest. |
| Parameter definitions, inherited ancestry, current value, exact declared units, unresolved issues | S | Read model; do not invent catalog parameters or impose defaults. |
| Selected existing document references/parts and private handling approval | C when exporting | No unselected files; exact source bytes in private ZIP only. |
| Request/manifest, selected-note hashes, association hashes, private ZIP paths | S | Evidentiary custody; preserve original JSON and bytes for review. |
| Proposal identity/operation/field, value/type/unit, locator, evidence hash/path, conditions/confidence/rationale | K/C for each selected proposed value | AI assertions, not authority; engineer verifies exact manufacturer ordering code, version, conditions and rating semantics (min/max/typical/rated versus design requirement). Unknowns held. |
| Returned evidence files and original request/manifest | C for review | Exact captured hashes; no replacement by newer files. |
| Selected eligible rows, source-inspection confirmation, apply approval | C | Reviewing author explicitly selects and confirms, then independently authorizes apply. |
| Existing note bytes, approved handoff, fingerprint, transaction and verified result | S | Existing guarded writer, original/current values retained; separate release and publication. |

## Current implementation boundary

The candidate uses local/mapped files already accessible to the user; no internet/vendor search, automatic file acquisition, direct AI invocation, PDF parsing or automatic model changes. A document can be inspected manually before BOM classification, but automated discovery for not-yet-created PN families is follow-up; new note creation is still gated by classification. Existing registered reference values are not overwritten. Discovery uses bounded filename matching, not content search; false negatives are possible with nonstandard filenames. Master vs exact CL1 and manufacturer ordering code are explicitly distinguished. Current selection is transient; keep the evidence ZIP and reviewed handoff for resumption, not a new persisted enrichment task.

Desktop document reads limited to 25 MiB per document; AI capture 20 parts, 100 associations, 25 MiB each, 200 MiB aggregate; mapped document roots and supported capture formats only. Vault-local references, unsupported formats, unpinned or redline refs cannot enter this AI capture. Current optional PDM root read uses the existing location map. The native mapped capture is Windows-targeted and unqualified on actual Windows. Importer read-only capture remains available. Actual manufacturer/source content and applicability require human inspection, not inference from a filename or hash.

The current parameter writer accepts only an eligible unassigned canonical inherited scalar on an exact authoritative draft/development leaf CL1 note. Assembly/product parameters and specification masters may be collected/reviewed but changes outside that narrow contract are held, as are released notes, corrections, sets/structured values, conditional or conflicting proposals and new local/abstract declarations. The broader product/model and document workflows will define review for those cases; no silent fallback. No automatic release, merge, property overwrite, move or deletion. Existing legacy Importer and Workbench handoff routes remain supported.

## Acceptance

Verify source identity, exact scoped child revisions, duplicate holds, classification folders, internal versus vendor version, wrong revision and redline rejection, additive links preserving original BOM and engineering work, source change and stale target rejection, original request/manifest/evidence preservation, eligibility gates and stale/forged/conditional proposals, exact guarded transaction/reversal, legacy reader/handoff compatibility, upgrade continuity. Qualify actual Windows/Obsidian navigation, PDM/SharePoint roots, permissions, source previews, resident user profile and private AI review ergonomics with synthetic then authorized private data before team production use.
