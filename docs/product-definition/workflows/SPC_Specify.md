# SPC — Specify an engineering element

**0.20.161 local candidate review; not an owner-approved new lifecycle policy.** This is one work-bearing flow with two entry points. It prepares a reviewable specification proposal for an identified product, assembly, part, abstract definition or other element. Native SysML v2 is the authority for definitions, specialization, interfaces and relationships. The flow record is work evidence only; no second authoritative specification database.

## Recommended operating architecture (review before widening scope)

1. **Definition first:** use existing abstract Objects and multi-level native specialization. Show declaration and assignment provenance, current scalar literal, unit and unsupported/conflicting states. Never materialize inherited values into a concrete note merely to show them. Propose a new abstract parent if applicable; review catalog impact before changing relationships. Concrete existing items are reusable references, not automatically new abstract parents.
2. **Selective proposal:** working rows are separate from current definitions, with explicit applicability, desired action, typed scalar nominal, same-unit inclusive limits and absolute tolerance, rationale and evidence. Required/conditional/optional is author-entered review context, not an authoritative classification inferred from SysML multiplicity. Do not overwrite a declaration/type/unit or interpret complex geometry/quantities from free text. A proposed removal is not deletion.
3. **Identity:** engineer recommends a route, reviewer decides. Use existing PN unchanged if adequate. Draft concept may be completed through existing model editor under normal review. Use Change for a compatible controlled change to an existing PN or other controlled element; NEW for a distinct identity (e.g., non-interchangeable form/fit/function or new stocking/configuration identity); unknown/ambiguous impact stays Review required. A revised product BOM does not necessarily require a new parent PN; pin exact occurrences/revision and assess effectivity. An abstract has no company PN. Preliminary PRE-UID is a searchable concept reference, not a part number. Only the existing authorized online allocation path may assign the next permanent PN, immutable thereafter.
4. **Approval boundary:** submit is author attestation of proposal, not approval. The reviewer checks exact target revision, proposal and source evidence, applicable requirements, compatibility/where-used impact, verified documents and test plan. Route to existing Change/NEW and Review and approve; release under validated protected publication, never by changing a field or completing SPC. No automatic approval or release. Separate owner/approver identity and source custody remain governed.
5. **No generic requirements engine as yet:** keep all original function/design/requirement gates and saved keys. Do not infer universal required fields or automate part identity from values. Recommend a later applicability policy (e.g. property-only purchased component vs full product functional/design definition) with explicit reviewed Not applicable and reason, governed abstract property profiles and native quantity/tolerance semantics. This would change required fields and shared semantics and needs owner approval. No gate weakened in this candidate.

## Requester walkthrough

- My work → Flow → Specify → Request work. Describe outcome and reason; known target PN/revision or wording can remain incomplete. Default Routine, Time-sensitive or Urgent with reason; optional requested date, assignee, evidence reference and known specification gap/function/constraint. Submit original request unchanged. This is work intent, not an accepted delivery commitment or authoritative model input.
- Engineer confirms exact selected note in My work request handling. Compatible values seed editable working inputs; original hash-bound request remains visible. No competing linked flow. Requester follows shared record when authorized publication occurs; local saving does not prove delivery.
- If self-starting, select the exact note then Specify → Start work. No duplicate request form. Open note in tab, where-used and applicable BOM stay accessible, including exact preliminary note and any existing native revision. No mutation of source, BOM pin or identity.

## Engineer walkthrough

