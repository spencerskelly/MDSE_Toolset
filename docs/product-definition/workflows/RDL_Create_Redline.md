# Create drawing redline (RDL)

Status: **direction agreed; detailed design under review** — direct draft preparation and request entry accepted as product direction; proposed step/field mapping and lifecycle details still require review. No change to current RDL gate logic. Trace UC-04, MDSE-PLM-002, MDSE-PLM-003, MDSE-DAT-002, MDSE-DAT-004, MDSE-UX-001. See [workflow experience](../Workflow_Experience.md) and [redline implementation](../../../tools/workbench/src/redlines.ts). Current implementation/source version matters; do not assume a live writer or release is qualified.

## Task

A designer or reviewer notices a drawing error or proposed change and needs an identifiable, traceable markup without editing the controlled original. Start from a selected part/revision, document view, or Start task. If started from a document, resolve the exact applicable part/revision or hold. Multiple drawings/revisions require explicit selection; never choose latest solely by filename or date.

Primary output: an authorized **draft** working copy, then verified redline evidence associated with the exact baseline and a visible follow-up. Controlled issue to others and incorporation/cancellation are separate review milestones, not automatically completed by a successful export. An RDL draft is not an approved change or released drawing.

## Two entry points, one redline task

| Entry | Engineer / requester experience |
| --- | --- |
| **Create redline** | Start the existing task directly with the selected drawing/part context and reason. No separate request, approver, recipient or ECO required merely to work on a permitted draft. |
| **Request redline** | Describe the desired markup/change, why, relevant drawing/PN/revision **if known**, or the requester's own part description. Optionally provide request-eligible work fields (e.g. sheet, affected mark/location, known applicability), evidence, desired date and preferred assignee. Preserve exact wording; show authoritative part name/description separately when resolved. Do not require a markup copy, deviation table, approval or disposition to place the request. |

Example request (synthetic):

```text
Request drawing redline
PN: EXAMPLE-001   Drawing revision: A01   [Find drawing]
Part in my words: "fan tray"
Official description: Cooling subassembly  (from model)
What needs to change and why?
  Clarify the drawing note before the next build.
Known details ▸ Sheet/location, applicability, evidence
Urgency: Time-sensitive
Needed by: [date]                  Optional evidence ▸
Requested by: [observed actor]     Assign to: Unassigned
[Save draft]                         [Submit request]
```

Queue: show request title, selected/asserted baseline, urgency and reason, requested-by/owner and actual state. A person with authorization accepts the work, confirms the correct baseline and scope, then continues directly at the select drawing/reason step with relevant request inputs already present. The engineer may correct the selected target/revision or other editable work inputs after review, while the original request (including "fan tray") remains exactly as submitted. Official description follows the resolved authoritative part; a request description does not override it. Search for "fan tray" can find the original request and its verified linked task/part even if the current official name changes. If an accepted request names a stale or ambiguous drawing, hold for clarification before copying. Preserve original request evidence and provenance for material corrections; no second RDL workflow definition required solely because it originated as a request.

