---
type: Requirement
id: REQ-990101
uid: 20261225000000002publicexample
status: Draft
fixture: true
subtype: engineering
primarySymbol: ExampleReq::Regulation
---
# Output regulation

> Training fixture — fictional, unqualified, no hardware operation or released evidence.

## Acceptance criteria

Record steady output at the example operating conditions; compare with the public nominal context of 1.05 V. Acceptance tolerance has not been selected. The absence of a tolerance must hold any verdict.

Source: [TI SLUU943A, sections 3 and 7](https://www.ti.com/lit/ug/sluu943a/sluu943a.pdf).

## SysML v2

```sysml
package ExampleReq {
 requirement def Regulation {
  doc /* Record steady-state output voltage at the declared conditions; acceptance limits remain to be approved. */
 }
}
```
