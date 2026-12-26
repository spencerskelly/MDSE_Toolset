---
type: Failure Mode
id: FM-990102
uid: 20261225000000010publicexample
status: Draft
fixture: true
affects: "[[Example regulator]]"
---
# Input filter fault

> Training fixture — fictional, unqualified, no hardware operation or released evidence.

## Failure effects

Possible loss of regulator input function or upstream protection response; actual topology and response unknown.

Public precedent: [NASA archived regulator FMEA, Table 2.7-2](https://ntrs.nasa.gov/api/citations/19790025068/downloads/19790025068.pdf#page=47). This adapts the failure mode, not its architecture-specific outcome or risk evaluation.

## MDSE native definition

```mdse-definition
{
  "schema": 1,
  "ownerUid": "20261225000000010publicexample",
  "kind": "Failure Mode",
  "applicability": "Fictional buck regulator; no actual circuit analysis or fault evidence",
  "subjectUid": "20261225000000001publicexample",
  "function": "Support intended regulator function",
  "mode": "Input capacitor develops a short",
  "cause": "Unknown; physical degradation or fault is a hypothesis only",
  "effects": "Possible loss of regulator input function or upstream protection response; actual topology and response unknown.",
  "prevention": "Unknown — actual design controls not reviewed",
  "detection": "Unknown — proposed observations are not validated detection controls",
  "evidence": "Public historical precedent; no test result for fictional subject",
  "mitigation": "Review protective architecture and evidence; no deliberate fault injection in the fixture.",
  "rating": "Unrated",
  "refs": [
    {
      "ownerUid": "20261225000000001publicexample",
      "kind": "Object",
      "path": "Model/Example regulator.md",
      "sha256": "984530aeebebd4d0973832f2631825178d64c98a058eab041f51b74ae9b20baa",
      "purpose": "Exact fictional subject"
    }
  ]
}
```
