# Workflow experience

**Direction:** task-first engineering, not tool-first navigation. The engineer should know what to do next, why it matters, and what has actually been saved. Preserve all engineering integrity, review and release gates. This is the intended experience; individual step mappings and interface details remain subject to review in the [workflow catalog](workflows/README.md). It is not a claim of delivered UI.

## Workbench interaction model

| Area | Purpose |
| --- | --- |
| My work | Resume own drafts/active tasks, respond to assigned review, see holds and the next actionable step. Working-copy observations are not global assignments or authenticated approvals. |
| Start task | Search or choose an engineering outcome by verb/object. Start with current element only after confirming it, or select the correct target first. |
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

For each task, record trigger, actor, context, intended output, normal path, critical/conditional checks, optional functions, source of each field, exceptions, and acceptance scenarios. Review the default screen at narrow sidebar width and pop-out. Start with high-frequency tasks; preserve expert functions and existing safe behavior. Use [the workflow catalog](workflows/README.md) and [verification](07_Verification.md).

Avoid a new generalized workflow engine until a reviewed flow demonstrates a need not met by the current flow definitions/records and shared operation interfaces. A cleaner UI is not a reason to replace the data model, duplicate writers, change required-field semantics or skip qualification.
