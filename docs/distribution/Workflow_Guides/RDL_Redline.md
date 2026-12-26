---
mdseGuide: RDL
flow: "Redline"
generatedBy: mdse-workbench flow guide
---

# Redline flow — how to complete it

> Written by the MDSE Workbench from the flow definition, so the fields below match the form. The Workbench replaces this note when it changes; to keep your own version, delete the `generatedBy` line.

## What this flow is for

Prepare verified draft markup of an exact source. Controlled issue and disposition are separate, currently held milestones.

**Start it on:** Part or drawing revision note.

Start Redline on the element, or accept a Request redline into the same task. The requester’s original inputs remain separate.

**You are finished when:** Verify and record the draft, then record owner and review date for follow-up. The task stays open; distribution and disposition are not enabled.

**Reviewed workflow:** draft preparation and follow-up only. Controlled distribution and disposition are held.

## Request work or start work

- **Start work:** select the matching engineering element when applicable; confirm the actual identity, PN and revision. **Request work:** submit the outcome/why, optional PN, revision, part wording, needed-by date, and intended engineer (Unassigned or a registered author). These are search/context hints only, never authoritative facts.
- **Urgency:** Routine / Before next build / Stop build. Default Routine; a reason is required for elevated urgency. A PN or unresolved part description is required.
- **My work:** open your saved records, local drafts and requests. Review the original submitted intent and explicitly choose the actual target. Search by PN, revision or description; Open note in tab, Use as requested target, Submit request or leave without submitting. An original request remains immutable; compatible fields seed editable working inputs. Do not create competing work for an already linked request.

**Additional details (optional request inputs)**

| Field | Options / input |
| --- | --- |
| Reason type | Choose: — (not selected), Requirement change, Issue or defect, Test result, Customer or field feedback, Supplier or sourcing, Regulatory or compliance, Obsolescence, Process improvement, Other. Initially: — (not selected). |
| Source reference | Issue, requirement, redline or test ID. |
| Reason for the redline | Choose: — (not selected), Production issue, Inspection finding, Supplier question, Assembly issue, Design review, Other. Initially: — (not selected). |
| Sheets marked | For example sheets 1 and 3. |

## How this redline task works

1. **Source:** Reason statement required; Additional details offers reason type, redline reason, source reference, urgency, ECO relation and ECO number. Change selected element (before source pin or work exists): search, Open note, Use this target and confirm. Open Previous redlines as reference. Find and link drawing if needed; View linked original, Create working copy. Restore working-copy link only for a unique recoverable copy. Continue when a copy or export is linked.
2. **Markup:** Open working copy in Obsidian (Inkling), edit and save; Markup details includes sheets and markup tool. Review markup when a copy exists. Never mark up the released original.
3. **Review:** enter marked-change summary; Open exported file if available; Export and record draft, or Verify export and record draft. Exact source and saved markup must be verified. Draft is not approval.
4. **Follow-up:** enter responsible owner and review date (YYYY-MM-DD), choose planned disposition. Conditional deviation details includes form/fit/function, applicability, effectivity and item table. Record follow-up plan only after draft verification. This records planning, not assignment, delivery or closure.
At any eligible stage: Save local draft, Back to My work, Open note in tab, where-used, applicable BOM and Record details & history. Other-author and historical complete records are read-only. The tables below enumerate all retained fields and choices; only the fields named in these four stages are active. Historical issue/disposition fields and approval decisions are not selectable in this task.

## Sections at a glance

| # | Section | Who | Required before you can submit |
| --- | --- | --- | --- |
| 1 | Driving reason | Whoever starts the flow. | Reason type, Reason statement |
| 2 | Identify the drawing | Anyone who finds an issue on a drawing. | Reason for the redline |
| 3 | Make the markup copy | Redline author. | Markup tool, Marked-up file |
| 4 | Describe the deviations | Redline author. | Summary of the redline |
| 5 | Send it out | Redline author; approver signs off. | Approver, Sent to |
| 6 | Add to the deviation list | The tool creates the entries; the owner sees them through. | Owner, Review by |
| 7 | Incorporate or cancel | The team, at the deviation review. This section is done later. | Reviewer, Review date |
| 8 | Files and evidence | The tool writes the flow record when you submit a section. | No Submitted box |

## 1. Driving reason

**Who:** Whoever starts the flow. · **Process step:** Required for every flow

**Goal:** Record why this work is being done, so every reviewer, the ECO and the ECN carry the same reason.

**Questions to answer**

- What is driving this work: a requirement change, an issue, a test result, field feedback, a supplier, a regulation, obsolescence, an improvement?
- Can you say it in one or two sentences someone outside your team would understand?
- Is there a record it comes from (issue, requirement, redline or test ID)? Put its ID in Source reference.
- Does it belong to an ECO? Choose Add to an existing ECO and type the ECO number, Start a new ECO, or Standalone.

**Critical to the flow**

Why this work is being done

