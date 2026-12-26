---
mdseGuide: TRP
flow: "Test report"
generatedBy: mdse-workbench flow guide
---

# Test report flow — how to complete it

> Written by the MDSE Workbench from the flow definition, so the fields below match the form. The Workbench replaces this note when it changes; to keep your own version, delete the `generatedBy` line.

## What this flow is for

Record one run of a test case as a report. For bench work with photos and instrument files, use the Testbench Run instead; it produces the same kind of report with the evidence attached.

**Start it on:** Verification case.

Select the verification case note, then Flow → Test report → Start work.

**You are finished when:** All five sections show Submitted and the overall result is recorded.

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
| Unit serial number | Serial. |
| Hardware rev | Rev. |
| Firmware version | Version. |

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
| 2 | Select the test | Test technician or Validation Engineer. | Nothing required |
| 3 | Record the setup | Test technician. | Unit serial number, Hardware rev, Firmware version, Test date, Tested by |
| 4 | Procedure and results | Test technician. | Nothing required |
| 5 | Pictures | Test technician. | Nothing required |
| 6 | Conclusion | Test technician; Validation Engineer signs off. | Overall result |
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

## 2. Select the test

**Who:** Test technician or Validation Engineer. · **Process step:** Test report

**Goal:** Confirm the test case, its requirement, setup and method.

*On the form:* Pick the test case from the plan. The tool loads its procedure, setup and the requirement it verifies, so the report is filled out against the approved procedure. Changing the test reloads the form.

**Questions to answer**

- Which requirement does it verify, on which setup and unit, from which plan, by which method (shown)?

**Critical to the report**

What is being tested, and against what

| Field | Required | What to enter |
| --- | --- | --- |
| Requirement verified |  | Shown by the tool (read only). |
| Setup |  | Shown by the tool (read only). |
| Unit under test (item) |  | Shown by the tool (read only). |

**Supporting details**

| Field | Required | What to enter |
| --- | --- | --- |
| From test plan |  | Shown by the tool (read only). |
| Method |  | Shown by the tool (read only). |

**Done when:** the questions above are answered and every required field is filled. Tick Submitted.

## 3. Record the setup

**Who:** Test technician. · **Process step:** Test report

**Goal:** Make the run repeatable.

*On the form:* Exactly what was tested and what it was tested with, so the result can be repeated.

**Questions to answer**

- Unit serial, hardware revision, firmware version?
- Test date and tester?
- Each instrument: name, asset ID, calibration date?

**Critical to the result**

| Field | Required | What to enter |
| --- | --- | --- |
| Unit serial number | Yes | Serial. |
| Hardware rev | Yes | Rev. |
| Firmware version | Yes | Version. |
| Test date | Yes | A real date, YYYY-MM-DD. It cannot be in the future. |
| Tested by | Yes | Name. |

**Table: Instruments used**

Calibration must be current.

Starts empty.

Add row or × to remove a row from this work record only (not the source element or BOM).

Columns: Instrument (editable; free text); Asset ID (editable; free text); Calibration due (editable; free text).

**Done when:** the questions above are answered and every required field is filled. Tick Submitted.

## 4. Procedure and results

**Who:** Test technician. · **Process step:** Test report

**Goal:** Record each step's measured value and result.

*On the form:* Each step of the approved procedure, with the expected result. Record the measured value and a result for every step.

**Questions to answer**

- For each step: value, Pass or Fail, note?

**Table: Procedure steps**

The procedure is read-only; record the result.

Starts empty.

Add row or × to remove a row from this work record only (not the source element or BOM).

Columns: # (editable; free text); Procedure step (editable; free text); Expected (editable; free text); Measured (editable; free text); Result (editable; choose: — (not selected) / Pass / Fail / Not run; new row defaults to — (not selected); current stored value (including an empty value) may also appear); Notes (editable; free text).

**Done when:** the questions above are answered and every required field is filled. Tick Submitted.

## 5. Pictures

**Who:** Test technician. · **Process step:** Test report

**Goal:** Attach the pictures that prove the result.

*On the form:* Attach the pictures that show the setup and the result. Each is copied into the vault and embedded in the report next to its step.

**Questions to answer**

- For each picture: file, step, caption?

**Table: Pictures attached**

Name the file, tie it to a step.

Starts empty.

Add row or × to remove a row from this work record only (not the source element or BOM).

Columns: Picture file (editable; free text); Step (editable; free text); Caption (editable; free text).

**Done when:** the questions above are answered and every required field is filled. Tick Submitted.

## 6. Conclusion

**Who:** Test technician; Validation Engineer signs off. · **Process step:** Test report

**Goal:** State the overall result.

*On the form:* The overall result and anything that did not go to procedure. A failure starts an Issue flow.

**Questions to answer**

- Overall result?
- Deviations from the procedure?
- Issue flow raised for a failure?
- Reviewed by?

**Critical to the conclusion**

| Field | Required | What to enter |
| --- | --- | --- |
| Overall result | Yes | Choose: — (not selected), Pass, Fail, Incomplete. A previously stored non-empty value may also be displayed. Default: — (not selected). |
| Deviations from the procedure |  | None, or what differed and why. |
| Issue flow ID |  | ISS flow ID, if the result is Fail. |
| Reviewed by |  | Name. |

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
