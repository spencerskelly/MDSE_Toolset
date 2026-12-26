# Roadmap

Priorities are product direction, not release status. See [current checkpoint](../REBASELINE_CHECKPOINT.md) for exact candidate evidence and GitHub issues for implementation work. Integrity and preservation of collected data precede functionality.

| Priority | Outcome | Acceptance / dependency |
| --- | --- | --- |
| P0 | Reliable offline foundation and future upgrades | One designated writer initially; no lost records, UIDs, PN/CL1 pins, redlines or drafts; verified restore and relocation |
| P0 | Correct identity and data-ready BOM/QEAX intake | Consecutive reservations, provisional-ID reconciliation, duplicate PN holds; source/target fidelity and explicit classification/structure review |
| P0 | Task-first everyday engineering UI | Review definitions and shortest safe path with engineers; redline and BOM first, preserve explicit integrity/approval checks and existing tool entry points; qualify actual interaction |
| P0 | Real Windows/Obsidian operation | Trusted native host, actual Inkling redlines and Testbench, interruption/recovery on approved NTFS; no weaker fallback |
| P0 | Protected private collaboration | Both GitHub and GitLab paths; exact approved changes, reviewer denial, stale-target hold, authenticated users, offline collision and integration test |
| P0 | Complete compatibility and release gate review | Resolve inherited conflicts, independently qualify exact paired release, IT/security review, supported backup and rollback |
| P1 | Controlled document lifecycle | Verified PDM revision/read-in-place, SharePoint registration/duplicate linking and publication; track original hashes and versions |
| P1 | Generic concept and parameter model | Reviewed abstract UID mapping, non-destructive updates, native SysML quantity/port checks, supported enhancement apply |
| P1 | Authorized AI interface | One permission-aware read contract, separated proposal history/evidence, independently approved exact write scope; no direct autonomous engineering writes |
| P1 | Practical team pilot and complete packages | Preinitialized or source-free starter, user/IT instructions, approved kit/inventory, deliberate qualification with representative data kept private |
| P2 | Stakeholder publishing and expanded workflow automation | Prioritize from pilot feedback after reliable collection/edit/review |

## Decisions to resolve before rollout

| Decision | Proposed direction / consequence |
| --- | --- |
| Private Git provider and review rules | IT selects GitHub or GitLab and provisions actual project/roles; keep both fully supported. |
| Permanent PN allocation | Owner decision DEC-004 requires consecutive allocation through an authorized online process, so offline reserved ranges are no longer the proposed route. Still open: which system issues the number and how it is qualified. No automatic PN reassignment. |
| Windows native trust and workspace | IT selects trusted signer, supported workstation, locations, ACLs and recovery policy; unqualified managed writes hold. |
| Hybrid placement and abstract migration | Approve representative classification/mapping and quantity/port semantics privately before moving existing notes or activating new definitions. |
| PN storage format migration | Review exact reference graph, version compatibility policy and all readers/writers/gates before an explicit migration; do not activate the candidate schema automatically. |
| Workflow milestone and field mapping | Review each task in the [workflow catalog](workflows/README.md); distinguish optional request/acceptance, direct start, draft preparation, controlled issue, review and closure. Confirm which existing gates apply at which milestone before changing semantics. |
| PCBA review and package inventory | Confirm safe kit distribution and actual installed versions; omit unapproved material, not required functionality. |

Keep these open until the owner/IT explicitly resolves them. When approved, update the owning definition and the [decision register](development/01_Decision_Register.md). The register replaces the earlier rule that no separate decision log is needed. Current status is in [development status](development/05_Status_and_Roadmap.md).

**RDL 0.20.151:** draft-path candidate implemented; next workflow definition review is BOM. Separately qualify controlled issue, authenticated recipient/delivery and per-item disposition (including ECO/effectivity), plus real desktop save/recovery. No automatic release or closure.

### Specify follow-up decisions (0.20.161 local review)

Owner review needed before changing existing gates: define which element/work scopes require function, design, interface and requirement evidence versus approved explicit not-applicable rationale; specify governable per-abstract required/conditional profiles and native quantity/tolerance/constraint semantics. Distinguish incompatible specification-controlled changes (new PN) from reviewed CL1/CL2 changes under revision control; do not infer compatibility from a numeric delta. Define explicit one-to-one handoff from proposal to NEW/Change, controlled catalog impact, review/approval and verification. Preserve existing user evidence and all qualification holds.

### Native definition and plan issue decisions (0.20.168 review)

Review the [proposed typed encoding, nonpart scope and issue/deviation boundaries](workflows/Native_Definition_And_Plan_Issue_Review.md). Owner approval and representative private source review are required; no new native schema, nonpart lifecycle route, plan issue or runtime authority is active. The existing checked Draft Requirement writer has integrity hardening only. Superseded in part: decisions A to D were approved in 0.20.169 and Procedure revision was implemented in 0.20.171; Setup and Failure Mode revisions stay guarded.
