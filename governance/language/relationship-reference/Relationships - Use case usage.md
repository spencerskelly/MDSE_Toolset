---
type: Language Relationship Reference
id: relationship-reference-use-case-usage
generated: true
status: Draft
---
# Relationships — Use case usage

> [!warning] Generated reference only. Do not edit these notes or use them to authorize a relationship. The relationship registry and validation engine govern permitted relationships. Candidate rules are not approved for creation; omitted pairs are not necessarily prohibited. Syntax fragments require context.

[Relationship index](<Relationship Index.md>) · [Language definition](<../Use case usage.md>)

Metaclass: `UseCaseUsage`. A use of a use case, in the subject's context (`use case charge : ChargeVehicleUseCase;`).

## Accepted relationships — outgoing

No entries in this section yet. This is not a prohibition.

## Accepted relationships — incoming

No entries in this section yet. This is not a prohibition.

## Candidates under review — outgoing

| Relationship / rule | Other endpoint | Meaning | Native syntax (fragment) | Owner / conditions | OMG reference | Status |
|---|---|---|---|---|---|---|
| TYPE-USE-CASE | [Use case definition](<Relationships - Use case definition.md>) | Classify a usage by a compatible definition | `use case role : Type;` | usage declaration; legal namespace; visible definition; compatible definition kind; kind-specific typing cardinality; stable usage identity | S 7.6.3; 7.25.2; K 8.3.3.3.7 | Candidate; general-pattern-reviewed; kind-check-pending |
| SUBSET | 29 candidate types (broad selector; exact pairs pending) | Subset of a feature | `part b :> a;` | specializing feature; compatible feature kinds/types; domain and multiplicity constraints; not a broad cross-kind permission | S 7.6.3; K 8.3.3.3 | Candidate; selector-broad; exact-pairs-pending |
| REDEFINE | 29 candidate types (broad selector; exact pairs pending) | Redefine inherited or otherwise valid feature | `part b :>> a;` | redefining feature; valid redefinition target; feature domain; type/multiplicity constraints | S 7.6.3; K 8.3.3.3.8 | Candidate; selector-broad; exact-pairs-pending |
| REF-SUBSET | 29 candidate types (broad selector; exact pairs pending) | Reference an identified feature | `ref part b ::> a;` | referential feature; valid feature reference; compatible type and scope; not equality or ownership | S 7.6.4; 7.13.2 | Candidate; selector-broad; exact-pairs-pending |
| BIND | 29 candidate types (broad selector; exact pairs pending) | Value equality | `bind a = b;` | legal shared context; compatible feature types/values; not transfer; no invented equality | S 7.13.3 | Candidate; selector-broad; exact-pairs-pending |
| SUBJECT | [Part definition](<Relationships - Part definition.md>) | Subject typing | `subject system : System;` | requirement/case context; subject membership; compatible subject type; not satisfaction | S 7.21.2; 7.22.2 | Candidate; clause-reviewed-candidate |
| SUBJECT-REF | [Part usage](<Relationships - Part usage.md>) | Subject feature reference | `subject system ::> target;` | requirement/case context; valid subject relationship; scope; no guessed applicability | S 7.21.2; 7.22.2 | Candidate; clause-review-pending |
| ACTOR | [Part definition](<Relationships - Part definition.md>) | Actor role typed by definition | `actor user : User;` | case context; actual participation; role membership; not subject by default | S 7.22.2; 7.25.2 | Candidate; clause-reviewed-candidate |
| INCLUDE | [Use case usage](<Relationships - Use case usage.md>) | Required inclusion | `include use case scenario : Scenario;` | including use case; explicit inclusion; case subject/actor compatibility | S 7.25.3 | Candidate; clause-reviewed-candidate |
| EXTEND-REVIEW | [Use case usage](<Relationships - Use case usage.md>) | Optional extension is not equivalent to unconditional include | `No automatic syntax` | review only; extension condition and location; verify transformation mapping | T; S 7.25 | Candidate; clause-review-pending |
| DEPENDENCY | 53 candidate types (broad selector; exact pairs pending) | Actual dependency; not a fallback | `dependency from client to supplier;` | visible namespace; client/supplier meaning; direction; no unknown relation promotion | S 7.3; K 8.3.2 | Candidate; selector-broad; exact-pairs-pending |
| REFINE | 52 candidate types (broad selector; exact pairs pending) | Refinement intent | `dependency from detailed to abstract; // add standard refinement metadata after validation` | visible namespace; explicit refinement evidence; standard library metadata; not derivation | S 7.3; 7.27; T | Candidate; clause-review-pending |
| OBJECTIVE | [Requirement usage](<Relationships - Requirement usage.md>) | Objective requirement membership | `objective { doc /* desired result */ }` | case context; case result/subject mapping; case-specific restrictions | S 7.22.2 | Candidate; clause-reviewed-candidate |
| META | [Metadata usage](<Relationships - Metadata usage.md>) | Native metadata application | `metadata m : M;` | annotated element or namespace; annotation target; metadata definition; not duplicate semantic relation | S 7.27.2 | Candidate; selector-broad; exact-pairs-pending |

