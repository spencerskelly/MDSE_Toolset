# Workflow experience

**Owner-agreed direction:** task-first engineering, not tool-first navigation. Support requesting work as well as doing the work directly; both lead into the same task definition. The engineer should know what to do next, why it matters, and what has actually been saved. Preserve all engineering integrity, review and release gates. This is the intended experience; individual step mappings and interface details remain subject to review in the [workflow catalog](workflows/README.md). It is not a claim of delivered UI.

## Workbench interaction model

| Area | Purpose |
| --- | --- |
| My work | Resume own drafts/active tasks, see incoming requests or work assigned to me, track requests I raised, respond to review, see holds and the next action. Working-copy observations are not global assignments or authenticated approvals. |
| Start task | Search or choose an engineering outcome by verb/object. For applicable tasks choose **Start work** or **Request work**; confirm the relevant context. Do not duplicate the task list by request type. |
| Find & explore | Search PN, ID, name and aliases, inspect the current definition/revision, relationships, structure or evidence. Existing Document/Define/Structure/Verify views remain available for exploration, not four mandatory steps. |
| Workspace | Setup, recovery, enrollment, import history, administrative collaboration and diagnostics; not part of every everyday task. |

Default view should highlight current work and the next action, not every possible function. Common operations are also discoverable from a relevant selected item or command palette. Do not expose duplicate controls that imply different semantics. Retain expert access to available functions without forcing every user through a wizard for read-only exploration.

### Task screen (proposed layout)

```text
Workbench                 Find part, note or task...
My work  |  Start task  |  Explore          Workspace
---------------------------------------------------
Create drawing redline               Draft / Step 2
Part / revision / source      [Change selection...]
✓ Select drawing     ● Mark up     ○ Record & review

Mark up the drawing
  Open working copy
  Your reason and notes...
  [Save draft]                 [Review markup]

Tools for this step
  View original  ·  Previous redlines  ·  Where used
  Optional details ▸
---------------------------------------------------
Next: Review markup             [Back to My work]
```

On a narrow sidebar use a single column and compact step summary. A pop-out may use more space and side-by-side evidence, but must keep the same intent, context and return path. Only one primary action per active step. Provide explicit Back, Save draft, Resume and necessary cancel/close; report actual durable local save or unsaved work; show a specific reason and remedy for holds. No decorative progress, default approval, or false success while a background operation is pending. Retain keyboard access, accessible labels, text status and focus when results or validation refresh.

## Request work or start work

A request is the optional initiation of a work-bearing workflow, not a separate duplicate workflow definition, an engineering approval, or proof the requested facts are correct. Direct work starts without a mandatory request/triage form; capture its necessary driving reason and context in the task itself. Read-only exploration need not support a request. Requests for review/release ask authorized people to review; they never grant those privileges.

### Small request form

| Input | Treatment |
| --- | --- |
| Task and context | S task type; prefill selected item/revision as an asserted context, confirm it or describe an unresolved target. An unresolved description may be submitted for clarification; no engineering operation until exact target and source are resolved. |
| Requested outcome and reason | C concise description of what should be done and why; combine in one prompt when enough. Preserve evidence/constraints and the requester's words. |
| Urgency | C request urgency, proposed choices **Routine**, **Time-sensitive**, **Urgent**. Default shown as Routine and confirmed on submission; require reason when elevated. Urgency communicates timing, not technical severity, risk acceptance, permission or an escalation guarantee. |
| Needed by | V requested date, K if an actual time constraint applies; distinguish a requested date from an accepted commitment. Urgent risks may require separate escalation per approved policy; the tool does not replace that process. |
| Evidence and affected context | V attachment/link and relevant source; K when required to substantiate the request. Keep referenced files in authorized storage; no duplicate upload or invented source facts. |
| Requested by and when | S authenticated actor when available and record timestamp; show identity limitations, never infer authority from editable text. |
| Assigned to | V requested assignee/team; route unassigned to the applicable triage queue. Confirm accountable owner on acceptance, not necessarily on submission. |

Only request outcome/reason, context (or explicit unresolved description) and urgency require ordinary requester judgment. Show relevant tools such as Find part/drawing or attach approved evidence, not execution-specific sections.

### Request-to-work handoff

