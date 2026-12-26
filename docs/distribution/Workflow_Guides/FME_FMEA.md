---
mdseGuide: FME
flow: "FMEA"
generatedBy: mdse-workbench flow guide
---

# FMEA flow — how to complete it

> Written by the MDSE Workbench from the flow definition, so the fields below match the form. The Workbench replaces this note when it changes; to keep your own version, delete the `generatedBy` line.

## What this flow is for

Prepare one native Failure Mode proposal; no computed or accepted risk.

**Start it on:** Exact engineering element or existing definition.

Select exact affected element or existing Failure Mode; choose FMEA, Start work or Request work.

**You are finished when:** Record review handoff; optional first additive local Draft Failure Mode encoding. No acceptance, scoring or automatic mitigation.

**Reusable definition proposal.** First additive Procedure or existing Requirement wording may be separately reviewed/applied on guarded desktop; no native note creation or authorization.

- Record intended function, failure, cause, effects, prevention/detection controls, evidence, unrated concern and proposed mitigation. Owner selected unrated FMEA for this pilot. Choose Unrated — review pending. Earlier rated records are retained read-only; do not erase rating fields or treat them as approved. Start a fresh unrated proposal. No S/O/D or AP assertion is accepted for new submissions. No embedded tables, RPN calculation, verification of the lookup, risk acceptance or FMEA-MSR. Explicit unknown/none is not evidence. Use exact references; explicitly select the affected subject from active references in Define scope for native encoding. Existing plain unrevisioned Draft Failure Mode only: save checked sections, choose Review native draft definition, preview exact content; guarded desktop Apply and Undo only. Existing structured or suspected historical rated source is held for review. Keep prior prose and source bytes. No relationship creation. Source and risk scale decisions remain separate. Use Prepare Specify proposal or Prepare Change proposal for controlled changes. Save all checked sections. In the matching workflow on the exact nonpart note, inspect the saved handoff, UID/class/status/hash, owner and separate physical part references; no fabricated PN/CL1/CL2. Controlled submission is held.

## Request work or start work

- **Start work:** select the matching engineering element when applicable; confirm the actual identity, PN and revision. **Request work:** submit the outcome/why, optional PN, revision, part wording, needed-by date, and intended engineer (Unassigned or a registered author). These are search/context hints only, never authoritative facts.
- **Urgency:** Routine / Time-sensitive / Urgent. Default Routine; a reason is required for elevated urgency.
- **My work:** open your saved records, local drafts and requests. Review the original submitted intent and explicitly choose the actual target. Search by PN, revision or description; Open note in tab, Use as requested target, Submit request or leave without submitting. An original request remains immutable; compatible fields seed editable working inputs. Do not create competing work for an already linked request.

**Additional details (optional request inputs)**

| Field | Options / input |
| --- | --- |
| Reason type | Choose: — (not selected), Requirement change, Issue or defect, Test result, Customer or field feedback, Supplier or sourcing, Regulatory or compliance, Obsolescence, Process improvement, Other. Initially: — (not selected). |
| Source reference | Issue, requirement, redline or test ID. |
| Action | Choose: — (not selected), New definition, Revise existing definition, Review existing definition. Initially: — (not selected). |
| Definition name | Free text. |
| Applicable configuration / revision / state | Free text. |
| Failure mode description | Free text. |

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
| 2 | Define scope | Engineer | Action, Definition name, Applicable configuration / revision / state, Scope and applicability rationale |
| 3 | Define reusable content | Engineer | Intended function / condition, Failure mode description, Cause(s) or explicit unknown, Local and end effects or explicit unknown, Current prevention controls or explicit unknown / none, Current detection controls or explicit unknown / none, Evidence and limitations, Engineer-described risk concern / unknown, Risk assessment basis, Proposed mitigation or rationale for further review, Proposed affected element / requirement / verification intent, Approved handbook edition, applicable table and policy/source reference (rated DFMEA/PFMEA only), Severity (manual) (rated DFMEA/PFMEA only), Severity evidence / rationale (rated DFMEA/PFMEA only), Occurrence (manual) (rated DFMEA/PFMEA only), Occurrence evidence / rationale (rated DFMEA/PFMEA only), Detection (manual) (rated DFMEA/PFMEA only), Detection evidence / rationale (rated DFMEA/PFMEA only), Action Priority (manual) (rated DFMEA/PFMEA only), Action Priority lookup source / proposed action rationale (rated DFMEA/PFMEA only) |
| 4 | Record review handoff | Engineer; separate reviewer | Proposed owner / reviewer, Open gaps / compatibility and relationship rationale, Next action |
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
| Part of ECO |  | Choose: — (not selected), Add to an existing ECO, Start a new ECO, Standalone (no ECO). A previously stored non-empty value may also be displayed. Default for new FME work: Standalone (no ECO). |
| ECO number |  | Required when Part of ECO is Add to an existing ECO. ECO number. |
| Raised by |  | Name. |

