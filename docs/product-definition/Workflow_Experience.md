# Workflow experience

**Owner-agreed direction:** task-first engineering, not tool-first navigation. Support requesting work as well as doing the work directly; both lead into the same task definition. The engineer should know what to do next, why it matters, and what has actually been saved. Preserve all engineering integrity, review and release gates. This is the intended experience; individual step mappings and interface details remain subject to review in the [workflow catalog](workflows/README.md). It is not a claim of delivered UI.

## Workbench interaction model

| Area | Purpose |
| --- | --- |
| My work | Resume own drafts/active tasks, see incoming requests or work assigned to me, track requests I raised, respond to review, see holds and the next action. Working-copy observations are not global assignments or authenticated approvals. |
| Flow | Select an engineering outcome once, then **Start work** or **Request work**; confirm context before execution. Do not duplicate the task list by request type. |
| Work type | Search PN, ID, name and aliases, inspect the current definition/revision, relationships, structure or evidence. Existing Document/Define/Structure/Verify views remain available for exploration, not four mandatory steps. |
| Workspace | Setup, recovery, enrollment, import history, administrative collaboration and diagnostics; not part of every everyday task. |

Default view should highlight current work and the next action, not every possible function. Common operations are also discoverable from a relevant selected item or command palette. Do not expose duplicate controls that imply different semantics. Retain expert access to available functions without forcing every user through a wizard for read-only exploration.

### Opening panel and current candidate

- Four primary controls: **My work**, **Work type** (Document / Define / Structure / Verify), **Flow**, **Workspace**. Work type opens exploration or a specific function; Flow chooses work outcome then Start work / Request work.
- Default My work: recent actual work and private drafts, then incoming and raised requests; show only the selected user's records initially. All work/approvals, all requests and local drafts remain available on demand. A reopened leaf retains its current task; a new panel starts at My work.
- Active flows expose their next step and relevant context; tuck model tools behind Tools & model context. Preserve access to review, advanced functions, and administrative tools. Subsequent walkthroughs refine step-level visibility, not field identity or required gates.
- 0.20.150 evaluation implements this landing, entry chooser and guarded request capture for all eleven defined flows. Request records are visible only in the user's working tree until separately shared through approved private Git. A local draft does not prove that an assignee accepted it. The request list searches historical text, not approved part aliases. Full triage, status, clarification, permissions across separate storage, verified part search across requests, and provider-level duplicate/immutability enforcement remain design/qualification work.

### Task screen (proposed layout)

