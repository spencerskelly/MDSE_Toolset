---
mdseGuide: SPC
flow: "Specify"
generatedBy: mdse-workbench flow guide
---

# Specify flow — how to complete it

> Written by the MDSE Workbench from the flow definition, so the fields below match the form. The Workbench replaces this note when it changes; to keep your own version, delete the `generatedBy` line.

## What this flow is for

Prepare a specification proposal for a product, assembly, part or other engineering element using its current native definition, inheritance, evidence and selective changes.

**Start it on:** Function or element.

Select the exact engineering note (including a NEW preliminary concept), then Flow → Specify → Start work. Request work accepts optional known specification details without granting authority. Resume from My work.

**You are finished when:** All applicable existing sections plus Propose specifications show Submitted; the target and referenced definitions are still current, proposed rows and requirements pass checks. This completes a work-record proposal only, not approval, release, numbering or authoritative changes.

**Specification review candidate — proposal only.** Native model edits, approval and release use separate governed workflows; existing gates retained.

- For native nonpart Requirement, Verification, Procedure, Setup or Failure Mode, choose Prepare Specify proposal in the definition flow and save all sections; open Specify on the exact note to inspect its pinned handoff. No fabricated PN/CL1/CL2 or part-oriented submission; controlled nonpart versioning and authority are held.
- Current effective properties expands into assigned, unassigned, conflict and unsupported states; declaration and assignment note paths identify inherited vs direct values. Open note in tab for any source. Select property adds one proposal row; Add row allows a new technical property. Remove row removes only a proposal. An existing open legacy record must Capture current target in Propose specifications; historical completed and other-author records remain read-only.
- Find definition to reuse or propose as abstract parent searches up to 20 matching existing part definitions by title, PN, description, path or UID. Open note in tab or Pin reference. Expand Reference properties to inspect it; Select property prefills a proposed assigned value from the reference, not an approved value. In Pinned definition references choose Reuse reference or Proposed abstract parent, provide rationale; remove to drop the reference. Only abstract parents may be proposed; no cycle or stale definition is accepted. No inheritance relationship is written. A source reference is not proof of qualification.
- Choose an explicit follow-up route: Draft definition (explicit proposed lifecycle or unnumbered draft; not released or abstract), Change — same PN or controlled element, NEW — distinct permanent PN, No definition change, or Review required (holds completion). Record form/fit/function, interchangeability, effectivity, requirements, interface and where-used impact in the rationale. Route is engineer's proposal, not authorization or an automatic flow launch. Use NEW if a distinct identity is required; Change for a controlled compatible revision. For catalog changes, use controlled Change; do not edit all descendants automatically.
- For each selected property choose Required / Conditional / Optional / Review required and Keep / Propose value / Propose removal / Review required (blank is not a decision). Conditional needs a condition; Keep needs an assigned current property; removal requires existing non-required property. Proposed value needs supported scalar type, nominal value, evidence and rationale; numeric Real/Integer needs unit (or dimensionless), optional absolute tolerance ±, inclusive minimum/maximum in that same unit. Boolean uses true/false, strings use plain text. Type and explicit unit of existing property must match; no default unit conversion or unverified complex quantities. Required and conditional applicability are reviewed proposals, not inferred from the optional native multiplicity. Unselected inherited properties stay untouched.
- Recorded manufacturer, document and model evidence expands to current recorded manufacturer/MPN pairs, mapped document reference/revision/hash/applicable MPNs and linked model/verification candidates. Open note in tab for a linked element; this does not verify source bytes or carry passed tests. Record source refs with revision, applicable manufacturer and MPN (if relevant), verification method and requirement trace. Inspect BOM/where-used and existing notes; use Document association for verified document references in PDM/SharePoint, BOM Import for occurrences, Redline for markup, NEW for another identity, Change and Review and approve for controlled acceptance. Do not copy approval/test results from reused definitions. All three quality selections must be Yes; each requirement row needs unique ID, statement, subtype, method and trace source. Empty requirement list is held pending applicability decision. Existing function and design gates are retained in this candidate.
- AI can review private source data and suggest values, units, evidence, applicability and gaps. Use existing engineering collection AI review package for exact selected document refs; manually inspect each proposed row. No AI automatic approval, authoritative write, new PN, or release. If a pinned target, ancestor or reference changes, preserve local draft and start a fresh review (do not repin silently); conflicts and unsupported syntax hold completion.

## Request work or start work

