---
mdseGuide: CHG
flow: "Change"
generatedBy: mdse-workbench flow guide
---

# Change flow — how to complete it

> Written by the MDSE Workbench from the flow definition, so the fields below match the form. The Workbench replaces this note when it changes; to keep your own version, delete the `generatedBy` line.

## What this flow is for

Prepare a pinned Change proposal and impact plan for Review & approve. The Change task does not issue an ECO, approve, release, update ERP or publish.

**Start it on:** Part or assembly.

Select the exact affected part or assembly note, then Flow → Change → Start work or Request work. When accepting a request select the exact target; original requester inputs remain separate. The available model fields seed the editable work inputs.

**You are finished when:** Submit pinned proposal for review saves one immutable Change task record in the current working tree; status stays open for separate review. Historical complete records remain read-only. Review & approve must consume exact proposal evidence; coordinated release, ERP handoff and protected publication are separate and not implemented by Change.

**Owner-reviewed Change proposal candidate — no authority to approve or release.** The pinned proposal is the active milestone; the legacy sections are retained for planning/history.

For the Review & approve recommendation path: enter the proposed owner’s exact registered author code, expand Proposed review roles, choose Needed Yes or No for each discipline (existing default Yes), and use exact registered author codes for intended reviewers. These are proposal assignments only; no authority or quorum is established. Unassigned/name-only roles remain held for authorized coordination.

- For native nonpart Requirement, Verification, Procedure, Setup or Failure Mode, choose Prepare Change proposal in the definition flow, save all sections, then open Change on the exact note. Inspect the pinned handoff and separate affected part references; controlled submission is held, not a part change or an ECO.
- Select Capture exact target. A numbered concrete Object must be unambiguous; for revision control select the exact affected revision, for specification control the master. Resolve unknown or conflicting control method before submission. Capture pins source hashes, family, native occurrences, all observed indexed parents and related context. Existing original request remains intact; legacy affected identity must match the pin. A stale or changed basis holds the write; preserve the draft and start a fresh review.
- Enter Reason type, Reason statement, Scope, Proposed route, Route rationale, Interchangeability (Review required / Interchangeable in applicable contexts / Not interchangeable / Not applicable — document/disposition only), Compatibility justification, resolved FFF Yes/No where relevant, proposed effectivity (date/build/serial/lot plus rationale), owner, model/requirement/interface/function/manufacturer impact, verification, operations and document plan or explicit non-applicability rationale. For CL1/CL2 record prior full revision label and source evidence, proposed full label; CL2 increments without reset, CL1 advances only for CL1. No rollover and no number/revision issuance. Every native occurrence disposition: Review required / In scope / Excluded with reason; document-only/no-change cannot include a changed occurrence or new revision. When existing ECO links are observed, explain coordination; remote conflict check is separate.
- Pin source evidence: select an existing same-target flow record and Pin source or enter exact vault-relative note path, choose Specify / Redline / BOM / Issue / Test / Document / Other then Pin exact source note. Open source, choose Review required / Use as evidence / Do not incorporate; enter rationale and applicable configuration, revision or manufacturer scope. Remove from working proposal before submission if needed. Specify must be a current complete exact-target proposal and its defined route respected; Redline must be verified draft evidence for the exact target. Generic source notes are hash-bound references only; external documents remain mapped reference metadata, not copied or verified. No evidence automatically becomes approved/tested.
- Save local draft to resume in My work. Submit pinned proposal for review validates exact fresh context, source hashes, decision and scope, then saves only the flow record. It is read-only afterwards; no protected publication and no automatic Review task or ECO note creation. Open saved record and give reviewer exact flow ID/path/hash. If correction is needed, retain the submitted record and start fresh; link prior proposal in rationale. Historical/other-author records are read-only. Existing planning sections are optional detail under their original gates; no claim of completed execution from proposal submission.
- Use Inspect current context or Refresh current context to inspect the current working tree without editing anything. Expand target and family, exact direct and where-used occurrences, all observed ancestor parents, related model links, verification candidates, ECO references, related flow records, manufacturer/MPN pairs and mapped documents. Open each relevant note or source record in a new tab. A missing explicit occurrence pin is not substituted with latest revision, and unresolved/unsupported occurrences require original-note review. Inspect current context is read-only, transient and timestamped; refresh after changes. It does not pin or associate any record, check external bytes or approve scope.
- Specification control: incompatible specifications require NEW; for revision control explicitly review fit/form/function, interchangeability, CL1 vs CL2 and effectivity. Independent documents use Document; no change needs a reason. Never infer a route from a changed scalar. Choose Review required / NEW — distinct PN / Same PN — CL1 / Same PN — CL2 / Document only / No change; use a separate reviewed parent Change when an occurrence owner must change. Compatible specification-master definition updates are held pending an explicit rule, not treated as CL2. Proposed scope remains subject to owner review. Existing stored fields and planning section gates remain unchanged; the historical Release and close the loop section cannot be submitted.
- The existing Where used and BOM tables are planning projections, not exact authoritative occurrence lists. Use Inspect current context and the source note for actual pins and reference designators. No automatic parent revision roll or test-result reuse. Work top to bottom; existing planning sections may be recorded in any order. The separate guarded Find and add drawing action is available before capture only; after capture use independent Document/PDM work, then start a fresh Change review rather than alter pinned evidence. Submitting the proposal does not write the part.

