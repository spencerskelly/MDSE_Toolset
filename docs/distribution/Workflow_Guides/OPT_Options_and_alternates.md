---
mdseGuide: OPT
flow: "Options and alternates"
generatedBy: mdse-workbench flow guide
---

# Options and alternates flow — how to complete it

> Written by the MDSE Workbench from the flow definition, so the fields below match the form. The Workbench replaces this note when it changes; to keep your own version, delete the `generatedBy` line.

## What this flow is for

Find, compare and select a substitute part or assembly against the requirements, and record the proposed alternate decision.

**Start it on:** Part or assembly.

Select the part or assembly that needs a substitute, then Flow → Options and alternates → Start work.

**You are finished when:** All three sections show Submitted. The selection is recorded in the flow; a separately authorized engineering change is needed to change the model.

**Existing form — pending individual workflow review.** This guide explains current fields and record actions, not a newly approved process or automated lifecycle authority.

## Request work or start work

- **Start work:** select the matching engineering element when applicable; confirm the actual identity, PN and revision. **Request work:** submit the outcome/why, optional PN, revision, part wording, needed-by date, and intended engineer (Unassigned or a registered author). These are search/context hints only, never authoritative facts.
- **Urgency:** Routine / Time-sensitive / Urgent. Default Routine; a reason is required for elevated urgency.
- **My work:** open your saved records, local drafts and requests. Review the original submitted intent and explicitly choose the actual target. Search by PN, revision or description; Open note in tab, Use as requested target, Submit request or leave without submitting. An original request remains immutable; compatible fields seed editable working inputs. Do not create competing work for an already linked request.

**Additional details (optional request inputs)**

| Field | Options / input |
| --- | --- |
| Reason type | Choose: — (not selected), Requirement change, Issue or defect, Test result, Customer or field feedback, Supplier or sourcing, Regulatory or compliance, Obsolescence, Process improvement, Other. Initially: — (not selected). |
| Source reference | Issue, requirement, redline or test ID. |
| Substitute applies to | Choose: All uses, One assembly only, One build or lot only. Initially: All uses. |

## How every flow works

- **Open:** choose a work type and flow from Workbench → Flow, then Start work or Request work. Reopen a saved record or local draft from My work. Use Open note in tab, where-used and applicable BOM when element context is available.
- **Sections:** click titles, Expand all or Collapse all. Fields marked * are required when visible. Fields filled from the selected note show their old value when changed. Read-only fields are automatic; other non-required inputs are optional unless a separate gate requires them.
- **Submitted:** check the current visible information. If required fields are unavailable, explicitly Defer for review (where offered); review and clear deferral before completion. A later edit makes submission stale; submit again after checking. Submission records work, not lifecycle approval.
- **Saving:** each submit saves the flow record in `_ops/Flows`. Edits between submits are kept locally. Open record to inspect the stored record. Undo when offered follows the guarded writer. Do not edit authoritative notes through form inputs.
- **Other open flows:** consult their owners before working on the same element. Other-author records are not permission to change their work.
- **Close flow** leaves the record as saved. **?** opens this guide.

## Sections at a glance

| # | Section | Who | Required before you can submit |
| --- | --- | --- | --- |
| 1 | Driving reason | Whoever starts the flow. | Reason type, Reason statement |
| 2 | What needs a substitute | Whoever needs another part or assembly. | Nothing required |
| 3 | Candidates and specs | Engineer proposing the substitute. | Nothing required |
| 4 | Select | Engineer; approver signs off in Review and approve. | Selected, Why this one |
| 5 | Files and evidence | The tool writes the flow record when you submit a section. | No Submitted box |

## 1. Driving reason

**Who:** Whoever starts the flow. · **Process step:** Required for every flow

**Goal:** Record why this work is being done, so every reviewer, the ECO and the ECN carry the same reason.

*On the form:* Every flow starts with why. The reason is kept with the evidence and carried into the ECO and the ECN.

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

**Done when:** Reason type and Reason statement are filled in. Tick Submitted when checked; submission records work evidence, not approval.

## 2. What needs a substitute

**Who:** Whoever needs another part or assembly. · **Process step:** Options

