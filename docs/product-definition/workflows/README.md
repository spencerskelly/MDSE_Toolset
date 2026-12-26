# Workflow catalog and review queue

Review tasks by the user's desired outcome. For work-bearing tasks, review both direct work and optional request entry through the [common request handoff](../Workflow_Experience.md#request-work-or-start-work). Do not create a duplicate flow ID or copy every execution field into a request form. Review the optional request-eligible subset of each task, seed compatible editable work inputs, preserve the original submission verbatim, and keep official reference-derived facts read-only/current. Review historical wording search and verified alias promotion. These are design records, not deployed behavior. Edit the relevant task definition during walkthrough; when agreed, mark the detailed design reviewed and reconcile existing fields, gates, tests and compatible saved flows before implementing. No company data; synthetic examples only.

[Workflow experience](../Workflow_Experience.md) defines the shared interface model. [Requirements](../03_Requirements.md) and [data contract](../05_Data_Contract.md) retain authority. The catalog uses existing flow IDs where present; entries without IDs describe existing capabilities or candidate tasks, not new stored flow types.

## Review order

| Order | Start task label | Existing entry / ID | Review focus | Design |
| --- | --- | --- | --- | --- |
| First | Create / request drawing redline | Workbench Flow / RDL (request target) | Fast, correct markup; request handoff; draft vs issue vs disposition | [Owner reviewed; draft candidate](RDL_Create_Redline.md) |
| Next | Import / update BOM | Workbench Import BOM / request BOM; Importer planner | Exact source; classify new families before notes; exceptions before apply | [Owner reviewed; incremental candidate](Import_BOM.md) |
| Next review | Document Management / document associations | DOC + collection + document references | Discover, associate, version/register, preserve custody and access; deduplication policy | [Owner reviewed; association and draft-planning increment](Document_Management.md) |
| Later | Find part / inspect model | Workbench search, member/lens views | One context; read-only fast path; no forced flow | Queued |
| Current | Create new part / assembly | NEW + governed create | Minimum identity and purpose; optional technical detail; PN authority | [Review recommendations; reuse inspection increment](NEW_Create_Part.md) |
| Next | Report issue | ISS | Capture evidence quickly; assign later only if policy allows | Queued |
| Current | Change existing design | CHG + ECO editor | Exact context inspection, scope, evidence and separate review | [Owner-reviewed proposal candidate](CHG_Change_Review.md) |
| Current | Review / approve change | REV + protected publication review | Exact scope, findings, actor/independent approval | [Owner-reviewed local recommendation candidate](REV_Review_and_Approve.md) |
| Current | Plan verification | TPL shared Workbench flow | Explicit connected scope, case selection, setup and gap planning | [Connected validation draft candidate](Validation_Connected_Planning.md) |
| Current | Prepare reusable verification definition | VCS (direct/request) | Exact model references, reusable case / procedure / setup draft and manual catalog | [Draft candidate](VCS_Verification_Definition.md) |
| Current | Requirements / Request Requirements | RQD | One native definition proposal; narrow Draft wording edit | [Requirements, FMEA and native authoring](Requirements_FMEA_Native_Definition.md) |
| Current | FMEA / Request FMEA | FME | Manual AIAG–VDA evidence and proposed mitigation | [Requirements, FMEA and native authoring](Requirements_FMEA_Native_Definition.md) |
| Next | Plan issue and execute/report | Existing TPL, TRP and Testbench | One common model and flow path; exact applicability, plan/run evidence | [Design and next milestones](Validation_Connected_Planning.md) |
| Next | Collect engineering data | Workbench collection + existing DOC / parameter review | Exact scoped links and private reviewed parameter additions | [Owner agreed; incremental candidate](Collect_Engineering_Data.md) |
| Later | Evaluate options / alternates | OPT + compare and requirements views | Evidence, applicability and decision | Queued |
| Reviewed candidate | Specify engineering element | SPC + model edit | Pinned inheritance, selective proposal, route and quality checks | [Review candidate; proposal only](SPC_Specify.md) |
| Later | Update firmware definition | FWC + model / verification tools | Version, compatibility and requirements | Queued |
| Later | Refresh technical parameters / AI proposal | Shared collection / broader SPC/CHG review | Exact source evidence; reviewed corrections or complex fields | [Current narrow additive contract](Collect_Engineering_Data.md) |
| Separate | Install / recover / publish | Bootstrap, Workspace, provider tools | IT/specialist policies; no everyday wizard burden | Queued |

This review order is an initial recommendation; it does not change release priorities or defer integrity work. The owner can choose the next task. Scope approval, routing, role ownership and whether a new flow type is necessary are decided per task.

## Current shared source inventory

