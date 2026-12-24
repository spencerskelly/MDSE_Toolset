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
| Permanent PN allocation offline | Use ERP/PDM-issued PNs or approved disjoint reserved ranges; no automatic PN reassignment. Final policy needed before multiple offline PN authors. |
| Windows native trust and workspace | IT selects trusted signer, supported workstation, locations, ACLs and recovery policy; unqualified managed writes hold. |
| Hybrid placement and abstract migration | Approve representative classification/mapping and quantity/port semantics privately before moving existing notes or activating new definitions. |
| PN storage format migration | Review exact reference graph, version compatibility policy and all readers/writers/gates before an explicit migration; do not activate the candidate schema automatically. |
| Workflow milestone and field mapping | Review each task in the [workflow catalog](workflows/README.md); distinguish optional request/acceptance, direct start, draft preparation, controlled issue, review and closure. Confirm which existing gates apply at which milestone before changing semantics. |
| PCBA review and package inventory | Confirm safe kit distribution and actual installed versions; omit unapproved material, not required functionality. |

Keep these open until the owner/IT explicitly resolves them. Update the owning definition when approved; no separate narrative decision log is needed.
