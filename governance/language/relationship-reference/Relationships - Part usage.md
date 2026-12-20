---
type: Language Relationship Reference
id: relationship-reference-part-usage
generated: true
status: Draft
---
# Relationships — Part usage

> [!warning] Generated reference only. Do not edit these notes or use them to authorize a relationship. The relationship registry and validation engine govern permitted relationships. Candidate rules are not approved for creation; omitted pairs are not necessarily prohibited. Syntax fragments require context.

[Relationship index](<Relationship Index.md>) · [Language definition](<../Part usage.md>)

Metaclass: `PartUsage`. A particular use of a part definition inside an owning context: this assembly contains one of these, in this role.

## Accepted relationships — outgoing

No entries in this section yet. This is not a prohibition.

## Accepted relationships — incoming

No entries in this section yet. This is not a prohibition.

## Candidates under review — outgoing

| Relationship / rule | Other endpoint | Meaning | Native syntax (fragment) | Owner / conditions | OMG reference | Status |
|---|---|---|---|---|---|---|
| TYPE-PART | [Part definition](<Relationships - Part definition.md>) | Classify a usage by a compatible definition | `part role : Type;` | usage declaration; legal namespace; visible definition; compatible definition kind; kind-specific typing cardinality; stable usage identity | S 7.6.3; 7.11.2; K 8.3.3.3.7 | Candidate; general-pattern-reviewed; kind-check-pending |
| OWN-PART | [Part usage](<Relationships - Part usage.md>) | Composite structural feature | `part child : ChildType;` | whole definition or usage; actual constituent; valid ownership/context; multiplicity; no recursive composition without valid semantics | S 7.6.3; 7.11.2 | Candidate; clause-reviewed-candidate |
| REF-PART | [Part usage](<Relationships - Part usage.md>) | Non-composite reference | `ref part external : ExternalType;` | referencing definition or usage; no invented containment; explicit target if reference subsetting intended; multiplicity | S 7.6.4; 7.11.2 | Candidate; clause-reviewed-candidate |
| OWN-PORT | [Port usage](<Relationships - Port usage.md>) | Port feature ownership | `port p : P;` | part context; port type; direction/conjugation; role | S 7.12.2 | Candidate; clause-reviewed-candidate |
| OWN-ATTRIBUTE | [Attribute usage](<Relationships - Attribute usage.md>) | Attribute feature, not structural composition | `attribute value : ValueType;` | legal featuring type; attribute is referential; type and value compatibility; units where relevant | S 7.7.2 | Candidate; clause-reviewed-candidate |
| SUBSET | 29 candidate types (broad selector; exact pairs pending) | Subset of a feature | `part b :> a;` | specializing feature; compatible feature kinds/types; domain and multiplicity constraints; not a broad cross-kind permission | S 7.6.3; K 8.3.3.3 | Candidate; selector-broad; exact-pairs-pending |
| REDEFINE | 29 candidate types (broad selector; exact pairs pending) | Redefine inherited or otherwise valid feature | `part b :>> a;` | redefining feature; valid redefinition target; feature domain; type/multiplicity constraints | S 7.6.3; K 8.3.3.3.8 | Candidate; selector-broad; exact-pairs-pending |
| REF-SUBSET | 29 candidate types (broad selector; exact pairs pending) | Reference an identified feature | `ref part b ::> a;` | referential feature; valid feature reference; compatible type and scope; not equality or ownership | S 7.6.4; 7.13.2 | Candidate; selector-broad; exact-pairs-pending |
| CONNECTION | [Part usage](<Relationships - Part usage.md>), [Port usage](<Relationships - Port usage.md>) | Connection between actual features | `connect a to b;` | legal shared context; resolve feature paths; valid end typing and multiplicity; context; explicit connectivity intent | S 7.13.2 | Candidate; clause-reviewed-candidate |
| BIND | 29 candidate types (broad selector; exact pairs pending) | Value equality | `bind a = b;` | legal shared context; compatible feature types/values; not transfer; no invented equality | S 7.13.3 | Candidate; selector-broad; exact-pairs-pending |
| ALLOC | [Part usage](<Relationships - Part usage.md>), [Action usage](<Relationships - Action usage.md>), [Requirement usage](<Relationships - Requirement usage.md>) | Feature allocation, not proof of satisfaction | `allocate a to b;` | legal allocation context; exactly two ends; direction and engineering roles; resolved usage endpoints | S 7.15.2 | Candidate; selector-broad; exact-pairs-pending |
| PERFORM | [Action usage](<Relationships - Action usage.md>) | Performed behavior | `perform action run : Run;` | performing occurrence context; performing context; action type or referenced action; not structural composition | S 7.17.6 | Candidate; clause-reviewed-candidate |
| EXHIBIT | [State usage](<Relationships - State usage.md>) | Exhibited state behavior | `exhibit state mode : Mode;` | exhibiting occurrence context; state type or reference; valid context | S 7.18.4 | Candidate; clause-reviewed-candidate |
| SATISFY | [Requirement usage](<Relationships - Requirement usage.md>) | Satisfaction assertion | `satisfy req by component;` | valid context or satisfying feature; requirement usage resolved; subject compatible; not verified result | S 7.21.4; 7.26.3 | Candidate; clause-reviewed-candidate |
| SATISFY-NESTED | [Requirement usage](<Relationships - Requirement usage.md>) | Nested satisfaction with implicit subject/satisfier when valid | `satisfy req;` | satisfying definition or usage; resolve requirement usage; compatible subject; scope and implied satisfying feature | S 7.21.4 | Candidate; clause-reviewed-candidate |
| DEPENDENCY | 53 candidate types (broad selector; exact pairs pending) | Actual dependency; not a fallback | `dependency from client to supplier;` | visible namespace; client/supplier meaning; direction; no unknown relation promotion | S 7.3; K 8.3.2 | Candidate; selector-broad; exact-pairs-pending |
| REFINE | 52 candidate types (broad selector; exact pairs pending) | Refinement intent | `dependency from detailed to abstract; // add standard refinement metadata after validation` | visible namespace; explicit refinement evidence; standard library metadata; not derivation | S 7.3; 7.27; T | Candidate; clause-review-pending |
| ASSERT | [Constraint usage](<Relationships - Constraint usage.md>) | Assert constraint | `assert constraint check : Check;` | legal constraint context; boolean constraint; parameter compatibility; not a test result | S 7.20.3 | Candidate; clause-reviewed-candidate |
| META | [Metadata usage](<Relationships - Metadata usage.md>) | Native metadata application | `metadata m : M;` | annotated element or namespace; annotation target; metadata definition; not duplicate semantic relation | S 7.27.2 | Candidate; selector-broad; exact-pairs-pending |

