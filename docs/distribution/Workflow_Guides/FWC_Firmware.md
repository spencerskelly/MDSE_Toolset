---
mdseGuide: FWC
flow: "Firmware"
generatedBy: mdse-workbench flow guide
---

# Firmware flow — how to complete it

> Written by the MDSE Workbench from the flow definition, so the fields below match the form. The Workbench replaces this note when it changes; to keep your own version, delete the `generatedBy` line.

## What this flow is for

Plan and record a firmware release with its properties visible line by line, its compatibility stated and its notes written.

**Start it on:** Firmware part.

Select the firmware part's note, then Flow → Firmware → Start work.

**You are finished when:** All four sections show Submitted. The YAML preview shows every changed property against the starting value.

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
| Target hardware | Separate with commas |
| Issue fixed | ISS flow ID. |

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
| 2 | Identify the firmware | Software Engineer. | Nothing required |
| 3 | Set the properties | Software Engineer. | Version, Target hardware |
| 4 | Compatibility and requirements | Software Engineer, with Systems. | Backward compatible, How it reaches units |
| 5 | Release notes and verification | Software Engineer; Validation Engineer. | Release notes |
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

## 2. Identify the firmware

**Who:** Software Engineer. · **Process step:** Firmware

**Goal:** Confirm the firmware and where it is built from.

*On the form:* Pick the firmware release being changed. The tool loads its properties file, so every edit below shows against the current release. Changing the release reloads the form.

**Questions to answer**

- Which firmware, which release state, which hardware does it run on (shown)?
- Which working branch?

**Critical to the change**

Which firmware, which hardware

| Field | Required | What to enter |
| --- | --- | --- |
| Firmware |  | Shown by the tool (read only). |
| Release state |  | Shown by the tool (read only). |
| Runs on |  | Shown by the tool (read only). |

**Supporting details**

| Field | Required | What to enter |
| --- | --- | --- |
| Repository |  | Shown by the tool (read only). |
| Working branch |  | Branch. |

**Done when:** the questions above are answered and every required field is filled. Tick Submitted.

## 3. Set the properties

**Who:** Software Engineer. · **Process step:** Firmware

**Goal:** Set each property of the release. Changed lines are highlighted in the YAML preview with the value they replace.

*On the form:* These are the properties that define a firmware release. Edit the ones this change needs. The file below updates as you type, with each changed line marked, so reviewers see the change without a code diff.

**Questions to answer**

- Version and target hardware?
- Bootloader, protocol, CAN database, config schema?
- Feature settings: wireless load management, fault report limit, over-the-air update, log level?

**Critical properties**

Anything here can break compatibility

| Field | Required | What to enter |
| --- | --- | --- |
| Version | Yes | Filled from the selected note; a change shows the old value. This form does not grant authority to change the source. |
| Target hardware | Yes | Separate with commas |
| Minimum bootloader |  | Free text. |
| Network protocol |  | Choose: — (not selected), thread-1.3, thread-1.4, none. A previously stored non-empty value may also be displayed. Default: — (not selected). |
| CAN database |  | Free text. |

**Supporting properties**

| Field | Required | What to enter |
| --- | --- | --- |
| Config schema |  | Free text. |
| Wireless load management |  | Choose: — (not selected), enabled, disabled. A previously stored non-empty value may also be displayed. Default: — (not selected). |
| Fault report limit (s) |  | Free text. |
| Over-the-air update |  | Choose: — (not selected), true, false. A previously stored non-empty value may also be displayed. Default: — (not selected). |
| Log level |  | Choose: — (not selected), error, warn, info, debug. A previously stored non-empty value may also be displayed. Default: — (not selected). |

**firmware.properties.yaml:** a live preview of the properties file. Changed lines are highlighted and show the value they replace.

**Done when:** the questions above are answered and every required field is filled. Tick Submitted.

## 4. Compatibility and requirements

**Who:** Software Engineer, with Systems. · **Process step:** Firmware

**Goal:** State what the release works with and how it reaches units.

*On the form:* Say what the change breaks and what it must still satisfy.

**Questions to answer**

- Backward compatible?
- Needs a hardware revision?
- How it reaches units (over the air, service tool, production only)?
- Rollback available?
- Which requirements does it touch?

**Critical to the release**

| Field | Required | What to enter |
| --- | --- | --- |
| Backward compatible | Yes | Choose: — (not selected), Yes, No, With conditions. A previously stored non-empty value may also be displayed. Default: — (not selected). |
| Needs a hardware rev |  | None, or the rev. |
| How it reaches units | Yes | Choose: — (not selected), Over the air, Service tool, Factory only. A previously stored non-empty value may also be displayed. Default: — (not selected). |
| Rollback available |  | Choose: Yes, No. A previously stored non-empty value may also be displayed. Default: Yes. |

**Table: Requirements this firmware satisfies**

Re-verify any that this change touches.

Filled from the model: the requirements linked to the selected element.

Add row or × to remove a row from this work record only (not the source element or BOM).

Columns: Requirement (read only); Requirement text (read only); Status (read only).

**Done when:** the questions above are answered and every required field is filled. Tick Submitted.

## 5. Release notes and verification

**Who:** Software Engineer; Validation Engineer. · **Process step:** Firmware

**Goal:** Tell installers what changed and link the verification.

*On the form:* Notes for the people who will install it, and the link to the test plan that verifies it.

**Questions to answer**

- Release notes, for whoever installs it?
- Release tag?
- Which Test plan flow verifies it, and which issue does it fix?

**Critical to the release**

| Field | Required | What to enter |
| --- | --- | --- |
| Release notes | Yes | What changed, for whoever installs it. |
| Release tag |  | Tag. |
| Test plan flow ID |  | TPL flow ID. |
| Issue fixed |  | ISS flow ID. |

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
