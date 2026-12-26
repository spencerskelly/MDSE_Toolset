---
mdseGuide: VCS
flow: "Verification definition"
generatedBy: mdse-workbench flow guide
---

# Verification definition flow — how to complete it

> Written by the MDSE Workbench from the flow definition, so the fields below match the form. The Workbench replaces this note when it changes; to keep your own version, delete the `generatedBy` line.

## What this flow is for

Prepare one reusable Verification, Procedure or Setup definition proposal against exact native model evidence. No second model record or approval is created.

**Start it on:** Exact engineering element or reusable definition.

Select an exact non-retired engineering element, then Flow → Verification definition → Start work, or accept Request work into the same flow. For revision/review select the existing definition of that type.

**You are finished when:** Submit checked scope, content and review handoff. The record stays open and is not approval. First additive Procedure and explicitly Unknown Setup authoring available for existing plain unrevisioned Draft notes. Later Draft Procedure versions can be reviewed and applied with retained history; Verification remains proposal-only.

**Reusable definition proposal.** First additive Procedure or existing Requirement wording may be separately reviewed/applied on guarded desktop; no native note creation or authorization.

- Critical: choose type, action, name, applicability and rationale. Mode is fixed once its nonblank choice is saved. Existing requirement/definition identity is never overwritten. Request values are assertions and original text is retained.
- Automatic: exact target, source hashes, retained scope captures and comparison; explicitly capture current scope if changed. Value-add: browse/search catalog, open native notes, inspect BOM/where-used. Select exact references individually. Outside trace is not a native relationship; record applicability/purpose. Withdraw stale references, then select the fresh source. Withdrawn pins remain recorded.
- Conditional: Verification case requires a requirement objective (selected exact reference or target requirement), method, states, sample/repetition, capability needs, acceptance criteria. Every criterion explicitly selects an exact requirement objective. Numeric needs explicit unit and at least one finite ordered bound, plus manual unit/bound source rationale; optional nonnegative absolute tolerance. No automatic unit conversion or equivalence. Qualitative needs expected outcome, no numeric fields. Enter source/method/condition; no default unit or verdict.
- Conditional: Procedure requires entry/exit conditions and active steps; step IDs are automatically allocated within this draft, never deleted or reused. Withdraw obsolete steps. Setup requires equipment/fixture, connections, calibration constraints, states/prerequisites, and capability rows: Declared with unit, ordered bounds, precision and source, or Unknown with reason and no numeric fields. Actual instrument/calibration belongs to run. Safety constraints or explicit N/A rationale are critical.
- For Procedure: select Revise existing definition, use the exact existing name, complete all sections including evidence for every active step, choose Review native draft definition and save. Preview native Draft Procedure section; inspect exact before/after and explicitly review before Apply (guarded Workbench desktop only; Undo remains available). For an existing typed Procedure, choose Load exact Procedure for revision before entering steps or references. Active order is retained, withdrawn members cannot change, and new IDs follow the highest ID ever recorded, including undone versions. Each Apply also records a numbered version with the exact note before and after and the exact proposal; the preview shows its path. Undo restores the note and records another version. Stale references, a changed note, a changed history or a newer version hold the draft; start a fresh revision. The applied proposal is locked. If the panel reports an interrupted version, a changed section or a changed proposal, inspect it and choose the offered recovery; nothing is repaired automatically. If someone edited the typed section directly in the note, you can restore the recorded section, or give a reason, compare both versions and choose Adopt reviewed edit. Adopting records a version in your name and does not change the note. It is refused if the edit reuses a reserved ID, changes a withdrawn step, or removes or reorders steps. If a note the Procedure refers to has changed, choose Review updating this reference: compare the earlier and current note, state why the steps still apply, and choose Update reviewed reference. If the earlier text was not retained, select that note from your backup. A draft started before 0.20.171 stays preview-only. A recorded version is evidence, not approval or release. For plain Setup, choose Unknown for each capability, enter literal source and separate unknown rationale, leave unit/range/precision blank; guarded first additive Apply follows the same reviewed route. Existing typed Setup and FM remain read-only. No free-text member binding or inferred relationship, declared quantity or endpoint.
- Compare selected case/procedure/setup literal source headings side by side; blank/unknown is not compatibility. Engineer decides fitness, prerequisites and dependencies; document judgement and unresolved gaps. No optimizer, rating, coverage inference, native relationship writer, approval or runtime changes.

