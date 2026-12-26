# NEW — Create / request new part or assembly

Status: **walkthrough recommendation; initial candidate implementation, not owner approval of new architecture**. Applies to candidate 0.20.158. Existing sections, fields, request format, schemas and writers remain. The current form records planning evidence; it does not create or release a part. This review proposes the eventual integrated path; each actual operation retains its existing separate guarded preview and apply until approved and qualified.

## Shortest reliable workflow

| Stage | Requester | Engineer | Class |
| --- | --- | --- | --- |
| 1. Intent | Describe desired part/function and why; optional known PN, wording, manufacturer code in notes, revision, reference, urgency and recipient | Start directly or accept same NEW request; review immutable original; clarify editable inputs | Critical; contextual fields conditional |
| 2. Reuse | Provide known search clues, not a proposed official PN | Search existing internal PN, description, alias, every manufacturer/ordering code; inspect exact note, BOM, where-used and lifecycle; check pending work and current registry | Critical |
| 3. Disposition | Receive reuse recommendation or clarification from engineer | Reuse existing eligible PN; Change if existing design changes; Options/alternates if evaluating equivalence; NEW only if distinct need; retain rationale | Critical |
| 4. Classification | No mandatory technical taxonomy | Confirm Product / Assembly / Part, eligible abstract UID or explicit Review; use BOM shared catalog; native specialization and deterministic proposed placement; inspect inherited properties/ports; preserve existing families | Critical prior to classification; unresolved Review conditional |
| 5. Definition | Optional evidence or desired performance | Description, purpose, make/buy, control method separately. Add local unresolved properties/constraints, interfaces, BOM, verified document/MPN evidence as applicable; do not redundantly type inherited facts | Critical + conditional |
| 6. Draft and identity | No number reservation by request | Prefer unnumbered governed draft with stable UID and provisional sequential model ID; issue permanent PN once duplicate check and approved central authority permit; preview / apply with guarded writer | Critical; numeric identity automatic |
| 7. Review, release | Track outcome | Review evidence and unresolved items; independent approval over exact scope and current basis, controlled Git publication and PDM/ERP handoff; record only actual approval/release facts; reject/rework leaves draft | Critical |
| 8. Follow-up | See linked record | Use Specify, Document, BOM Import, Change or Options/alternates on actual element rather than duplicating authoring | Conditional |

At any element context: open note in new tab, inspect direct BOM and where-used without losing work. Read-only search is not proof that a registry is complete or that a similarly named part is equivalent. The candidate searches the current visible model including proposed, retired and historical revision notes; no match is not an authorization. No hidden-provider search, no automatic merge, no renumbering.

## Decision recommendations before integrated implementation

| Question | Recommended | Alternative / consequence |
| --- | --- | --- |
| When to issue PN? | Unnumbered draft first; issue only at explicit reviewed identity milestone from approved serialized/central PN allocation; never assign from competing offline branches. | Preallocate disjoint PN ranges under formal authority if ERP/PDM requires early assignment; consumes reservations, needs IT policy. Do not treat PN as provisional model ID. |
| What is confirmed at creation? | Description/purpose, duplicate disposition, role and classification or explicit Review; make/buy and control method confirmed or review. Allow additional definition after creation. | Full engineering dossier upfront impractical for commodity parts; too much data before establishing identity. |
| Classification | Reuse BOM-intake eligible abstract registry, native specialization, deterministic folder route; extend existing writer only after common contract is reviewed. Existing UID, PN and location remain on existing parts. | Manual placement only is current creator behavior but can diverge from import; no unrestricted folder automation. |
| Control | Keep make/buy independent of revision/specification/review; make-to-drawing or outsourced manufacture can still be revision-controlled; bought catalog item can be specification-controlled or revision-controlled if required by exact configuration. Explicit review if unclear. | Inferring from make/buy is unreliable. No blanket revision default or auto migration. |
| Manufacturer alternatives | Multiple exact manufacturer/MPN pairs on one engineering part only after engineering equivalence and applicability review. Same MPN across different manufacturers is not identity proof. Approved alternate requires independent evidence; otherwise candidate or separate PN. | Free-text alternates are hints only. Avoid replacing governed metadata with unstructured claims. |
| Evidence | Inherit only what native specialization yields; local values and requirements with exact evidence. PDM CAD/drawing; SharePoint supporting docs; logical root/relative path/fingerprint; per-manufacturer coverage; no copied release/test approvals. | Blind copy creates stale BOM, supplier and revision evidence. |
| Workflow UX | Four stages: Reuse, Define, Create draft, Review; contextual optional design/validation/operations follow-ups. Integrate the existing writer with persistent request→task→exact element UID association, then guarded approval against exact candidate. | Keep current 7-section planning form for compatibility until reviewed. Do not remove required flags or overwrite historical submitted fields. |
| AI | Private scope exact eligible catalog, source hashes and allowed property values; AI may suggest classification, evidence extraction, alternatives and review gaps. Human explicitly reviews and applies through existing authorized writer; no automatic approval, source mutation or publication. | Autonomous changes unacceptable. Existing collection flow is narrow reviewed additions only. |