## Request work or start work

- **Start work:** select the matching engineering element when applicable; confirm the actual identity, PN and revision. **Request work:** submit the outcome/why, optional PN, revision, part wording, needed-by date, and intended engineer (Unassigned or a registered author). These are search/context hints only, never authoritative facts.
- **Urgency:** Routine / Time-sensitive / Urgent. Default Routine; a reason is required for elevated urgency.
- **My work:** open your saved records, local drafts and requests. Review the original submitted intent and explicitly choose the actual target. Search by PN, revision or description; Open note in tab, Use as requested target, Submit request or leave without submitting. An original request remains immutable; compatible fields seed editable working inputs. Do not create competing work for an already linked request.

**Additional details (optional request inputs)**

| Field | Options / input |
| --- | --- |
| Reason type | Choose: — (not selected), Requirement change, Issue or defect, Test result, Customer or field feedback, Supplier or sourcing, Regulatory or compliance, Obsolescence, Process improvement, Other. Initially: — (not selected). |
| Source reference | Issue, requirement, redline or test ID. |
| Problem statement | What is wrong, or what should change? |
| Source | Choose: Field feedback, Production feedback, Design review, Series maintenance, Value engineering. Initially: Field feedback. |
| Scope | Revise [part number] from rev B to rev C. Roll the parents [part number], [part number] and [part number]. |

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
| 2 | Raise the request | Any engineer raises it; Systems triages it. | Affected part or assembly, Revision affected, Problem statement |
| 3 | Scope the impact | Systems Engineer, with each affected discipline. | Nothing required |
| 4 | Create the ECO | Change owner. | Reason for change |
| 5 | Change the design | Mechanical, Electrical and Embedded. | Material (mechanical only) |
| 6 | Verify the change | Validation Engineer. | Nothing required |
| 7 | Check system and operations | Systems Engineer and Manufacturing Engineer. | Nothing required |
| 8 | ECA tasks and documents | Change owner and each affected owner. | Nothing required |
| 9 | Pull the drawing | Design engineer, before approval. | Drawing |
| 10 | Release and close the loop | Lead Engineer approves. | Held — historical only |
| 11 | Files and evidence | The tool writes the flow record when you submit a section. | No Submitted box |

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

## 2. Raise the request

**Who:** Any engineer raises it; Systems triages it. · **Process step:** 04.09.02 · 06.03