## Request work or start work

- **Start work:** select the matching engineering element when applicable; confirm the actual identity, PN and revision. **Request work:** submit the outcome/why, optional PN, revision, part wording, needed-by date, and intended engineer (Unassigned or a registered author). These are search/context hints only, never authoritative facts.
- **Urgency:** Routine / Time-sensitive / Urgent. Default Routine; a reason is required for elevated urgency.
- **My work:** open your saved records, local drafts and requests. Review the original submitted intent and explicitly choose the actual target. Search by PN, revision or description; Open note in tab, Use as requested target, Submit request or leave without submitting. An original request remains immutable; compatible fields seed editable working inputs. Do not create competing work for an already linked request.

**Additional details (optional request inputs)**

| Field | Options / input |
| --- | --- |
| Reason type | Choose: — (not selected), Requirement change, Issue or defect, Test result, Customer or field feedback, Supplier or sourcing, Regulatory or compliance, Obsolescence, Process improvement, Other. Initially: — (not selected). |
| Source reference | Issue, requirement, redline or test ID. |
| Definition type | Choose: — (not selected), Verification case, Procedure, Setup. Initially: — (not selected). |
| Action | Choose: — (not selected), New definition, Revise existing definition, Review existing definition. Initially: — (not selected). |
| Proposed definition name | Free text. |
| Applicable configuration / revision / state | Free text. |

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
| 2 | Define scope | Engineer or validation owner | Definition type, Action, Proposed definition name, Applicable configuration / revision / state, Scope and applicability rationale |
| 3 | Define reusable content | Engineer or validation owner | Verification method (case only), Objective and expected condition (case only), Initial state / prerequisites (case only), Final state / cleanup (case only), Samples / repetitions or rationale for not applicable (case only), Capability needs and measurement method (case only), Entry conditions / dependencies (procedure only), Exit conditions / cleanup (procedure only), Equipment and fixture requirements (setup only), Connections / interfaces / channel constraints (setup only), Calibration constraints (not actual instruments) (setup only), Operating states and prerequisites (setup only), Safety constraints or explicit not-applicable rationale |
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
| Part of ECO |  | Choose: — (not selected), Add to an existing ECO, Start a new ECO, Standalone (no ECO). A previously stored non-empty value may also be displayed. Default for new VCS work: Standalone (no ECO). |
| ECO number |  | Required when Part of ECO is Add to an existing ECO. ECO number. |
| Raised by |  | Name. |

**Done when:** Reason type and Reason statement are filled in. Tick Submitted when checked; submission records work evidence, not approval.

## 2. Define scope

**Who:** Engineer or validation owner

**Goal:** Establish a single exact definition scope and reference intent.

*On the form:* Choose one reusable definition per draft. Use the native note as authority; do not copy a result or treat a proposed reference as a relationship.

**Questions to answer**

- What reusable definition, which action, for what configuration/state?
- Which existing requirements, risk, design/state, procedures or setups apply, and why?

**Definition** (critical)

| Field | Required | What to enter |
| --- | --- | --- |
| Definition type | Yes | Choose: — (not selected), Verification case, Procedure, Setup. A previously stored non-empty value may also be displayed. Default: — (not selected). |
| Action | Yes | Choose: — (not selected), New definition, Revise existing definition, Review existing definition. A previously stored non-empty value may also be displayed. Default: — (not selected). |
| Proposed definition name | Yes | Free text. |
| Applicable configuration / revision / state | Yes | Free text. |
| Scope and applicability rationale | Yes | Free text. |

**Table: Exact proposed source references**

Use the catalog to select references. These are proposed context, never native links or proof of coverage. Withdraw stale selections and explicitly select current ones.

Starts empty.

Add row or × to remove a row from this work record only (not the source element or BOM).

Columns: Selection (read only); Type (read only); Exact note (read only); UID (read only); Revision (read only); SHA-256 (read only); Applicability / purpose (editable; free text).

