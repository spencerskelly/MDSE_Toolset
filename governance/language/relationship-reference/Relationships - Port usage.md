---
type: Language Relationship Reference
id: relationship-reference-port-usage
generated: true
status: Draft
---
# Relationships — Port usage

> [!warning] Generated reference only. Do not edit these notes or use them to authorize a relationship. The relationship registry and validation engine govern permitted relationships. Candidate rules are not approved for creation; omitted pairs are not necessarily prohibited. Syntax fragments require context.

[Relationship index](<Relationship Index.md>) · [Language definition](<../Port usage.md>)

Metaclass: `PortUsage`. A named interaction point on a part, typed by a port definition. A `~` before the type makes it the conjugate (inputs and outputs reversed).

## Accepted relationships — outgoing

No entries in this section yet. This is not a prohibition.

## Accepted relationships — incoming

No entries in this section yet. This is not a prohibition.

## Candidates under review — outgoing

| Relationship / rule | Other endpoint | Meaning | Native syntax (fragment) | Owner / conditions | OMG reference | Status |
|---|---|---|---|---|---|---|
| TYPE-PORT | [Port definition](<Relationships - Port definition.md>) | Classify a usage by a compatible definition | `port role : Type;` | usage declaration; legal namespace; visible definition; compatible definition kind; kind-specific typing cardinality; stable usage identity | S 7.6.3; 7.12.2; K 8.3.3.3.7 | Candidate; general-pattern-reviewed; kind-check-pending |
| OWN-NESTED-PORT | [Port usage](<Relationships - Port usage.md>) | Nested port | `port p : P;` | port context; valid port member; direction/conjugation | S 7.12.2 | Candidate; clause-reviewed-candidate |
| SUBSET | 29 candidate types (broad selector; exact pairs pending) | Subset of a feature | `part b :> a;` | specializing feature; compatible feature kinds/types; domain and multiplicity constraints; not a broad cross-kind permission | S 7.6.3; K 8.3.3.3 | Candidate; selector-broad; exact-pairs-pending |
| REDEFINE | 29 candidate types (broad selector; exact pairs pending) | Redefine inherited or otherwise valid feature | `part b :>> a;` | redefining feature; valid redefinition target; feature domain; type/multiplicity constraints | S 7.6.3; K 8.3.3.3.8 | Candidate; selector-broad; exact-pairs-pending |
| REF-SUBSET | 29 candidate types (broad selector; exact pairs pending) | Reference an identified feature | `ref part b ::> a;` | referential feature; valid feature reference; compatible type and scope; not equality or ownership | S 7.6.4; 7.13.2 | Candidate; selector-broad; exact-pairs-pending |
| CONJUGATE | [Port definition](<Relationships - Port definition.md>) | Conjugated port typing | `port p : ~P;` | port usage; resolve conjugated definition; direction reversal semantics | S 7.12.3 | Candidate; clause-reviewed-candidate |
| CONNECTION | [Part usage](<Relationships - Part usage.md>), [Port usage](<Relationships - Port usage.md>) | Connection between actual features | `connect a to b;` | legal shared context; resolve feature paths; valid end typing and multiplicity; context; explicit connectivity intent | S 7.13.2 | Candidate; clause-reviewed-candidate |
| INTERFACE | [Port usage](<Relationships - Port usage.md>) | Port interface usage | `interface i : I connect a.p to b.p;` | legal shared context; port endpoints only; resolve paths; compatible contract | S 7.14.2; 8.4.10.2 | Candidate; clause-reviewed-candidate |
| BIND | 29 candidate types (broad selector; exact pairs pending) | Value equality | `bind a = b;` | legal shared context; compatible feature types/values; not transfer; no invented equality | S 7.13.3 | Candidate; selector-broad; exact-pairs-pending |
| FLOW | [Port usage](<Relationships - Port usage.md>), [Item usage](<Relationships - Item usage.md>), [Reference usage](<Relationships - Reference usage.md>), [Attribute usage](<Relationships - Attribute usage.md>) | Transfer of item/value | `flow of Payload from a.out to b.in;` | legal flow context; resolve source and target feature paths; direction; payload compatibility; do not invent payload; untyped source may require review | S 7.16.2 | Candidate; selector-broad; exact-pairs-pending |
| DEPENDENCY | 53 candidate types (broad selector; exact pairs pending) | Actual dependency; not a fallback | `dependency from client to supplier;` | visible namespace; client/supplier meaning; direction; no unknown relation promotion | S 7.3; K 8.3.2 | Candidate; selector-broad; exact-pairs-pending |
| REFINE | 52 candidate types (broad selector; exact pairs pending) | Refinement intent | `dependency from detailed to abstract; // add standard refinement metadata after validation` | visible namespace; explicit refinement evidence; standard library metadata; not derivation | S 7.3; 7.27; T | Candidate; clause-review-pending |
| META | [Metadata usage](<Relationships - Metadata usage.md>) | Native metadata application | `metadata m : M;` | annotated element or namespace; annotation target; metadata definition; not duplicate semantic relation | S 7.27.2 | Candidate; selector-broad; exact-pairs-pending |

