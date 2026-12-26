# Change workflow review — owner-reviewed proposal candidate

Evaluation continuation from 0.20.161. Owner agreed December 25, 2026: Change prepares a pinned proposal and impact plan, Review & approve owns authorization, release/publication evidence separate; explicit engineer route and compatibility followed by owner review. This review does not change controlled authority or approve production usage.

## Outcome and boundaries

One Change task with direct or request entry. Prepare the exact scope and evidence needed to move from problem/intent to a controlled baseline. The existing form can record planning inputs and its own completion; it cannot issue a controlled ECO or approve/release/publish the change. The separate Edit → ECO guarded writer creates a planning note, not an approved baseline. In the current increment, read-only current-context inspection is independent of a persisted, pinned proposal. Explicit capture, source selection, impact and route dispositions, and author-only proposal submission save a single immutable flow note; no actual ECO or downstream task is created.

### Owner decisions and remaining policy questions

| Decision | Recommendation | Alternative / consequence |
| --- | --- | --- |
| ECO custody and milestones | **Agreed:** Change prepares an exact pinned proposal and impact plan; Review & approve authorizes exact scope; controlled execution, ERP handoff and protected publication are distinct. Link a real draft ECO note only with explicit guarded action. | Automatically creating a draft ECO at initiation requires numbering, ownership, duplicate/concurrent work, failure/recovery and exact scope rules. Full lifecycle in Change duplicates REV and risks an editable field being interpreted as approval. |
| Routing | **Agreed:** Engineer explicitly chooses a route and documents compatibility, interchangeability, effectivity and rationale; no automatic value-delta inference. Review unresolved control method first. | Owner preapproves the route before preparing the scope: safer but routinely slows engineering work. |
| Compatible specification-controlled definition changes | **Not implemented / decision still outstanding:** consider preparation of a same-PN controlled master specification proposal for review only where the part remains mutually interchangeable in all applicable contexts. No new CL1 on a specification master. If incompatible choose NEW. | Require all specification definition changes to go through NEW or separate specification approval; increases part proliferation. Requires owner confirmation before implementing. |
| Approval and external handoff | Approval evidence is the authorized provider review of exact scope, not an editable name/date/status. PDM/ERP/SharePoint handoffs and publication acceptance carry separate external evidence. | No qualified automated orchestration today; do not implement implicit cross-system approval. |
| Applicability exceptions | Keep all existing required inputs and section identities. Later replace duplicated input or irrelevant gates only with explicit applicability rules and owner approval, preserving historical records. | Blanket deferral or treating blank as N/A would silently weaken review. |

No permission to choose a route automatically, issue a PN, change a revision, write authoritative notes on section submission, reuse approvals/results, merge/publish or update an external system.

## Agreed preparation workflow and intended downstream lifecycle

1. **Intent and exact target (C).** Direct Start work on exact note; Request work may submit unresolved wording, asserted PN/revision, problem and desired scope. Request original remains immutable. Engineer resolves exact UID, PN, CL1 or specification master, control method and fingerprint; changes working input, never request or authoritative data. For unresolved target, retain local draft and clarify.
2. **Evidence and route (C/K).** Select explicit source reference(s), scope and rationale. Inspect SPC proposal directly, compare pinned native properties, review each accepted/rejected item. RDL draft, BOM review/receipt, issue, test or document references remain evidence not approvals. Pin source kind, path/identity, revision, hash, applicability, and evidence status. If source is stale/missing, hold and preserve original. If proposal route differs from SPC, record reason and resolve before handoff.
3. **Impact and change scope (C/K).** Observe actual direct occurrences, all indexed ancestors, exact owner and child revision pins, quantity, unit, reference designators, inherited definitions, interfaces, functions, requirements, verification candidates and manufacturer-specific docs. Engineer selects impacted versus excluded with reasons; do not assume every parent rolls or automatically replace older valid pins. Identify open competing ECOs, including provider-visible branches once configured. Define proposed target and effectivity, owner and responsible discipline. No completeness claim from absent links.
4. **Prepare and verify (K).** Review and preview separate actual model, PDM and document edits using guarded writers in authorized working copies. Create NEW concept requests when distinct identity is required, never assign permanent PN offline. For existing part changes use prospective CL1/CL2 semantics; preserve prior notes and historical labels. Link separately prepared verification plan and actual results against exact configuration; test impact and review are not results. Manufacturing, sourcing, certification, service and inventory impact explicitly dispositioned where applicable.
5. **Hand off (C).** Save current engineering proposal with meaningful before/after, exact source and target snapshot, unresolved items, proposed actions, owners and links to work. Review & approve workflow receives explicit proposal reference; separate authenticated review, release evidence, ERP export/acceptance and protected publication. If stale, hold and prepare fresh review; do not rewrite original evidence. Existing protected approval and production gates remain.