Owner decisions still needed: permanent PN assignment milestone/serialized authority (including offline policy), proposed minimal creation gate vs retained checklist, exact alternate approval and part lifecycle/CL1 release rules, and persistent task-to-element link contract. The 0.20.159 increment implements a guarded linked unnumbered draft without a new vault schema; the remaining policy decisions are held.

## Field and step review (current form)

C = Critical; K = Conditional; V = Value-add; A = Automatic. Classification is recommended relevance, not a change to required flags. All current choices, blanks and table editing are in the generated NEW user guide. Inherited defaults, read-only observations and entered decisions are not approval.

| Section | Critical | Conditional | Value-add | Automatic |
| --- | --- | --- | --- | --- |
| Request | outcome/why, urgency | elevated urgency reason, known target PN/rev/wording, needed by, intended recipient, reason type/source, function, concept | notes | GUID, created, requester, request hash |
| Driving reason | rs.type, rs.stmt | rs.src, rs.eco, rs.econo | rs.by (editable observation) | source request provenance |
| Start from | start.mode; reuse inspection | start.rel if source selected | start.c.def, start.c.bom, start.c.req, start.c.tests, start.c.docs (planning intentions only) | s.rev, s.type, s.used |
| Identify | n.desc, n.sub, n.type, n.mb | n.rev, m.mat, m.fin, m.col, n.uom, n.mfr, n.mpn, n.alt, n.cert | n.used, n.notes | n.pn, n.model; n.life should eventually reflect authorized lifecycle |
| Requirements and concept | c.func, c.concept | c.rev, req rows r/t/v when requirements apply | — | c.reuse (search guidance; no fabricated count) |
| Design | — | fw.ver, fw.hw, fw.src, n.link, n.drev, n.dfmea; bom rows f/pn/d/rev/q/u/rd/mb/l for assembly | optional design context | source BOM projection, not released authority |
| Verify | — | v.rev, v.pre, v.dut; tests rows t/m/r as applicable | — | v.unt (not computed; review separately) |
| Operations | — | o.sup, o.line | o.notes | o.ll (ERP not connected) |
| Documents and release | independent approval and actual release gates; rel.who/rel.dec/rel.date are recorded intentions only | docs rows d/l/r/p, csv rows i/r/b/c as applicable | — | rel.subs, file inventory |
| Submission/evidence | exact request/record preservation, explicit review unresolved, guarded save | resubmit stale section, defer review only where offered | expand/collapse, guide | timestamps, record IDs, submitted section hashes, local draft |

Existing fields intentionally retained even where redundant or misleading. The current n.sub values are legacy element subtypes, not the complete abstract catalog. n.type now includes Product / Assembly / Part. Explicit classification Review remains pending common classification integration. n.life is currently editable planning, not authoritative. Source copy flags do not implement the advertised copy of all relationships. Current n.mfr/n.mpn are a single pair, n.alt free text; actual model has multiple manufacturer pairs. No actual ERP lead-time, missing-test calculation, release readiness, automatic interface authoring, or document verification occurs in this form. Use the corresponding established tools. The release options are retained as record values for backward compatibility, not lifecycle actions. Suggested simplification: move the engineering and release details behind applicable actions, use live model projections rather than re-entry of BOM/authoritative metadata, retain all old data and explicitly migrate only after approval.

## Qualification / acceptance

Initial implementation: NEW reuse search is read-only, exact PN and manufacturer code ranked ahead of textual matches, supports multiple manufacturer pairs, includes retired/revision records, displays total and truncation, excludes abstract definitions, exposes read-only context actions. Correct new blank selector and prevent seeding unrelated source; legacy values retained; no silent discard of changed mode inputs. Correct false assertions in labels/help. All existing sections/IDs/options survive. Synthetic tests cover search, state, evidence and existing regression suites. Search is advisory, not enforced across independent creator routes. Future integrated acceptance: authoritative current registry and concurrent pending search, fresh preview applies exact source/type/UID, no duplicate permanent PN on concurrent/offline publication, no source overwrite, classification consistent with BOM and no missing inheritance, all relevant alternate and document applicability, verified provider access, approval independence and protected publication. Actual Windows/Obsidian/PDM/SharePoint, large-document verification and GitHub/GitLab production qualification are still held.


## 0.20.159 — common NEW and rapid definition (owner-directed)

Scope: product, assembly and part are roles of the same NEW task, not separate flows. Start blank or choose an existing concrete element. The source is read-only and pinned by content; the project keeps original request and draft links. Rapid definition is the actual draft creator, while historical planning sections remain compatible.

