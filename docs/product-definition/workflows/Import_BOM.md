# Import or update a BOM

Status: **review draft** — orchestration and layout target; no new flow ID, file format or writer. Trace UC-01, MDSE-DAT-003, MDSE-PLM-001, MDSE-DAT-002, MDSE-UX-001. Current version-specific workflow: [engineering imports](../../ENGINEERING_IMPORTS.md). Importer owns parsing/planning; Workbench owns current-vault package review and guarded application. Core/host enforces identity, source fidelity, approval and durability.

## Task

An engineer adds a new BOM or reconciles updated supplied BOM data into the correct private engineering vault. One authoritative PN master and applicable CL1 revision/usage; retain source strings, source row disposition and existing model-owned facts. Do not infer missing revisions, change assigned PNs or delete data because a row is absent. Fresh vault creation and planned reconciliation of an existing vault are distinct modes. A toolset update is a separate maintenance task.

## Request or start work

Proposed request entry: **Request BOM import/update** identifies target project/vault (asserted scope), part/assembly or source BOM if available, desired outcome/reason, urgency and requested date if applicable. Attach an authorized source reference or mark it missing; the requester does not have to run the Importer or expose private files outside approved storage. Requesters may fill known request-eligible import fields, such as asserted assembly PN/revision, desired source worksheet or source reference; unknown details remain unfilled. Seed the work item from these values; permit engineer correction with provenance, preserving original request wording and source references. Verify the actual vault and exact source before planning; display part facts from the authority, not the requester. The request is not import approval; carry context/reason into the same import task and retain the original request. Direct import starts without a request. See [request handoff](../Workflow_Experience.md#request-work-or-start-work).

## Proposed default path

| Step | Critical / conditional | Interface and optional tools |
| --- | --- | --- |
| 1. Choose source & target | C explicit new vs existing mode, exact vault or new-vault identity context, source file and selected sheet/format, author/scope; verify and display baseline. | From Start task or Imports, carry target identity when supported. Choose BOM, sheet and mode. Use existing browser selection/permissions; confirm any manual handoff. |
| 2. Analyze | S/C use revision-aware planner, fingerprints, row coverage and identity/structure checks. K review ambiguity, duplicate PN/ID, conflicting ownership, missing or unresolved source values. | Show progress and one digest: new/matched/changed/held, total rows accounted. **Review differences**; expandable source rows, classification and relationship checks. |
| 3. Resolve differences | C review exact proposed changes, held rows and dependency closure; K explicit exclusions and justified scope where allowed. | Show actionable exceptions first, group equivalent changes, detail before/after with provenance; open part, compare revision, inspect usage/where-used. Return to planner when changing decisions. V explore datasheets, generic classification or AI enhancement separately. |
| 4. Prepare and apply | C exact source/target witness, dependency-closed proposal, approval and host write preflight for existing vault. Fresh vault: verify planned ZIP/source-free initialization and separate chosen destination through supported policy. | **Export review package** or **Create vault ZIP** as applicable. Existing Workbench: verify original files, review exact package, then explicitly **Apply** only if authorized. Explain if offline/browser requires manual package selection; no automatic write or bypass. |
| 5. Verify result | C actual post-write/readback, source row dispositions, association/receipt, retained originals; K resolve failures or incomplete review. | Show verified applied/held/unchanged counts, next unresolved action and link to receipt/history. No success on analysis/export alone. |

### Example screen (synthetic)

```text
Update BOM                              Review differences
Target: Evaluation vault   Source: example BOM / Sheet 1
Analysis complete — proposed changes only

  New       Matched       Changed       Needs review
  [ View required review items ]

  Selected finding: Revision mismatch
  Existing A01 | Source B02 | No inferred release
  [ Open part ]  [ Where used ]  [ Review source row ]
  [ Keep existing / review proposed ... ]

[ Save review / return to planner ]    [ Prepare package ]
Optional tools ▸ Classification · Datasheets · AI proposal
```

Use actual data-derived counts, not invented counts or a green status when inputs are unresolved. Existing-vault changes require actual package/source fingerprint and exact approval. Read-only exploration and suggested classifications never grant write permission.

## Owner walkthrough

- New-vault vs existing-vault: choose at entry; do not combine creation, import and software update in one mandatory wizard.
- Critical scope: BOM facts/PN/revision/usages and source coverage. Which optional engineering enrichment should accompany initial collection? Recommend separate optional task or reviewed package so basic import is not blocked by absent datasheets or AI output unless required by approved scope.
- Review experience: default changes/conflicts first, filter unchanged rows; full source disposition always inspectable. Group eligible proposals only when exact individual decisions and dependencies stay reviewable. Denied/held evidence remains visible.
- Accept actual tool boundaries: offline browser cannot silently access native roots or approve managed writes. Use a clear guided handoff with exact context/package; later seamless invocation is an architecture enhancement after qualifying the authority boundary.

## Acceptance

Synthetic fresh/repeat and existing-vault reconciliation, changed target/source hashes, duplicate PN or provisional ID conflict, missing revision, incomplete worksheet, moved notes, denied dependencies, unresolved rows, interrupted apply and retained history; prevent automatic overwrite/deletion. Verify actual results, not proposal counts. Confirm optional enrichment is skipped without discarding evidence or masking required scope. Measure user task comprehension, entry/return, review effort and recovery on representative allowed fixtures; qualify actual desktop/browser and private representative fidelity separately.