| Field | Required | What to enter |
| --- | --- | --- |
| Reason type | Yes | Choose: — (not selected), Requirement change, Issue or defect, Test result, Customer or field feedback, Supplier or sourcing, Regulatory or compliance, Obsolescence, Process improvement, Other. A previously stored non-empty value may also be displayed. Default: — (not selected). |
| Reason statement | Yes | In a sentence or two: what is driving this work? |
| Source reference |  | Issue, requirement, redline or test ID. |

**Supporting details**

| Field | Required | What to enter |
| --- | --- | --- |
| Part of ECO |  | Choose: — (not selected), Add to an existing ECO, Start a new ECO, Standalone (no ECO). A previously stored non-empty value may also be displayed. Default: — (not selected). |
| ECO number |  | Required when Part of ECO is Add to an existing ECO. ECO number. |
| Raised by |  | Name. |

**Milestone:** Refer to the active four-stage instructions above. Historical fields are retained without implying authorization.

## 2. Identify the drawing

**Who:** Anyone who finds an issue on a drawing. · **Process step:** Not in EA yet

**Goal:** Make sure you are marking up the right drawing at the right revision.

**Questions to answer**

- Which drawing and revision (shown from the note)?
- Why the redline: drawing error, manufacturing issue, supplier request, field fix, other?
- How urgent?
- Are there open deviations on this drawing already?

**Critical to the redline**

Which drawing, at which rev, and why

| Field | Required | What to enter |
| --- | --- | --- |
| Drawing rev |  | Shown by the tool (read only). |
| Drawing status |  | Shown by the tool (read only). |
| Reason for the redline | Yes | Choose: — (not selected), Production issue, Inspection finding, Supplier question, Assembly issue, Design review, Other. A previously stored non-empty value may also be displayed. Default: — (not selected). |
| Urgency |  | Choose: Routine, Before next build, Stop build. A previously stored non-empty value may also be displayed. Default: Routine. |

**Supporting details**

| Field | Required | What to enter |
| --- | --- | --- |
| Part documented |  | Shown by the tool (read only). |
| Drawing type |  | Shown by the tool (read only). |
| Where used |  | Shown by the tool (read only). |
| Raised by |  | Name. |

**Table: Redlines already open on this drawing**

From the deviation list.

Starts empty.

Add row or × to remove a row from this work record only (not the source element or BOM).

Columns: Deviation (editable; free text); Item (editable; free text); Applies to (editable; free text); Age (editable; free text); Status (editable; free text).

**Milestone:** Refer to the active four-stage instructions above. Historical fields are retained without implying authorization.

## 3. Make the markup copy

**Who:** Redline author. · **Process step:** Not in EA yet

**Goal:** Mark up an uncontrolled, stamped copy, never the released drawing.

**Questions to answer**

- Which tool (Inkling ships in the vault)?
- Where is the marked-up file (vault path or link)?
- Which sheets are marked?

**Create or open redline working copy:** the drawing already on the part's note, and **Find and add…**, which searches the drawing folders on this computer by the part number. The file stays where it is; the note records its folder, path, revision and SHA-256.

**Critical to the markup**

| Field | Required | What to enter |
| --- | --- | --- |
| Copy to mark up |  | Shown by the tool (read only). |
| Markup tool | Yes | Choose: Inkling, Other markup tool. A previously stored non-empty value may also be displayed. Default: Inkling. |
| Marked-up file | Yes | Link to the marked-up file. |
| Sheets marked |  | For example sheets 1 and 3. |

**Supporting details**

| Field | Required | What to enter |
| --- | --- | --- |
| Copy format |  | Choose: PDF, PNG, JPEG. A previously stored non-empty value may also be displayed. Default: PDF. |
| Stamp |  | For reference: Revision note label and provenance record; page stamp not yet automated |
| If the drawing is revised first |  | For reference: The redline is flagged for a re-check against the new rev |

**Milestone:** Refer to the active four-stage instructions above. Historical fields are retained without implying authorization.

## 4. Describe the deviations

**Who:** Redline author. · **Process step:** Not in EA yet

**Goal:** List every change on the markup so others can act on it without the picture.

**Questions to answer**

- Summarise the redline in a sentence.
- Does it affect form, fit or function?
- Does it apply to this build or lot only, until the drawing is revised, or permanently?
- For each item: zone, type, what changes, from, to.

**Critical to the deviation**

Scope and whether it touches form, fit or function

| Field | Required | What to enter |
| --- | --- | --- |
| Summary of the redline | Yes | What is being marked up, and why? |
| Affects form, fit or function |  | Choose: No, Yes, Review needed. A previously stored non-empty value may also be displayed. Default: Review needed. |
| Applies to |  | Choose: This build or lot only, Until incorporated, Until a date. A previously stored non-empty value may also be displayed. Default: This build or lot only. |
| Lot, serial range or quantity |  | Lot or serial range. |

**Table: Deviation items**

Type includes Material, Color and Finish for mechanical drawings.

Starts empty.

Add row or × to remove a row from this work record only (not the source element or BOM).