```text
Workbench                 Find part, note or task...
My work  |  Work type  |  Flow             Workspace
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
| Task and context | S task type; prefill selected item/revision as an asserted context. The requester may provide PN, revision, part/document description or other known task inputs. An unresolved description may be submitted for clarification; no engineering operation until exact target and source are resolved. |
| Requested outcome and reason | C concise description of what should be done and why; combine in one prompt when enough. Preserve evidence/constraints and the requester's words. |
| Urgency | C request urgency, proposed choices **Routine**, **Time-sensitive**, **Urgent**. Default shown as Routine and confirmed on submission; require reason when elevated. Redline retains its existing Routine / Before next build / Stop build terminology. Urgency communicates timing, not technical severity, risk acceptance, permission or an escalation guarantee. |
| Needed by | V requested date, K if an actual time constraint applies; distinguish a requested date from an accepted commitment. Urgent risks may require separate escalation per approved policy; the tool does not replace that process. |
| Known task details | V expose relevant editable work-item fields on demand (e.g. marked drawing/sheet, known location or desired change); K only when required to place that request, not just because execution will eventually require it. Use the same field meanings and prefill mapping, not a duplicate form. |
| Evidence and affected context | V attachment/link and relevant source; K when required to substantiate the request. Keep referenced files in authorized storage; no duplicate upload or invented source facts. |
| Requested by and when | S authenticated actor when available and record timestamp; show identity limitations, never infer authority from editable text. |
| Assigned to | V requested assignee/team; route unassigned to the applicable triage queue. Confirm accountable owner on acceptance, not necessarily on submission. |

Only request outcome/reason, context (or explicit unresolved description) and urgency require ordinary requester judgment. Show relevant tools such as Find part/drawing or attach approved evidence, not full execution-specific sections. A compact **Known details** expansion lets the requester supply any request-eligible task fields they know; unknown values stay unknown. Do not ask for official descriptions when there is a verified reference: show the current authoritative value, with an optional separate requester description in their own words.

### Request-to-work handoff

- Submit request to an authorized visible queue; a local-only or unsaved request is clearly labelled and remains unpublished until actual permitted publication. Do not claim another engineer received it merely because it exists locally.
- In **My work**, show incoming/assigned work, my active tasks, requests I raised and awaiting review. Use task, description, asserted context, urgency/needed-by, owner and actual state; sort/filter without implying assignments from unobserved branches. Triage may accept, ask for clarification, decline/withdraw with reason, or assign/reassign under authorized policy.
- **Accept & start** (or accept for later) on the same linked task. Seed editable work-item inputs from the submitted request; resolve uncertain target, confirm scope, ownership and any date commitment. The engineer may correct or add work-item values, with provenance for material changes. The original request is retained verbatim and separately visible, not modified to match the work item. A material change in requested scope requires confirmation/clarification under the applicable review policy; verify any new target/revision before engineering action. One request maps to one execution task by default; if multiple deliverables require separate tasks, link each explicitly and show outstanding outcomes rather than clone the request.
- Resume the normal task at its first incomplete applicable step. The requester sees actual progress and resulting evidence according to access. A delivered requested outcome (e.g. a prepared draft redline) is not necessarily closed engineering lifecycle, authorization or published release.
- Keep requested, accepted, in progress, needs clarification, declined/withdrawn and delivered distinguishable from saved/draft, verified, approved and released work. These are conceptual UI states, not new persisted status values. Verify existing flow/Issue, draft, assignment and shared publication contracts before choosing the storage model. Protect against duplicate claims and stale handoffs; no automatic overwrite, merge, notification or approval.

### Three kinds of information

| Record / value | Ownership and behavior |
| --- | --- |
| Original request | Preserve exactly what the requester submitted, including original descriptions, spellings, asserted PN/revision, optional inputs, evidence references, urgency and submission identity/time. A later clarification or correction is additional traceable history, never a silent replacement. Draft before submission remains editable. |
| Work-item input | Seed matching task fields from submitted values and label them requested/unverified until checked. Engineer may refine them; maintain the linked original and show meaningful differences. Edits to the work item do not rewrite the request or update the part master. |
| Authoritative references | When target is resolved, display PN/revision and released descriptions/properties from the authoritative part/model/source using stable identity and the appropriate revision. Read-only in the request/work item; refresh the displayed official description as the authority changes. Correct target selection through a deliberate retarget/revalidation. Never reinterpret a pinned revision as latest, and preserve historical approved/submitted evidence. |

This separates a user's description of a part (useful search language) from the official part description. A proposed new description is a proposal field, not an editable copy of the official field.

Request fields are a compact, optional subset of the chosen task's editable inputs; the reviewed definition specifies which are request-eligible, request-only, execution-only, or derived/verified. Preserve exact submitted values even if the task definition later changes; map known values by stable field identity and preserve unmapped data in the request. Do not auto-promote a requester assertion to approved engineering metadata. See the [data contract](05_Data_Contract.md#request-provenance-and-authoritative-context).

### Find work by the language people used

Search current authorized parts, aliases/former names, and the original wording of requests and their retained clarifications/work items. Show the canonical current name, PN/revision and match reason (e.g. **Matched original request: "fan tray"**). Prioritize exact PN/ID and canonical or approved alias matches; surface a verified linked part alongside matching historical requests and identify the match as request-derived. The user can open the request and follow its verified link to the actual part/task. Unresolved requests remain searchable as requests, not guessed part associations. Historical terms are search evidence, not automatically written as aliases. Offer an engineer-reviewed synonym/alias addition through the governed part editor when justified. Both the request and linked part must be visible to the actor before exposing a request-derived part match or excerpt. Search respects source permissions and remains useful offline with explicitly stale/unavailable authority status; no cross-vault or public data exposure.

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

### Element inspection during work

Whenever an engineering element is in an active task, provide **Open note in tab** without abandoning the task or changing its selected target. Adjacent read-only tools expose where-used (direct parent relationships) and BOM (direct members, quantity/unit and unresolved members where applicable). Open related notes the same way. These are model observations, not released-BOM or authorization assertions; use full model views for deeper exploration. Request intake offers note preview for selected context. RDL target correction is explicit, retained, and limited to work not yet started; opening a note never corrects the target.


### BOM intake (owner-reviewed)

From direct Import BOM or its lightweight request, use one Workbench review of the source-bound proposal. Classify staged new PN families against eligible abstract UIDs or explicit Structure Review before creating notes. Existing identity/location is reused; do not confuse source collection with technical enrichment. Preserve exact original request and source, allow independently reviewed work inputs. See [BOM workflow](workflows/Import_BOM.md) for current boundaries, milestone field classifications and legacy paths.

## Optional engineering data collection (0.20.153)

After verified BOM application or independently from Workspace, [Collect engineering data](workflows/Collect_Engineering_Data.md) uses the exact scoped model, contextual note/BOM/where-used tools, separately reviewed document association and optional private AI evidence/review. Scope and selections are transient; retain the private evidence ZIP and reviewed handoff. Do not require enrichment to finish a BOM task.

### BOM workflow guidance (0.20.154)

The [operator quick start](../distribution/BOM_Workflow_Quick_Start.md) mirrors the Workbench direct/request BOM steps and Importer handoffs. Classify in Workbench manually or edit private AI suggestions; exact completeness validation and per-module human confirmation precede preparation. No-write scan export is private, fingerprinted evidence, not a Workbench receipt. The two AI handoffs carry self-contained instructions and exact return-file names; missing/conflicting data are held.
