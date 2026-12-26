# Engineering decision register

Consolidated 2026-12-26 and updated the same day for 0.20.174. Entries were collected from the owner's 0.20.171 development brief of 2026-12-26 ("Brief") and the existing repository definitions. Wording was condensed and meaning was not intentionally changed. The linked owner document keeps the detail.

Rules: never reuse or renumber an ID. Never delete an entry; mark it Superseded and name its replacement. Only the product owner can move an entry from Proposed or Open to Approved. IDs start with `DEC-` so they are not confused with historical `D-` numbers, which are trace evidence only.

## Approved

| ID | Decision | Source |
|---|---|---|
| DEC-001 | Integrity first, stability second, functionality third. | Brief; [AGENTS](../../../AGENTS.md) |
| DEC-002 | Engineering data visibility comes before unnecessary automation. | Brief; [checkpoint 0.20.165](../../REBASELINE_CHECKPOINT.md) |
| DEC-003 | A permanent part number never changes after assignment. | Brief; [data contract](../05_Data_Contract.md) |
| DEC-004 | Preliminary concepts may exist offline. Permanent part numbers are allocated consecutively through an authorized online process. | Brief |
| DEC-005 | Abstract objects use IDs. Offline ID conflicts are reconciled at merge without changing established IDs. | Brief; MDSE-COL-001 |
| DEC-006 | Preserve authoritative BOM data, quantities, revisions and assembly relationships. | Brief; [data contract](../05_Data_Contract.md) |
| DEC-007 | Engineering change classification is explicit. It is never inferred only from a changed value. | Brief; [Change](../workflows/CHG_Change_Review.md) |
| DEC-008 | Support both GitHub and GitLab. | Brief; MDSE-COL-001 |
| DEC-009 | Git stores the engineering vault, SharePoint stores general documents, and PDM stays authoritative for CAD. | Brief; [storage authority](../../STORAGE_AUTHORITY_AND_AI.md) |
| DEC-010 | External file references support user-specific path remapping. | Brief; [storage authority](../../STORAGE_AUTHORITY_AND_AI.md) |
| DEC-011 | AI recommendations stay distinguishable from approved engineering data. AI cannot approve or clear a hold. | Brief; [storage authority](../../STORAGE_AUTHORITY_AND_AI.md) |
| DEC-012 | Original requester information is preserved separately from the engineer's editable work inputs. | Brief; MDSE-DAT-002 |
| DEC-013 | The Workbench is task-first, with contextual access to element notes, where-used and BOM information. | Brief; [workflow experience](../Workflow_Experience.md) |
| DEC-014 | Change prepares a controlled proposal. Review and approve owns authorization. | Brief; [Change](../workflows/CHG_Change_Review.md) |
| DEC-015 | Independent authenticated approval is required where applicable. An author cannot be the only approver. | Brief; [security](../06_Security.md) |
| DEC-016 | Native decision A: Procedure, Setup and Failure Mode each use one typed native section in the existing note. Requirements and Verification stay in native SysML. | Brief; [native authoring](../workflows/Native_Definition_Authoring.md) |
| DEC-017 | Native decision B: controlled nonpart scope is distinct and never receives an invented part number, CL1 or CL2. | Brief; [native authoring](../workflows/Native_Definition_Authoring.md) |
| DEC-018 | Native decision C: FMEA stays unrated where no approved rating definition exists. Existing rated records stay readable and unchanged. | Brief; [native authoring](../workflows/Native_Definition_Authoring.md) |
| DEC-019 | Native decision D: only the authenticated engineering owner issues or amends a plan. | Brief; [native authoring](../workflows/Native_Definition_Authoring.md) |
| DEC-020 | Test evidence, approvals, risk acceptance and proprietary engineering data are never fabricated. | Brief |
| DEC-021 | Implement immutable Procedure lineage with durable historical proposal and version witnesses. | Brief |
| DEC-022 | Subsequent Setup and Failure Mode revisions stay guarded until separately qualified. | Brief |
| DEC-023 | Desktop, Git provider, PDM, SharePoint, SMB, external parser and production qualification are reported separately from automated source-level results. | Brief |
| DEC-024 | Every AI session reads these documents before implementing and updates them before handover. | Brief |
| DEC-025 | No remote repository write or publication of proprietary information without the owner's authorization. | Brief; [public data policy](../../PUBLIC_DATA_POLICY.md) |
| DEC-026 | Independent document work does not require an ECO. Work that affects a controlled design or baseline does. | [Document management](../workflows/Document_Management.md) |
| DEC-027 | Released CAD and drawings stay in PDM and are linked in place. Normal drafts stay with their owner in SharePoint or PDM. | [Document management](../workflows/Document_Management.md) |
| DEC-028 | An official part fact is a live reference to its authority. A pinned revision keeps its historical evidence. | [Data contract](../05_Data_Contract.md) |
| DEC-029 | Native SysML v2 owns SysML semantics. Reverse links are derived and not stored as authority. | MDSE-MOD-001; [data contract](../05_Data_Contract.md) |
| DEC-030 | New BOM part families are reviewed and classified before any governed note is created. | [Import BOM](../workflows/Import_BOM.md) |
| DEC-031 | Procedure history is stored in the engineering vault. | Owner answer 1 of 7, 2026-12-26 (PROP-01) |
| DEC-032 | The first encoding of a Procedure is version 1. | Owner answer 2 of 7 (PROP-02) |
| DEC-033 | Undo adds a version, and undone step IDs stay reserved. | Owner answer 3 of 7 (PROP-03) |
| DEC-034 | A withdrawn step cannot be edited or made active again. A returning step gets a new ID. | Owner answer 4 of 7 (PROP-04) |
| DEC-035 | Only the recorded author can complete an interrupted version. Any registered author can withdraw it. | Owner answer 5 of 7 (PROP-05) |
| DEC-036 | An edit made outside MDSE to a typed Procedure section can be accepted through a reviewed adopt step. DEC-033 and DEC-034 still apply to the edit. | Owner answer 6 of 7; replaces PROP-06 |
| DEC-037 | Any registered author may adopt such an edit. A second person is not required. | Owner answer on a follow-up card, relayed by the project coordinator on 2026-12-26 |
| DEC-038 | Each history record stays capped at 900,000 bytes. | Owner answer 7 of 7 (PROP-07) |
| DEC-039 | The first round of user testing uses temporary IDs. No permanent part number is issued. | Owner answer, 2026-12-26; OPEN-02 stays open |
| DEC-040 | The product owner is the only tester in the first round. | Owner answer, 2026-12-26 |
| DEC-041 | The first test is a short Procedure revision session, followed by a full example session. | Owner answer, 2026-12-26; [walkthroughs](../../distribution/Walkthroughs/README.md) |
| DEC-042 | When a note that a Procedure references changes, a reviewed step can update the reference as a new version, after comparing the earlier and current note. | Owner answer on OPEN-14, 2026-12-26 |
| DEC-043 | A newer BOM changes or removes lines of an existing revision only after a person confirms that the file is complete for that revision. Replaced lines stay in the note as history. Without the confirmation, differences are review items. | Owner answer, 2026-12-26; [data contract](../05_Data_Contract.md). Replaces the automatic rule of historical D-0207 |
| DEC-044 | Development continues from the published branch, with the features that existed only in the source ZIP added to it. | Owner answer, 2026-12-26; [status](05_Status_and_Roadmap.md) |

