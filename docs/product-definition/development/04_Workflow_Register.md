# Workflow register

State of each workflow in source at 0.20.176. "Candidate" means implemented and tested at source level only. The detailed designs are in the [workflow catalog](../workflows/README.md), and user guides are in [Workflow Guides](../../distribution/Workflow_Guides/README.md).

| ID | Workflow | Available now | Held or not implemented | Design |
|---|---|---|---|---|
| BOM | Import BOM | Reviewed intake, classification, guarded planning, and changed or removed lines after a completeness confirmation | Qualification with real data | [Design](../workflows/Import_BOM.md) |
| CHG | Change | Pinned proposal and impact plan | Controlled ECO execution, release | [Design](../workflows/CHG_Change_Review.md) |
| NEW | New part | Preliminary definition and draft creation | Permanent part number issue | [Design](../workflows/NEW_Create_Part.md) |
| RDL | Redline | Draft redline with retained original | Controlled issue and disposition | [Design](../workflows/RDL_Create_Redline.md) |
| REV | Review and approve | Local recommendation on an exact proposal | Authenticated approval | [Design](../workflows/REV_Review_and_Approve.md) |
| SPC | Specify | Pinned specification proposal | Controlled nonpart submission | [Design](../workflows/SPC_Specify.md) |
| RQD | Requirements | Proposal; Draft wording edit | Other native changes | [Design](../workflows/Requirements_FMEA_Native_Definition.md) |
| FME | FMEA | Unrated proposal; first Failure Mode section | Later revisions, ratings, risk acceptance | [Design](../workflows/Requirements_FMEA_Native_Definition.md) |
| VCS | Verification definition, Procedure | First section and later revisions with retained history; reviewed adoption of outside edits; reviewed update of a changed reference | Release, cross-member dependencies | [Design](../workflows/Native_Definition_Authoring.md) |
| VCS | Verification definition, Setup | First section with unknown capabilities | Later revisions, declared quantities | [Design](../workflows/Native_Definition_Authoring.md) |
| VCS | Verification definition, Verification case | Proposal | Native writer | [Design](../workflows/VCS_Verification_Definition.md) |
| TPL | Test plan | Draft scope, cases and setup planning | Owner issue and amendment | [Design](../workflows/Validation_Connected_Planning.md) |
| TRP | Test report | Existing form and Testbench runs | Automatic verdicts | [Guide](../../distribution/Workflow_Guides/TRP_Test_report.md) |
| DOC | Document | Association and draft planning | Issue and retirement | [Design](../workflows/Document_Management.md) |
| COL | Engineering data collection | Explicit scoped links and reviewed parameter additions | Autonomous retrieval | [Design](../workflows/Collect_Engineering_Data.md) |
| ISS | Issue | Existing form | Workflow review not done | [Guide](../../distribution/Workflow_Guides/ISS_Issue.md) |
| OPT | Options and alternates | Existing form | Workflow review not done | [Guide](../../distribution/Workflow_Guides/OPT_Options_and_alternates.md) |
| FWC | Firmware | Existing form | Workflow review not done | [Guide](../../distribution/Workflow_Guides/FWC_Firmware.md) |

Rules for changes: keep stored flow IDs, section keys and field IDs. Update the design, guide source (`flow_guide.ts`), generated guide and tests together. Do not remove a gate because a draft design suggests it.