The 0.20.149 baseline inventory below was reviewed against the prior GitHub development source. The 0.20.150 local candidate adds request capture and linked work entry without renaming these flow IDs, section keys or existing fields. The renderer displays one scrollable form with collapsible sections, Critical/Supporting groups, per-field required flags, submitted state, explicit Review deferral and local drafts. Built-in computed tables provide relevant evidence. A flow's file list is not proof of file creation; existing writer functions or external tools perform actual operations.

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

## Request entry: initial field mapping (0.20.150 candidate)

Every request captures free-text outcome/why, urgency (reason if elevated), optional needed-by, asserted PN/revision/part wording, optional intended engineer and source reference/reason type. The requester may leave unknown context blank; the engineer explicitly confirms the target when starting work. Optional flow-specific values appear under Additional details.

| Flow | Additional request-eligible inputs (existing field IDs) |
| --- | --- |
| CHG Change | Problem, source, scope (`cr.problem`, `cr.source`, `eco.scope`) |
| NEW New part | Function, concept, notes (`c.func`, `c.concept`, `n.notes`) |
| RDL Redline | Redline reason category (`r.reason`), sheet/location (`m.sheets`); request urgency maps to `r.urg` |
| ISS Issue | Found where, title, description, reproduction, build/lot, evidence (`i.where`, `d.title`, `d.desc`, `d.steps`, `d.build`, `d.link`) |
| REV Review and approve | Common request context only; no decision or approval fields |
| OPT Options/alternates | Proposed scope (`o.scope`) |
| SPC Specify | Function name/statement/performance, constraints, desired specification/gap (`f.name`, `f.stmt`, `f.perf`, `d.limit`, `sp.intent`) |
| FWC Firmware | Target hardware, issue reference (`f.hw`, `n.issue`) |
| TPL Test plan | Plan name, level, entry/exit criteria (`pl.name`, `pl.level`, `pl.entry`, `pl.exit`) |
| TRP Test report | Known serial, hardware, firmware (`u.sn`, `u.hw`, `u.fw`); never results/test evidence |
| DOC Document | Reason and desired timing (`d.why`, `d.when`) |
| BOM Import (request only discriminator, not a stored flow) | Source file/location and intended worksheet/scope (`bom.source`, `bom.sheet`) |

Only compatible editable inputs seed the flow; request description always seeds `rs.stmt`. The submitted request retains all supplied information, even fields not copied (e.g., asserted identity, urgency on non-redline flows, date). Existing fields derived from selected official data, approvals, evidence, lifecycle, dispositions and actual test results are never populated by requests. Request-linked flows are guarded by the source content hash. Detailed per-flow field mapping remains open for owner review; no gates removed. BOM import is a distinct process, not a twelfth stored flow. Its request route opens the same Workbench intake and captures the original request hash in current reviewed package evidence; persistent task status is deferred.

## Review a task

1. Define the user's actual outcome and start context (including whether it is a quick read-only operation, self-started task, request for work, draft, approved change or release).
2. Walk through common, exception and resume paths. Mark each existing input/gate C, K, V or S; identify request-eligible, request-only, execution-only and authoritative/derived fields; choose the milestone. Identify duplicated data entry or ambiguous defaults.
3. Agree the shortest safe sequence, exact outputs, next owner and on-demand functions. Sketch the active screen, narrow sidebar first.
4. Check source authority, actual side effects, holds, permission boundaries, stored field/section compatibility and inherited constraints.
5. Agree tests and an observed baseline. Review the actual workflow with an engineer on a disposable synthetic vault, then authorized private evaluation. Record findings here as changes to the design, not a parallel decision log.

Use the review draft to propose changes to field visibility or milestone ownership. Do not implement removal of an existing required gate or alter stored flow meanings based solely on a draft.

## User guide acceptance at each workflow review

- Ship a user-facing guide alongside every reviewed workflow; include direct/request entry, full actual control and field choices (including selectable blank, default, dynamic choice provenance and retained values), requirements and visibility, what each action does and does not authorize, completion, holds, resume, verification and next action. Label unreviewed forms and held historical controls as such.
- The fourteen stored form guides are generated by `tools/workbench/src/flow_guide.ts` from the flow and request definitions. Update the guide with the actual UI when changing a flow; run `node --no-warnings scripts/build-workflow-guides.mjs` and its `--check` check. Generated notes are available from **?**; do not replace user-maintained guide notes.
- Maintain the [offline user index](../../distribution/Workflow_Guides/README.md), and the reviewed BOM/collection guides independently because they are not stored form types. Include private AI inputs, instruction file/schema, exact output and review/hold paths whenever AI participates. No automatic approval inferred from form values.
- Confirm every exposed user choice in the actual implementation, including dynamic choices without inventing the vault's content. Verify it in the next engineer walkthrough. Documentation of current behavior is not product approval or implementation of the queued flow.

- [Native definition authoring — owner decisions and model contract](Native_Definition_Authoring.md): guarded Procedure authoring and revision with retained history, first Setup/FM section only, unrated FMEA, nonpart handoff and owner-controlled plan issue preparation.
