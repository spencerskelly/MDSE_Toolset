# Create / request drawing redline (RDL)

Status: **owner-reviewed design; draft preparation implemented in candidate 0.20.151.** Controlled issue and disposition remain held pending qualification. Trace UC-04, MDSE-PLM-002/003, MDSE-DAT-002/004, MDSE-UX-001. See [workflow experience](../Workflow_Experience.md) and [implementation](../../../tools/workbench/src/redlines.ts).

## Outcome and entry

Create identifiable draft markup of a verified baseline without modifying the controlled original. A redline is not a released drawing, an ECO, or authority to manufacture. Preserve draft evidence, plan follow-up, and later authorize issue and disposition independently.

| Entry | Experience |
| --- | --- |
| Redline / Start work | Select the engineering element, enter the reason, choose an exact linked source. No approver, recipient or ECO required merely to prepare a permitted draft. |
| Request redline | State what needs to change and why; provide PN/revision if known, or describe the part. Optional location, reason classification, evidence, timing and preferred assignee. Submit the original request independently of the markup. |
| Engineer accepts request | Resolve the element; start the same RDL task, seed compatible work inputs, preserve the original request and distinguish requester wording from authoritative context. Explicitly correct the work target before the first copy attempt, retaining from/to identity, actor and time. Conflicting or stale context holds for review. |

Request acceptance does not imply allocation, authorization, completion or delivery. A requester can inspect the actual prepared draft record and original request according to access. The original request is never rewritten by the engineer's work.

## Shortest reliable path

C = critical for the stated milestone; K = conditional; V = value-add; S = automatic/system-observed.

| Stage | Gate | Interface and tools |
| --- | --- | --- |
| 1. Source | C exact UID, PN, revision, mapped source reference and fingerprint, reason; S author/time and observed prior associations. | Select source; view original and previous redlines; create working copy with guarded writer. Open element note in an editor tab, inspect where-used or direct BOM without switching task. |
| 2. Markup | C exact GUID-bound working copy, saved actual changes; S safe path and duplicate/recovery checks. | Open copy in Inkling/editor, save in editor, save local task. Resume existing copy rather than creating another. |
| 3. Review | C reason, marked-change summary, changed bytes, exact source/export association and verified destination. K applicable deviation details. | Export and record draft, or reverify a previously exported file; open linked export. Distinguish recorded evidence from fresh verification. |
| 4. Follow-up | C owner and review date before recording tracked follow-up. K disposition details, effectivity, FFF, ECO as applicable. | Record follow-up plan with prepared draft still open. No automatic allocation, notifications, approval, deviation-list changes or closure. |
| Later: controlled issue | C authenticated decision, recipient/scope, actual delivery evidence; K temporary instructions, impact/FFF/lot scope. | Separate governed milestone, not enabled in candidate. |
| Later: disposition | C accountable authorized reviewer and per-item decision/evidence; K exact incorporated change or cancellation rationale. | Hold until verified; draft export and a typed approver are insufficient. |

Open-note, where-used and BOM are read-only tools for the active element, including member/parent note links. BOM shows direct model relationships and quantities, flags unresolved members and is not proof of a released BOM; open the full structure view for deeper analysis. Opening a note cannot retarget the task. Where source root, revision, hash, destination, permissions or original request cannot be verified, preserve the work and explicitly hold.

## Existing inputs and field classifications

All original field and section keys remain readable; redundant draft gates are relaxed as below. Historical values are not discarded.

| Existing field(s) | Class and handling |
| --- | --- |
| Request description / what and why; PN, revision, requester part wording | C reason and identifiable request context (PN or wording); K revision if known/necessary. Original submitted snapshot remains separate from editable work. |
| Request urgency/reason; needed-by, preferred assignee, links/evidence | C urgency on request; K reason/evidence as applicable; V timing and routing preference. S actor/ID/time, accepted link/hash. |
| rs.stmt; rs.type, r.reason; rs.src | C single reason for draft; V legacy reason categories, K source evidence when cited. Keep supplied categories independently; do not require duplicate classification. |
| rs.eco, rs.econo | K when linked to an existing/required change; no default ECO required. |
| rs.by, r.by; r.part, r.rev, r.status, r.type, r.used; opendev | S actor, selected authoritative identity and model context; observed where-used and prior redlines. |
| r.urg | V on direct draft; K if timing/policy requires. |
| m.copy, m.link, m.tool; m.fmt, m.stamp, m.stale | C actual verified copy/export link and supported editor; S format, associations, draft designation and verification/staleness. V editor detail. Stamp metadata is not proof of page stamp. |
| m.sheets | V location; K if required to interpret markup or deviation. Request eligible. |
| d.summary, items; d.fff, d.applies, d.eff | C summary and actual markup evidence; K per-item deviation, configuration/lot/effectivity and FFF when intended to control temporary use or impact a change/disposition. Unknown applicable impact holds issue/disposition. |
| s.appr, s.dec, s.to, s.who, s.method, s.date, s.status | K for controlled issue; C authenticated decision and actual scope/delivery at that gate; S actual event timestamps/status; V additional method detail unless policy requires. Historical inputs retained, no new approval inferred. |
| entries, l.owner, l.review, l.plan, l.eco, l.notify | C owner/date for tracked follow-up; V plan detail/notification preference; K exact ECO when incorporating; S only actual observed derived entries. No implicit list write or notification. |
| decide, x.subs, x.who, x.date, x.next | C outcome and authorized reviewer at disposition; S verified submission counts; K linked change. Held in current candidate. |

## Persistence and acceptance

- Shared request remains verbatim; local editable inputs and selected target are independent. Existing authoritative UID/PN/CL1 is never changed by redline. Pin target and source before working-copy operation; durably checkpoint local draft before binary side effects. Once attempted, linked, submitted or saved as a shared record, do not silently retarget. Inspect existing evidence and resolve conflicts separately.
- Existing copy/export schemas, original fields and section keys remain intact; new optional flow evidence fields record pinned identity, source, corrections and exact verified draft association. First four sections are recorded only after actual export/reconciliation evidence and matching inputs; later lifecycle sections cannot be newly submitted in this candidate. Historic complete records remain readable, not authenticated approval, and are not silently reopened or migrated. Draft-prepared records stay open.
- Failed, unmodified, mismatched or interrupted operations never count as a prepared draft. Retry/reconcile uses retained evidence; changed inputs invalidate prior draft submission and require re-verification. No guarantee of atomic binary + note + flow record save; separate retained evidence allows review and recovery.
- Verify both routes, original request retention/target correction, note tab without task change, where-used/BOM, save/resume, exact baseline, changed source and destination, interrupted export, and upgrade without deleting older data. Actual Windows/Obsidian/Inkling editor operation, ACLs, provider review and delivery/disposition remain acceptance gates; use synthetic disposable vault before private pilot.