**Done when:** the questions above are answered and every required field is filled. Tick Submitted.

## 3. Define reusable content

**Who:** Engineer or validation owner

**Goal:** Describe the reusable content without inventing missing data.

*On the form:* Describe intended behavior and constraints. Unknown information remains a review gap, not a default. Submit only the selected definition type.

**Questions to answer**

- What are the method and acceptance conditions, or reusable steps, or declared/unknown setup capabilities?
- What are prerequisite, safety and exit constraints?

**Verification case** (critical) — Verification case only.

| Field | Required | What to enter |
| --- | --- | --- |
| Verification method | Yes | Choose: — (not selected), Test, Analysis, Inspection, Demonstration. A previously stored non-empty value may also be displayed. Default: — (not selected). |
| Objective and expected condition | Yes | Free text. |
| Initial state / prerequisites | Yes | Free text. |
| Final state / cleanup | Yes | Free text. |
| Samples / repetitions or rationale for not applicable | Yes | Free text. |
| Capability needs and measurement method | Yes | Free text. |

**Table: Acceptance criteria** — Verification case only.

Enter explicit numeric bounds and unit or a qualitative outcome. Evidence source and applicable condition required; no automatic verdict.

Starts empty.

Add row or × to remove a row from this work record only (not the source element or BOM).

Columns: Exact requirement objective (editable; free text); Criterion type (editable; choose: — (not selected) / Numeric / Qualitative; new row defaults to — (not selected); current stored value (including an empty value) may also appear); Quantity / observation (editable; free text); Condition (editable; free text); Unit (editable; free text); Lower (editable; free text); Upper (editable; free text); Absolute tolerance (optional) (editable; free text); Numeric unit / bound basis (editable; free text); Qualitative outcome (editable; free text); Measurement / evidence method (editable; free text); Source / rationale (editable; free text).

**Procedure** (critical) — Procedure only.

| Field | Required | What to enter |
| --- | --- | --- |
| Entry conditions / dependencies | Yes | Free text. |
| Exit conditions / cleanup | Yes | Free text. |

**Table: Reusable steps** — Procedure only.

Rows are ordered. Stable draft step IDs are assigned automatically; withdraw rather than delete. Actual runtime steps and deviations belong to the run.

Starts empty.

Add row or × to remove a row from this work record only (not the source element or BOM).

Columns: Step ID (read only); State (editable; choose: Active / Withdrawn; new row defaults to Active; current stored value (including an empty value) may also appear); Action (editable; free text); Expected condition (editable; free text); Prerequisite / dependency (editable; free text); Evidence / measurement (editable; free text).

**Setup definition** (critical) — Setup only.

| Field | Required | What to enter |
| --- | --- | --- |
| Equipment and fixture requirements | Yes | Free text. |
| Connections / interfaces / channel constraints | Yes | Free text. |
| Calibration constraints (not actual instruments) | Yes | Free text. |
| Operating states and prerequisites | Yes | Free text. |

**Table: Declared capability envelope** — Setup only.

Record known range and precision with unit and source. Unknown is explicit and cannot assert compatibility.

Starts empty.

Add row or × to remove a row from this work record only (not the source element or BOM).

Columns: Knowledge (editable; choose: — (not selected) / Declared / Unknown; new row defaults to — (not selected); current stored value (including an empty value) may also appear); Quantity / capability (editable; free text); Unit (editable; free text); Lower (editable; free text); Upper (editable; free text); Precision / accuracy (same unit) (editable; free text); Source / unknown rationale (editable; free text); Separate unknown rationale (native Draft encoding) (editable; free text).

**Constraints** (critical)

| Field | Required | What to enter |
| --- | --- | --- |
| Safety constraints or explicit not-applicable rationale | Yes | Free text. |

**Done when:** the questions above are answered and every required field is filled. Tick Submitted.

## 4. Record review handoff

**Who:** Engineer; separate reviewer

**Goal:** Record who should review and what remains to be resolved.

*On the form:* Record unresolved decisions and intended next action. A checked section is draft evidence, not approval. Use Specify / Change and governed native editors for actual model changes.

**Questions to answer**

- Who owns the next review?
- What gaps, compatibility rationale, relationship intent and next action remain?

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