**Done when:** Reason type and Reason statement are filled in. Tick Submitted when checked; submission records work evidence, not approval.

## 2. Define scope

**Who:** Engineer

**Goal:** Identify exact affected element or existing failure mode.

*On the form:* One proposed native definition per work record. For review or revision select the existing exact note.

**Questions to answer**

- What function and configuration?

**Definition** (critical)

| Field | Required | What to enter |
| --- | --- | --- |
| Action | Yes | Choose: — (not selected), New definition, Revise existing definition, Review existing definition. A previously stored non-empty value may also be displayed. Default: — (not selected). |
| Definition name | Yes | Free text. |
| Applicable configuration / revision / state | Yes | Free text. |
| Scope and applicability rationale | Yes | Free text. |

**Table: Exact proposed source references**

Use the catalog to select references. These are proposed context, never native links or proof of coverage. Withdraw stale selections and explicitly select current ones.

Starts empty.

Add row or × to remove a row from this work record only (not the source element or BOM).

Columns: Selection (read only); Type (read only); Exact note (read only); UID (read only); Revision (read only); SHA-256 (read only); Applicability / purpose (editable; free text).

**Done when:** the questions above are answered and every required field is filled. Tick Submitted.

## 3. Define reusable content

**Who:** Engineer

**Goal:** Record risk evidence without scoring.

*On the form:* Record proposed information separately from existing native sources. Unknowns remain explicit; no approval is inferred.

**Questions to answer**

- What cause, effect, controls and mitigation are known or unknown?

**Failure mode proposal** (critical)

| Field | Required | What to enter |
| --- | --- | --- |
| Intended function / condition | Yes | Free text. |
| Failure mode description | Yes | Free text. |
| Cause(s) or explicit unknown | Yes | Free text. |
| Local and end effects or explicit unknown | Yes | Free text. |
| Current prevention controls or explicit unknown / none | Yes | Free text. |
| Current detection controls or explicit unknown / none | Yes | Free text. |
| Evidence and limitations | Yes | Free text. |
| Engineer-described risk concern / unknown | Yes | Free text. |
| Risk assessment basis | Yes | Choose: — (not selected), Unrated — review pending. A previously stored non-empty value may also be displayed. Default: — (not selected). |
| Proposed mitigation or rationale for further review | Yes | Free text. |
| Proposed affected element / requirement / verification intent | Yes | Free text. |

**Manual AIAG-VDA assessment** (critical) — AIAG-VDA DFMEA/PFMEA only.

Historical fields only for retained rated proposals. New pilot submissions are unrated; do not use these fields.

| Field | Required | What to enter |
| --- | --- | --- |
| Approved handbook edition, applicable table and policy/source reference | Yes | Free text. |
| Severity (manual) | Yes | Choose: — (not selected), 1, 2, 3, 4, 5, 6, 7, 8, 9, 10. A previously stored non-empty value may also be displayed. Default: — (not selected). |
| Severity evidence / rationale | Yes | Free text. |
| Occurrence (manual) | Yes | Choose: — (not selected), 1, 2, 3, 4, 5, 6, 7, 8, 9, 10. A previously stored non-empty value may also be displayed. Default: — (not selected). |
| Occurrence evidence / rationale | Yes | Free text. |
| Detection (manual) | Yes | Choose: — (not selected), 1, 2, 3, 4, 5, 6, 7, 8, 9, 10. A previously stored non-empty value may also be displayed. Default: — (not selected). |
| Detection evidence / rationale | Yes | Free text. |
| Action Priority (manual) | Yes | Choose: — (not selected), H, M, L. A previously stored non-empty value may also be displayed. Default: — (not selected). |
| Action Priority lookup source / proposed action rationale | Yes | Free text. |

**Supporting details**

| Field | Required | What to enter |
| --- | --- | --- |
| Proposed action owner and follow-up evidence |  | Free text. |

**Done when:** the questions above are answered and every required field is filled. Tick Submitted.

## 4. Record review handoff

**Who:** Engineer; separate reviewer

**Goal:** Record next review.

*On the form:* Record unresolved decisions and intended next action. A checked section is draft evidence, not approval. Use Specify / Change and governed native editors for actual model changes.

**Questions to answer**

- Who reviews evidence and proposed mitigation?

**Review handoff** (critical)

| Field | Required | What to enter |
| --- | --- | --- |
| Proposed owner / reviewer | Yes | Free text. |
| Open gaps / compatibility and relationship rationale | Yes | Free text. |
| Next action | Yes | Choose: — (not selected), Clarify / resolve gaps, Prepare Specify proposal, Prepare Change proposal, Review native draft definition. A previously stored non-empty value may also be displayed. Default: — (not selected). |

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