### Implemented route choices and held cases

| Route | Applicability | Proposed evidence |
| --- | --- | --- |
| NEW — distinct PN | Incompatible specification-controlled change; incompatible identity or revision-scheme exhaustion where required | Why non-interchangeable; linked NEW task, preliminary UID; eventual permanent PN only through serialized authority |
| Same PN specification proposal (owner decision outstanding) | Still mutually interchangeable; specification-controlled master | Applicability across configurations and manufacturer pairs; rationale and verification; no CL1 creation |
| Same PN CL1 | Revision-controlled, fit/form/function changed under governed revision decision | Exact old CL1 and proposed CL1/CL2 label, compatibility/effectivity, exact affected parents and pin decisions |
| Same PN CL2 | Revision-controlled, no fit/form/function change | Exact prior CL1/CL2 evidence, proposed CL2, rationale; do not create new CL1 object |
| Adjust usage (scope action, not an identity route) | A parent occurrence changes, including quantity, applicability, replacement or revision pin | Exact owning parent revision and occurrence key, prior/proposed values and reason; parent route reviewed |
| Document-only | Supporting document update with no controlled definition change | Independent DOC task, exact revision and applicability, logical root/hash; controlled drawing changes need PDM policy |
| No change / disposition | Existing design acceptable or proposed change rejected/withdrawn | Reason and impacted evidence; no engineering mutation |
| Review required | Uncertain identity, method, compatibility, effectivity, scope or evidence | Hold and escalate; retain work |

CL1/CL2, old and proposed full revision labels, effectivity, interchangeability and source provenance are distinct. Do not infer active release from ordering. Existing ERP/PDM constraints (A01 initial, CL2 increments without reset, no rollover beyond Z/99) remain in the data contract.

## Existing field and step review

C = critical user decision, K = conditional, V = value-add, A = automatic/reference. Below are recommended classifications, not changed requirements. Existing required flags, persisted section keys and table IDs remain. For read-only placeholders A means intended automatic but actual gaps noted. Every table column not listed as a decision is a reference, not authority.

