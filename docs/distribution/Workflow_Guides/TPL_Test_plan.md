---
mdseGuide: TPL
flow: "Test plan"
generatedBy: mdse-workbench flow guide
---

# Test plan flow — how to complete it

> Written by the MDSE Workbench from the flow definition, so the fields below match the form. The Workbench replaces this note when it changes; to keep your own version, delete the `generatedBy` line.

## What this flow is for

Prepare the verification plan from explicit, pinned requirements, failure modes, cases, procedures and setup evidence. No plan issue or model change.

**Start it on:** Engineering element, requirement, risk, verification case or ECO.

Select the exact engineering element, requirement, failure mode, verification case, issue or ECO. Choose Flow → Test plan → Start work or Request work; both use the same Workbench record. Standalone by default. Existing Testbench Plan opens this shared form.

**You are finished when:** Record checked draft planning sections, with gaps and open coverage clearly identified. The flow remains open; issuing the plan, starting authorized runs and accepting actual results are separate and held.

**Connected validation draft candidate.** The existing Test Plan flow records pinned planning inputs and review gaps; issue, execution handoff and approval are held.

- Validation context opens with Changes since planning. Compare from Latest plan basis, Original basis or another retained capture. Filter Changes only / All elements / individual change categories and by type. Expand an element to inspect before/current parameter text, literal native attribute lines, explicit specialization sources and relationship witnesses; an available exact current note opens in a tab. The comparison is read-only, and source changes do not establish impact or verified coverage.
- Refresh comparison (no write) re-reads the working tree without adopting the result. Documented change records lists saved Change records with exact target/scope UID overlap; linked ECO and Issue notes appear in the trace. Review these candidates, record impact rationale in Driving reason / What is changing, and use Capture current scope only when ready. Capture appends a new exact basis when source/relationships change; old captures and editable rows remain. A changed case gets a separate unselected row; deselect the old row and review the current one. Source changes or a competing working-tree save hold submission until reviewed. Do not overwrite earlier snapshots.
- Include: No (default) or Yes. Move selected cases earlier/later with arrows in the case table. Repeat case explicitly allocates stable draft occurrence IDs to original and repeated row; select each only after distinct configuration/sample context. No migration on read; old cases keep UID keys. Reorder or deselect; do not delete keyed occurrences. Setup: linked dropdown or manually search exact non-retired Setup catalog (including outside captured trace); pin source, compare literal case needs and setup capability. Record reviewed compatible/incompatible/unknown, rationale and prerequisites. Withdraw/reselect preserves pin history. A reused setup is not proof of capability, calibration, safe sequence or configuration fit. Review the state-transition and setup-change hints above the form.
- Under Set up the canvas, record applicable gap steps in planned sequence using exact adjacent occurrence IDs (legacy single case UID) or Plan start/end; kind: Procedural, Safety checkpoint, Measurement / observation; action and expected condition required when a row is supplied. No automatic instructions or canvas publication.
- Optional plan-specific measurement/acceptance detail must reference a current selected case UID and explicitly linked requirement UID. Enter quantity/observation, source/rationale, operating conditions/method as applicable, numeric lower and/or upper finite values with explicit unit (including 1 for dimensionless), or a qualitative expectation; sample/repetition details when applicable. Proposed criteria do not revise or override the requirement or determine a verdict. Incomplete rows hold the checked setup section; draft edits can be retained.
- Historical completed/issued plans and other-author records are read-only; if a retained scope exists, inspect its comparison without capturing or altering it. The Issue the plan section shows a read-only preparation snapshot and explicit holds. Only engineering owner may issue or amend an approved baseline after authenticated qualification. A test lead records deviations and holds affected work, not approval. Existing or issued history is not overwritten; no execution authorization, approval, release or mobile work is added.

## Request work or start work

