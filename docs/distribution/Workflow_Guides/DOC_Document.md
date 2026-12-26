---
mdseGuide: DOC
flow: "Document"
generatedBy: mdse-workbench flow guide
---

# Document flow — how to complete it

> Written by the MDSE Workbench from the flow definition, so the fields below match the form. The Workbench replaces this note when it changes; to keep your own version, delete the `generatedBy` line.

## What this flow is for

Find the documentation a change affects, decide what changes, and draft the new and revised documents.

**Start it on:** Element, document or ECO note.

Select the element, document or ECO note, then Flow → Document → Start work. Use Standalone (no ECO) for independent documentation; an ECO is required when changing controlled design/baseline.

**You are finished when:** All required sections are current and draft links are recorded. This is not publication, release, retirement or deletion authority.

**Owner-reviewed direction — draft planning increment.** Independent documentation does not require an ECO; controlled engineering baseline changes do. Submission is planning evidence only.

## Request work or start work

- **Start work:** select the matching engineering element when applicable; confirm the actual identity, PN and revision. **Request work:** submit the outcome/why, optional PN, revision, part wording, needed-by date, and intended engineer (Unassigned or a registered author). These are search/context hints only, never authoritative facts.
- **Urgency:** Routine / Time-sensitive / Urgent. Default Routine; a reason is required for elevated urgency.
- **My work:** open your saved records, local drafts and requests. Review the original submitted intent and explicitly choose the actual target. Search by PN, revision or description; Open note in tab, Use as requested target, Submit request or leave without submitting. An original request remains immutable; compatible fields seed editable working inputs. Do not create competing work for an already linked request.

**Additional details (optional request inputs)**

| Field | Options / input |
| --- | --- |
| Reason type | Choose: — (not selected), Requirement change, Issue or defect, Test result, Customer or field feedback, Supplier or sourcing, Regulatory or compliance, Obsolescence, Process improvement, Other. Initially: — (not selected). |
| Source reference | Issue, requirement, redline or test ID. |
| What in the change affects the documents | In a sentence or two. |
| Needed by | Choose: — (not selected), Before release, At release, After release, Independent document release. Initially: — (not selected). |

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
| 2 | Find the documentation | Anyone responsible for documentation; Product owns the service manual. | Nothing required |
| 3 | Decide what changes | Document owners. | What in the change affects the documents, Needed by |
| 4 | New and revised documents | Document owners. | Nothing required |
| 5 | Draft and link | Document owners. | Draft location, Released with |
| 6 | Files and evidence | The tool writes the flow record when you submit a section. | No Submitted box |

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
| Part of ECO |  | Choose: — (not selected), Add to an existing ECO, Start a new ECO, Standalone (no ECO). A previously stored non-empty value may also be displayed. Default for new DOC work: Standalone (no ECO). |
| ECO number |  | Required when Part of ECO is Add to an existing ECO. ECO number. |
| Raised by |  | Name. |

**Done when:** Reason type and Reason statement are filled in. Tick Submitted when checked; submission records work evidence, not approval.

## 2. Find the documentation

**Who:** Anyone responsible for documentation; Product owns the service manual. · **Process step:** Document

**Goal:** Find the documents the change touches.

*On the form:* Inspect the recorded document links in the selected scope. Search mapped sources separately to find missing documents. A link is not proof of current or released status.

**Questions to answer**

- Which source links are recorded? Which updates or retirements have you planned? Discover missing documents via collection or Find and add.
- Who owns the documentation for this change?

**Critical to the documentation**

What the change touches

| Field | Required | What to enter |
| --- | --- | --- |
| Documents found |  | Shown by the tool (read only). |
| Planned updates or retirements |  | Shown by the tool (read only). |

**Supporting details**

| Field | Required | What to enter |
| --- | --- | --- |
| Effort title |  | Shown by the tool (read only). |
| Documentation owner |  | Name. |

**Done when:** the questions above are answered and every required field is filled. Tick Submitted.

## 3. Decide what changes

**Who:** Document owners. · **Process step:** Document

**Goal:** Decide, document by document, what to do.

*On the form:* For each existing document, decide whether it changes. CAD and drawing files stay in PDM; the tool keeps the link and rev only.

**Questions to answer**

- For each existing document: action (revise, retire, no change)?
- What in the change affects the documents?
- When are they needed?

**Table: Existing documents**

Set the action for each.

Starts empty.

Add row or × to remove a row from this work record only (not the source element or BOM).

Columns: Document (editable; free text); Type (editable; free text); Rev (editable; free text); Where it lives (editable; free text); Action (editable; choose: — (not selected) / No change / Update / Retire / Not sure; new row defaults to — (not selected); current stored value (including an empty value) may also appear).

**Critical to the change**

| Field | Required | What to enter |
| --- | --- | --- |
| What in the change affects the documents | Yes | In a sentence or two. |
| Needed by | Yes | Choose: — (not selected), Before release, At release, After release, Independent document release. A previously stored non-empty value may also be displayed. Default: — (not selected). |

**Done when:** the questions above are answered and every required field is filled. Tick Submitted.

## 4. New and revised documents

**Who:** Document owners. · **Process step:** Document

**Goal:** List every new or revised document with an owner.

*On the form:* List each document to write or revise, with its owner and a one-line change summary. These are the rows the ECN lists as documents changed.

**Questions to answer**

- For each: name, type, action, owner, summary of the change?

**Table: Documents to create or revise**

Record planned drafts in their owning SharePoint or PDM location; this form does not create them.

Starts empty.

Add row or × to remove a row from this work record only (not the source element or BOM).

Columns: Document (editable; free text); Type (editable; choose: — (not selected) / Drawing / Work instruction / Test procedure / Datasheet / Service manual / User manual / Release notes / Label; new row defaults to — (not selected); current stored value (including an empty value) may also appear); Action (editable; choose: — (not selected) / New / Revise; new row defaults to — (not selected); current stored value (including an empty value) may also appear); Owner (editable; free text); Change summary (editable; free text).

**Done when:** the questions above are answered and every required field is filled. Tick Submitted.

## 5. Draft and link

**Who:** Document owners. · **Process step:** Document

**Goal:** Put the drafts where reviewers will find them.

*On the form:* Where each draft lives, and how it will be released.

**Questions to answer**

- Where are the drafts?
- Released with this ECO or independently? This records intent only.
- Notes for the reviewer?

**Critical to release**

| Field | Required | What to enter |
| --- | --- | --- |
| Draft location | Yes | Link or vault path. |
| Released with | Yes | Choose: — (not selected), The ECO, Its own release. A previously stored non-empty value may also be displayed. Default: — (not selected). |
| Notes for the reviewer |  | Free text. |

**Done when:** the questions above are answered and every required field is filled. Tick Submitted.

## 6. Files and evidence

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