Columns: # (editable; free text); Sheet and zone (editable; free text); Type (editable; choose: — (not selected) / Dimension / Tolerance / Note / Material / Color / Finish / BOM or part number / Title block / Other; new row defaults to — (not selected); current stored value (including an empty value) may also appear); What changes (editable; free text); From (editable; free text); To (editable; free text).

**Milestone:** Refer to the active four-stage instructions above. Historical fields are retained without implying authorization.

## 5. Send it out

**Who:** Redline author; approver signs off. · **Process step:** Not in EA yet

**Goal:** Historical only: controlled issue and distribution are held.

**Questions to answer**

- Who approves, and what is the decision?
- Who receives it (supplier, production, contract manufacturer), by what method, and when?

**Critical to sending**

| Field | Required | What to enter |
| --- | --- | --- |
| Approver | Yes | Approver. |
| Approval decision |  | Choose: Pending, Approved, Rejected. A previously stored non-empty value may also be displayed. Default: Pending. |
| Sent to | Yes | Choose: — (not selected), Supplier, Manufacturing, Internal team. A previously stored non-empty value may also be displayed. Default: — (not selected). |
| Recipient |  | Recipient. |

**Supporting details**

| Field | Required | What to enter |
| --- | --- | --- |
| Method |  | Choose: Email, Supplier portal, Shared folder. A previously stored non-empty value may also be displayed. Default: Email. |
| Date sent |  | A real date, YYYY-MM-DD. It cannot be in the future. |
| Sent status |  | For reference: Not sent yet |

**Milestone:** Refer to the active four-stage instructions above. Historical fields are retained without implying authorization.

## 6. Add to the deviation list

**Who:** The tool creates the entries; the owner sees them through. · **Process step:** Not in EA yet

**Goal:** Record a responsible owner and review date; no automatic deviation-list write.

**Questions to answer**

- Who owns it until it is closed?
- By when must it be reviewed?
- Planned disposition: incorporate, cancel or undecided?
- Notify the team?

**Table: Entries created**

Computed from sections 1 to 3.

Starts empty.

Add row or × to remove a row from this work record only (not the source element or BOM).

Columns: Deviation (editable; free text); Drawing and rev (editable; free text); Items (editable; free text); Applies to (editable; free text); Status (editable; free text).

**Critical to follow-up**

| Field | Required | What to enter |
| --- | --- | --- |
| Owner | Yes | Who sees it through. |
| Review by | Yes | A real date, YYYY-MM-DD. |
| Planned disposition |  | Choose: Undecided, Incorporate (start a change), Cancel. A previously stored non-empty value may also be displayed. Default: Undecided. |
| Linked change |  | For reference: None yet |

**Supporting details**

| Field | Required | What to enter |
| --- | --- | --- |
| Notify the team |  | Choose: Yes, No. A previously stored non-empty value may also be displayed. Default: Yes. |

**Milestone:** Refer to the active four-stage instructions above. Historical fields are retained without implying authorization.

## 7. Incorporate or cancel

**Who:** The team, at the deviation review. This section is done later. · **Process step:** Not in EA yet

**Goal:** Historical only: controlled item disposition is held.

**Questions to answer**

- For each item: incorporate or cancel, why, and by whom?
- Who reviewed, and when?

**Table: Decisions**

One per deviation item.

Starts empty.

Add row or × to remove a row from this work record only (not the source element or BOM).

Columns: Deviation item (editable; free text); Decision (editable; choose: Undecided / Incorporate / Cancel / Keep open; new row defaults to Undecided; current stored value (including an empty value) may also appear); Reason or linked change (editable; free text); Decided by (editable; free text).

**Critical to the decision**

| Field | Required | What to enter |
| --- | --- | --- |
| Sections submitted |  | Shown by the tool (read only). |
| Reviewer | Yes | Reviewer. |
| Review date | Yes | A real date, YYYY-MM-DD. It cannot be in the future. |
| What happens next |  | For reference: Incorporated items open a change from the change form |

**Milestone:** Refer to the active four-stage instructions above. Historical fields are retained without implying authorization.

## 8. Files and evidence

**Who:** The tool writes the flow record when you submit a section. · **Process step:** Evidence of work

**Goal:** See what this flow is for in files, and where its record is kept.

**Questions to answer**

- Which of the listed files does your change need? Use the appropriate controlled process; the file list is informational and does not create the files.

**Table: Files this flow creates or edits**

CAD files stay in PDM.

Listed by the flow; read only.

Read only.

Columns: File (read only); Action (read only); Format (read only); Location (read only).

**Done when:** Nothing to submit here. All required non-deferred sections must be current to complete the flow record.

## When you get stuck

- **Submitted will not tick:** the hint beside it lists the empty required fields.
- **A table is empty:** the tool found nothing in the model for the selected note. Check you selected the right note, or add the rows by hand.
- **Wrong note:** close the flow and start again on the right note; a flow keeps the note it started on.
- **Someone else's flow on the same element:** open it from the warning and agree who goes first.