**Goal:** Know what the substitute must meet before looking at candidates.

*On the form:* Pick the part or assembly in question. The tool lists where it is used and the requirements any substitute must meet, so candidates are judged against the same list. Changing the part reloads the form.

**Questions to answer**

- Lifecycle and where used (shown)?
- Which requirements must a substitute meet (filled from the model)?
- Does it apply to all uses, one assembly, or one build or lot?

**Critical to the selection**

What is being replaced, and what is true of it today

| Field | Required | What to enter |
| --- | --- | --- |
| Element |  | Shown by the tool (read only). |
| Lifecycle |  | Shown by the tool (read only). |
| Where used |  | Shown by the tool (read only). |

**Supporting details**

| Field | Required | What to enter |
| --- | --- | --- |
| Alternates on record |  | Shown by the tool (read only). |
| Substitute applies to |  | Choose: All uses, One assembly only, One build or lot only. A previously stored non-empty value may also be displayed. Default: All uses. |

**Table: Requirements a substitute must meet**

Traced from the part’s requirements.

Filled from the model: the requirements linked to the selected element.

Add row or × to remove a row from this work record only (not the source element or BOM).

Columns: Requirement (read only); Requirement text (read only); Needed value (read only); Subtype (read only).

**Done when:** the questions above are answered and every required field is filled. Tick Submitted.

## 3. Candidates and specs

**Who:** Engineer proposing the substitute. · **Process step:** Options

**Goal:** List the candidates and compare them on the specs that matter.

*On the form:* List each candidate and compare its specs with what is needed and with the current part.

**Questions to answer**

- For each candidate: name, type, does it meet the requirements, form-fit-function status, notes?
- For each spec: what is needed, the current part's value, and each candidate's value?

**Table: Candidates**

A candidate can be a part or an assembly.

Starts empty.

Add row or × to remove a row from this work record only (not the source element or BOM).

Columns: Candidate (editable; free text); Type (editable; choose: — (not selected) / Part / Assembly; new row defaults to — (not selected); current stored value (including an empty value) may also appear); Meets requirements (editable; choose: — (not selected) / Yes / Partly / No; new row defaults to — (not selected); current stored value (including an empty value) may also appear); Same form, fit, function (editable; choose: — (not selected) / Yes / Partly / No; new row defaults to — (not selected); current stored value (including an empty value) may also appear); Notes (editable; free text).

**Table: Spec comparison**

Candidate A and B are the first two rows above.

Starts empty.

Add row or × to remove a row from this work record only (not the source element or BOM).

Columns: Spec (editable; free text); Needed (editable; free text); Current part (editable; free text); Candidate A (editable; free text); Candidate B (editable; free text).

**Done when:** the questions above are answered and every required field is filled. Tick Submitted.

## 4. Select

**Who:** Engineer; approver signs off in Review and approve. · **Process step:** Options

**Goal:** Choose and justify.

*On the form:* Choose one candidate and say why. The choice is recorded as an approved alternate and can start a Change or New part flow.

**Questions to answer**

- Which candidate (or keep the current part)?
- What decided it?
- Record it as an approved alternate?
- What starts next: a Change flow, a New part flow, or nothing yet?

**Critical to the selection**

| Field | Required | What to enter |
| --- | --- | --- |
| Selected | Yes | Choose: — (not selected), Keep the current part. Also offers values from this flow’s cand:name rows. A previously stored non-empty value may also be displayed. Default: — (not selected). |
| Why this one | Yes | What decided it? |
| Record as approved alternate |  | Choose: Yes, No. A previously stored non-empty value may also be displayed. Default: Yes. |
| Starts |  | Choose: Change flow, New part flow, Nothing yet. A previously stored non-empty value may also be displayed. Default: Change flow. |

**Done when:** the questions above are answered and every required field is filled. Tick Submitted.

## 5. Files and evidence

**Who:** The tool writes the flow record when you submit a section. · **Process step:** Evidence of work

**Goal:** See what this flow is for in files, and where its record is kept.

*On the form:* Submitted sections are saved as the evidence of work in _ops/Flows. The files below are what this flow is for; in this version the tool writes only the flow record, and you make the other changes with the Edit lens or by hand.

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