| Stored section | C | K | V | A |
| --- | --- | --- | --- | --- |
| driving-reason | rs.type, rs.stmt | rs.src, rs.eco, rs.econo | — | rs.by (seed, not authenticated) |
| raise-the-request | cr.part, cr.rev, cr.problem | cr.source | — | cr.id; selected PN/rev from note should become locked after confirmation |
| scope-the-impact | imp.inc | imp.roll (must be reviewed) | — | imp.pn, imp.desc, imp.rev, imp.pl column; imp.pl, imp.req, imp.eco fields (projected, local only) |
| create-the-eco | eco.reason, eco.fff, eco.scope | eco.eff; appr.n, appr.a by discipline | — | eco.no, appr.d; not proof of issued ECO or authorized approver |
| change-the-design | — | p.new, p.desc, p.sub, p.type, p.life, p.uom, m.mat, m.fin, m.col, p.mb, p.mfr, p.mpn, p.alt, p.link, p.drev, p.cert, p.notes, fw.ver, fw.hw, fw.src; bom.rev, bom.q, bom.rd, bom.mb, bom.l | — | p.pn, p.cur, p.model; bom.f,pn,d,u (planning projection only) |
| verify-the-change | — | v.rev, v.reg, v.plan, v.dut, v.pre; tests.t,m,q,w,r | — | v.unt, v.eq (placeholders; verify actual evidence) |
| check-system-and-operations | — | compat.h,f,p,s; o.sup, o.line, o.notes | — | o.ll (ERP placeholder) |
| eca-tasks-and-documents | — | eca.i,a,o,s; docs.l,r,p | — | docs.d (template rows; not all applicable) |
| pull-the-drawing | dw.state (existing gate) | dw.why, external association | — | recorded drawing metadata; external bytes need mapped-root checks |
| release-and-close-the-loop | — | rel.who, rel.dec, rel.date (existing form flags; historical/planning only; actual approval/release independent); csv.i,r,b,c | — | ready.c,r (static template, not readiness determination); rel.subs, rel.drift, rel.fb |
| files-and-evidence | — | — | — | files.f,a,fmt,loc (informational) |

Existing selections/defaults and all required/conditional UI are enumerated in the generated [Change guide](../../distribution/Workflow_Guides/CHG_Change.md). The classifications are independent of req flags. For example approver/date fields currently require text before legacy form completion but are not approval. Do not remove these until owner approves changed milestone and historical compatibility plan.

## Current implementation gaps

- Form input duplication: Driving reason, problem statement and ECO reason. Original request seeding works; work values are editable. Existing ECO number is a planning input, not a reservation.
- Current model selection display is live; editable request-revision fields may diverge. The pinned proposal now checks exact target, scope, source hashes and current context at submission and in the desktop write guard. Free-text legacy references remain separate; historical completion is form evidence only.
- Editable Where used table is one level; quantity projection can collapse occurrences; reference designators blank, revision based on referenced note metadata, roll needed defaults to Yes. Do not treat it as authoritative. Existing table fields and selection semantics unchanged; the new inspector exposes native direct occurrences and observed reverse usage at all indexed levels, with missing explicit pins/unsupported syntax reported. It is a timestamped, transient working-tree observation. It does not prove source completeness or cross-branch scope.
- Current "readiness" table is static and some counts are placeholders. Tests and document status are planning rows; no actual ERP synchronization, application or release claims.
- Separate ECO editor guarded note creation exists; it is not linked atomically to CHG, and its scope/approval markers are only local. Conflicting open changes require a protected provider check, currently unqualified.
- Find and add drawing is an explicit guarded separate write to the selected note, not a form submit. Preserve this functionality while reviewing safe isolation in Change.
- Legacy CHG saved values and section keys are preserved; historic complete tasks are read-only. The proposed milestone stays open and immutable after submission; the legacy release section cannot be submitted. No copy of SPC rows, source attachments, approval or test results. No automatic follow-up creation or release.

## Increment acceptance

Open Change or Request Change on a disposable synthetic vault. Use Inspect current context / Refresh current context on demand. Verify exact target path/UID/hash and control method, master versus revision, same-PN family (not equivalence), per-occurrence exact source pin and reference designators, multilevel where-used, mapped manufacturers and documents, explicit model and verification links, source candidate fingerprints and status; inspect source notes in tabs. Ambiguous/unresolved inputs produce review findings rather than an invented revision. Source and task records are unchanged by inspection. Verify contents against native source and authoritative PDM/ERP before any actual change.

Remaining: exact linked Review & approve intake, authenticated reviewer scope/decision, separately guarded ECO/model/drawing/document execution, actual verification/ERP/release/publication evidence. Generic source types are note-hash references only (not validated receipts or external bytes); no automatic follow-up task, full impact graph qualification, provider coordination, populated Windows upgrade or production approval. A compatible same-PN specification-master update remains held. Keep previous workflows and all prior production gates intact.
