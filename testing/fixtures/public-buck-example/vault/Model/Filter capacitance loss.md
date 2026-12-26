---
type: Failure Mode
id: FM-990101
uid: 20261225000000009publicexample
status: Draft
fixture: true
affects: "[[Example regulator]]"
drives: "[[Output ripple]]"
---
# Filter capacitance loss

> Training fixture — fictional, unqualified, no hardware operation or released evidence.

## Failure effects

Reduced filtering may increase ripple. System-level consequence unknown.

Public precedent: [NASA archived regulator FMEA, Table 2.7-2](https://ntrs.nasa.gov/api/citations/19790025068/downloads/19790025068.pdf#page=47). This adapts the failure mode, not its architecture-specific outcome or risk evaluation.

## MDSE native definition

```mdse-definition
{
  "schema": 1,
  "ownerUid": "20261225000000009publicexample",
  "kind": "Failure Mode",
  "applicability": "Fictional buck regulator; no actual circuit analysis or fault evidence",
  "subjectUid": "20261225000000001publicexample",
  "function": "Support intended regulator function",
  "mode": "Output capacitor loses effective capacitance",
  "cause": "Unknown; physical degradation or fault is a hypothesis only",
  "effects": "Reduced filtering may increase ripple. System-level consequence unknown.",
  "prevention": "Unknown — actual design controls not reviewed",
  "detection": "Unknown — proposed observations are not validated detection controls",
  "evidence": "Public historical precedent; no test result for fictional subject",
  "mitigation": "Review capacitor selection and characterize ripple under applicable conditions.",
  "rating": "Unrated",
  "refs": [
    {
      "ownerUid": "20261225000000001publicexample",
      "kind": "Object",
      "path": "Model/Example regulator.md",
      "sha256": "984530aeebebd4d0973832f2631825178d64c98a058eab041f51b74ae9b20baa",
      "purpose": "Exact fictional subject"
    },
    {
      "ownerUid": "20261225000000003publicexample",
      "kind": "Requirement",
      "path": "Model/Output ripple.md",
      "sha256": "39de3e86796832f7d10f22bf83bf14d261e4098d77b07571451f7f3fa2346118",
      "purpose": "Proposed ripple characterization context"
    }
  ]
}
```
