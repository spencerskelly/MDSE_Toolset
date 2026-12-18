---
type: Language Relationship Reference
id: relationship-reference-enum-def
generated: true
status: Draft
---
# Relationships — Enumeration definition

> [!warning] Generated reference only. Do not edit these notes or use them to authorize a relationship. The relationship registry and validation engine govern permitted relationships. Candidate rules are not approved for creation; omitted pairs are not necessarily prohibited. Syntax fragments require context.

[Relationship index](<Relationship Index.md>) · [Language definition](<../Enumeration definition.md>)

Metaclass: `EnumerationDefinition`. A definition of a closed set of named values.

## Accepted relationships — outgoing

No entries in this section yet. This is not a prohibition.

## Accepted relationships — incoming

No entries in this section yet. This is not a prohibition.

## Candidates under review — outgoing

| Relationship / rule | Other endpoint | Meaning | Native syntax (fragment) | Owner / conditions | OMG reference | Status |
|---|---|---|---|---|---|---|
| ENUM-LITERAL | [Enumeration usage](<Relationships - Enumeration usage.md>) | Enumerated value membership | `enum def E { enum value; }` | enumeration definition; enumeration member rules; no enum-to-enum subclassification | S 7.8.2 | Candidate; clause-reviewed-candidate |

## Candidates under review — incoming

| Relationship / rule | Other endpoint | Meaning | Native syntax (fragment) | Owner / conditions | OMG reference | Status |
|---|---|---|---|---|---|---|
| TYPE-ENUM | [Enumeration usage](<Relationships - Enumeration usage.md>) | Enumeration-valued feature | `enum role : E;` | usage declaration; valid enumeration type; do not confuse literal membership with typing | S 7.8.2 | Candidate; clause-reviewed-candidate |

## How to use

Outgoing and incoming refer to the registry's engineering roles, not EA arrow direction or necessarily the syntactic owner. A rule that appears in both tables is not two independent relationships. Broad selectors list a candidate family, not an exhaustive set of allowed pairs. Confirm the actual endpoints, owning context and conditions in the tool before creating a relationship.

References: S = [SysML 2.0 Language](https://www.omg.org/spec/SysML/2.0/Language/PDF); K = [KerML 1.0](https://www.omg.org/spec/KerML/1.0/PDF); T = [SysML 2.0 Transformation](https://www.omg.org/spec/SysML/2.0/Transformation/PDF). Source registry schema: `mdse-sysml-endpoint-review/0.1`. Regenerate from the registry with `npm run relationships:write` in the toolset repository.