| Step or field | Classification | Decision |
| --- | --- | --- |
| Existing source / blank | Critical | Source may be selected before starting or from search. Exact source identity and byte hash captured automatically. |
| New description, purpose, role, duplicate/reuse review | Critical | Explicit; roles Product / Assembly / Part. Search before creating permanent identity. |
| Make / Buy / blank | Conditional | Independent of control method; blank means review. |
| Direct BOM occurrences | Automatic | All initially Keep; exact occurrence identity, target, quantity, unit, revision pin, refdes and line fields. Repeated PNs preserved, no row cap. |
| Keep / Remove / Replace existing / Request new PN | Conditional | Retain native usage as written, omit explicit removed row, select different existing exact note or request a changed identity. Replacement reason required; exact revision required for pinned lines. |
| Child NEW request and specification differences | Conditional | Submit one immutable request per changed occurrence, with predecessor PN/rev and source UID. Parent remains held until actual replacement is selected. Request does not issue PN. |
| Direct scalar specs Keep / Remove / Change | Conditional | Existing literal and declared type retained; changed value and rationale explicit. Complex units, redefinitions and inherited values go through Specify. |
| Abstract inheritance / trace / IDs | Automatic | Link resolved abstract parents, retain predecessor trace, generate one draft UID; never inherit a concrete predecessor or copy approval evidence. |
| Preview and Create / Cancel | Critical | New unnumbered draft in Structure Review, with exact task association. Recheck reads and compare writes; refuse dropped or ambiguous occurrence. |
| Open element, BOM and where-used | Value-add | Independent tabs, contextual read-only inspection. |
| Classification, numbering, control, manufacturers, supporting documents, verification, release | Conditional | Use existing controlled workflows; no automatic numbering, source modification, approval or authoritative AI changes. |

A reused subassembly carries its own BOM by reference. Clone it in a separate NEW task if its contents change, then replace that occurrence in the parent; do not flatten. The Rapid definition card does not yet add independent new BOM lines or edit quantities; use the native editor on the created draft. Unsupported native usage syntax, unresolved identities, inherited concrete structure or changed source evidence hold creation for review. A source can have other properties, interfaces and relationships not copied by this limited projection; review these in Specify and related workflows. All three roles are unnumbered at creation; issuing a permanent PN remains an explicit governed operation, subject to serialized authority and offline reconciliation qualification. Full classification routing and exact request-result/approved-release enforcement remain open.


## 0.20.160 — preliminary numbering and online allocation path

Concept identities and business PNs must be distinct. A concrete product, assembly or part begins with its permanent UID, provisional sequential model ID and an automatically derived preliminary reference `PRE-<full UID>` for search and discussion. The reference is not a partNumber, a registry reservation, an ERP/PDM item, or a released BOM number; it never consumes the PN range. It remains searchable after permanent assignment. Abstract definitions do not get a business PN.

| Step or field | Classification | Behavior |
| --- | --- | --- |
| Preliminary reference | Automatic | UID-derived display/search alias; no new model property or migration. |
| Concept definition and duplicate review | Critical | NEW remains usable offline without issuing a PN. |
| Request permanent PN | Conditional | Task owner submits exact concept UID, content hash, time and author; no number allocated. |
| Refresh permanent PN request | Conditional | Changed draft evidence requires explicit renewed request; retain prior requests. |
| Online allocation and authority confirmation | Critical | Single designated coordinator, latest reconciled protected vault, approved range, duplicate review and no still-outstanding issue. Connection alone or local range approval is not authority. |
| Next consecutive PN | Automatic | Select high-water + 1 across live notes and issued/reserved/voided records; never fill historical holes or reuse a number. Interactive local apply rejects stale or skipped previews; publication rejects gaps for new explicit Assigned identities. |
| Preview / Apply | Critical | Existing controlled writer assigns partNumber and numberingStatus Assigned, preserves UID, concept note and SysML; registry append in same transaction. |
| Observe publication and sync | Critical | Do not use permanent PN in ERP/PDM or controlled release before protected acceptance. Concept alias still resolves to the same UID. |

For offline merge, the original draft path is historical provenance, linked by exact permanent UID. A narrow reconciliation scan exception is limited to the exact historical field in NEW task state; other provisional ID relationships remain held. The task resolves the current note by UID, and changed note bytes require request refresh. No automatic remapping of source/child references, approval, or permanent PN.

Pilot operating procedure: designate one allocation coordinator and one online serialized lane (same design for GitHub or GitLab). Reconcile and publish concept/request before allocation; inspect Numbering Register’s working-vault PN requests; process a single current request in Part and links, confirm duplicate review, preview, apply, commit and get protected publication accepted before proceeding to next request. Hold if conflict or uncertain outcome, read protected inventory before retry. No release decision is implied. Do not use competing online/offline clones, even with approved range. Older direct numbered creation and legacy/import workflows remain available for controlled coordinator use only, not the concept path. Imported historical PNs remain separate from new explicitly Assigned numbers.

Production automation is a **remaining implementation/qualification gate**: provider authentication, protected main freshness and remote exclusivity cannot be proven by a local checkbox, index or planner. Before general self-service, implement a provider-neutral allocation broker/serialized protected queue with authorized identity, idempotent UID request, latest exact target commit and transactional register+master, exact protected publication receipt, retry after stale base without treating preview as issuance, and no release authority. On ambiguous publication keep the claim held, never renumber a previously issued PN. Real provider two-user race, offline reconnect, update recovery and external document qualification remain open.