This table does not replace the detailed owner-agreed rows inside each workflow definition. Those remain approved where they say so.

## Reconciled wording

| Earlier wording | Now | Reason |
|---|---|---|
| The roadmap and editing guide said that no separate decision log is needed. | This register is required. | The Brief asks for it. Routine fixes still need no entry. |
| The roadmap proposed ERP or PDM numbers, or reserved offline ranges, for permanent part numbers. | Reserved offline ranges are no longer the proposed route. | DEC-004 requires an authorized online process. The issuing system is still open, see OPEN-02. |

## Development proposals

### 0.20.171: answered by the owner on 2026-12-26

| ID | Choice made | Reason | Alternative | Result |
|---|---|---|---|---|
| PROP-01 | History is stored in the engineering vault at `_ops/DefinitionHistory/<uid>/`. | It travels with the vault and Git, beside other shared records. | Keep it in the private journal, which is not shared or durable enough. | Approved, DEC-031 |
| PROP-02 | The first encoding is recorded as version 1. | History starts with the first typed content. | Start at the first revision and lose the first reviewed proposal. | Approved, DEC-032 |
| PROP-03 | Undo adds a version, and undone member IDs stay reserved. | An ID never gains a second meaning. | Free the ID after Undo, which allows reuse. | Approved, DEC-033 |
| PROP-04 | Withdrawn content cannot be edited or made active again. A returning step gets a new ID. | Prevents resurrection. | Allow reactivation with a recorded reason. | Approved, DEC-034 |
| PROP-05 | Only the recorded author can complete an interrupted version. Any registered author can withdraw it. | The reviewed intent belongs to its author. | Let any author complete it. | Approved, DEC-035 |
| PROP-06 | An outside edit to the typed section is held. It is restored or manually reviewed, never adopted into history. | Keeps every version tied to a reviewed proposal. | Add a reviewed "adopt this edit" event. | Not accepted. The alternative was chosen, DEC-036 |
| PROP-07 | A record is limited to 900,000 bytes. | Stays below the 1 MiB publication limit. | Split records. | Approved, DEC-038 |