- **Start work:** select the matching engineering element when applicable; confirm the actual identity, PN and revision. **Request work:** submit the outcome/why, optional PN, revision, part wording, needed-by date, and intended engineer (Unassigned or a registered author). These are search/context hints only, never authoritative facts.
- **Urgency:** Routine / Time-sensitive / Urgent. Default Routine; a reason is required for elevated urgency.
- **My work:** open your saved records, local drafts and requests. Review the original submitted intent and explicitly choose the actual target. Search by PN, revision or description; Open note in tab, Use as requested target, Submit request or leave without submitting. An original request remains immutable; compatible fields seed editable working inputs. Do not create competing work for an already linked request.

**Additional details (optional request inputs)**

| Field | Options / input |
| --- | --- |
| Reason type | Choose: — (not selected), Requirement change, Issue or defect, Test result, Customer or field feedback, Supplier or sourcing, Regulatory or compliance, Obsolescence, Process improvement, Other. Initially: — (not selected). |
| Source reference | Issue, requirement, redline or test ID. |
| Plan name | Plan name. |
| Level | Choose: — (not selected), Component, Subsystem, System. Initially: — (not selected). |
| Entry criteria | What must be true before testing starts. |
| Exit criteria | What counts as done. |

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
| 2 | What is changing | Validation Engineer. | Nothing required |
| 3 | Choose the test cases | Validation Engineer. | Nothing required |
| 4 | Set up the canvas | Validation Engineer. | Plan name, Level |
| 5 | Issue the plan | Validation Engineer; reviewer signs off in Review and approve. | Held — historical only |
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
| Part of ECO |  | Choose: — (not selected), Add to an existing ECO, Start a new ECO, Standalone (no ECO). A previously stored non-empty value may also be displayed. Default for new TPL work: Standalone (no ECO). |
| ECO number |  | Required when Part of ECO is Add to an existing ECO. ECO number. |
| Raised by |  | Name. |

**Done when:** Reason type and Reason statement are filled in. Tick Submitted when checked; submission records work evidence, not approval.

## 2. What is changing

**Who:** Validation Engineer. · **Process step:** Test plan

**Goal:** Inspect the exact target and explicit relationship context, its affected risks and requirements, and the remaining review gaps.

*On the form:* Review exact model context, affected requirements, failure modes and verification relationships. Draft scope only; inspect the retained basis above.

**Questions to answer**

- Which target and revision? What explicit source and requirement evidence drives the plan?
- What additional scope must be reviewed? The automatic projection is bounded, not comprehensive impact analysis.

**Critical to the plan**

What the plan has to cover

| Field | Required | What to enter |
| --- | --- | --- |
| Changed items |  | Shown by the tool (read only). |
| Requirements touched |  | Shown by the tool (read only). |
| Test cases suggested |  | Shown by the tool (read only). |

**Table: Changed items**

From the effort.

Starts empty.

Add row or × to remove a row from this work record only (not the source element or BOM).

Columns: Item (editable; free text); Rev (editable; free text); Kind (editable; free text).

**Table: Requirements touched**

Each needs a verification.

Filled from the model: the requirements linked to the selected element.

Add row or × to remove a row from this work record only (not the source element or BOM).

Columns: Requirement (read only); Requirement text (read only); Linked case status (read only).

**Done when:** the questions above are answered and every required field is filled. Tick Submitted.

## 3. Choose the test cases

**Who:** Validation Engineer. · **Process step:** Test plan

**Goal:** Select case candidates; retain cases and source context separately from actual outcomes.

*On the form:* Candidates follow explicit traces and default to not included. Confirm applicability, setup and state before selecting cases.

**Questions to answer**

- For each case: include it, why, which setup, applicable configuration and initial/final states?
- Which requirements still lack a selected linked case? Are older or ambiguous selections still present?

**Table: Test cases for consideration**

Include, drop or reassign the setup.

Filled from the model: verification cases that verify the selected element.

Add row or × to remove a row from this work record only (not the source element or BOM).

