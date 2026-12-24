# Workflow catalog and review queue

Review tasks by the user's desired outcome. For work-bearing tasks, review both direct work and optional request entry through the [common request handoff](../Workflow_Experience.md#request-work-or-start-work). Do not create a duplicate flow ID or copy every execution field into a request form. Review the optional request-eligible subset of each task, seed compatible editable work inputs, preserve the original submission verbatim, and keep official reference-derived facts read-only/current. Review historical wording search and verified alias promotion. These are design records, not deployed behavior. Edit the relevant task definition during walkthrough; when agreed, mark the detailed design reviewed and reconcile existing fields, gates, tests and compatible saved flows before implementing. No company data; synthetic examples only.

[Workflow experience](../Workflow_Experience.md) defines the shared interface model. [Requirements](../03_Requirements.md) and [data contract](../05_Data_Contract.md) retain authority. The catalog uses existing flow IDs where present; entries without IDs describe existing capabilities or candidate tasks, not new stored flow types.

## Review order

| Order | Start task label | Existing entry / ID | Review focus | Design |
| --- | --- | --- | --- | --- |
| First | Create / request drawing redline | Workbench Flow / RDL (request target) | Fast, correct markup; request handoff; draft vs issue vs disposition | [Direction agreed; detail review](RDL_Create_Redline.md) |
| Next | Import / update BOM | Importer + Workbench Imports | Exact source and target; exceptions before apply | [Review draft](Import_BOM.md) |
| Next | Find part / inspect model | Workbench search, member/lens views | One context; read-only fast path; no forced flow | Queued |
| Next | Create new part / assembly | NEW + governed create | Minimum identity and purpose; optional technical detail; PN authority | Queued |
| Next | Report issue | ISS | Capture evidence quickly; assign later only if policy allows | Queued |
| Next | Change existing design | CHG + ECO editor | Impact scope, affected requirements, evidence and release | Queued |
| Next | Review / approve change | REV + protected publication review | Exact scope, findings, actor/independent approval | Queued |
| Next | Plan verification | TPL + Testbench Plan | Requirements and test-case selection; setup grouping | Queued |
| Next | Execute test / record results | TRP + Testbench Run | Avoid duplicate evidence entry; actual configuration and result | Queued |
| Later | Find / associate document | DOC + document scans/Register | Read in place, revision identity, unique link | Queued |
| Later | Evaluate options / alternates | OPT + compare and requirements views | Evidence, applicability and decision | Queued |
| Later | Specify function/design | SPC + model edit | Existing definition reuse; native semantics and trace | Queued |
| Later | Update firmware definition | FWC + model / verification tools | Version, compatibility and requirements | Queued |
| Later | Refresh technical parameters / AI proposal | Technical parameters + Importer review (newer candidate) | Exact source evidence; reviewed proposal only | Queued |
| Separate | Install / recover / publish | Bootstrap, Workspace, provider tools | IT/specialist policies; no everyday wizard burden | Queued |

This review order is an initial recommendation; it does not change release priorities or defer integrity work. The owner can choose the next task. Scope approval, routing, role ownership and whether a new flow type is necessary are decided per task.

## Current shared source inventory

The common `flow_defs.ts`, `flows.ts` and `flows_ui.ts` blobs match both the GitHub 0.20.129 development source and local 0.20.149 candidate inspected for this review. The renderer displays one scrollable form with collapsible sections, Critical/Supporting groups, per-field required flags, submitted state, explicit Review deferral and local drafts. Built-in computed tables provide relevant evidence. A flow's file list is not proof of file creation; existing writer functions or external tools perform actual operations.

Counts from the task-specific definition blocks (excluding six common driving-reason fields, heading/contents of Files and evidence, and any table cells). Counts include fields hidden conditionally or read-only; they are not counts of fields a user must type.

| ID | Existing flow | Sections | Fields | Current req flags |
| --- | --- | ---: | ---: | ---: |
| CHG | Change | 9 | 55 | 8 |
| NEW | New part | 7 | 50 | 11 |
| RDL | Redline | 6 | 35 | 10 |
| ISS | Issue | 4 | 22 | 8 |
| REV | Review and approve | 3 | 11 | 2 |
| OPT | Options and alternates | 3 | 9 | 2 |
| SPC | Specify | 4 | 17 | 8 |
| FWC | Firmware | 4 | 23 | 5 |
| TPL | Test plan | 4 | 12 | 2 |
| TRP | Test report | 5 | 14 | 6 |
| DOC | Document | 4 | 9 | 4 |

Source: [flow definitions](../../../tools/workbench/src/flow_defs.ts), [record logic](../../../tools/workbench/src/flows.ts), [UI](../../../tools/workbench/src/flows_ui.ts), [My work](../../../tools/workbench/src/engineering_work_queue.ts). The reason section contains two more required flags. Files and evidence is descriptive. Requirements may also be enforced by actual operations, not just req flags; a count alone cannot establish gate sufficiency.

## Review a task

1. Define the user's actual outcome and start context (including whether it is a quick read-only operation, self-started task, request for work, draft, approved change or release).
2. Walk through common, exception and resume paths. Mark each existing input/gate C, K, V or S; identify request-eligible, request-only, execution-only and authoritative/derived fields; choose the milestone. Identify duplicated data entry or ambiguous defaults.
3. Agree the shortest safe sequence, exact outputs, next owner and on-demand functions. Sketch the active screen, narrow sidebar first.
4. Check source authority, actual side effects, holds, permission boundaries, stored field/section compatibility and inherited constraints.
5. Agree tests and an observed baseline. Review the actual workflow with an engineer on a disposable synthetic vault, then authorized private evaluation. Record findings here as changes to the design, not a parallel decision log.

Use the review draft to propose changes to field visibility or milestone ownership. Do not implement removal of an existing required gate or alter stored flow meanings based solely on a draft.