## Candidates under review — incoming

| Relationship / rule | Other endpoint | Meaning | Native syntax (fragment) | Owner / conditions | OMG reference | Status |
|---|---|---|---|---|---|---|
| OWN-PORT | [Part definition](<Relationships - Part definition.md>), [Part usage](<Relationships - Part usage.md>) | Port feature ownership | `port p : P;` | part context; port type; direction/conjugation; role | S 7.12.2 | Candidate; clause-reviewed-candidate |
| OWN-NESTED-PORT | [Port definition](<Relationships - Port definition.md>), [Port usage](<Relationships - Port usage.md>) | Nested port | `port p : P;` | port context; valid port member; direction/conjugation | S 7.12.2 | Candidate; clause-reviewed-candidate |
| SUBSET | 29 candidate types (broad selector; exact pairs pending) | Subset of a feature | `part b :> a;` | specializing feature; compatible feature kinds/types; domain and multiplicity constraints; not a broad cross-kind permission | S 7.6.3; K 8.3.3.3 | Candidate; selector-broad; exact-pairs-pending |
| REDEFINE | 29 candidate types (broad selector; exact pairs pending) | Redefine inherited or otherwise valid feature | `part b :>> a;` | redefining feature; valid redefinition target; feature domain; type/multiplicity constraints | S 7.6.3; K 8.3.3.3.8 | Candidate; selector-broad; exact-pairs-pending |
| REF-SUBSET | 29 candidate types (broad selector; exact pairs pending) | Reference an identified feature | `ref part b ::> a;` | referential feature; valid feature reference; compatible type and scope; not equality or ownership | S 7.6.4; 7.13.2 | Candidate; selector-broad; exact-pairs-pending |
| CONNECTION | [Part usage](<Relationships - Part usage.md>), [Port usage](<Relationships - Port usage.md>) | Connection between actual features | `connect a to b;` | legal shared context; resolve feature paths; valid end typing and multiplicity; context; explicit connectivity intent | S 7.13.2 | Candidate; clause-reviewed-candidate |
| INTERFACE | [Port usage](<Relationships - Port usage.md>) | Port interface usage | `interface i : I connect a.p to b.p;` | legal shared context; port endpoints only; resolve paths; compatible contract | S 7.14.2; 8.4.10.2 | Candidate; clause-reviewed-candidate |
| BIND | 29 candidate types (broad selector; exact pairs pending) | Value equality | `bind a = b;` | legal shared context; compatible feature types/values; not transfer; no invented equality | S 7.13.3 | Candidate; selector-broad; exact-pairs-pending |
| FLOW | [Port usage](<Relationships - Port usage.md>), [Item usage](<Relationships - Item usage.md>), [Reference usage](<Relationships - Reference usage.md>), [Attribute usage](<Relationships - Attribute usage.md>) | Transfer of item/value | `flow of Payload from a.out to b.in;` | legal flow context; resolve source and target feature paths; direction; payload compatibility; do not invent payload; untyped source may require review | S 7.16.2 | Candidate; selector-broad; exact-pairs-pending |
| DEPENDENCY | 53 candidate types (broad selector; exact pairs pending) | Actual dependency; not a fallback | `dependency from client to supplier;` | visible namespace; client/supplier meaning; direction; no unknown relation promotion | S 7.3; K 8.3.2 | Candidate; selector-broad; exact-pairs-pending |
| REFINE | 52 candidate types (broad selector; exact pairs pending) | Refinement intent | `dependency from detailed to abstract; // add standard refinement metadata after validation` | visible namespace; explicit refinement evidence; standard library metadata; not derivation | S 7.3; 7.27; T | Candidate; clause-review-pending |
| EXPOSE | [View definition](<Relationships - View definition.md>), [View usage](<Relationships - View usage.md>) | Expose elements in view | `expose Model::Element;` | view context; visibility/scope; view context; not semantic ownership | S 7.26.2 | Candidate; selector-broad; exact-pairs-pending |
| ALIAS | [Package](<Relationships - Package.md>) | Alternate name, not duplicate concept | `alias AnotherName for Existing;` | namespace; same identity; name uniqueness; visibility | S 7.5; K 8.3.2 | Candidate; selector-broad; exact-pairs-pending |

## How to use

Outgoing and incoming refer to the registry's engineering roles, not EA arrow direction or necessarily the syntactic owner. A rule that appears in both tables is not two independent relationships. Broad selectors list a candidate family, not an exhaustive set of allowed pairs. Confirm the actual endpoints, owning context and conditions in the tool before creating a relationship.

References: S = [SysML 2.0 Language](https://www.omg.org/spec/SysML/2.0/Language/PDF); K = [KerML 1.0](https://www.omg.org/spec/KerML/1.0/PDF); T = [SysML 2.0 Transformation](https://www.omg.org/spec/SysML/2.0/Transformation/PDF). Source registry schema: `mdse-sysml-endpoint-review/0.1`. Regenerate from the registry with `npm run relationships:write` in the toolset repository.
