# Current development checkpoint

Reviewed 2026-12-24. This is the active handoff, not release approval. Read the [Product Definition](product-definition/README.md) first. The repository is documentation/software development only, never an engineering vault. No company data.

## Baselines (do not confuse)

| Baseline | Exact evidence | Status |
| --- | --- | --- |
| GitHub protected main 0.20.126 | [ee0a365](https://github.com/spencerskelly/MDSE_Toolset/commit/ee0a365abb02b060f1ec7f198a1b07469f976497); [qualification run](https://github.com/spencerskelly/MDSE_Toolset/actions/runs/50601474752) | Failed qualification; no production release |
| GitHub development 0.20.129 | [37b240d](https://github.com/spencerskelly/MDSE_Toolset/commit/37b240d984624c2e34db1bd8a9fdacdde7a99478); [draft PR #11](https://github.com/spencerskelly/MDSE_Toolset/pull/11); [development run](https://github.com/spencerskelly/MDSE_Toolset/actions/runs/50986447827) | Development validation passed |
| Latest local evaluation 0.20.149 | Local source a1edc2acd2dad50f78e80fb8bc705ae5f2268011; verified source ZIP and verification report from the 0.20.149 evaluation candidate | Not published; reconstructed local history is not the remote ancestry |

0.20.149 pairs Importer 0.20.147, Workbench 0.17.91 and Testbench 0.2.54. Active schema remains **mdse-vault/0.1**. Candidate 0.20.149 release evidence reports 1,212/1,213 Node tests passed (one skipped, zero failed), 34/34 focused publication and reconciliation tests, paired reproducibility and version/rule/language/relationship checks. Source archive and delivery hashes were checked during documentation review. No new runtime tests run for this documentation change. TypeScript qualification remains unestablished; actual private data, Windows/Obsidian/Inkling and live GitHub/GitLab protected-runner integration are unqualified.

The current acceptance-register validation reports 17/17 pilot and 9/9 production gates open, zero accepted; five production entries are gaps. The compatibility register accounts for 367 inherited constraints (240 mapped, 6 superseded, 121 still under review; zero unreviewed). Mapping is not semantic equivalence. Earlier branch/CI directions are historical; inspect current refs before resuming. Do not merge or publish a newer snapshot simply because it is described here.

## Current feature disposition

The table identifies candidate behavior, not deployed or qualified functionality. Version-specific instructions require the corresponding checkout/runtime.

| Area | Latest candidate evidence | Hold / next step |
| --- | --- | --- |
| Local starter, updates | 0.20.143–145 source-free initialization, separation of software/model, location maps and populated synthetic upgrade/relocation checks | Actual desktop pilot and verified backup/restore; one designated writer |
| BOM/QEAX | Revision-aware import, source coverage, additive reviewed enhancement, fresh-vault hybrid placement and existing-vault read-only relocation review | Representative private fidelity, controlled complete-scope updates, review all unresolved mappings |
| Abstracts/parameters | Draft generic concepts, native specialization/scalars, effective parameter explorer, reviewed additive local bindings and guarded refresh candidate | Validate native quantity/interface semantics; explicit catalog migration, no blind overwrites |
| Documents/redlines | Fingerprinted collection/mapped-root review, association candidates, guarded redline export/recovery with compiled bundle in synthetic POSIX fixture | Approved Windows native host and actual Inkling; PDM revision verification, authorized SharePoint publication and register integration |
| AI/storage | Disjoint roots, private AI context matching and evidence/proposal isolation | Physical path/ACL verification, common permission-aware read interface and independently authorized operations |
| Identity | 0.20.147 PN-format qualification-only preview; 0.20.148 shared consecutive reservations; 0.20.149 detached offline reconciliation with pinned target | PN format still inactive; no legacy ID/PN migration; actual protected runner and approval qualification |
| Testbench/release | Synthetic run/evidence and package/build validation | Private desktop/phone capture where applicable, full acceptance gates, independent IT build/security and package review |

## Workflow design review

Documentation-only: define a task-first interface with critical/conditional gates, automatic verified context and value-add tools. The [workflow catalog](product-definition/workflows/README.md) inventories the common flow definitions and contains draft redline/BOM walkthroughs. Owner agreed on task-first direction, redline draft before issue/disposition, and lightweight request entry into the same task with optional task inputs, preserved verbatim request, editable work context, authoritative display references, and historical wording search. Detailed request and redline/BOM mappings are still review designs. Review before implementing UI or changing any persisted field/section, milestone or approval meaning. No runtime or acceptance change.

## Resume in order

1. Verify active remote refs/CI and exact candidate hashes; reconcile newer local reviewed source with the current public branch. Preserve both. Screen before publication; never bring engineering evidence into public development.
2. Qualify offline data collection and continuity on an approved disposable Windows/Obsidian vault: actual BOM/QEAX, redline/Inkling, Testbench, interruption/recovery, upgrade/restore and source association. No weaker native-write path. Use generic fixtures first, then authorized private representative data.
3. Implement and qualify provider-neutral protected publication: fresh-target reconciliation, immutable UID/PN/CL1, no direct provisional-ID links, two distinct accounts and denial/approval evidence. Complete private IT trust/configuration.
4. Continue controlled document and PDM/SharePoint workflows, catalog migration, standard quantity support and safe AI read/proposal interfaces according to the [roadmap](product-definition/08_Roadmap.md).
5. Reconcile remaining legacy constraints; qualify exact paired operational/IT source/evidence deliverables, confirm approved PCBA kit/inventory, and obtain engineering/IT authorization. No production release until all applicable gates pass.

## References

- [Engineering imports](ENGINEERING_IMPORTS.md) · [Abstract concept library](ABSTRACT_CONCEPT_LIBRARY.md) · [Identity transition](IDENTITY_TRANSITION.md) · [Offline ID publication](OFFLINE_ID_PUBLICATION.md)
- [Storage authority and AI](STORAGE_AUTHORITY_AND_AI.md) · [Controlled Windows operation](CONTROLLED_WINDOWS_OPERATION.md) · [Acceptance register](../testing/acceptance/register.json)
- [Historical evidence through 0.20.145](history/REBASELINE_CHECKPOINT_THROUGH_0.20.145.md) (repository only; not active guidance) · CHANGELOG for implementation history.

Do not use this page as a substitute for current source, exact test evidence or human authorization.