| Stage | Class | Action / done when |
| --- | --- | --- |
| Initiate and confirm | C | Resolve actual uniquely identified note; snapshot exact UID, PN/revision, lifecycle/status and full note hashes. No selected/unambiguous target: hold. Existing open legacy flow must explicitly Capture current target; historical complete records without basis read-only. |
| Driving reason | C | Confirm purpose and existing ECO/standalone relationship. Source, person and timing as needed. |
| Choose what to specify | A/C | Current class, parent, design/requirement references as available. Inspect note/BOM/where-used; no inference from missing display. |
| Inspect definitions | A/V | Current effective scalar attributes across native ancestors, direct and inherited origin, states/units. Expand source notes; search and pin other concrete/abstract references as needed. Other element classes have no scalar reader here; inspect model note. |
| Propose specifications | C/K | Select only relevant properties; new manual row permitted. Capture applicability, action, known nominal/unit, constraints, evidence, reason. Propose abstract reference or reuse source as appropriate. Check unresolved native syntax/conflicts. Choose route and justify. |
| Define function | C/K | Existing mandatory name, statement and measurable performance; contextual triggers/input/output as relevant. |
| Define design | C/K | Existing mandatory name/approach, constraints and applicable interfaces. No automatic interface relationship writes. Recorded manufacturer/MPN pairs, document logical references/revisions/hash/applicability and linked model/verification contexts are inspectable; not verified results. |
| Write requirements | C | Existing linked requirements seed identity/statement/subtype only, not verification methods or trace assertions. Require unique ID, testable statement, subtype, method and trace source, checks all Yes, at least one row. No or missing values hold. Applicability exception for no requirements remains owner decision. |
| Submit and handoff | C/A | Every section valid and current, no deferrals, route resolved, exact current target and references checked again (including under guarded desktop write). Current proposal saved to _ops/Flows; no model write. Use downstream Change/NEW or approved draft edit; review and release separately. |
| Files and evidence | A/V | Read-only informational outputs; actual proposal note is written, model/function/requirement notes and trace canvas are not created by SPC. |

## Complete field disposition

C = Critical to proposal completion; K = Conditional; V = Value-add; A = Automatic read-only/derived. Existing form required flags retained even if an alternative scope policy might eventually reduce them.

| Field or grouped fields (all current selections) | Class | Handling |
| --- | --- | --- |
| Request outcome/why, urgency | C | Free text; Routine (default), Time-sensitive, Urgent. |
| Urgency reason | K | Required when elevated. |
| Requested PN, revision, description/wording, needed-by, intended engineer | V/K | Search/context only, date when required; Unassigned or registered engineer. |
| Request extra fields: reason type, source ref, function name, function statement, performance, constraints, desired specification/gap | V | Optional requester values; compatible fields seed work, original never rewritten. |
| Requester/time, request hash, flow ID/GUID, author and events, submission hashes | A | Current work history; neither permission nor approval. |
| Reason type, reason statement | C | Existing reason type choices: Requirement change, Issue or defect, Test result, Customer or field feedback, Supplier or sourcing, Regulatory or compliance, Obsolescence, Process improvement, Other, blank before selection. |
| Source reference, raised by | V/K | Evidence ref; raised by prefilled; contextual correction only. |
| Part of ECO, ECO number | K | Add to existing ECO (existing default), Start a new ECO, Standalone (no ECO); record actual number where relevant. No ECO created by SPC. |
| Target path/UID/PN/revision/status/lifecycle, target & related hashes, class, parent, requirements today, gaps, design today | A | Pinned observed native source; missing information remains unknown. |
| Current property, type, value, unit, declaration, assignment, state, issues | A | Native effective reader; assigned/unassigned/conflict/unsupported; no automatic unit conversion or copying. |
| Find/pin reference, reference path, UID & exact snapshot | V/A | Search current vault, Open note in tab, Pin reference; read-only snapshots. |
| Reference purpose, rationale | K | Reuse reference or Proposed abstract parent; latter must be abstract, acyclic, supported. Reason required if pinned. |
| Desired specification or gap | V | Free text. |
| Follow-up route, identity and compatibility rationale | C | Draft definition, Change — same PN or controlled element, NEW — distinct permanent PN, No definition change, Review required, blank pending; Review required holds completion. |
| Supporting evidence / manufacturer and MPN applicability | K | Reference controlled drawing, linked supporting document, source revision, manufacturer & MPN separately; no inferred equivalence. |
| Selected property name | K/A | Choose current/reference property (pinned name) or manual unique technical name, no identity metadata. |
| Applicability | K | Required / Conditional / Optional / Review required or blank; resolve when row exists. |
| Condition | K | Shown/required for Conditional. |
| Action | K | Keep assigned current property / Propose value / Propose removal of existing non-required property / Review required / blank. |
| Scalar type, value, source evidence | K | For Propose value: Real, Integer, Boolean, String (ScalarValues qualified); Other / review and blank are unresolved. Retained source type may be displayed; unsupported type held. Evidence is contextual, not automatically verified. |
| Unit, minimum, maximum, absolute tolerance ± | K | Numeric proposed value only: explicit unit or dimensionless; optional finite inclusive bounds and nonnegative absolute tolerance. Existing explicit unit/type must match. No complex native quantities or automatic conversion. |
| Rationale | K | Required each selected property. |
| Function name, statement, performance (value and unit) | C | Original gate unchanged; no manufactured values. |
| Trigger/mode, inputs, outputs | K/V | When meaningful to function. |
| Design name and approach | C | Original gate unchanged. |
| Constraints | K/V | Size, power, standards, etc. |
| Interface table: interface, connects to, type, protocol | K | Where applicable; blank, Electrical, Mechanical, Radio, Software; proposals for physical/software interfaces; inspect native ports and exact connections. |
| Requirements table: ID, statement, subtype, verify by, source | C | Functional/design/standard/stakeholder/engineering; test/analysis/inspection/demonstration; blank only pending. ID unique; source trace mandatory. |
| Three quality checks | C | Yes/No/blank; all must be Yes (No is a hold). Author attestation, not parser/proof of verification. |
| Submitted & deferral, revision/history, local draft | C/A/K | Section submit persists proposal; edits reopen affected submissions. Defer when permitted; unresolved deferral blocks completion. Target/ancestor changes require fresh review, not silently repinning. |
| File table | A | Informational, no write of listed engineering deliverables. |

