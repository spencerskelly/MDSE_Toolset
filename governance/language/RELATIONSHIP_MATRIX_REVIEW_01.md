# SysML v2 endpoint matrix — review 0.1 (2026-12-09)

**Review only. Not executable importer authority.** This is an initial clause-based, conservative candidate registry, not an OMG-published matrix. Do not use a blank or NOT_REVIEWED cell as an OMG prohibition, and do not use a populated cell as unconditional permission. Broad selector expansions are discovery candidates only, not a verified Cartesian set of valid pairs.

## Authority and scope

- S: OMG SysML 2.0 Language formal/2026-03-02 https://www.omg.org/spec/SysML/2.0/Language/PDF
- K: OMG KerML 1.0 formal/2026-03-01 https://www.omg.org/spec/KerML/1.0/PDF
- T: OMG SysML 2.0 Transformation formal/2026-03-03 https://www.omg.org/spec/SysML/2.0/Transformation/PDF
- Normative XMI and model libraries: https://www.omg.org/spec/SysML/machine-readable and https://www.omg.org/spec/KerML/machine-readable
- Existing language catalog and OD-01 audit remain intact; baseline commit bc6a3fe32aaf8174fd0ad4a1b58bc0f772ee8f61. Existing parser pin: testing/fixtures/golden-charger/parser-pin.json (April 2026).
- No normative XMI ingestion, complete OCL constraint extraction, or independent parser run in this revision. Clause references are review pointers; each kind-specific rule still needs exact constraints, library and grammar confirmation. No rule is accepted for emission.

## Read the matrix

Rows and columns refer to existing catalog IDs; direction is source role to target role, not automatically EA arrow direction. A rule explicitly records its owning context separately. A connection definition relates end types; a connection usage relates feature paths. Ownership and typing are separate. For a derivation the engineering navigation is derived to original, while library ends have named roles.

Files: [candidate registry](relationship-matrix-review-01.json), [generated matrix](relationship-matrix-review-01.csv), [EA family review](ea-family-review-01.json). 55 catalog endpoint IDs; 3025 ordered cells; 96 candidate rule patterns; 30 existing EA families reconciled (including rows without a selected rule). 123 original catalog entries are inventoried in registry, including constructs outside endpoint scope.

## Initial findings

| Finding | Review direction | Source |
|---|---|---|
| Composition and reference conflated in aggregation resolver | retain aggregation kind; do not generate owned composition for shared aggregation without evidence | S 7.6.3–4; 7.11.2 |
| Definition endpoints used for connection/allocation usages | distinguish typed relation definition from usage connecting features | S 7.13.2; 7.15.2 |
| Port-only rule too narrow for general connection | permit appropriate part ends; interface remains port-only | S 7.13.2; 7.14.2 |
| Verification and satisfaction reference requirement definitions | use resolved requirement usages and valid subjects/objective; a typed nested requirement usage is different from a bare definition reference | S 7.21.4; 7.24.2 |
| Derivation emitted without validated library roles | validate typed standard derivation connection and original/derived endpoints | T 7.8.8.3; S 9.6 |
| Free text becomes behavior guard/trigger | retain evidence; validate actual behavior semantics before native assertion | S 7.17; 7.18.3 |
| Generic dependency fallback | language permits dependency, but MDSE policy needs evidence of actual intent | S 7.3; GOV-021 |
| Unparsed multiplicity | do not silently substitute defaults for explicitly malformed source data | S 7.6.3 |
| Mapping fields all unaccepted but emitter defaults on | separate candidate, tested and approved states; gate release without silently changing existing approved decisions | existing ea-family-mapping.json; MOD-120 |

## Review and acceptance order

1. Review exact normative metaclass inheritance/constraints and standard library definitions; record document clause, constraint name, and library version.
2. Resolve each broad selector into explicit allowed/conditional/rejected endpoint pairs; preserve unknown status. Include legal namespace/owner and role/multiplicity conditions.
3. Build standalone positive and negative models for every rule and run the existing pinned independent validator. Record fixture hash, parser and library versions, diagnostics, outcome. Negative tests must distinguish syntax, unresolved symbol, wrong endpoint/context, and semantically plausible but wrong intent.
4. Review existing MDSE policy (GOV-020/021, MOD-075/076/120, OD-01 and OD-03). Keep native text authoritative; derived reverse indexes and MDSE-only links separate. Use native syntax whenever its semantics match. Do not promote a row until owner review, independent validation and Workbench/importer/export round-trip pass.
5. Run real QEAX locally; never publish source data in this public repo. Account for every source connector, record correction rationale, and flag ambiguous cases. No automatic destructive corrections.

