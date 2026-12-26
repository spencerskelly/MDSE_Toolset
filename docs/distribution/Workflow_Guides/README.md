# MDSE user workflow reference

Use with the matching candidate on a verified disposable vault. This reference describes the actual current Workbench form choices, not an approval to change production data. Redline draft preparation and BOM collection have completed their design walkthroughs; engineering data collection was agreed as optional enrichment. Document Management direction is owner-reviewed; its initial association and draft-planning increment does not authorize publication. The remaining form guides explain current behavior **pending their own workflow review**.

## Choose the outcome

| Work | User guide | Review status |
| --- | --- | --- |
| Import new BOM data or reconcile existing BOM | [Import BOM](BOM_Import.md) | Reviewed; production qualification pending |
| Associate documents or collect parameters | [Collect engineering data](COL_Engineering_Data.md) | Agreed; optional, controlled enrichment |
| Prepare drawing markup | [Redline](RDL_Redline.md) | Reviewed; draft only; issue/disposition held |
| Plan document changes | [Document](DOC_Document.md) | Reviewed direction; draft planning only |
| Find/link supporting documents and review manufacturer coverage | [Document association](DOC_Association.md) | Initial increment; desktop qualification pending |
| Change existing design | [Change](CHG_Change.md) | Pinned physical part proposal; native nonpart handoff inspection only |
| Define new part | [New part](NEW_New_part.md) | Shared New product/assembly/part proposal, exact BOM reuse and preliminary UID; permanent PN assignment held |
| Report or resolve a problem | [Issue](ISS_Issue.md) | Existing form |
| Review a pinned Change proposal | [Review and approve](REV_Review_and_approve.md) | Reviewed; local recommendation only; authenticated authorization held |
| Compare alternates | [Options and alternates](OPT_Options_and_alternates.md) | Existing form |
| Define or revise specifications | [Specify](SPC_Specify.md) | Pinned proposals; native nonpart handoff inspection only |
| Record firmware change | [Firmware](FWC_Firmware.md) | Existing form |
| Prepare reusable Verification, Procedure or Setup | [Verification definition](VCS_Verification_definition.md) | First additive Draft Procedure and Unknown Setup candidate; subsequent Procedure revision preview only; Verification case proposal only |
| Define or review a requirement | [Requirements](RQD_Requirements.md) | Pinned proposal; narrow Draft wording edit only |
| Record failure mode and risk assessment | [FMEA](FME_FMEA.md) | First additive Unrated Failure Mode candidate; earlier rated records retained read-only |
| Plan verification | [Test plan](TPL_Test_plan.md) | Connected draft planning and owner issue preparation; actual issue/amendment held |
| Record test results | [Test report](TRP_Test_report.md) | Existing Workbench form |

Testbench Plan and Run, actual ECO approval/release, governed part creation, document register and external file custody are separate operational capabilities. Their detailed workflow walkthroughs are still queued; do not infer their options or authority from a Workbench form.

## How to use the guides

- In Workbench open **Flow**, choose the work type and specific task, then **Start work** or **Request work**. Use **My work** to resume. For the 14 form-based flows, use **?** on the open flow or open the generated note under `99_System/07_Guides/Flows/`. These notes are generated from the same definitions as the offline copies. Redline uses stage-specific help.
- **My work:** Refresh, recent records/drafts, All work & approvals, All local drafts (when present), My requests / All requests, and request wording or PN search. Expand the request; Open BOM intake, Open linked record, Resume local draft, select confirmed target and Start work, Start blank (New part), Start proposal review (Review request), or Use selected item instead where available. Confirm the target, never reinterpret the original request.
- For BOM and collection (not stored form types), use the numbered on-screen instructions and the corresponding two offline guides above.
- Each form guide lists all declared static dropdown choices, including blank where it is actually selectable. It identifies dynamic choices from live model/record tables and any retained value. These depend on the current vault and cannot be pre-enumerated here. A default is not approval or evidence.
- Required fields are critical when visible; conditional groups are required only if their condition holds. Read-only fields and computed tables are automatic. Other fields are optional/value-add unless an explicit stage or policy gate requires them. The work record stores choices and evidence; it does not automatically enact every label (e.g., Released, Approved, Closed).
- The request section lists request-specific choices. Requester input is intent; only compatible values seed work inputs. Choose exact target as engineer; retain original wording. Never change official PN, revision, UID or source facts to match an unverified assertion.
- For questions, first open the guide for the current stage. If data is missing or conflicting, hold the affected work, retain evidence and contact the owner; do not bypass gates. Keep AI requests/answers and private source files in approved private locations. No automatic AI write, release or publication.

For local setup and approvals see [engineer setup](../README_USER.md), [approver setup](../README_APPROVER.md) and [AI guidance](../README_AI.md).