Columns: Include (editable; choose: No / Yes; new row defaults to No; current stored value (including an empty value) may also appear); Test case (editable; free text); Why (editable; free text); Setup (editable; choose: — (not selected) / Bench: supply and load / Thermal chamber / Hardware in the loop / EMC lab / Field site; new row defaults to — (not selected); current stored value (including an empty value) may also appear); Case UID (read only); Plan occurrence ID (read only); Sample / repetition context (editable; free text); Captured revision (read only); Captured source SHA-256 (read only); Selected Setup UID (read only); Setup revision (read only); Setup source SHA-256 (read only); Initial state (editable; free text); Final state (editable; free text); Equipment (editable; free text); Configuration applicability (editable; free text); Review needed (read only); Method (editable; choose: Test / Analysis / Inspection / Demonstration; new row defaults to Test; current stored value (including an empty value) may also appear).

**Done when:** the questions above are answered and every required field is filled. Tick Submitted.

## 4. Set up the canvas

**Who:** Validation Engineer. · **Process step:** Test plan

**Goal:** Define plan boundary, sequence, bridging steps and applicable measurement details.

*On the form:* Review the selected sequence and setup groups. Define plan-specific gap steps and measurement details; no canvas is published by this form.

**Questions to answer**

- Plan name and level? Entry and exit criteria? Planned dates and owner?
- Reorder to reduce setup changes while maintaining applicable prerequisites; define safe gap steps and capture criteria without changing model authority.

**Test plan canvas:** included test cases grouped by setup, updated as you include or reassign tests.

**Critical to the plan**

| Field | Required | What to enter |
| --- | --- | --- |
| Plan name | Yes | Plan name. |
| Level | Yes | Choose: — (not selected), Component, Subsystem, System. A previously stored non-empty value may also be displayed. Default: — (not selected). |
| Entry criteria |  | What must be true before testing starts. |
| Exit criteria |  | What counts as done. |

**Supporting details**

| Field | Required | What to enter |
| --- | --- | --- |
| Planned start |  | A real date, YYYY-MM-DD. |
| Planned end |  | A real date, YYYY-MM-DD. |
| Plan owner |  | Name. |

**Table: Plan-specific gap steps**

Optional until applicable; define bridging actions, safety checkpoints and expected state. Reference exact case UID or Plan start/end. Never infer a safe transition.

Starts empty.

Add row or × to remove a row from this work record only (not the source element or BOM).

Columns: After occurrence key / Plan start (editable; free text); Before occurrence key / Plan end (editable; free text); Kind (editable; choose: — (not selected) / Procedural / Safety checkpoint / Measurement / observation; new row defaults to — (not selected); current stored value (including an empty value) may also appear); Action (editable; free text); Expected condition (editable; free text); Evidence / check (editable; free text).

**Table: Plan-specific measurement / acceptance details**

Use reusable case and requirement criteria first. Record plan-specific conditions and proposed checks only; source UID and rationale are essential when tailoring. No change to requirement or automated verdict.

Starts empty.

Add row or × to remove a row from this work record only (not the source element or BOM).

Columns: Occurrence ID or legacy case UID (editable; free text); Requirement UID (editable; free text); Quantity / observation (editable; free text); Unit (editable; free text); Operating conditions (editable; free text); Lower limit (editable; free text); Upper limit (editable; free text); Expected qualitative result (editable; free text); Method / instrument (editable; free text); Sample / repetitions (editable; free text); Source / rationale (editable; free text).

**Done when:** the questions above are answered and every required field is filled. Tick Submitted.

## 5. Issue the plan

**Who:** Validation Engineer; reviewer signs off in Review and approve. · **Process step:** Test plan

**Goal:** Inspect exact draft record, source hash and occurrence/ setup evidence; actual issue and amendments held.

*On the form:* Historical issue fields retained; issuance and plan-to-run authorization are held. This flow currently records draft planning evidence only.

**Questions to answer**

- Review the draft; issue authorization and execution baseline are not implemented.

**Critical to issuing**

| Field | Required | What to enter |
| --- | --- | --- |
| Plan status |  | Choose: Draft, Issued. A previously stored non-empty value may also be displayed. Default: Draft. |
| Test report flows |  | For reference: Plan-to-run handoff not yet qualified |

**Milestone held:** Historical status values retained for inspection only; no issue or authorization.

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
