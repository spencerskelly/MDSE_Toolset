---
mdseGuide: ISS
flow: "Issue"
generatedBy: mdse-workbench flow guide
---

# Issue flow — how to complete it

> Written by the MDSE Workbench from the flow definition, so the fields below match the form. The Workbench replaces this note when it changes; to keep your own version, delete the `generatedBy` line.

## What this flow is for

Record a problem against an element, decide the resolution and track it to closure.

**Start it on:** Element the issue is on.

Select the element the problem is on (part, function, requirement, any model note), then Flow → Issue → Start work.

**You are finished when:** All required sections are current and the intended issue status is recorded. A Closed selection is not proof that a separate issue note was closed.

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
| Where it was found | Choose: — (not selected), Design review, Test, Production, Field, Supplier. Initially: — (not selected). |
| Issue title | One line. |
| Description | What happens, and what was expected? |
| How to reproduce | Steps, setup, firmware and hardware versions. |
| Found in build or lot | Build or lot. |
| Evidence file or link | Picture, log or report. |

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
| 2 | Identify the element | Anyone who finds a problem. | Where it was found |
| 3 | Describe the issue | Whoever found it. | Issue title, Severity, Lifecycle risk, Description |
| 4 | Resolution | Element owner, with Systems if form, fit or function is touched. | Resolution, What will be done, Resolution owner |
| 5 | Status and close | Issue owner. | Nothing required |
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
| Part of ECO |  | Choose: — (not selected), Add to an existing ECO, Start a new ECO, Standalone (no ECO). A previously stored non-empty value may also be displayed. Default: — (not selected). |
| ECO number |  | Required when Part of ECO is Add to an existing ECO. ECO number. |
| Raised by |  | Name. |

**Done when:** Reason type and Reason statement are filled in. Tick Submitted when checked; submission records work evidence, not approval.

## 2. Identify the element

**Who:** Anyone who finds a problem. · **Process step:** Issue

**Goal:** Attach the issue to the right element and check it is not already reported.

*On the form:* Pick the element the issue is about: a part, a requirement, firmware, a test. The tool shows its class and rev, and the issues already open against it, so the same issue is not logged twice. Changing the element reloads the form.

**Questions to answer**

- Where was it found: design review, test, production, field, supplier, other?
- Is it already in the open issues listed for this element?

**Critical to the issue**

What element, at which rev, found where

| Field | Required | What to enter |
| --- | --- | --- |
| Element class |  | Shown by the tool (read only). |
| Element rev |  | Shown by the tool (read only). |
| Where it was found | Yes | Choose: — (not selected), Design review, Test, Production, Field, Supplier. A previously stored non-empty value may also be displayed. Default: — (not selected). |

**Supporting details**

| Field | Required | What to enter |
| --- | --- | --- |
| Element owner |  | Shown by the tool (read only). |
| Where used |  | Shown by the tool (read only). |

**Table: Issues already open on this element**

From the issue list.

Filled from the vault: open Issue notes that link the selected element.

Add row or × to remove a row from this work record only (not the source element or BOM).

Columns: Issue (read only); Title (read only); Severity (read only); Status (read only).

**Done when:** the questions above are answered and every required field is filled. Tick Submitted.

## 3. Describe the issue

**Who:** Whoever found it. · **Process step:** Issue

**Goal:** Describe it so someone else could reproduce it.

*On the form:* What is wrong, how bad it is, and what it puts at risk. Add the pictures or logs that show it.

**Questions to answer**

- Short title?
- Severity and lifecycle risk?
- What happens, and what was expected?
- How to reproduce, which build or lot, which evidence file or link, who found it?

**Critical to the issue**

Enough for someone else to find it again

| Field | Required | What to enter |
| --- | --- | --- |
| Issue title | Yes | One line. |
| Severity | Yes | Choose: — (not selected), Critical, Major, Minor. A previously stored non-empty value may also be displayed. Default: — (not selected). |
| Lifecycle risk | Yes | Choose: — (not selected), Safety, Compliance, Quality, Reliability, Schedule, Supportability. A previously stored non-empty value may also be displayed. Default: — (not selected). |
| Description | Yes | What happens, and what was expected? |
| How to reproduce |  | Steps, setup, firmware and hardware versions. |

**Supporting details**

| Field | Required | What to enter |
| --- | --- | --- |
| Found in build or lot |  | Build or lot. |
| Evidence file or link |  | Picture, log or report. |
| Found by |  | Name. |

**Done when:** the questions above are answered and every required field is filled. Tick Submitted.

## 4. Resolution

**Who:** Element owner, with Systems if form, fit or function is touched. · **Process step:** Issue

**Goal:** Decide what will be done and who does it.

*On the form:* Record what will be done about it. A resolution that needs work starts the flows listed below, so the work is linked back to this issue.

**Questions to answer**

- Resolution type: change, deviation, use as is, rework, no fault found, other?
- What will be done, by whom, by when?
- Does the fix need verification?
- Which follow-up flows are needed (Change, Redline, Test plan…)?

**Critical to the resolution**

| Field | Required | What to enter |
| --- | --- | --- |
| Resolution | Yes | Choose: — (not selected), Fix the design, Workaround, Accept as is, Defer, Not an issue. A previously stored non-empty value may also be displayed. Default: — (not selected). |
| What will be done | Yes | The resolution in plain words. |
| Resolution owner | Yes | Name. |
| Target date |  | A real date, YYYY-MM-DD. |
| Needs verification |  | Choose: Yes, No. A previously stored non-empty value may also be displayed. Default: Yes. |

**Table: Flows this resolution starts**

Each one gets its own flow ID.

Starts with template rows; fill the editable columns.

Add row or × to remove a row from this work record only (not the source element or BOM).

Columns: Flow (read only); Needed (editable; choose: Yes / No; new row defaults to Yes; current stored value (including an empty value) may also appear); Flow ID (read only); Why (read only).

**Done when:** the questions above are answered and every required field is filled. Tick Submitted.

## 5. Status and close

**Who:** Issue owner. · **Process step:** Issue

**Goal:** Close the issue with the evidence that it is resolved.

*On the form:* The issue closes when its resolution is done and verified. Closing is a person action; the tool records it.

**Questions to answer**

- Status?
- Resolved in which revision?
- Verified by which test or report?
- Closed on which date?

**Critical to closing**

| Field | Required | What to enter |
| --- | --- | --- |
| Issue status |  | Choose: Open, Resolved, Verified, Closed. A previously stored non-empty value may also be displayed. Default: Open. |
| Resolved in rev |  | Rev. |
| Verified by |  | Test report ID or name. |
| Closed on |  | A real date, YYYY-MM-DD. It cannot be in the future. |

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