## Integrations and constraints

- NEW creates concept and reuses exact direct occurrences; Specify on its actual draft note; downstream identity review determines request for permanent PN. No new authority introduced. BOM Import remains source-based and preserves quantities, pins, reference designators. SPC neither imports nor rewrites BOMs.
- Document association/Engineering Data Collection provide manufacturer-specific evidenced parameters; Git owns vault, PDM CAD and controlled drawings, SharePoint supporting docs. Logical source identity survives local mappings. Separate evidence source revision and MPN applicability. No raw controlled drawing copied by SPC.
- Redline is source-markup evidence; refer to retained record and use Change for baseline edits. Test Plan/Report and Verify own verification planning and actual results. Requirements cannot implicitly carry passed tests across revisions.
- AI: use existing private collection packages or AI-assisted reasoning within authorized private roots. Ask for evidence, manufacturer applicability, exact source/revision, unit, uncertainty, candidate value and reason; resolve all conflicts manually. Never auto-apply, approve, issue PN, publish or write AI output to authoritative notes. This increment does not implement a new AI connector or structured SPC AI import.
- All original section identities, field IDs, existing model files, SysML, schema and historical evidence retained. New section, fields and basis are additive; existing open records upgrade only by explicit capture, historical completed records preserved read-only. The existing section hashes cover earlier fields unchanged; proposal hash includes pinned basis. Review and change authority independent of GitHub/GitLab provider.
- Known holds: actual Windows/Obsidian UI and durability, private PDM/SharePoint ACLs/mapped source access, large-document >25 MiB, protected publication/remote numbering broker, populated upgrade/restore, full native quantity/constraint parsing, governed applicability profiles, automatic linked follow-up routing and review authorization. No production approval.

## Verification

Use synthetic note corpus only: multi-level inheritance and direct assignment provenance (including zero), stale source/ancestor/reference and duplicate identity holds, abstract parent restrictions, incompatibility routing, typed numeric bounds and units, requirement quality and trace, legacy and request handoff, one flow-record-only write. Desktop guard re-reads full working-tree context for SPC before transaction. Run existing workflow guides, Workbench, Core, Importer, Testbench and script regressions and paired build checks. Actual Windows, provider and enterprise authority qualification separate.
