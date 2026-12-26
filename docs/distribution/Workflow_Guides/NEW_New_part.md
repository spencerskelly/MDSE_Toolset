---
mdseGuide: NEW
flow: "New part"
generatedBy: mdse-workbench flow guide
---

# New part flow — how to complete it

> Written by the MDSE Workbench from the flow definition, so the fields below match the form. The Workbench replaces this note when it changes; to keep your own version, delete the `generatedBy` line.

## What this flow is for

Create a draft product, assembly or part; reuse existing definitions and exact BOM occurrences, then review and number through separate controlled operations.

**Start it on:** Existing part, assembly or product to reuse (optional).

Choose Flow → New part → Start work or Request work. To start from an existing concrete part select its note first; otherwise start blank (request acceptance offers Start blank). Alternatively search within NEW and choose Use as definition source. The Rapid definition card is the actual draft creator.

**You are finished when:** Rapid definition creates one unnumbered model draft linked to the task. All required sections are current for the planning record only. Number, finish definition, review and release via separate guarded operations. Do not interpret a complete record as an approved or released part.

**Review increment — reuse inspection and corrected planning guidance.** Actual part creation, numbering and release are separate; the proposed integrated path awaits owner decisions.

- Before assigning a PN: use Check for existing parts; type an internal PN, exact preliminary reference (PRE-UID), exact manufacturer code, description, or alias, then Search (or Enter). Search buttons reuse current description, MPN or original request PN/wording. Expand each candidate to Open note in tab, inspect direct BOM and where used. Search is indexed working-vault evidence only; no match does not certify uniqueness. Check the authoritative registry and pending work independently.
- For an existing usable part, reuse its PN; for a change of released design use Change. Never create a duplicate merely because a request was submitted. For a genuinely new part, use Work type → Structure → + New… → Part / assembly — number pending (Review) or New numbered part / assembly — coordinator only. Enter Name, Folder, Description; Preview, then Create or Cancel. In the Edit Add element path choose Object / part, Number pending (Review) or Issue next sequential PN (online coordinator only), Preview then Apply (confirm coordinator for permanent issuance). Create concept drafts with Number pending. After creating a NEW draft, use Request permanent PN (or Refresh permanent PN request if the definition changed). The full PRE-UID is the preliminary reference and remains searchable after assignment; never enter it in partNumber, ERP or PDM. A request captures exact draft UID and hash, not a number reservation. No final PN is assigned offline.
- Rapid definition: enter New description, choose Product / Assembly / Part, Make or Buy (or blank pending review), Why this is a new definition, and confirm duplicate/reuse review Yes. Blank may be selected by starting with no source. For a captured source, each direct occurrence starts Keep; choose Remove, Replace existing (exact note path, UID or unique PN, reason required), or Request new PN (one or more changed specifications, submit child NEW request, then resolve to actual replacement). Open notes, BOM and where-used without leaving the flow. Kept occurrences preserve quantity, unit, reference designators and exact revision pins; subassemblies remain references, not flattened copies. No row count cap.
- For the coordinator: publish/reconcile the pending concept and request to the approved protected vault, resolve duplicates on current authority inventory, use Numbering Register → PN requests in this working vault → Open NEW record or Open concept note, review the current request and approved range, and in the actual draft note select Edit → Part and links. Confirm the serialized authority lane and preview the next permanent PN; Apply only in the single designated online allocation checkout. Local preview is not a remote reservation. Confirm protected publication and sync before using the permanent PN. On stale evidence refresh the request; on a collision hold, never renumber an issued PN.
- For each supported direct scalar specification choose Keep, Remove or Change (new literal of the same kind and rationale). Preview governed draft, inspect, Create unnumbered draft or Cancel preview. Open the created draft in a new tab. Source identity and child evidence are checked; unresolved or unsupported native occurrences hold the draft rather than omit lines. To change a nested assembly, open a separate NEW for that assembly and replace it in the parent. To add new independent occurrences or edit quantities, use the native model editor after draft creation. Legacy carry flags and design table remain planning notes, not the actual draft BOM. No manufacturer-equivalence, document, verification or release approvals are copied. Use the existing classification catalog and Structure Review if unresolved. Make/buy is independent from specification/revision control; use the governed control method editor where applicable. Record each manufacturer/MPN separately using governed part metadata or reviewed import; link supporting documents via Document association. Only revision-controlled drawings display inline. Use Specify, BOM Import, Document and Change for the related controlled work. AI may prepare evidence/proposals only; no automatic writes or approval.

## Request work or start work

