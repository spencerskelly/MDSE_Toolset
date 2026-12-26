---
mdseGuide: REV
flow: "Review and approve"
generatedBy: mdse-workbench flow guide
---

# Review and approve flow — how to complete it

> Written by the MDSE Workbench from the flow definition, so the fields below match the form. The Workbench replaces this note when it changes; to keep your own version, delete the `generatedBy` line.

## What this flow is for

Review an exact submitted Change proposal and record one independent, pinned local recommendation. Authorization and release remain held.

**Start it on:** Submitted Change proposal.

Flow → Review and approve → Start work; select an existing pinned CHG proposal, use Start review of this exact proposal on another author’s saved Change record, or start the same task from Request Review. No ECO or selected part is required at intake.

**You are finished when:** Record pinned recommendation creates one immutable REV record, still open. The proposal, original request, target and scope stay unchanged. No local record authorizes implementation, ECO, release, ERP or publication.

**Owner-reviewed proposal recommendation candidate.** All legacy sections below are historical only; provider authorization is held.

- The active task is proposal-first. Select an available submitted CHG from the recent list or enter the exact path; Open proposal, Open target note in tab, where-used and BOM inspect without changing the task. Read-only historical ECO-first form fields below are retained for compatibility, not editable or submit-able.
- Inspect proposal author, proposed owner, exact identity/revision/control, original request, route, FFF, compatibility, effectivity, prior and proposed revision, scope, impacted occurrences and exclusion rationale, source dispositions, linked requirements/verification, operations/ERP, documents and concurrency. Open notes and sources by exact path. SHA-256 is integrity evidence, not authenticity; no external file bytes or past test outcomes are verified by this review.
- Reviewing as: — (not selected), Independent critique, Engineering owner (only if exact assigned local author code), Discipline: [needed CHG discipline with exact assigned author code]. Typed names and unassigned roles are hints only; clarify assignment with owner. Self-review is blocked; one recommendation per reviewer/role on the exact proposal; conflicting records require fresh proposal/coordination.
- Evidence reviewed: — (not selected), Yes, Partly, No. Recommendation: — (not selected), Recommend authorization, Return for changes, Reject proposal, Hold. Default none. Enter review rationale/findings for every choice. Recommend authorization requires full evidence review and explicitly assigned local role. Independent critique may return/reject/hold as local advice only. No outcome is an authorization or lifecycle transition.
- Save local draft and resume My work; Record pinned recommendation rechecks proposal bytes, target and all current captured scope and source evidence. Missing/stale/ambiguous sources, wrong assigned recipient, duplicates or changed source hold. Submitted records open read-only; preserve rejection/return/hold and create fresh proposal for changed scope. No overwrite or retrigger.
- Owner and only impacted discipline reviewers are required, with independent authenticated approval; author cannot self-approve. Local code does not establish identity, role permission or quorum. Authorization to implement, release readiness approval on actual diff, protected merge, external system handoff and document-only/no-change closure are separately evidenced and not enabled here.

## Request work or start work

- **Start work:** select the matching engineering element when applicable; confirm the actual identity, PN and revision. **Request work:** submit the outcome/why, optional PN, revision, part wording, needed-by date, and intended engineer (Unassigned or a registered author). These are search/context hints only, never authoritative facts.
- **Urgency:** Routine / Time-sensitive / Urgent. Default Routine; a reason is required for elevated urgency.
- **My work:** open your saved records, local drafts and requests. Review the original submitted intent and explicitly choose the actual target. Search by PN, revision or description; Open note in tab, Use as requested target, Submit request or leave without submitting. An original request remains immutable; compatible fields seed editable working inputs. Do not create competing work for an already linked request.

**Additional details (optional request inputs)**

| Field | Options / input |
| --- | --- |
| Reason type | Choose: — (not selected), Requirement change, Issue or defect, Test result, Customer or field feedback, Supplier or sourcing, Regulatory or compliance, Obsolescence, Process improvement, Other. Initially: — (not selected). |
| Source reference | Issue, requirement, redline or test ID. |

## How this review task works

Use the active instructions above. Open saved record, Save local draft, Record pinned recommendation, Close flow, and ? guide. Start fresh after stale or conflicting scope. Legacy fields below describe preserved records only; their former options do not authorize anything.

## Sections at a glance

| # | Section | Who | Required before you can submit |
| --- | --- | --- | --- |
| 1 | Driving reason | Whoever starts the flow. | Held — historical only |
| 2 | Select the effort | Approvers and change owners. | Held — historical only |
| 3 | Review the details | Each approver, for their function. | Held — historical only |
| 4 | Approve | Each function named on the ECO. | Held — historical only |
| 5 | Files and evidence | The tool writes the flow record when you submit a section. | Held — historical only |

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