## Candidates under review — incoming

| Relationship / rule | Other endpoint | Meaning | Native syntax (fragment) | Owner / conditions | OMG reference | Status |
|---|---|---|---|---|---|---|
| OWN-PART | [Part definition](<Relationships - Part definition.md>), [Part usage](<Relationships - Part usage.md>) | Composite structural feature | `part child : ChildType;` | whole definition or usage; actual constituent; valid ownership/context; multiplicity; no recursive composition without valid semantics | S 7.6.3; 7.11.2 | Candidate; clause-reviewed-candidate |
| REF-PART | [Part definition](<Relationships - Part definition.md>), [Part usage](<Relationships - Part usage.md>) | Non-composite reference | `ref part external : ExternalType;` | referencing definition or usage; no invented containment; explicit target if reference subsetting intended; multiplicity | S 7.6.4; 7.11.2 | Candidate; clause-reviewed-candidate |
| SUBSET | 29 candidate types (broad selector; exact pairs pending) | Subset of a feature | `part b :> a;` | specializing feature; compatible feature kinds/types; domain and multiplicity constraints; not a broad cross-kind permission | S 7.6.3; K 8.3.3.3 | Candidate; selector-broad; exact-pairs-pending |
| REDEFINE | 29 candidate types (broad selector; exact pairs pending) | Redefine inherited or otherwise valid feature | `part b :>> a;` | redefining feature; valid redefinition target; feature domain; type/multiplicity constraints | S 7.6.3; K 8.3.3.3.8 | Candidate; selector-broad; exact-pairs-pending |
| REF-SUBSET | 29 candidate types (broad selector; exact pairs pending) | Reference an identified feature | `ref part b ::> a;` | referential feature; valid feature reference; compatible type and scope; not equality or ownership | S 7.6.4; 7.13.2 | Candidate; selector-broad; exact-pairs-pending |
| CONNECTION | [Part usage](<Relationships - Part usage.md>), [Port usage](<Relationships - Port usage.md>) | Connection between actual features | `connect a to b;` | legal shared context; resolve feature paths; valid end typing and multiplicity; context; explicit connectivity intent | S 7.13.2 | Candidate; clause-reviewed-candidate |
| BIND | 29 candidate types (broad selector; exact pairs pending) | Value equality | `bind a = b;` | legal shared context; compatible feature types/values; not transfer; no invented equality | S 7.13.3 | Candidate; selector-broad; exact-pairs-pending |
| ALLOC | [Action usage](<Relationships - Action usage.md>), [Part usage](<Relationships - Part usage.md>), [Requirement usage](<Relationships - Requirement usage.md>) | Feature allocation, not proof of satisfaction | `allocate a to b;` | legal allocation context; exactly two ends; direction and engineering roles; resolved usage endpoints | S 7.15.2 | Candidate; selector-broad; exact-pairs-pending |
| SUBJECT-REF | 10 candidate types (broad selector; exact pairs pending) | Subject feature reference | `subject system ::> target;` | requirement/case context; valid subject relationship; scope; no guessed applicability | S 7.21.2; 7.22.2 | Candidate; clause-review-pending |
| DEPENDENCY | 53 candidate types (broad selector; exact pairs pending) | Actual dependency; not a fallback | `dependency from client to supplier;` | visible namespace; client/supplier meaning; direction; no unknown relation promotion | S 7.3; K 8.3.2 | Candidate; selector-broad; exact-pairs-pending |
| REFINE | 52 candidate types (broad selector; exact pairs pending) | Refinement intent | `dependency from detailed to abstract; // add standard refinement metadata after validation` | visible namespace; explicit refinement evidence; standard library metadata; not derivation | S 7.3; 7.27; T | Candidate; clause-review-pending |
| EXPOSE | [View definition](<Relationships - View definition.md>), [View usage](<Relationships - View usage.md>) | Expose elements in view | `expose Model::Element;` | view context; visibility/scope; view context; not semantic ownership | S 7.26.2 | Candidate; selector-broad; exact-pairs-pending |
| ALIAS | [Package](<Relationships - Package.md>) | Alternate name, not duplicate concept | `alias AnotherName for Existing;` | namespace; same identity; name uniqueness; visibility | S 7.5; K 8.3.2 | Candidate; selector-broad; exact-pairs-pending |

## How to use

Outgoing and incoming refer to the registry's engineering roles, not EA arrow direction or necessarily the syntactic owner. A rule that appears in both tables is not two independent relationships. Broad selectors list a candidate family, not an exhaustive set of allowed pairs. Confirm the actual endpoints, owning context and conditions in the tool before creating a relationship.

References: S = [SysML 2.0 Language](https://www.omg.org/spec/SysML/2.0/Language/PDF); K = [KerML 1.0](https://www.omg.org/spec/KerML/1.0/PDF); T = [SysML 2.0 Transformation](https://www.omg.org/spec/SysML/2.0/Transformation/PDF). Source registry schema: `mdse-sysml-endpoint-review/0.1`. Regenerate from the registry with `npm run relationships:write` in the toolset repository.