### 0.20.172: awaiting owner confirmation

These details were needed to build DEC-036 and DEC-042. They can still be changed before a real vault holds history.

| ID | Choice made | Reason | Alternative |
|---|---|---|---|
| PROP-08 | Adopting requires a written reason. The record names the person who adopted the edit and says that MDSE does not know who made it. | An adopted version has no proposal, so the reason is its only explanation. | Make the reason optional. |
| PROP-09 | Adopting has no one-click Undo. A later change needs a new revision. | It writes only evidence; the note already held the edit. | Add an Undo that also reverts the note. |
| PROP-10 | Updating a reference requires a written reason, and any registered author may do it. | Same rule as adoption, DEC-037. | Limit it to the Procedure author, or make the reason optional. |
| PROP-11 | The exact earlier text must be available. MDSE now retains it with each version; if it was not retained, the user selects a backup copy that must match exactly. Without it, the update is refused. | The owner asked to see the old and new note. A hash alone shows nothing to compare. | Allow the update with a warning when no earlier text exists. |
| PROP-12 | One version is recorded per updated reference, and it can be undone. | Each change gets its own comparison and reason. | Update several references in one version. |

### DEC-044 details: awaiting owner confirmation

| ID | As built in 0.20.176 | Alternative |
|---|---|---|
| PROP-16 | The ZIP's version history is used. A Procedure proposal is locked when it is applied, so it can still be corrected after the last review section. | The published branch locked it at the last review section, so each correction needed a new flow. |
| PROP-17 | "Part of ECO" starts unanswered, except where a form already started as standalone. An existing ECO needs its number. | Start as "Add to an existing ECO", as before. |
| PROP-18 | Date fields accept only real dates. Test, closing, sent and review dates cannot be in the future. | Accept any text. |

### DEC-043 details: awaiting owner confirmation

| ID | Choice made | Reason | Alternative |
|---|---|---|---|
| PROP-13 | One confirmation covers all revisions ticked in that import. No reason is asked for. | One extra step per import, as approved. | Confirm and give a reason for each revision. |
| PROP-14 | A redline or indented file, a file older than the vault, or a file with an unread row that may belong to the revision cannot be confirmed. | The tool can see that such a file is not the complete, latest BOM. | Allow it with a warning. |
| PROP-15 | A confirmed file also replaces a line that was edited in the vault after the last import. The scan marks such notes before the confirmation. | The vault follows the BOM; the edited line stays as history. | Keep edited lines for individual review. |

## Open decisions

| ID | Question | Needed from | Effect until resolved |
|---|---|---|---|
| OPEN-01 | Which private Git provider, roles and review rules are used first? | IT | No managed publication |
| OPEN-02 | Which online system issues permanent part numbers, and how is it qualified? | Owner, IT | No permanent number is issued by MDSE |
| OPEN-03 | Trusted signer, supported workstation, paths, ACLs and recovery policy for Windows | IT | Managed Windows writes stay held |
| OPEN-04 | Representative classification, mapping and quantity or port semantics for migration | Owner | No migration or quantity binding |
| OPEN-05 | Part number storage format migration | Owner | Candidate schema stays inactive |
| OPEN-06 | Which existing gates apply at which workflow milestone? | Owner | Existing required inputs stay |
| OPEN-07 | Can a compatible change to a specification-controlled master keep its part number? | Owner | Route is held; use NEW if incompatible |
| OPEN-08 | Which scopes require function, design, interface and requirement evidence in Specify? | Owner | Existing gates stay |
| OPEN-09 | FMEA rating scale, licensed edition and policy | Owner | Unrated only |
| OPEN-10 | Controlled nonpart versioning, review and release route | Owner, IT | Submission is held |
| OPEN-11 | Delegated plan deviation limits, if any | Owner | Owner decides every amendment |
| OPEN-12 | How should a mixed desktop transaction journal be resolved by an operator? | Owner, IT | Managed writes stay blocked, see [qualification](06_Qualification_Register.md) |
| OPEN-13 | PCBA review and package inventory distribution | IT | Unapproved material is omitted |
| OPEN-14 | Changed notes are resolved by DEC-042. Still open: how may a reference be removed, or point to a different note, when the original is retired, deleted or superseded? | Owner | That Procedure cannot be revised until the original note is restored |
