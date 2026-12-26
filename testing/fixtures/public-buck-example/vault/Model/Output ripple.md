---
type: Requirement
id: REQ-990102
uid: 20261225000000003publicexample
status: Draft
fixture: true
subtype: engineering
primarySymbol: ExampleReqRipple::Ripple
---
# Output ripple

> Training fixture — fictional, unqualified, no hardware operation or released evidence.

## Acceptance criteria

Capture output ripple at light and heavier load. No acceptance ceiling is approved. Record the probe arrangement and bandwidth as evidence.

Source: [TI SLUU943A, sections 5 and 8.5](https://www.ti.com/lit/ug/sluu943a/sluu943a.pdf).

## SysML v2

```sysml
package ExampleReqRipple {
 requirement def Ripple {
  doc /* Characterize output ripple with the measurement configuration recorded; limit pending. */
 }
}
```