- Submit request to an authorized visible queue; a local-only or unsaved request is clearly labelled and remains unpublished until actual permitted publication. Do not claim another engineer received it merely because it exists locally.
- In **My work**, show incoming/assigned work, my active tasks, requests I raised and awaiting review. Use task, description, asserted context, urgency/needed-by, owner and actual state; sort/filter without implying assignments from unobserved branches. Triage may accept, ask for clarification, decline/withdraw with reason, or assign/reassign under authorized policy.
- **Accept & start** (or accept for later) on the same linked task. Prefill request context, evidence and reason; resolve uncertain target, confirm scope, ownership and any date commitment. Never silently overwrite request details or the selected revision. Track changes/clarifications and preserve original request provenance. One request maps to one execution task by default; if multiple deliverables require separate tasks, link each explicitly and show outstanding outcomes rather than clone the request.
- Resume the normal task at its first incomplete applicable step. The requester sees actual progress and resulting evidence according to access. A delivered requested outcome (e.g. a prepared draft redline) is not necessarily closed engineering lifecycle, authorization or published release.
- Keep requested, accepted, in progress, needs clarification, declined/withdrawn and delivered distinguishable from saved/draft, verified, approved and released work. These are conceptual UI states, not new persisted status values. Verify existing flow/Issue, draft, assignment and shared publication contracts before choosing the storage model. Protect against duplicate claims and stale handoffs; no automatic overwrite, merge, notification or approval.

## Step and field classification

Every step, field or condition must justify its classification. Classify **against a named milestone**, not simply a global required flag. Existing gates remain in force until any change is reviewed.

| Class | Meaning and presentation |
| --- | --- |
| Critical (C) | Needed to reach the named milestone safely: authority, identity, evidence, eligibility, review, write validation, or necessary user judgment. Show when needed, explain hold; never silently bypass. |
| Conditional (K) | Critical if a specific, testable condition applies (e.g. controlled issue vs draft, FFF effect, changed source). Show trigger and reason; known inapplicability is not a deferral. Unknown applicability is review/hold if it could affect safety or release. |
| Value-add (V) | Improves context, quality or efficiency; available in the step or expandable details. Optional omission is not an error or false completion. If required later, make that milestone's condition explicit. |
| System-derived / verified (S) | Prefill reliable facts from the pinned context and exact sources, or perform a check automatically. Show provenance/status, allow inspection and correction through the proper authority; never ask for duplicate transcription. A system check can itself be a C/K gate. |

User acknowledgment is for a real judgment or commitment, not a checkbox confirming software did its work. Record actual outcomes, not intended outcomes. Never silently mark an inapplicable, deferred, failed or unexecuted critical check as passed. Saving progress with unresolved review is allowed only by existing policy; completing the affected milestone is not.

## Work lifecycle

1. Select task and explicit target: vault UID, stable element/flow identity, applicable part PN and revision; source and mode when relevant. Pin across note navigation. Changing target requires explicit revalidation or starting a separate task; do not retarget a saved flow implicitly. Verify freshness at each governed action.
2. Show the next applicable step, required inputs and relevant supporting functions. Pre-fill only observed facts; indicate source, ambiguity or missing facts.
3. Run functions at point of need: inspect where-used, search documents, open original/working copy, compare BOM, select requirements, invoke Testbench, or review a diff. Return to the same flow/step/selection; never silently switch the task target or authorize writes merely by opening an artifact.
4. Show exact proposed effects before an authorized write. Existing transaction, lease, native durability, source/target identity and approval checks are enforced outside UI presentation. Failure preserves work and gives the next safe action; no blind retry.
5. Distinguish **local draft**, **review-ready**, **submitted (recorded)**, **applied/verified (actual effects)** and **released/published (authorized)** outcomes. Submission alone is not verification or release. These are presentation milestones, not new stored status values or implicit approval. Lifecycle responsibilities and protected publication remain governed by the existing contracts. Make later follow-up visible in My work.

## Review before implementation

For each task, record trigger, actor, context, intended output, direct-work path, request entry (if applicable), handoff, critical/conditional checks, optional functions, source of each field, exceptions, and acceptance scenarios. Review the default screen at narrow sidebar width and pop-out. Start with high-frequency tasks; preserve expert functions and existing safe behavior. Use [the workflow catalog](workflows/README.md) and [verification](07_Verification.md).

Avoid a new generalized workflow engine until a reviewed flow demonstrates a need not met by the current flow definitions/records and shared operation interfaces. A cleaner UI is not a reason to replace the data model, duplicate writers, change required-field semantics or skip qualification.