**Historical fields only:** the active task uses the pinned recommendation action above; no legacy section submission or local approval.

## 2. Select the effort

**Who:** Approvers and change owners. · **Process step:** Review

**Goal:** Confirm you are reviewing the right effort and see everything in it.

**Questions to answer**

- Is this the right ECO (reason, owner, opened date)?
- Which flows belong to it, and are their sections submitted?

**Critical to the review**

What is being approved, and why

| Field | Required | What to enter |
| --- | --- | --- |
| Driving reason |  | Shown by the tool (read only). |
| Phase |  | Shown by the tool (read only). |
| Flows |  | Shown by the tool (read only). |

**Supporting details**

| Field | Required | What to enter |
| --- | --- | --- |
| Title |  | Shown by the tool (read only). |
| Change owner |  | Shown by the tool (read only). |
| Opened |  | Shown by the tool (read only). |

**Table: Flows in this effort**

Open any flow by its flow ID or GUID.

Filled from the flow records that name this ECO in Driving reason.

Add row or × to remove a row from this work record only (not the source element or BOM).

Columns: Flow (read only); Flow ID (read only); Status (read only); Sections submitted (read only).

**Historical fields only:** the active task uses the pinned recommendation action above; no legacy section submission or local approval.

## 3. Review the details

**Who:** Each approver, for their function. · **Process step:** Review

**Goal:** Read the evidence for your function before deciding.

**Questions to answer**

- What changes (item, from, to, what)?
- What is still open, and who owns it?
- Have you reviewed the evidence? As which role?

**Table: What changed**

From the submitted sections.

Starts empty.

Add row or × to remove a row from this work record only (not the source element or BOM).

Columns: Item (editable; free text); From (editable; free text); To (editable; free text); Change (editable; free text).

**Table: Still open in the flows**

Not yet submitted.

Starts empty.

Add row or × to remove a row from this work record only (not the source element or BOM).

Columns: Open item (editable; free text); Owner (editable; free text).

**Critical to the review**

| Field | Required | What to enter |
| --- | --- | --- |
| I reviewed the evidence | Yes | Choose: — (not selected), Yes, Partly, No. A previously stored non-empty value may also be displayed. Default: — (not selected). |
| Reviewing as | Yes | Choose: — (not selected), Mechanical, Electrical, Systems, Validation, Software, Product, Manufacturing. A previously stored non-empty value may also be displayed. Default: — (not selected). |

**Historical fields only:** the active task uses the pinned recommendation action above; no legacy section submission or local approval.

## 4. Approve

**Who:** Each function named on the ECO. · **Process step:** Review

**Goal:** Record each function's decision.

**Questions to answer**

- For each function: who, decision, note?
- Overall decision, conditions, date?

**Table: Approvals by function**

Change the decision for your function.

Starts with template rows; fill the editable columns.

Add row or × to remove a row from this work record only (not the source element or BOM).

Columns: Function (read only); Approver (editable; free text); Decision (editable; choose: Pending / Approve / Approve with comments / Reject; new row defaults to Pending; current stored value (including an empty value) may also appear); Comment (editable; free text).

**Critical to the decision**

| Field | Required | What to enter |
| --- | --- | --- |
| Overall decision |  | Choose: Pending, Approve, Approve with comments, Reject. A previously stored non-empty value may also be displayed. Default: Pending. |
| Conditions or comments |  | Anything that must be done before release. |
| Decision date |  | A real date, YYYY-MM-DD. |

**Historical fields only:** the active task uses the pinned recommendation action above; no legacy section submission or local approval.

## 5. Files and evidence

**Who:** The tool writes the flow record when you submit a section. · **Process step:** Evidence of work

**Goal:** See what this flow is for in files, and where its record is kept.

**Questions to answer**

- Which of the listed files does your change need? Use the appropriate controlled process; the file list is informational and does not create the files.

**Table: Files this flow creates or edits**

CAD files stay in PDM.

Listed by the flow; read only.

Read only.

Columns: File (read only); Action (read only); Format (read only); Location (read only).

**Historical fields only:** the active task uses the pinned recommendation action above; no legacy section submission or local approval.

## When you get stuck

- **Submitted will not tick:** the hint beside it lists the empty required fields.
- **A table is empty:** the tool found nothing in the model for the selected note. Check you selected the right note, or add the rows by hand.
- **Wrong note:** close the flow and start again on the right note; a flow keeps the note it started on.
- **Someone else's flow on the same element:** open it from the warning and agree who goes first.