## Candidate rules (not certified)

| ID | Source | Target | Owner | Clause | Status |
|---|---|---|---|---|---|
| SPEC-PART | part-def | part-def | specific definition; visible general definition | S 7.6.2; 7.11.2; K 8.3.3.3 | general-pattern-reviewed; kind-check-pending |
| TYPE-PART | part-usage | part-def | usage declaration; legal namespace | S 7.6.3; 7.11.2; K 8.3.3.3.7 | general-pattern-reviewed; kind-check-pending |
| SPEC-ATTRIBUTE | attribute-def | attribute-def | specific definition; visible general definition | S 7.6.2; 7.7.2; K 8.3.3.3 | general-pattern-reviewed; kind-check-pending |
| TYPE-ATTRIBUTE | attribute-usage | attribute-def | usage declaration; legal namespace | S 7.6.3; 7.7.2; K 8.3.3.3.7 | general-pattern-reviewed; kind-check-pending |
| SPEC-ITEM | item-def | item-def | specific definition; visible general definition | S 7.6.2; 7.10.2; K 8.3.3.3 | general-pattern-reviewed; kind-check-pending |
| TYPE-ITEM | item-usage | item-def | usage declaration; legal namespace | S 7.6.3; 7.10.2; K 8.3.3.3.7 | general-pattern-reviewed; kind-check-pending |
| SPEC-PORT | port-def | port-def | specific definition; visible general definition | S 7.6.2; 7.12.2; K 8.3.3.3 | general-pattern-reviewed; kind-check-pending |
| TYPE-PORT | port-usage | port-def | usage declaration; legal namespace | S 7.6.3; 7.12.2; K 8.3.3.3.7 | general-pattern-reviewed; kind-check-pending |
| SPEC-CONNECTION | connection-def | connection-def | specific definition; visible general definition | S 7.6.2; 7.13.2; K 8.3.3.3 | general-pattern-reviewed; kind-check-pending |
| TYPE-CONNECTION | connection-usage | connection-def | usage declaration; legal namespace | S 7.6.3; 7.13.2; K 8.3.3.3.7 | general-pattern-reviewed; kind-check-pending |
| SPEC-INTERFACE | interface-def | interface-def | specific definition; visible general definition | S 7.6.2; 7.14.2; K 8.3.3.3 | general-pattern-reviewed; kind-check-pending |
| TYPE-INTERFACE | interface-usage | interface-def | usage declaration; legal namespace | S 7.6.3; 7.14.2; K 8.3.3.3.7 | general-pattern-reviewed; kind-check-pending |
| SPEC-ALLOCATION | allocation-def | allocation-def | specific definition; visible general definition | S 7.6.2; 7.15.2; K 8.3.3.3 | general-pattern-reviewed; kind-check-pending |
| TYPE-ALLOCATION | allocation-usage | allocation-def | usage declaration; legal namespace | S 7.6.3; 7.15.2; K 8.3.3.3.7 | general-pattern-reviewed; kind-check-pending |
| SPEC-FLOW | flow-def | flow-def | specific definition; visible general definition | S 7.6.2; 7.16.2; K 8.3.3.3 | general-pattern-reviewed; kind-check-pending |
| TYPE-FLOW | flow-usage | flow-def | usage declaration; legal namespace | S 7.6.3; 7.16.2; K 8.3.3.3.7 | general-pattern-reviewed; kind-check-pending |
| SPEC-OCCURRENCE | occurrence-def | occurrence-def | specific definition; visible general definition | S 7.6.2; 7.9.2; K 8.3.3.3 | general-pattern-reviewed; kind-check-pending |
| TYPE-OCCURRENCE | occurrence-usage | occurrence-def | usage declaration; legal namespace | S 7.6.3; 7.9.2; K 8.3.3.3.7 | general-pattern-reviewed; kind-check-pending |
| SPEC-ACTION | action-def | action-def | specific definition; visible general definition | S 7.6.2; 7.17.2; K 8.3.3.3 | general-pattern-reviewed; kind-check-pending |
| TYPE-ACTION | action-usage | action-def | usage declaration; legal namespace | S 7.6.3; 7.17.2; K 8.3.3.3.7 | general-pattern-reviewed; kind-check-pending |
| SPEC-STATE | state-def | state-def | specific definition; visible general definition | S 7.6.2; 7.18.2; K 8.3.3.3 | general-pattern-reviewed; kind-check-pending |
| TYPE-STATE | state-usage | state-def | usage declaration; legal namespace | S 7.6.3; 7.18.2; K 8.3.3.3.7 | general-pattern-reviewed; kind-check-pending |
| SPEC-CONSTRAINT | constraint-def | constraint-def | specific definition; visible general definition | S 7.6.2; 7.20.2; K 8.3.3.3 | general-pattern-reviewed; kind-check-pending |
| TYPE-CONSTRAINT | constraint-usage | constraint-def | usage declaration; legal namespace | S 7.6.3; 7.20.2; K 8.3.3.3.7 | general-pattern-reviewed; kind-check-pending |
| SPEC-REQUIREMENT | requirement-def | requirement-def | specific definition; visible general definition | S 7.6.2; 7.21.2; K 8.3.3.3 | general-pattern-reviewed; kind-check-pending |
| TYPE-REQUIREMENT | requirement-usage | requirement-def | usage declaration; legal namespace | S 7.6.3; 7.21.2; K 8.3.3.3.7 | general-pattern-reviewed; kind-check-pending |
| SPEC-CONCERN | concern-def | concern-def | specific definition; visible general definition | S 7.6.2; 7.21.3; K 8.3.3.3 | general-pattern-reviewed; kind-check-pending |
| TYPE-CONCERN | concern-usage | concern-def | usage declaration; legal namespace | S 7.6.3; 7.21.3; K 8.3.3.3.7 | general-pattern-reviewed; kind-check-pending |
| SPEC-CALC | calc-def | calc-def | specific definition; visible general definition | S 7.6.2; 7.19.2; K 8.3.3.3 | general-pattern-reviewed; kind-check-pending |
| TYPE-CALC | calc-usage | calc-def | usage declaration; legal namespace | S 7.6.3; 7.19.2; K 8.3.3.3.7 | general-pattern-reviewed; kind-check-pending |
| SPEC-CASE | case-def | case-def | specific definition; visible general definition | S 7.6.2; 7.22.2; K 8.3.3.3 | general-pattern-reviewed; kind-check-pending |
| TYPE-CASE | case-usage | case-def | usage declaration; legal namespace | S 7.6.3; 7.22.2; K 8.3.3.3.7 | general-pattern-reviewed; kind-check-pending |
| SPEC-ANALYSIS | analysis-def | analysis-def | specific definition; visible general definition | S 7.6.2; 7.23.2; K 8.3.3.3 | general-pattern-reviewed; kind-check-pending |
| TYPE-ANALYSIS | analysis-usage | analysis-def | usage declaration; legal namespace | S 7.6.3; 7.23.2; K 8.3.3.3.7 | general-pattern-reviewed; kind-check-pending |
| SPEC-VERIFICATION | verification-def | verification-def | specific definition; visible general definition | S 7.6.2; 7.24.2; K 8.3.3.3 | general-pattern-reviewed; kind-check-pending |
| TYPE-VERIFICATION | verification-usage | verification-def | usage declaration; legal namespace | S 7.6.3; 7.24.2; K 8.3.3.3.7 | general-pattern-reviewed; kind-check-pending |
| SPEC-USE-CASE | use-case-def | use-case-def | specific definition; visible general definition | S 7.6.2; 7.25.2; K 8.3.3.3 | general-pattern-reviewed; kind-check-pending |
| TYPE-USE-CASE | use-case-usage | use-case-def | usage declaration; legal namespace | S 7.6.3; 7.25.2; K 8.3.3.3.7 | general-pattern-reviewed; kind-check-pending |
| SPEC-VIEW | view-def | view-def | specific definition; visible general definition | S 7.6.2; 7.26.2; K 8.3.3.3 | general-pattern-reviewed; kind-check-pending |
| TYPE-VIEW | view-usage | view-def | usage declaration; legal namespace | S 7.6.3; 7.26.2; K 8.3.3.3.7 | general-pattern-reviewed; kind-check-pending |
| SPEC-VIEWPOINT | viewpoint-def | viewpoint-def | specific definition; visible general definition | S 7.6.2; 7.26.3; K 8.3.3.3 | general-pattern-reviewed; kind-check-pending |
| TYPE-VIEWPOINT | viewpoint-usage | viewpoint-def | usage declaration; legal namespace | S 7.6.3; 7.26.3; K 8.3.3.3.7 | general-pattern-reviewed; kind-check-pending |
| SPEC-RENDERING | rendering-def | rendering-def | specific definition; visible general definition | S 7.6.2; 7.26.4; K 8.3.3.3 | general-pattern-reviewed; kind-check-pending |
| TYPE-RENDERING | rendering-usage | rendering-def | usage declaration; legal namespace | S 7.6.3; 7.26.4; K 8.3.3.3.7 | general-pattern-reviewed; kind-check-pending |
| SPEC-METADATA | metadata-def | metadata-def | specific definition; visible general definition | S 7.6.2; 7.27.2; K 8.3.3.3 | general-pattern-reviewed; kind-check-pending |
| TYPE-METADATA | metadata-usage | metadata-def | usage declaration; legal namespace | S 7.6.3; 7.27.2; K 8.3.3.3.7 | general-pattern-reviewed; kind-check-pending |
| SPEC-OCC-IND | individual-def | occurrence-def | definition | S 7.9.4 | clause-review-pending |
| TYPE-IND | individual-usage | individual-def | usage declaration | S 7.9.4 | clause-reviewed-candidate |
| TYPE-ENUM | enum-usage | enum-def | usage declaration | S 7.8.2 | clause-reviewed-candidate |
| ENUM-LITERAL | enum-def | enum-usage | enumeration definition | S 7.8.2 | clause-reviewed-candidate |
| OWN-PART | part-def, part-usage | part-usage | whole definition or usage | S 7.6.3; 7.11.2 | clause-reviewed-candidate |
| REF-PART | part-def, part-usage | part-usage | referencing definition or usage | S 7.6.4; 7.11.2 | clause-reviewed-candidate |
| OWN-ACTION | action-def, action-usage | action-usage | action definition or usage | S 7.17.2 | clause-reviewed-candidate |
| OWN-STATE | state-def, state-usage | state-usage | state definition or usage | S 7.18.2 | clause-reviewed-candidate |
| OWN-REQ | requirement-def, requirement-usage | requirement-usage | requirement definition or usage | S 7.21.2 | clause-reviewed-candidate |
| OWN-PORT | part-def, part-usage | port-usage | part context | S 7.12.2 | clause-reviewed-candidate |
| OWN-NESTED-PORT | port-def, port-usage | port-usage | port context | S 7.12.2 | clause-reviewed-candidate |
| OWN-ATTRIBUTE | feature/definition selector (JSON) | attribute-usage | legal featuring type | S 7.7.2 | clause-reviewed-candidate |
| SUBSET | feature/definition selector (JSON) | feature/definition selector (JSON) | specializing feature | S 7.6.3; K 8.3.3.3 | selector-broad; exact-pairs-pending |
| REDEFINE | feature/definition selector (JSON) | feature/definition selector (JSON) | redefining feature | S 7.6.3; K 8.3.3.3.8 | selector-broad; exact-pairs-pending |
| REF-SUBSET | feature/definition selector (JSON) | feature/definition selector (JSON) | referential feature | S 7.6.4; 7.13.2 | selector-broad; exact-pairs-pending |
| CONJUGATE | port-usage | port-def | port usage | S 7.12.3 | clause-reviewed-candidate |
| CONNECTION-DEF | part-def | part-def | connection definition | S 7.13.2 | clause-reviewed-candidate |
| CONNECTION | part-usage, port-usage | part-usage, port-usage | legal shared context | S 7.13.2 | clause-reviewed-candidate |
| INTERFACE-DEF | port-def | port-def | interface definition | S 7.14.2 | clause-reviewed-candidate |
| INTERFACE | port-usage | port-usage | legal shared context | S 7.14.2; 8.4.10.2 | clause-reviewed-candidate |
| BIND | feature/definition selector (JSON) | feature/definition selector (JSON) | legal shared context | S 7.13.3 | selector-broad; exact-pairs-pending |
| FLOW | port-usage, item-usage, reference-usage, attribute-usage | port-usage, item-usage, reference-usage, attribute-usage | legal flow context | S 7.16.2 | selector-broad; exact-pairs-pending |
| MESSAGE | event-occurrence-usage | event-occurrence-usage | occurrence context | S 7.16.2 | clause-reviewed-candidate |
| ALLOC-DEF | part-def | part-def | allocation definition | S 7.15.2 | clause-reviewed-candidate |
| ALLOC | action-usage, part-usage, requirement-usage | part-usage, action-usage, requirement-usage | legal allocation context | S 7.15.2 | selector-broad; exact-pairs-pending |
| PERFORM | part-def, part-usage | action-usage | performing occurrence context | S 7.17.6 | clause-reviewed-candidate |
| EXHIBIT | part-def, part-usage | state-usage | exhibiting occurrence context | S 7.18.4 | clause-reviewed-candidate |
| SUCCESSION | action-usage | action-usage | legal behavioral context | S 7.13.5; 7.17.4–5 | clause-reviewed-candidate |
| TRANSITION | state-usage | state-usage | state context | S 7.18.3 | clause-reviewed-candidate |
| SUCCESSION-FLOW | item-usage | item-usage | behavior context | S 7.16.2 | clause-reviewed-candidate |
| SUBJECT | feature/definition selector (JSON) | part-def | requirement/case context | S 7.21.2; 7.22.2 | clause-reviewed-candidate |
| SUBJECT-REF | feature/definition selector (JSON) | part-usage | requirement/case context | S 7.21.2; 7.22.2 | clause-review-pending |
| ACTOR | feature/definition selector (JSON) | part-def | case context | S 7.22.2; 7.25.2 | clause-reviewed-candidate |
| STAKEHOLDER | requirement-def, requirement-usage | part-def | requirement/concern context | S 7.21.2–3 | clause-reviewed-candidate |
| SATISFY | part-usage, action-usage, state-usage, view-usage | requirement-usage | valid context or satisfying feature | S 7.21.4; 7.26.3 | clause-reviewed-candidate |
| SATISFY-NESTED | part-def, part-usage, action-def, action-usage | requirement-usage | satisfying definition or usage | S 7.21.4 | clause-reviewed-candidate |
| VERIFY | verification-def, verification-usage | requirement-usage | verification objective (requirement usage) | S 7.24.2 | clause-reviewed-candidate |
| DERIVE | requirement-usage | requirement-usage | namespace or legal context | S 9.6; T 7.8.8.3 | clause-reviewed; library-role-syntax-pending |
| INCLUDE | use-case-def, use-case-usage | use-case-usage | including use case | S 7.25.3 | clause-reviewed-candidate |
| EXTEND-REVIEW | use-case-def, use-case-usage | use-case-usage | review only | T; S 7.25 | clause-review-pending |
| DEPENDENCY | feature/definition selector (JSON) | feature/definition selector (JSON) | visible namespace | S 7.3; K 8.3.2 | selector-broad; exact-pairs-pending |
| REFINE | feature/definition selector (JSON) | feature/definition selector (JSON) | visible namespace | S 7.3; 7.27; T | clause-review-pending |
| OBJECTIVE | feature/definition selector (JSON) | requirement-usage | case context | S 7.22.2 | clause-reviewed-candidate |
| ASSERT | part-def, part-usage, action-def, action-usage, requirement-def, requirement-usage | constraint-usage | legal constraint context | S 7.20.3 | clause-reviewed-candidate |
| REQUIRE-CONSTRAINT | requirement-def, requirement-usage | constraint-usage | requirement context | S 7.21.2 | clause-reviewed-candidate |
| FRAME-CONCERN | requirement-def, requirement-usage, viewpoint-def, viewpoint-usage | concern-usage | requirement/viewpoint context | S 7.21.2–3; 7.26.3 | clause-reviewed-candidate |
| EXPOSE | view-def, view-usage | feature/definition selector (JSON) | view context | S 7.26.2 | selector-broad; exact-pairs-pending |
| ALIAS | package | feature/definition selector (JSON) | namespace | S 7.5; K 8.3.2 | selector-broad; exact-pairs-pending |
| IMPORT | package | package | namespace | S 7.5; K 8.3.2 | clause-reviewed-candidate |
| META | feature/definition selector (JSON) | metadata-usage | annotated element or namespace | S 7.27.2 | selector-broad; exact-pairs-pending |
