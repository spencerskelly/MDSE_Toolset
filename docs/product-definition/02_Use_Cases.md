# Use cases

| ID | Actor and outcome | Acceptance |
|---|---|---|
| UC-01 | Engineer imports EA/BOM/enhancement data into a new or existing vault | Every source record dispositioned; conflicts reviewable |
| UC-02 | Engineer finds parts, requirements, definitions and relationships | UID-based navigation and accurate model views |
| UC-03 | Engineer creates or updates controlled model records | Valid semantics, explicit change and recoverable write |
| UC-04 | Engineer reviews drawings and creates redlines | Original retained; correct PN/revision/hash association |
| UC-05 | Validation plans and records testing | Requirement trace and preserved evidence |
| UC-06 | Engineer submits change for independent review | Authenticated actor and exact reviewed changes |
| UC-07 | IT installs, verifies, updates or recovers the toolset | Verified packages and preserved vault content |
| UC-08 | Maintainer independently builds and improves tools | Repeatable build, tests and versioned artifacts |
| UC-09 | AI assists preparation within approved data boundaries | Traceable inputs, human review, no implicit publication |

These are target workflows, not a statement that all are implemented.

## AI-assisted preparation

Each supported engineering AI workflow has a versioned instruction and stable process identifier, indexed by the operational AI instruction set. AI must not invent source facts. Changelog review is report-only; AI does not create or split vaults (recommendations are allowed). A note-creation workflow may produce schema-valid proposals within its defined permissions. Other AI processes must not edit model files. No AI output silently authorizes governed writes or release.

## Deferred document intake and delivery

These are retained product targets, not delivered capabilities or an instruction to create additional independent applications. Maintain offline operation and independently testable interfaces; choose the simplest implementation consistent with the workflows.

- Document intake: create a governed note for an externally retained PDF, recording number, type, revision, source CAD file/revision and an mdse-file fingerprint reference. Extract text separately after review; insert it once into the user zone, do not overwrite it later, and refuse repeat extraction.
- Regulatory reference: one note per edition, official source link, clause anchors from engineer-provided section number/title with manual additions. Any permitted standard text stays in the authorized private environment; license terms must permit the intended use.
- Third-party delivery package: Excel BOM, current-revision documents and supplied CAD exports (Gerber/STEP); external package folder, filename/revision/hash manifest and separately maintained distribution record.

## Deferred stakeholder publishing

After model editing, provide repeatable, template-formatted stakeholder outputs scoped to the defined part: BOM (Excel and text-selectable PDF, indented hierarchy, PN, revision, description, quantity, manufacturer and MPN); requirements document; test procedure (steps, equipment, test information); block diagram (structure and internal structure); assembly document (steps, equipment and design-linked requirements). Other outputs are PDF. Published artifacts are immutable; produce a new publication to correct them. Initially a designated maintainer publishes, subject to access controls. Status is not an export filter. Product scope includes requirements directly linked to the product and exposed elements, excluding requirements for unexposed internals unless a full roll-up is requested. Component scope includes its linked requirements.

Use the requirement text under the governed Requirement Text section; native SysML v2 relationships are authoritative, YAML relationship metadata is derived, and unresolved additions/flags remain visible. Flows each have their own note; functional flow/procedure steps follow their defined structures. BOM alternates are numbered manufacturer (Brand) and MPN pairs; quantity is independent of brand. Structure diagrams may be generated; internal structure diagrams come from saved diagrams, not automated generation. A note may link saved Structure, Function and internalStructure canvases. Imported EA diagrams remain out of scope. Identical rendered bytes across tool versions are not required.

## Validation planning and execution

Preserve previously run plans and reports as close to their original form as possible. Reuse is incremental: trace a focused test case to the requirement it verifies; build future plans from impacted requirements, group selected cases by setup/initial state, and include transition procedures. Keep case UID/path, initial and final state, equipment, configuration applicability and available source hash/context. Missing metadata is a review gap, not inferred validity; candidates default to not selected.

Testbench is a desktop Obsidian plugin with Plan (case results, test plan flow, runs in progress, evidence search) and Run (one verification case on one unit). It writes run reports/evidence, never model notes. Steps derive from the case or linked Procedure and may be edited for the run. Record measured value/unit, Pass/Fail/N/A and notes. Submission requires unit serial, hardware revision, firmware version, date, tester, all step results and an overall result consistent with steps; list overdue calibration.

Evidence belongs in files, not a database. Step-specific filenames; photos default to 2000 px JPEG with an option to retain originals. Support capture inbox, drop/paste/pick and bounded local phone capture via QR/token, expiration, size/type limits and session-only server. Summarize CSVs and link raw files. Submitted reports and non-run source files are not overwritten through report save; governed correction remains a future capability.

## Importer interaction and preflight

Provide labelled stage progress (fingerprint, translate, map BOM, assemble, write), distinguish received action from successful completion and explain disabled controls. After creation give explicit Obsidian open/trust/Bootstrap verification steps; local trust cannot be automated. Refresh selected vault state before check/import/update/preview and after writes. Refuse a conflicting target identity or reused ID before write; inspect actual frontmatter, not example text. Preserve run-note exemptions only as defined by the governed format.

Check performs full planning before writes: BLOCKED on translation/BOM/path failure; REVIEW for skipped rows, conflicts, differences, more than 10% deferred elements or more than 50 BOM warnings; FLAGS for flags only; CLEAN otherwise. Report every source disposition (standard, merged, nonstandard, deferred/skipped, text only, excluded by policy), unread EA tables and unresolved problems. Compare installed release/schema/plugin versions and hashes against candidate, with same/newer/older/missing/content mismatch states. Configuration update is a distinct choice (default when importer newer; off when vault newer; required for new vault), uses the same guarded maintenance path and retains replaced files. Never treat an incompatible schema or managed workspace as eligible simply because update is unticked.
