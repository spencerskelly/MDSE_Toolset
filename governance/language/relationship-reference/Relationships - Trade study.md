---
type: Language Relationship Reference
id: relationship-reference-trade-study
generated: true
status: Draft
---
# Relationships — Trade study

> [!warning] Generated reference only. Do not edit these notes or use them to authorize a relationship. The relationship registry and validation engine govern permitted relationships. Candidate rules are not approved for creation; omitted pairs are not necessarily prohibited. Syntax fragments require context.

[Relationship index](<Relationship Index.md>) · [Language definition](<../Trade study.md>)

Metaclass: `AnalysisCaseUsage typed by TradeStudy (TradeStudies library)`. A standard analysis case that compares alternatives and selects one. It has a subject (the alternatives), an evaluation function that scores each alternative, and an objective that is `MaximizeObjective` or `MinimizeObjective`; the result is the selected alternative.

## Accepted relationships — outgoing

No entries in this section yet. This is not a prohibition.

## Accepted relationships — incoming

No entries in this section yet. This is not a prohibition.

## Candidates under review — outgoing

No entries in this section yet. This is not a prohibition.

## Candidates under review — incoming

No entries in this section yet. This is not a prohibition.

## How to use

Outgoing and incoming refer to the registry's engineering roles, not EA arrow direction or necessarily the syntactic owner. A rule that appears in both tables is not two independent relationships. Broad selectors list a candidate family, not an exhaustive set of allowed pairs. Confirm the actual endpoints, owning context and conditions in the tool before creating a relationship.

References: S = [SysML 2.0 Language](https://www.omg.org/spec/SysML/2.0/Language/PDF); K = [KerML 1.0](https://www.omg.org/spec/KerML/1.0/PDF); T = [SysML 2.0 Transformation](https://www.omg.org/spec/SysML/2.0/Transformation/PDF). Source registry schema: `mdse-sysml-endpoint-review/0.1`. Regenerate from the registry with `npm run relationships:write` in the toolset repository.
