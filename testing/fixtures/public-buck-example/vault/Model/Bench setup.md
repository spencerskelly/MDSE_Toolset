---
type: Setup
id: SETUP-990101
uid: 20261225000000004publicexample
status: Draft
fixture: true
---
# Bench setup

> Training fixture — fictional, unqualified, no hardware operation or released evidence.

## Capabilities

Public reference example uses a variable DC supply, electronic load, multimeters and an oscilloscope. A 20 MHz bandwidth context is documented for ripple observation, but actual instrument capability is not established.

## Existing notes

Calibration records, wiring mapping, actual range and uncertainty: unknown. Equipment and connection descriptions below are not canonical member references.

Source: [TI SLUU943A, section 5](https://www.ti.com/lit/ug/sluu943a/sluu943a.pdf).

## MDSE native definition

```mdse-definition
{
  "schema": 1,
  "ownerUid": "20261225000000004publicexample",
  "kind": "Setup",
  "applicability": "Fictional low-voltage bench scenario only",
  "equipment": "DC supply; programmable load; voltage/current meters; oscilloscope",
  "connections": "Input, output and sense connection identities require local review",
  "calibration": "Actual instrument calibration unknown",
  "preconditions": "Unenergized review; confirm exact local apparatus before any real use",
  "safety": "No hardware energization authorized by this fixture",
  "capabilities": [
    {
      "id": "cap-0001",
      "quantity": "DC voltage",
      "state": "Unknown",
      "source": "TI guide describes reference apparatus, not actual equipment",
      "rationale": "Range and uncertainty need selected instrument evidence"
    },
    {
      "id": "cap-0002",
      "quantity": "Ripple measurement bandwidth",
      "state": "Unknown",
      "source": "Published example technique; actual scope configuration not measured",
      "rationale": "Do not infer fit from example setup"
    }
  ],
  "refs": [
    {
      "ownerUid": "20261225000000001publicexample",
      "kind": "Object",
      "path": "Model/Example regulator.md",
      "sha256": "984530aeebebd4d0973832f2631825178d64c98a058eab041f51b74ae9b20baa",
      "purpose": "Example subject only"
    }
  ]
}
```