## Candidates under review — incoming

| Relationship / rule | Other endpoint | Meaning | Native syntax (fragment) | Owner / conditions | OMG reference | Status |
|---|---|---|---|---|---|---|
| SUBSET | 29 candidate types (broad selector; exact pairs pending) | Subset of a feature | `part b :> a;` | specializing feature; compatible feature kinds/types; domain and multiplicity constraints; not a broad cross-kind permission | S 7.6.3; K 8.3.3.3 | Candidate; selector-broad; exact-pairs-pending |
| REDEFINE | 29 candidate types (broad selector; exact pairs pending) | Redefine inherited or otherwise valid feature | `part b :>> a;` | redefining feature; valid redefinition target; feature domain; type/multiplicity constraints | S 7.6.3; K 8.3.3.3.8 | Candidate; selector-broad; exact-pairs-pending |
| REF-SUBSET | 29 candidate types (broad selector; exact pairs pending) | Reference an identified feature | `ref part b ::> a;` | referential feature; valid feature reference; compatible type and scope; not equality or ownership | S 7.6.4; 7.13.2 | Candidate; selector-broad; exact-pairs-pending |
| BIND | 29 candidate types (broad selector; exact pairs pending) | Value equality | `bind a = b;` | legal shared context; compatible feature types/values; not transfer; no invented equality | S 7.13.3 | Candidate; selector-broad; exact-pairs-pending |
| INCLUDE | [Use case definition](<Relationships - Use case definition.md>), [Use case usage](<Relationships - Use case usage.md>) | Required inclusion | `include use case scenario : Scenario;` | including use case; explicit inclusion; case subject/actor compatibility | S 7.25.3 | Candidate; clause-reviewed-candidate |
| EXTEND-REVIEW | [Use case definition](<Relationships - Use case definition.md>), [Use case usage](<Relationships - Use case usage.md>) | Optional extension is not equivalent to unconditional include | `No automatic syntax` | review only; extension condition and location; verify transformation mapping | T; S 7.25 | Candidate; clause-review-pending |
| DEPENDENCY | 53 candidate types (broad selector; exact pairs pending) | Actual dependency; not a fallback | `dependency from client to supplier;` | visible namespace; client/supplier meaning; direction; no unknown relation promotion | S 7.3; K 8.3.2 | Candidate; selector-broad; exact-pairs-pending |
| REFINE | 52 candidate types (broad selector; exact pairs pending) | Refinement intent | `dependency from detailed to abstract; // add standard refinement metadata after validation` | visible namespace; explicit refinement evidence; standard library metadata; not derivation | S 7.3; 7.27; T | Candidate; clause-review-pending |
| EXPOSE | [View definition](<Relationships - View definition.md>), [View usage](<Relationships - View usage.md>) | Expose elements in view | `expose Model::Element;` | view context; visibility/scope; view context; not semantic ownership | S 7.26.2 | Candidate; selector-broad; exact-pairs-pending |
| ALIAS | [Package](<Relationships - Package.md>) | Alternate name, not duplicate concept | `alias AnotherName for Existing;` | namespace; same identity; name uniqueness; visibility | S 7.5; K 8.3.2 | Candidate; selector-broad; exact-pairs-pending |

## How to use

Outgoing and incoming refer to the registry's engineering roles, not EA arrow direction or necessarily the syntactic owner. A rule that appears in both tables is not two independent relationships. Broad selectors list a candidate family, not an exhaustive set of allowed pairs. Confirm the actual endpoints, owning context and conditions in the tool before creating a relationship.

References: S = [SysML 2.0 Language](https://www.omg.org/spec/SysML/2.0/Language/PDF); K = [KerML 1.0](https://www.omg.org/spec/KerML/1.0/PDF); T = [SysML 2.0 Transformation](https://www.omg.org/spec/SysML/2.0/Transformation/PDF). Source registry schema: `mdse-sysml-endpoint-review/0.1`. Regenerate from the registry with `npm run relationships:write` in the toolset repository.