- **Start work:** select the matching engineering element when applicable; confirm the actual identity, PN and revision. **Request work:** submit the outcome/why, optional PN, revision, part wording, needed-by date, and intended engineer (Unassigned or a registered author). These are search/context hints only, never authoritative facts.
- **Urgency:** Routine / Time-sensitive / Urgent. Default Routine; a reason is required for elevated urgency.
- **My work:** open your saved records, local drafts and requests. Review the original submitted intent and explicitly choose the actual target. Search by PN, revision or description; Open note in tab, Use as requested target, Submit request or leave without submitting. An original request remains immutable; compatible fields seed editable working inputs. Do not create competing work for an already linked request.

**Additional details (optional request inputs)**

| Field | Options / input |
| --- | --- |
| Reason type | Choose: — (not selected), Requirement change, Issue or defect, Test result, Customer or field feedback, Supplier or sourcing, Regulatory or compliance, Obsolescence, Process improvement, Other. Initially: — (not selected). |
| Source reference | Issue, requirement, redline or test ID. |
| Notes | Anything to record about this part, including other material, color or finish. |
| Function delivered (MDSE Function) | Function. |
| Concept summary | How does this part deliver the function? |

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
| 2 | Start from | Any engineer. | Start from |
| 3 | Identify the part | Part owner. | Description, Element type (MDSE Object subtype), Object role (Product / Assembly / Part), Material (mechanical only), Make or buy |
| 4 | Requirements and concept | Discipline lead. | Function delivered (MDSE Function), Concept summary |
| 5 | Design the part | Mechanical, Electrical and Embedded. | Nothing required |
| 6 | Verify the part | Validation Engineer. | Nothing required |
| 7 | Check operations | Manufacturing Engineer. | New supplier |
| 8 | Documents and release | Lead Engineer approves. | Approver, Recorded / proposed release date |
| 9 | Files and evidence | The tool writes the flow record when you submit a section. | No Submitted box |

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

## 2. Start from

**Who:** Any engineer. · **Process step:** Reuse search

**Goal:** Decide whether this part starts from an existing one, and what carries over.

*On the form:* Start blank or use an existing part as planning context. Search for reusable parts first. No source or model mutation occurs in this form.

**Questions to answer**

- Blank, or an existing product, assembly or part?
- How does the new part relate to the source: derived from, variant of, replaces?
- Which groups carry over: definition fields, BOM lines, requirement links, test links, document links?

**Starting point** (critical)

| Field | Required | What to enter |
| --- | --- | --- |
| Start from | Yes | Choose: Blank part, Existing part or assembly. A previously stored non-empty value may also be displayed. Default: Existing part or assembly. Choose the source before opening the flow. Changing this choice does not reload or remove retained inputs; start a new blank draft if needed. |

**Source part** (critical) — Shown only when starting from an existing part.

The part you are copying from

| Field | Required | What to enter |
| --- | --- | --- |
| Relationship to the source |  | Choose: Derived from, Variant of, Replaces. A previously stored non-empty value may also be displayed. Default: Derived from. Intent only; no relationship or change is created. Replaces requires separate Change review. |
| Source revision |  | Shown by the tool (read only). |
| Source element type |  | Shown by the tool (read only). |
| Source where-used |  | Shown by the tool (read only). |

**Carry over from the source** — Shown only when starting from an existing part.

Planning selections only. Existing prefilled values and BOM rows are not automatically reloaded or removed; review them explicitly. No links or approval are copied.

| Field | Required | What to enter |
| --- | --- | --- |
| Part definition fields |  | Choose: Yes, No. A previously stored non-empty value may also be displayed. Default: Yes. |
| BOM lines |  | Choose: Yes, No. A previously stored non-empty value may also be displayed. Default: Yes. |
| Requirement links |  | Choose: Yes, No. A previously stored non-empty value may also be displayed. Default: Yes. |
| Test links |  | Choose: Yes, No. A previously stored non-empty value may also be displayed. Default: Yes. |
| Document links |  | Choose: Yes, No. A previously stored non-empty value may also be displayed. Default: Yes. |

**Done when:** the questions above are answered and every required field is filled. Tick Submitted.

## 3. Identify the part

**Who:** Part owner. · **Process step:** 04.01.02 · 04.02.02 · 04.03.02

**Goal:** Give the new part its identity and the choices that control form, fit and function.

*On the form:* Identity and element type first. Saving this form does not reserve a PN. The element type decides which groups appear.

**Questions to answer**

- What is it (description)?
- Which element type and part type?
- Mechanical: which material, finish and colour (from the lists)?
- Make or buy? Manufacturer and manufacturer part number if bought.
- Which product line uses it?

**Critical to the part**

Identity, element type, and what controls form, fit and function

