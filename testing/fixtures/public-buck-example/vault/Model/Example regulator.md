---
type: Object
id: OBJ-990101
uid: 20261225000000001publicexample
status: Draft
fixture: true
subtype: electrical
primarySymbol: ExamplePower::Regulator
---
# Example buck regulator

> Training fixture — fictional, unqualified, no hardware operation or released evidence.

Fictional DC/DC training subject patterned on the public TI TPS53014 EVM. The published nominal 1.05 V output is context, not a validated requirement or a description of a real company product.

Source: [TI SLUU943A, sections 3 and 7](https://www.ti.com/lit/ug/sluu943a/sluu943a.pdf).

## SysML v2

```sysml
package ExamplePower {
 part def Regulator {
  satisfy ExampleReq::Regulation;
  satisfy ExampleReqRipple::Ripple;
 }
}
```