- **Start work:** select the matching engineering element when applicable; confirm the actual identity, PN and revision. **Request work:** submit the outcome/why, optional PN, revision, part wording, needed-by date, and intended engineer (Unassigned or a registered author). These are search/context hints only, never authoritative facts.
- **Urgency:** Routine / Time-sensitive / Urgent. Default Routine; a reason is required for elevated urgency.
- **My work:** open your saved records, local drafts and requests. Review the original submitted intent and explicitly choose the actual target. Search by PN, revision or description; Open note in tab, Use as requested target, Submit request or leave without submitting. An original request remains immutable; compatible fields seed editable working inputs. Do not create competing work for an already linked request.

**Additional details (optional request inputs)**

| Field | Options / input |
| --- | --- |
| Reason type | Choose: — (not selected), Requirement change, Issue or defect, Test result, Customer or field feedback, Supplier or sourcing, Regulatory or compliance, Obsolescence, Process improvement, Other. Initially: — (not selected). |
| Source reference | Issue, requirement, redline or test ID. |
| Desired specification or gap | Optional requester or engineer wording. Record individual proposals in the table. |
| Function name | Free text. |
| Statement | The system shall… |
| Performance (value and unit) | For example, within 2 s. |
| Constraints | Size, power, standards. |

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
| 2 | Choose what to specify | Systems Engineer, with the owning function. | Nothing required |
| 3 | Propose specifications | Engineer with responsible owner | Follow-up route, Identity and compatibility rationale |
| 4 | Define the function | Systems Engineer. | Function name, Statement, Performance (value and unit) |
| 5 | Define the design | The owning function. | Design name, Design approach |
| 6 | Write the requirements | Systems Engineer. | Each requirement is one testable statement, Each requirement has a verification method, Each requirement traces to a function or stakeholder need |
| 7 | Files and evidence | The tool writes the flow record when you submit a section. | No Submitted box |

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

## 2. Choose what to specify

**Who:** Systems Engineer, with the owning function. · **Process step:** Specify

**Goal:** See what exists today and where the gaps are.

*On the form:* Pick a function or element. The tool shows how well it is defined today: its requirements, designs and the gaps it can see. The target is pinned; changes in its native definition or ancestors hold submission.

**Questions to answer**

- Class, parent, current design and requirements (shown)?
- What is missing or vague?

**Critical to the specification**

What is being defined, and what is missing

| Field | Required | What to enter |
| --- | --- | --- |
| Class |  | Shown by the tool (read only). |
| Requirements today |  | Shown by the tool (read only). |
| Gaps found |  | Shown by the tool (read only). |

**Supporting details**

| Field | Required | What to enter |
| --- | --- | --- |
| Parent |  | Shown by the tool (read only). |
| Design today |  | Shown by the tool (read only). |

**Done when:** the questions above are answered and every required field is filled. Tick Submitted.

## 3. Propose specifications

**Who:** Engineer with responsible owner · **Process step:** Specify

**Goal:** Selectively propose changes with traceable context, values, applicability and a controlled follow-up route.

*On the form:* Select only specifications relevant to the work. Current values and native inheritance are shown separately. These are proposals, not model changes.

**Questions to answer**

- Which current native definition or reusable reference supplies the property?
- Which value, units, bounds, tolerance, condition, evidence and rationale apply?
- Does this require a distinct identity, controlled revision or draft completion?

**Identity and follow-up** (critical)

| Field | Required | What to enter |
| --- | --- | --- |
| Desired specification or gap |  | Optional requester or engineer wording. Record individual proposals in the table. |
| Follow-up route | Yes | Choose: — (not selected), Draft definition, Change — same PN or controlled element, NEW — distinct permanent PN, No definition change, Review required. A previously stored non-empty value may also be displayed. Default: — (not selected). |
| Identity and compatibility rationale | Yes | Free text. |
| Supporting evidence / manufacturer and MPN applicability |  | Reference Document association, Redline, source revision, verification cases and manufacturer/MPN separately; no approval copied. |

**Table: Selected specification proposals**

Use the property inspection card to add a current property, or Add row for a new property. Required/conditional applicability is a proposal, not inferred from optional native multiplicity.

Starts empty.

Add row or × to remove a row from this work record only (not the source element or BOM).