Requested outcome defaults to **prepare a traceable draft redline**; where controlled issue or temporary use is explicitly requested, its applicable subsequent gates still apply. The engineer can deliver draft markup evidence and the requester can see it without falsely closing the deviation/ECO or approving manufacturing use. See [common request handoff](../Workflow_Experience.md#request-work-or-start-work).

## Proposed default path

| Step | Required for this milestone | Interface / point-of-need tools |
| --- | --- | --- |
| 1. Select drawing & reason | C: exact UID, PN, baseline revision, verified mapped drawing reference/hash, reason; resolve ambiguity and source mismatch. S: actor, timestamp, drawing status and open redline observations. | Show part & rev, candidate links; pick correct drawing and enter reason once. **Create working copy** only after source and write preflight. Tools: Find drawing, view original, other redlines, where-used. |
| 2. Mark up | C: verified unique working-copy association; edit copy only, retain original; explicit save, capture evidence, recheck current copy. | **Open markup copy** (Inkling or supported editor); keep flow pinned. **Save draft** and resume copy. Tools: side-by-side original, open previous redlines, document viewer. |
| 3. Record & review | C: concise summary of marked changes and evidence; exact export/association preview and destination verification before guarded export. K: deviation details, FFF assessment and lot/serial/effectivity if applicable to issue or temporary deviation; unknown FFF/impact is a review hold for affected issue/disposition. | Review markup/output and follow-up owner. Show only applicable added fields. **Prepare / export redline** with verified readback when allowed. Tools: compare, comment details, affected BOM / requirements. |
| 4. Issue & disposition (later work) | C for controlled issue: authorized decision, actual recipient/scope and evidence; C for closure: accountable owner, review timing, exact item decisions and evidence of incorporated ECO or reason for cancellation. K: temporary instructions, lot scope, notifications and linked change. | Task appears in My work for designated responsible person / reviewer. Show required gate based on requested action. No automatic email/send/approval/release. |

The first three steps target draft preparation and traceable evidence. Whether a specific export is authorized before controlled issue depends on the actual storage/approval policy and existing guards. A failed/held operation must never be recorded as exported. Keep the existing full-flow completion/Review semantics until explicitly reviewed; later work is not marked complete simply because markup exists.

### Example screen (synthetic)

```text
Create drawing redline                    Draft
Part: EXAMPLE-001   Baseline: A01
Drawing: Selected from verified reference     Change
✓ Select drawing       ● Mark up       ○ Review

Reason: Correct an ambiguous drawing note.

[ Open working copy ]   View original
Working copy: Linked · Draft; not released
[ Save draft ]                     [ Review markup ]

Related tools ▸ Open redlines · Where used
```

No user needs to retype verified PN, drawing rev, path, source hash, flow GUID or author. A requester may enter known PN/revision or describe an unresolved part; the engineer confirms or changes the referenced work context, not the immutable business identity. The live released description is read-only; retain original request wording in its own field. Show observed identity and status; advanced evidence remains inspectable. Show a plain-language failure/remedy, not a buried exception or unchecked box.

## Existing field / gate review

Grouped by existing section and field identifiers from `REASON_BLOCKS` and RDL. Classification below is a **proposal**; keep all existing req flags and stored field/section keys until owner review and compatibility assessment.

| Existing inputs | Proposed treatment | Justification |
| --- | --- | --- |
| rs.type, rs.stmt, r.reason; rs.src | C single reason input for draft; carry accepted request context and reason (if any). K source evidence if cited; carry both existing required reason fields consistently without asking twice. | Avoid duplicated reason; preserve legacy differing values and ask when they conflict. |
| rs.eco, rs.econo | K if part of an existing/required change; no unconfirmed default ECO. | Draft can be standalone where permitted; existing change association must resolve exactly. |
| rs.by, r.by; r.part, r.rev, r.status, r.type, r.used; opendev | S actor and verified authoritative context, computed where-used/open records with freshness/provenance; distinguish original asserted PN/revision or description from resolved referenced part and editable work context. | Do not ask users to copy facts; display unresolved source or missing metadata visibly. |
| r.urg | C urgency for a request, V for direct draft unless applicable timing/policy makes it K. Carry request urgency and reason; confirm actual commitment separately. | Routine draft should not require arbitrary priority. Request urgency cannot bypass engineering review. |
| m.copy, m.link, m.tool; m.fmt, m.stamp, m.stale | C verified copy/link and supported editor; S format, draft label and staleness policy; avoid manually typing tool default or metadata. | Actual draft evidence and safe copy are essential; renderer label is not proof of a physical page stamp. |
| m.sheets | V if useful; K when location is necessary to apply/review deviations. | Derive from captured annotations where supported; allow correction. |
| d.summary, items; d.fff, d.applies, d.eff | C summary and actual change evidence; K item-level details, FFF review, affected lot/configuration before applicable issue/disposition. | Do not default effectivity or infer FFF; preserve explicit item decisions. |
| s.appr, s.dec, s.to, s.who, s.method, s.date, s.status | K at controlled issue: authorized decision and actual recipient/scope; S event timestamps/status where observed, V extra delivery detail unless policy requires. | Do not require recipient to start an internal draft; do not conflate a typed approver with authenticated approval. |
| entries, l.owner, l.review, l.plan, l.eco, l.notify | C for tracked follow-up: actual owner and due/review timing; K exact ECO when incorporating; S derived entries from reviewed data; V notification preference where allowed. | Open items remain visible; do not claim list entries or messages exist merely because form fields are filled. |
| decide, x.subs, x.who, x.date, x.next | C for disposition/closure: per-item outcome/evidence plus authorized reviewer; S submission counts; K linked change where incorporated. | No draft/export-only closure. |

## Exceptions and acceptance

- Start from both global task list and drawing/part context, either requesting or performing the work. A request can be clarified/declined before execution; acceptance preserves request provenance, avoids duplicate manual entry and validates stale/ambiguous context. Do not claim the request is shared or assigned until verified. A delivered draft is not a released drawing. In either route, pin correct revision even when another Obsidian note opens. Duplicate or missing source association, wrong revision, stale source, unavailable root, existing conflicting/duplicate working copy or changed destination hold safely.
- After acceptance, edit the work item (including a deliberate target correction before copying), then reopen the original request and confirm original field values/wording are unchanged. Search using the requester's phrase, a former name and current description; show only verified part links. Rename the authorized part description in a synthetic fixture and refresh the task display without rewriting historical request, baseline, approval or independently assigned PN.
- Produce draft and reopen the same working copy; preserve original digest, exact link/evidence, and interrupted editing. Export checks actual copy and destination, retains original and retained work on failure; no blind retry, overwrite or falsely completed receipt. Review completed/reconciled export without duplicating it.
- Do not expose an unqualified managed write path through this simpler UI. Actual Inkling/desktop, native durability, permissions and protected review still need acceptance. Test against a disposable synthetic vault including interruption, stale source/target, denial and reopen after an upgrade.
- Confirm optional fields are not demanded on the draft path **only after** approved field/milestone compatibility mapping. Controlled issue cannot proceed without decision/identity/scope; follow-up disposition remains pending until reviewed. Legacy RDL records and existing field/section meaning survive.

## Owner walkthrough

Review these together before changing runtime:

- **Agreed:** normal immediate outcome is a traceable draft markup plus reason/summary, with controlled issue and disposition as subsequent review work. Draft does not authorize manufacturing. Accepting a request must lead into this same path.
- At which milestone must the accountable follow-up owner/review timing be supplied? Recommended: before handing off the tracked item, not before opening the drawing.
- Which conditions require row-by-row deviations, lot/effectivity and FFF assessment? Recommended: when a redline is intended to control temporary use or affects a change/disposition; unclear applicability holds that decision.
- Which functions should be visible beside the markup action? Recommended: original drawing, open redlines, relevant where-used; other model views under Tools.