| Field | Required | What to enter |
| --- | --- | --- |
| New part number (not issued here) |  | Shown by the tool (read only). |
| Starting revision |  | Starts as A. |
| Description | Yes | Filled from the selected note; a change shows the old value. This form does not grant authority to change the source. What is this part? |
| Element type (MDSE Object subtype) | Yes | Filled from the selected note; a change shows the old value. This form does not grant authority to change the source. Choose: — (not selected), mechanical, electrical, circuit, software, firmware, part. A previously stored non-empty value may also be displayed. Mechanical parts show Material, color and finish. Electrical, circuit, firmware and software show firmware fields. |
| MDSE element |  | Shown by the tool (read only). |
| Object role (Product / Assembly / Part) | Yes | Filled from the selected note; a change shows the old value. This form does not grant authority to change the source. Choose: — (not selected), Part, Assembly, Product. A previously stored non-empty value may also be displayed. |
| Proposed lifecycle / planning only |  | Choose: In design, Released, Phase out, Obsolete. A previously stored non-empty value may also be displayed. Default: In design. |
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
| Product line |  | Filled from the selected note; a change shows the old value. This form does not grant authority to change the source. Choose: — (not selected), IPC, GSE, MHE, BMID, PD, RV, PT. A previously stored non-empty value may also be displayed. The governed businessLine list; IPC when more than one line uses it (MOD-188). |
| Make or buy | Yes | Filled from the selected note; a change shows the old value. This form does not grant authority to change the source. Choose: — (not selected), Make, Buy. A previously stored non-empty value may also be displayed. |
| Manufacturer |  | Filled from the selected note; a change shows the old value. This form does not grant authority to change the source. |
| Manufacturer part number |  | Filled from the selected note; a change shows the old value. This form does not grant authority to change the source. |
| Proposed alternate references (not approval) |  | Free text. |
| Certification impact |  | Choose: None, Review needed, Recertify. A previously stored non-empty value may also be displayed. Default: None. |
| Notes |  | Anything to record about this part, including other material, color or finish. |

**Done when:** the questions above are answered and every required field is filled. Tick Submitted.

## 4. Requirements and concept

**Who:** Discipline lead. · **Process step:** 04.01.01 · 04.01.02 · 04.01.03

**Goal:** Tie the part to the function it delivers and the requirements it satisfies before designing it.

*On the form:* Link the part to the model: the function it delivers and the requirements it satisfies. Check for similar parts before creating a new one.

**Questions to answer**

- Which function does it deliver?
- Are there similar parts already? Review before creating a new one.
- Summarise the concept.
- Which requirements does it satisfy, of what type, and how will each be verified?

**Critical to the part**

| Field | Required | What to enter |
| --- | --- | --- |
| Function delivered (MDSE Function) | Yes | Function. |
| Similar parts in the registry |  | For reference: Use Check for existing parts above. Review exact PN, MPN and similar descriptions before creation. |
| Concept summary | Yes | How does this part deliver the function? |
| Recorded concept review (not approval) |  | Choose: Pending, Approved, Rework. A previously stored non-empty value may also be displayed. Default: Pending. |

**Table: Requirements this part satisfies**

Type is the MDSE Requirement subtype; Verified by is the Verification subtype.

Starts empty.

Add row or × to remove a row from this work record only (not the source element or BOM).

Columns: Requirement (editable; free text); Type (editable; choose: — (not selected) / functional / design / standard / stakeholder / engineering; new row defaults to — (not selected); current stored value (including an empty value) may also appear); Verified by (editable; choose: — (not selected) / test / analysis / inspection / demonstration; new row defaults to — (not selected); current stored value (including an empty value) may also appear).

**Done when:** the questions above are answered and every required field is filled. Tick Submitted.

## 5. Design the part

**Who:** Mechanical, Electrical and Embedded. · **Process step:** 04.01.04 · 04.02.04 · 04.03.04

**Goal:** Record the design outputs (links and revisions only; CAD stays in PDM).

*On the form:* Details by discipline. CAD files stay in PDM; this holds the link and rev only.

**Questions to answer**

- Drawing or spec link and revision?
- Firmware version and target hardware, if it has firmware?
- BOM lines, if it is an assembly or product?
- Has the DFMEA been reviewed?

**Firmware (electrical and embedded parts)** — Shown only for electrical, circuit, firmware and software element types.

| Field | Required | What to enter |
| --- | --- | --- |
| Firmware version |  | Free text. |
| Target hardware rev |  | Free text. |
| Source reference |  | Free text. |

**Design data**

| Field | Required | What to enter |
| --- | --- | --- |
| Drawing or spec reference (planning) |  | Logical root / relative path or reference. |
| Drawing rev |  | Free text. |
| DFMEA reviewed |  | Choose: Yes, No. A previously stored non-empty value may also be displayed. Default: No. |