Columns: Property (editable; free text); Scalar type (editable; choose: — (not selected) / ScalarValues::Real / ScalarValues::Integer / ScalarValues::Boolean / ScalarValues::String / Other / review; new row defaults to — (not selected); current stored value (including an empty value) may also appear); Applicability (editable; choose: — (not selected) / Required / Conditional / Optional / Review required; new row defaults to — (not selected); current stored value (including an empty value) may also appear); Condition (editable; free text); Action (editable; choose: — (not selected) / Keep / Propose value / Propose removal / Review required; new row defaults to — (not selected); current stored value (including an empty value) may also appear); Proposed nominal / value (editable; free text); Unit (editable; free text); Minimum (editable; free text); Maximum (editable; free text); Absolute tolerance ± (editable; free text); Rationale (editable; free text); Source evidence (editable; free text).

**Table: Pinned definition references**

Use the reference search above to add a source or proposed abstract parent. The snapshot is retained in the flow record; remove a row to exclude only the proposal reference.

Starts empty.

Pin reference from the context card; × removes the proposal reference only.

Columns: Source note (read only); UID (read only); Purpose (editable; choose: Reuse reference / Proposed abstract parent; new row defaults to Reuse reference; current stored value (including an empty value) may also appear); Rationale (editable; free text).

**Done when:** the questions above are answered and every required field is filled. Tick Submitted.

## 4. Define the function

**Who:** Systems Engineer. · **Process step:** Specify

**Goal:** Say what the function does, measurably.

*On the form:* What the function does, in one testable statement, with its inputs, outputs, trigger and performance. A statement with no performance value is the most common gap.

**Questions to answer**

- Name and statement (verb + object)?
- Performance, with value and unit?
- Trigger or mode, inputs, outputs?

**Critical to the function**

| Field | Required | What to enter |
| --- | --- | --- |
| Function name | Yes | Free text. |
| Statement | Yes | The system shall… |
| Performance (value and unit) | Yes | For example, within 2 s. |
| Trigger or mode |  | Free text. |

**Supporting details**

| Field | Required | What to enter |
| --- | --- | --- |
| Inputs |  | Free text. |
| Outputs |  | Free text. |

**Done when:** the questions above are answered and every required field is filled. Tick Submitted.

## 5. Define the design

**Who:** The owning function. · **Process step:** Specify

**Goal:** Say how the design delivers the function, and its interfaces.

*On the form:* How the design satisfies the function, and what it connects to.

**Questions to answer**

- Design name and approach?
- Constraints (size, power, standards)?
- Each interface: with what, type, protocol?

**Critical to the design**

| Field | Required | What to enter |
| --- | --- | --- |
| Design name | Yes | Free text. |
| Design approach | Yes | How does it satisfy the function? |
| Constraints |  | Size, power, standards. |

**Table: Interfaces**

Each interface should have a protocol.

Starts empty.

Add row or × to remove a row from this work record only (not the source element or BOM).

Columns: Interface (editable; free text); Connects to (editable; free text); Type (editable; choose: — (not selected) / Electrical / Mechanical / Radio / Software; new row defaults to — (not selected); current stored value (including an empty value) may also appear); Protocol (editable; free text).

**Done when:** the questions above are answered and every required field is filled. Tick Submitted.

## 6. Write the requirements

**Who:** Systems Engineer. · **Process step:** Specify

**Goal:** Write requirements a tester can verify.

*On the form:* One requirement per row. Each is a single testable statement with a subtype and a way to verify it.

**Questions to answer**

- For each requirement: ID, statement ("The system shall…"), subtype, verification method, source?
- Is each one a single testable statement, with a verification method, traced to a function or need?

**Table: Requirements**

Subtype is the MDSE Requirement subtype.

Filled from the model: the requirements linked to the selected element.

Add row or × to remove a row from this work record only (not the source element or BOM).

Columns: ID (editable; free text); Statement (editable; free text); Subtype (editable; choose: — (not selected) / functional / design / standard / stakeholder / engineering; new row defaults to — (not selected); current stored value (including an empty value) may also appear); Verify by (editable; choose: — (not selected) / test / analysis / inspection / demonstration; new row defaults to — (not selected); current stored value (including an empty value) may also appear); Source (editable; free text).

**Critical to the definition**

Checked by the author before submitting

| Field | Required | What to enter |
| --- | --- | --- |
| Each requirement is one testable statement | Yes | Choose: — (not selected), Yes, No. A previously stored non-empty value may also be displayed. Default: — (not selected). |
| Each requirement has a verification method | Yes | Choose: — (not selected), Yes, No. A previously stored non-empty value may also be displayed. Default: — (not selected). |
| Each requirement traces to a function or stakeholder need | Yes | Choose: — (not selected), Yes, No. A previously stored non-empty value may also be displayed. Default: — (not selected). |

**Done when:** the questions above are answered and every required field is filled. Tick Submitted.

## 7. Files and evidence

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