**Goal:** State the problem against the right part and revision.

*On the form:* Start from the part. The tool fills in what it knows from the feedback log and the part record.

**Questions to answer**

- Is the affected part and revision correct (filled from the note)?
- What is wrong, or what should change? Describe the symptom, not the fix.
- Where did it come from: field, production, design review, maintenance, value engineering?

**Critical to the change**

| Field | Required | What to enter |
| --- | --- | --- |
| Affected part or assembly | Yes | Filled from the selected note; a change shows the old value. This form does not grant authority to change the source. Part number] [description. |
| Revision affected | Yes | Filled from the selected note; a change shows the old value. This form does not grant authority to change the source. B. |
| Problem statement | Yes | What is wrong, or what should change? |

**Supporting details**

| Field | Required | What to enter |
| --- | --- | --- |
| Change request ID |  | Shown by the tool (read only). |
| Source |  | Choose: Field feedback, Production feedback, Design review, Series maintenance, Value engineering. A previously stored non-empty value may also be displayed. Default: Field feedback. |

**Done when:** the questions above are answered and every required field is filled. Tick Submitted.

## 3. Scope the impact

**Who:** Systems Engineer, with each affected discipline. · **Process step:** 04.14

**Goal:** Decide how far the change reaches before anyone redesigns anything.

*On the form:* Computed from the architecture. You confirm what is in scope.

**Questions to answer**

- Which parents use this part (Where used)? Set In this change to No for any you are leaving out, and say why.
- Which product lines are affected?
- How many linked requirements have no test? Those need a test before release.
- Is there already an open ECO on this part? If so, talk to its owner first.

**Table: Where used**

Parents of this part, computed from the architecture.

Filled from the model: the parents that use the selected element.

Add row or × to remove a row from this work record only (not the source element or BOM).

Columns: Parent part (read only); Description (read only); Rev (read only); Product line (read only); Rev roll needed (read only); In this change (editable; choose: Yes / No; new row defaults to Yes; current stored value (including an empty value) may also appear).

**Reach of the change** (critical)

| Field | Required | What to enter |
| --- | --- | --- |
| Product lines affected |  | Shown by the tool (read only). |
| Linked requirements |  | Shown by the tool (read only). |
| Open ECOs on this part |  | Shown by the tool (read only). |

**Done when:** the questions above are answered and every required field is filled. Tick Submitted.

## 4. Create the ECO

**Who:** Change owner. · **Process step:** 04.13.01

**Goal:** Record proposed ECO reason, scope and discipline review participants; no ECO creation or approval.

*On the form:* Prefilled from the impact analysis. State the reason and confirm the scope.

**Questions to answer**

- Why is the change needed (the reason the approvers read)?
- Does it affect form, fit or function? If Yes or Review needed, evaluate CL1 revision control through the authorized change process; this choice does not roll a revision.
- When does it take effect: next build, a serial or lot, or on approval?
- Who approves for each discipline? Name them now; the author cannot be the only approver.

**Critical to the change**

| Field | Required | What to enter |
| --- | --- | --- |
| Reason for change | Yes | Why is this change needed? |
| Affects form, fit or function |  | Choose: Yes, No, Review needed. A previously stored non-empty value may also be displayed. Default: Review needed. |
| Effectivity |  | Choose: Next build, From serial or lot, On approval. A previously stored non-empty value may also be displayed. Default: Next build. |

**Supporting details**

| Field | Required | What to enter |
| --- | --- | --- |
| ECO number |  | Shown by the tool (read only). |
| Scope |  | Revise [part number] from rev B to rev C. Roll the parents [part number], [part number] and [part number]. |

**Table: Approvers**

One per affected discipline.

Starts with template rows; fill the editable columns.

Add row or × to remove a row from this work record only (not the source element or BOM).

Columns: Discipline (read only); Approver (editable; free text); Needed (editable; choose: Yes / No; new row defaults to Yes; current stored value (including an empty value) may also appear).

**Done when:** Reason for change is filled in and the approver table names a person for every discipline marked Needed.

## 5. Change the design

**Who:** Mechanical, Electrical and Embedded. · **Process step:** 04.01 · 04.02 · 04.03

**Goal:** Record the part's new values. CAD stays in PDM; this holds the link and revision only.

*On the form:* The part record, then its BOM. The element type decides which groups appear. CAD files stay in PDM; this holds the link and rev only.

**Questions to answer**

- What is the new revision?
- Is the element type right? Mechanical parts must have a material; electrical, circuit, firmware and software parts show firmware fields.
- Part or assembly? Assemblies show their BOM lines: check quantity, revision and reference designators.
- What changed on the part itself? Use Change notes.

**Critical to the part**

Identity, element type, and what controls form, fit and function

| Field | Required | What to enter |
| --- | --- | --- |
| Part number |  | Shown by the tool (read only). |
| Current revision |  | Shown by the tool (read only). |
| New revision |  | C. |
| Description |  | Filled from the selected note; a change shows the old value. This form does not grant authority to change the source. Description. |
| Element type (MDSE Object subtype) |  | Filled from the selected note; a change shows the old value. This form does not grant authority to change the source. Choose: mechanical, electrical, circuit, software, firmware, part. A previously stored non-empty value may also be displayed. Mechanical parts show Material, color and finish. Electrical, circuit, firmware and software show firmware fields. |
| MDSE element |  | Shown by the tool (read only). |
| Part type |  | Filled from the selected note; a change shows the old value. This form does not grant authority to change the source. Choose: Part, Assembly. A previously stored non-empty value may also be displayed. |
| Lifecycle state |  | Filled from the selected note; a change shows the old value. This form does not grant authority to change the source. Choose: In design, Released, Phase out, Obsolete. A previously stored non-empty value may also be displayed. |
| Unit of measure |  | Choose: Each, Meter, Kilogram. A previously stored non-empty value may also be displayed. Default: Each. |

**Mechanical parts** (critical) — Shown only when the element type is mechanical.

Chosen from lists. Material controls fit and function.

| Field | Required | What to enter |
| --- | --- | --- |
| Material | Yes | Choose: — (not selected), Aluminum 6061, Steel, mild, Stainless steel 304, ABS, Polycarbonate, Nylon 6/6, Other (specify in notes). A previously stored non-empty value may also be displayed. Default: — (not selected). |
| Finish |  | Choose: — (not selected), None, As machined, Anodized, Powder coat, Painted, Plated, Textured (molded), Other (specify in notes). A previously stored non-empty value may also be displayed. Default: — (not selected). |
| Color |  | Choose: — (not selected), Black, White, Gray, Natural, Safety yellow, Other (specify in notes). A previously stored non-empty value may also be displayed. Default: — (not selected). |

**Supporting details**

| Field | Required | What to enter |
| --- | --- | --- |
| Make or buy |  | Filled from the selected note; a change shows the old value. This form does not grant authority to change the source. Choose: Make, Buy. A previously stored non-empty value may also be displayed. |
| Manufacturer |  | Filled from the selected note; a change shows the old value. This form does not grant authority to change the source. Manufacturer. |
| Manufacturer part number |  | Filled from the selected note; a change shows the old value. This form does not grant authority to change the source. MPN. |
| Approved alternates |  | None. |
| Drawing or spec link |  | PDM link. |
| Drawing rev |  | B. |
| Certification impact |  | Choose: None, Review needed, Recertify. A previously stored non-empty value may also be displayed. Default: Review needed. |
| Change notes |  | What changed on the part itself? |

**Firmware (electrical and embedded parts)** — Shown only for electrical, circuit, firmware and software element types.

| Field | Required | What to enter |
| --- | --- | --- |
| Firmware version |  | 1.4.2. |
| Target hardware rev |  | B. |
| Source reference |  | Repository tag. |

**Table: BOM lines** — Shown only when the part type is Assembly.

Children of this assembly. Edit quantity, rev and reference designators.

Filled from the model: the selected assembly's direct children.

Add row or × to remove a row from this work record only (not the source element or BOM).

Columns: Find (read only); Part number (read only); Description (read only); Rev (editable; free text); Qty (editable; free text); UoM (read only); Ref des (editable; free text); Make/Buy (editable; choose: Make / Buy; new row defaults to Make; current stored value (including an empty value) may also appear); Lifecycle (editable; choose: In design / Released / Phase out / Obsolete; new row defaults to In design; current stored value (including an empty value) may also appear).

**Done when:** Changed fields are outlined in blue with their old value; check each one is intended, then submit.

## 6. Verify the change

**Who:** Validation Engineer. · **Process step:** 04.08 · Verify

**Goal:** Pick only the tests the change affects, for the revision under test.

*On the form:* Tests are picked from the change set, so only impacted tests run, by design rev.

**Questions to answer**

- Which design revision is being tested?
- Targeted or full regression?
- Which tests run, and why each one (the requirement or change that triggers it)?
- Is pre-compliance needed?

**Critical to verification**

| Field | Required | What to enter |
| --- | --- | --- |
| Design rev under test |  | C. |
| Regression scope |  | Choose: Targeted, Full. A previously stored non-empty value may also be displayed. Default: Targeted. |
| Requirements with no linked test |  | For reference: [N] in the change set |

**Supporting details**

| Field | Required | What to enter |
| --- | --- | --- |
| Test plan link |  | Link. |
| DUT plan |  | Serial numbers. |
| Pre-compliance needed |  | Choose: Yes, No. A previously stored non-empty value may also be displayed. Default: Yes. |
| Equipment list |  | For reference: Derived from the procedures: [N] items |

**Table: Tests to run**

Chosen from the change set.

Starts empty.

Add row or × to remove a row from this work record only (not the source element or BOM).

Columns: Test (editable; free text); Method (editable; free text); Requirement (editable; free text); Why it runs (editable; free text); Run (editable; choose: Yes / No; new row defaults to Yes; current stored value (including an empty value) may also appear).

**Done when:** the questions above are answered and every required field is filled. Tick Submitted.

## 7. Check system and operations

**Who:** Systems Engineer and Manufacturing Engineer. · **Process step:** 04.07 · 04.11

**Goal:** Confirm the change still fits the system and can still be built and supplied.

*On the form:* Does the change still fit the system, and can it still be built?

**Questions to answer**

- Which hardware and firmware combinations must still work together, per product line?
- New supplier? Long-lead items?
- Does a line or station change?
- What must manufacturing, logistics, quality or service know?

**Table: Hardware and firmware compatibility**

Computed across product lines.

Starts empty.

Add row or × to remove a row from this work record only (not the source element or BOM).

Columns: Hardware rev (editable; free text); Firmware (editable; free text); Product line (editable; free text); Status (editable; free text).

**Critical to operations**

| Field | Required | What to enter |
| --- | --- | --- |
| New supplier |  | Choose: Yes, No. A previously stored non-empty value may also be displayed. Default: No. |
| Long-lead item |  | For reference: [from ERP lead times] |

**Supporting details**

| Field | Required | What to enter |
| --- | --- | --- |
| New line or station impact |  | Choose: Yes, No. A previously stored non-empty value may also be displayed. Default: No. |
| Planning notes |  | Anything manufacturing, logistics, quality or service must know. |

**Done when:** the questions above are answered and every required field is filled. Tick Submitted.

## 8. ECA tasks and documents

**Who:** Change owner and each affected owner. · **Process step:** 04.13.02 · 04.13.03

**Goal:** Turn the change into owned tasks and make sure every document is at the release revision.

*On the form:* One task per affected item. Files stay in PDM; record the link and rev.

**Questions to answer**

- One task per affected item: who owns it and what is its status?
- For each document (drawing, schematic, firmware notes, test report, review record): link in PDM, revision, present?

**Table: ECA tasks**

Generated from the affected items.

Starts empty.

Add row or × to remove a row from this work record only (not the source element or BOM).

Columns: Affected item (editable; free text); Action (editable; free text); Owner (editable; free text); Status (editable; choose: Open / In progress / Done; new row defaults to Open; current stored value (including an empty value) may also appear).

**Table: Documentation at the release rev**

Links only; files stay in PDM.

Starts with template rows; fill the editable columns.

Add row or × to remove a row from this work record only (not the source element or BOM).

Columns: Document (read only); Link in PDM (editable; free text); Rev (editable; free text); Present (editable; choose: Yes / No; new row defaults to Yes; current stored value (including an empty value) may also appear).

**Done when:** the questions above are answered and every required field is filled. Tick Submitted.

## 9. Pull the drawing

**Who:** Design engineer, before approval. · **Process step:** PDM drawing · D-0173

**Goal:** Show the released drawing in the part's note before the change is approved, without copying it out of PDM.

*On the form:* Find the released drawing for this part in the drawing folder on this computer and add it to the part's note. The file stays in PDM; the note shows it and records its path, revision and hash.

**Questions to answer**

- Is the drawing folder set for this computer (Settings → MDSE Workbench → External file folders)?
- Which PDF matches this part and the change's revision? The change's revision is listed first; a different revision is marked.
- If there is no drawing, why: a bought part, not released yet, or something else?

**Drawing on the note:** the drawing already on the part's note, and **Find and add…**, which searches the drawing folders on this computer by the part number. The file stays where it is; the note records its folder, path, revision and SHA-256.

**Drawing**

| Field | Required | What to enter |
| --- | --- | --- |
| Drawing | Yes | Choose: — (not selected), Added to the note, No drawing: bought part, No drawing: not released yet, No drawing: other. A previously stored non-empty value may also be displayed. Default: — (not selected). Set to Added to the note by the Find and add button. Choose a No drawing reason otherwise. |
| Why |  | Fill in when there is no drawing or the revision differs. |

**Done when:** Drawing is Added to the note (set by Find and add), or a No drawing reason with Why filled in. Tick Submitted.

## 10. Release and close the loop

**Who:** Lead Engineer approves. · **Process step:** 04.13.04 · 04.10.02 · 04.09.01

**Goal:** Historical only: preserve prior release form fields; do not submit or infer release.

**Questions to answer**

- Review & approve owns separate authorization of exact proposal. ERP, release and protected publication require separate evidence.

**Table: Release readiness**

Computed.

Starts with template rows; fill the editable columns.

Add row or × to remove a row from this work record only (not the source element or BOM).

Columns: Check (read only); Result (read only).

**Table: ERP CSV preview**

Item, rev, BOM and change reference.

Starts empty.

Add row or × to remove a row from this work record only (not the source element or BOM).

Columns: Item (editable; free text); Rev (editable; free text); BOM lines changed (editable; free text); Change reference (editable; free text).

**Critical to release**

| Field | Required | What to enter |
| --- | --- | --- |
| Sections submitted |  | Shown by the tool (read only). |
| Approver | Yes | Lead Engineer. |
| Approval decision |  | Choose: Pending, Approved, Rejected. A previously stored non-empty value may also be displayed. Default: Pending. |
| Release date | Yes | A real date, YYYY-MM-DD. |

**Close the loop**

| Field | Required | What to enter |
| --- | --- | --- |
| Model update list |  | For reference: Drift between released CAD outputs and the model: [N] items |
| Feedback to close |  | For reference: The change request closes on release |

**Milestone held:** Historical fields are retained for inspection; Change cannot approve, release or complete this section.

## 11. Files and evidence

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