**Table: Legacy BOM planning rows (not draft creation)** — Shown only when the part type is Assembly.

Use Rapid definition above for exact occurrences. These legacy editable rows are retained for historical planning only.

Filled from the model: the selected assembly's direct children.

Add row or × to remove a row from this work record only (not the source element or BOM).

Columns: Find (editable; free text); Part number (editable; free text); Description (editable; free text); Rev (editable; free text); Qty (editable; free text); UoM (editable; free text); Ref des (editable; free text); Make/Buy (editable; choose: — (not selected) / Make / Buy; new row defaults to — (not selected); current stored value (including an empty value) may also appear); Lifecycle (editable; choose: In design / Released / Phase out / Obsolete; new row defaults to In design; current stored value (including an empty value) may also appear).

**Done when:** the questions above are answered and every required field is filled. Tick Submitted.

## 6. Verify the part

**Who:** Validation Engineer. · **Process step:** 04.08 · Verify

**Goal:** Plan the verification of the new part.

*On the form:* Plan how each requirement will be shown to be met.

**Questions to answer**

- Which revision is tested?
- Which tests, by which method?
- Pre-compliance needed? Which units (DUT plan)?

**Critical to verification**

| Field | Required | What to enter |
| --- | --- | --- |
| Design rev under test |  | A. |
| Requirements with no linked test |  | For reference: Not computed by this form; review linked requirements and test cases separately. |
| Pre-compliance needed |  | Choose: Yes, No. A previously stored non-empty value may also be displayed. Default: No. |
| DUT plan |  | Serial numbers. |

**Table: Tests to run**

Method is the MDSE Verification subtype.

Starts empty.

Add row or × to remove a row from this work record only (not the source element or BOM).

Columns: Test (editable; free text); Method (editable; choose: — (not selected) / test / analysis / inspection / demonstration; new row defaults to — (not selected); current stored value (including an empty value) may also appear); Run (editable; choose: Yes / No; new row defaults to Yes; current stored value (including an empty value) may also appear).

**Done when:** the questions above are answered and every required field is filled. Tick Submitted.

## 7. Check operations

**Who:** Manufacturing Engineer. · **Process step:** 04.11

**Goal:** Make sure the part can be bought and built.

*On the form:* Can it be sourced and built?

**Questions to answer**

- New supplier?
- Long-lead items?
- Line or station impact?
- Notes for manufacturing, logistics, quality or service?

**Critical to operations**

| Field | Required | What to enter |
| --- | --- | --- |
| New supplier | Yes | Choose: — (not selected), Yes, No. A previously stored non-empty value may also be displayed. Default: — (not selected). |
| Long-lead item |  | For reference: Not connected to ERP; check separately. |
| New line or station impact |  | Choose: Yes, No. A previously stored non-empty value may also be displayed. Default: No. |

**Supporting details**

| Field | Required | What to enter |
| --- | --- | --- |
| Planning notes |  | Anything manufacturing, logistics, quality or service must know. |

**Done when:** the questions above are answered and every required field is filled. Tick Submitted.

## 8. Documents and release

**Who:** Lead Engineer approves. · **Process step:** 04.13.03 · 04.01.08 · 04.10.02

**Goal:** Have every document at the release revision and record the decision.

*On the form:* Record intended evidence only. CAD and controlled drawings remain in PDM; supporting documents remain in SharePoint. Use Document association to verify and link sources. No release or readiness verification is performed here.

**Questions to answer**

- For each document: link, revision, present?
- Do the ERP lines look right?
- Approver, decision and release date?

**Table: Planned documentation for release**

Planning only; controlled drawings in PDM, supporting documents in SharePoint.

Starts with template rows; fill the editable columns.

Add row or × to remove a row from this work record only (not the source element or BOM).

Columns: Document (read only); Source reference (planning) (editable; free text); Rev (editable; free text); Present (editable; choose: Yes / No; new row defaults to Yes; current stored value (including an empty value) may also appear).

**Table: Proposed ERP rows (not export)**

Item, rev, BOM and change reference.

Starts empty.

Add row or × to remove a row from this work record only (not the source element or BOM).

Columns: Item (editable; free text); Rev (editable; free text); BOM lines (editable; free text); Change reference (editable; free text).

**Critical to release**

| Field | Required | What to enter |
| --- | --- | --- |
| Sections submitted |  | Shown by the tool (read only). |
| Approver | Yes | Lead Engineer. |
| Recorded decision (not authenticated) |  | Choose: Pending, Approved, Rejected. A previously stored non-empty value may also be displayed. Default: Pending. |
| Recorded / proposed release date | Yes | A real date, YYYY-MM-DD. |

**Done when:** the questions above are answered and every required field is filled. Tick Submitted.

## 9. Files and evidence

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
