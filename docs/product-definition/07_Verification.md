# Verification

Current results and holds are in the [qualification register](development/06_Qualification_Register.md). Evidence is pinned to source commit, dependency versions, platform and artifact hashes. Track intended behavior, implementation, automated verification and production qualification separately.

Mandatory release gates: unit and integration tests; TypeScript checks; independent parser and fixture checks; native filesystem and recovery behavior; offline browser workflow; upgrade of supported populated vaults; redline integrity; package extraction and independent build; security/dependency/license evaluation; actual internal GitHub/GitLab two-user approval, denial and offline-collision tests (both supported provider routes); IT and engineering release authorization.

Use ISO/IEC 25010 quality characteristics as an evaluation framework (functional suitability, reliability, performance, compatibility, interaction, maintainability, flexibility, security and safety). Track measured benchmarks before choosing numeric performance targets.

Failure of a mandatory gate blocks production release; it does not prohibit work on a candidate. Do not mark an unrun, cancelled or unsupported test as passing. Synthetic fixtures are appropriate for CI; privately controlled representative data is required for operational qualification.

## Acceptance register

The machine-readable [acceptance register](../../testing/acceptance/register.json) retains all 26 baseline gate IDs and procedures. It traces to current MDSE requirement IDs rather than a historical decision log. Run `node scripts/check-acceptance.mjs` to validate the register and `--require-pilot` or `--require-production` to enforce readiness. These commands validate recorded evidence, not execute acceptance procedures. The existing 26-gate register is pinned to older evidence; all acceptance remains pending until independently qualified against a reviewed source. The [current checkpoint](../REBASELINE_CHECKPOINT.md) records candidate development evidence separately. Adding or changing requirements must preserve appropriate gate coverage.

## Maintainer verification expectations

Retain original regression tests for carried code. New code requires appropriate tests that run in CI; do not weaken tests to pass a candidate. Distinguish definition maturity, implementation evidence, behavioral verification and deployment qualification; successful parsing/normalization cannot certify real-source equivalence. Use synthetic representative models for toolset regression and apply the same authority/validation checks as end-user models. Preserve the prior 10,000-note Workbench semantic-cache completion/memory smoke requirement (not a timing benchmark); confirm it executes on candidate CI. Benchmark additional volumes and desktop performance without replacing existing safety bounds. Temporary development limits should not become product constraints; existing reviewed limits and cycle/security guards remain until reconciled.

## Release authority and change control

The living Product Definition and operational contracts guide development. Current reviewed release metadata, component manifests, generated artifact checks and source/qualification manifests establish software build identity. The retired methodology-workspace registry is not needed by the new baseline. Change conflicting current requirements through review and owner approval where applicable; historical logs are evidence, not overriding instructions. Ordinary changes use reviewed code, tests and the applicable documentation, without separate decision records.

## Language reference and parser evidence

Retain the generated one-note-per-construct language reference from the catalog, distinguishing language constructs, standard-library concepts and patterns. Show description, endpoints, nearest distinction, example and usage frequency; report documented, scanner-recognized, importer-written and parser-accepted status independently. Ship the generated reference in the managed language folder. Scanner examples must be recognized without warnings (patterns include each named construct); unclassified statements are reported, not dropped. Run the pinned independent parser in CI and locally; package parser-check evidence in qualification deliverables and mark it stale in Workbench after a SysML change. Parser acceptance, semantic fidelity, UI and package acceptance remain separate gates. This retains the target; report distribution and staleness behavior still require qualification.

## Importer-specific regression

Verify end markers (all cells x) are accounted for and never create a part; preserve quoted string part numbers and leading zeros. Maintain deterministic translation, source-disposition coverage, path and collision tests, deferred mapping fixtures, and compare actual resulting state after apply. Retain source-to-target equivalence as a separate private-data exercise.

## BOM completeness and acceptance

Account for every physical row in the selected worksheet exactly once, including header, blanks, markers, roots, alternates, repeats, historical, rejected/held and generated rows. Findings list every affected row without truncating per-code detail, with source row, parsed identity/line/revision, related row, target and disposition/reason. Preserve skipped-row cell evidence including struck values; end markers are counted without creating parts or duplicating empty content. Reconciliation checks expected master/revision/document identities and source relationships against current state including empty vault; distinguish unresolved records, missing/different relationships and proposed writes. A proposal count does not prove application or field completeness. Post-write rescan cannot report complete while unresolved data rows remain. Verify BOM sample with independent parser after SysML-output changes.

## Development versus qualification

Follow [the development workflow](../DEVELOPMENT_WORKFLOW.md). One development validation rebuilds before testing and checks the isolated package; exact generated commits are distinct from source-only intermediates. Deliberate candidate qualification (and main validation) retains all existing source/parser, native and package gates. Every required gate must pass; deferred or unrun checks are not evidence of success. Known release blockers remain tracked even when their qualification suite is not run for each development push.

## Workflow usability and guard acceptance

For each reviewed task, validate the direct default path, request-to-task handoff where applicable, conditional branch, omission of optional functions, explicit hold, specialist-tool return and interrupted/reopened draft. Request scenarios include unresolved context/clarification, optional task inputs, exact original submission retention (including spelling), editable task values with change provenance, urgency vs technical approval, unassigned/assigned work, offline-only visibility, stale or duplicate acceptance, accepted scope changes, decline/withdrawal, traceable delivery and no implied authorization. Change the authoritative part display description and verify the current view refreshes without altering original request text, pinned revision or approved evidence; search by original wording, prior alias and current description, distinguish unresolved/ambiguous requests, and verify authorized search boundaries and rebuildable index. Use the [workflow review](workflows/README.md) design alongside existing AC-013 (contextual Workbench), AC-012 (deferral) and domain-specific acceptance gates. Confirm the exact required action remains blocked on invalid/stale/unauthorized context even when UI details are collapsed. Saved flow fields, section keys, completion and evidence meaning must survive updates.

Observe a representative engineer finding the task, completing the intended safe milestone, recovering an exception, and resuming it with the preserved context. Measure time to find/start, unnecessary clicks/entry and duplicate typing, help or navigation needed, error/hold comprehension and correct outcome; collect a baseline before assigning time or click targets. No observed incorrect target mutation, implicit release, lost prior records or bypassed mandatory check is acceptable. Conduct actual desktop/host qualification separately; no new gate is closed by design review.
