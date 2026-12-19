---
type: Language Relationship Reference
id: relationship-reference-individual-def
generated: true
status: Draft
---
# Relationships — Individual definition

> [!warning] Generated reference only. Do not edit these notes or use them to authorize a relationship. The relationship registry and validation engine govern permitted relationships. Candidate rules are not approved for creation; omitted pairs are not necessarily prohibited. Syntax fragments require context.

[Relationship index](<Relationship Index.md>) · [Language definition](<../Individual definition.md>)

Metaclass: `OccurrenceDefinition (isIndividual = true)`. A definition of a single, particular thing (this serial number, this vehicle) rather than a class. `individual` is a prefix on an occurrence-type definition, so `individual def X` and `individual part def X` are both written; the result is an occurrence definition limited to one instance.

## Accepted relationships — outgoing

No entries in this section yet. This is not a prohibition.

## Accepted relationships — incoming

No entries in this section yet. This is not a prohibition.

## Candidates under review — outgoing

| Relationship / rule | Other endpoint | Meaning | Native syntax (fragment) | Owner / conditions | OMG reference | Status |
|---|---|---|---|---|---|---|
| SPEC-OCC-IND | [Occurrence definition](<Relationships - Occurrence definition.md>) | Individual classification; not a general-purpose subtype shortcut | `individual def Specific :> General;` | definition; individual constraints; kind compatibility | S 7.9.4 | Candidate; clause-review-pending |

## Candidates under review — incoming

| Relationship / rule | Other endpoint | Meaning | Native syntax (fragment) | Owner / conditions | OMG reference | Status |
|---|---|---|---|---|---|---|
| TYPE-IND | [Individual usage](<Relationships - Individual usage.md>) | Use an individual definition | `individual occurrence role : Type;` | usage declaration; exactly one individual definition; scope | S 7.9.4 | Candidate; clause-reviewed-candidate |

## How to use

Outgoing and incoming refer to the registry's engineering roles, not EA arrow direction or necessarily the syntactic owner. A rule that appears in both tables is not two independent relationships. Broad selectors list a candidate family, not an exhaustive set of allowed pairs. Confirm the actual endpoints, owning context and conditions in the tool before creating a relationship.

References: S = [SysML 2.0 Language](https://www.omg.org/spec/SysML/2.0/Language/PDF); K = [KerML 1.0](https://www.omg.org/spec/KerML/1.0/PDF); T = [SysML 2.0 Transformation](https://www.omg.org/spec/SysML/2.0/Transformation/PDF). Source registry schema: `mdse-sysml-endpoint-review/0.1`. Regenerate from the registry with `npm run relationships:write` in the toolset repository.
