---
type: Language Relationship Reference
id: relationship-reference-requirement-def
generated: true
status: Draft
---
# Relationships — Requirement definition

> [!warning] Generated reference only. Do not edit these notes or use them to authorize a relationship. The relationship registry and validation engine govern permitted relationships. Candidate rules are not approved for creation; omitted pairs are not necessarily prohibited. Syntax fragments require context.

[Relationship index](<Relationship Index.md>) · [Language definition](<../Requirement definition.md>)

Metaclass: `RequirementDefinition`. A definition of a stated need: a subject, a text and constraints that a design must meet.

## Accepted relationships — outgoing

No entries in this section yet. This is not a prohibition.

## Accepted relationships — incoming

No entries in this section yet. This is not a prohibition.

## Candidates under review — outgoing

| Relationship / rule | Other endpoint | Meaning | Native syntax (fragment) | Owner / conditions | OMG reference | Status |
|---|---|---|---|---|---|---|
| SPEC-REQUIREMENT | [Requirement definition](<Relationships - Requirement definition.md>) | Actual subtype, not a configuration or constituent | `requirement def Specific :> General;` | specific definition; visible general definition; compatible metaclasses; generalization acyclic; engineering is-a evidence; kind-specific restrictions | S 7.6.2; 7.21.2; K 8.3.3.3 | Candidate; general-pattern-reviewed; kind-check-pending |
| OWN-REQ | [Requirement usage](<Relationships - Requirement usage.md>) | Subrequirement membership, not derivation | `requirement child : ChildRequirement;` | requirement definition or usage; requirement subject consistency; composite intent | S 7.21.2 | Candidate; clause-reviewed-candidate |
| OWN-ATTRIBUTE | [Attribute usage](<Relationships - Attribute usage.md>) | Attribute feature, not structural composition | `attribute value : ValueType;` | legal featuring type; attribute is referential; type and value compatibility; units where relevant | S 7.7.2 | Candidate; clause-reviewed-candidate |
| SUBJECT | [Part definition](<Relationships - Part definition.md>) | Subject typing | `subject system : System;` | requirement/case context; subject membership; compatible subject type; not satisfaction | S 7.21.2; 7.22.2 | Candidate; clause-reviewed-candidate |
| SUBJECT-REF | [Part usage](<Relationships - Part usage.md>) | Subject feature reference | `subject system ::> target;` | requirement/case context; valid subject relationship; scope; no guessed applicability | S 7.21.2; 7.22.2 | Candidate; clause-review-pending |
| STAKEHOLDER | [Part definition](<Relationships - Part definition.md>) | Stakeholder role | `stakeholder user : User;` | requirement/concern context; explicit stakeholder interest; valid membership | S 7.21.2–3 | Candidate; clause-reviewed-candidate |
| DEPENDENCY | 53 candidate types (broad selector; exact pairs pending) | Actual dependency; not a fallback | `dependency from client to supplier;` | visible namespace; client/supplier meaning; direction; no unknown relation promotion | S 7.3; K 8.3.2 | Candidate; selector-broad; exact-pairs-pending |
| REFINE | 52 candidate types (broad selector; exact pairs pending) | Refinement intent | `dependency from detailed to abstract; // add standard refinement metadata after validation` | visible namespace; explicit refinement evidence; standard library metadata; not derivation | S 7.3; 7.27; T | Candidate; clause-review-pending |
| ASSERT | [Constraint usage](<Relationships - Constraint usage.md>) | Assert constraint | `assert constraint check : Check;` | legal constraint context; boolean constraint; parameter compatibility; not a test result | S 7.20.3 | Candidate; clause-reviewed-candidate |
| REQUIRE-CONSTRAINT | [Constraint usage](<Relationships - Constraint usage.md>) | Required constraint | `require constraint check : Check;` | requirement context; requirement constraint membership; parameter bindings | S 7.21.2 | Candidate; clause-reviewed-candidate |
| FRAME-CONCERN | [Concern usage](<Relationships - Concern usage.md>) | Frame stakeholder concern | `frame concern concernRole : ConcernType;` | requirement/viewpoint context; valid concern and subject | S 7.21.2–3; 7.26.3 | Candidate; clause-reviewed-candidate |
| META | [Metadata usage](<Relationships - Metadata usage.md>) | Native metadata application | `metadata m : M;` | annotated element or namespace; annotation target; metadata definition; not duplicate semantic relation | S 7.27.2 | Candidate; selector-broad; exact-pairs-pending |

## Candidates under review — incoming

| Relationship / rule | Other endpoint | Meaning | Native syntax (fragment) | Owner / conditions | OMG reference | Status |
|---|---|---|---|---|---|---|
| SPEC-REQUIREMENT | [Requirement definition](<Relationships - Requirement definition.md>) | Actual subtype, not a configuration or constituent | `requirement def Specific :> General;` | specific definition; visible general definition; compatible metaclasses; generalization acyclic; engineering is-a evidence; kind-specific restrictions | S 7.6.2; 7.21.2; K 8.3.3.3 | Candidate; general-pattern-reviewed; kind-check-pending |
| TYPE-REQUIREMENT | [Requirement usage](<Relationships - Requirement usage.md>) | Classify a usage by a compatible definition | `requirement role : Type;` | usage declaration; legal namespace; visible definition; compatible definition kind; kind-specific typing cardinality; stable usage identity | S 7.6.3; 7.21.2; K 8.3.3.3.7 | Candidate; general-pattern-reviewed; kind-check-pending |
| DEPENDENCY | 53 candidate types (broad selector; exact pairs pending) | Actual dependency; not a fallback | `dependency from client to supplier;` | visible namespace; client/supplier meaning; direction; no unknown relation promotion | S 7.3; K 8.3.2 | Candidate; selector-broad; exact-pairs-pending |
| REFINE | 52 candidate types (broad selector; exact pairs pending) | Refinement intent | `dependency from detailed to abstract; // add standard refinement metadata after validation` | visible namespace; explicit refinement evidence; standard library metadata; not derivation | S 7.3; 7.27; T | Candidate; clause-review-pending |
| EXPOSE | [View definition](<Relationships - View definition.md>), [View usage](<Relationships - View usage.md>) | Expose elements in view | `expose Model::Element;` | view context; visibility/scope; view context; not semantic ownership | S 7.26.2 | Candidate; selector-broad; exact-pairs-pending |
| ALIAS | [Package](<Relationships - Package.md>) | Alternate name, not duplicate concept | `alias AnotherName for Existing;` | namespace; same identity; name uniqueness; visibility | S 7.5; K 8.3.2 | Candidate; selector-broad; exact-pairs-pending |

## How to use

Outgoing and incoming refer to the registry's engineering roles, not EA arrow direction or necessarily the syntactic owner. A rule that appears in both tables is not two independent relationships. Broad selectors list a candidate family, not an exhaustive set of allowed pairs. Confirm the actual endpoints, owning context and conditions in the tool before creating a relationship.

References: S = [SysML 2.0 Language](https://www.omg.org/spec/SysML/2.0/Language/PDF); K = [KerML 1.0](https://www.omg.org/spec/KerML/1.0/PDF); T = [SysML 2.0 Transformation](https://www.omg.org/spec/SysML/2.0/Transformation/PDF). Source registry schema: `mdse-sysml-endpoint-review/0.1`. Regenerate from the registry with `npm run relationships:write` in the toolset repository.
