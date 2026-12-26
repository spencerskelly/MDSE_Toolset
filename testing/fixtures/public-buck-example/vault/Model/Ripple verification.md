---
type: Verification
id: VER-990102
uid: 20261225000000008publicexample
status: Draft
fixture: true
subtype: test
primarySymbol: ExampleRippleTest::RippleCase
uses: "[[Bench setup]], [[Ripple procedure]]"
---
# Ripple verification

> Training fixture — fictional, unqualified, no hardware operation or released evidence.

## Test setup

Bench context; inspect public example plots rather than running hardware.

## Measurement parameters

Peak-to-peak ripple (V); scope bandwidth; load condition.

## SysML v2

```sysml
package ExampleRippleTest {
 verification def RippleCase {
  requirement r : ExampleReqRipple::Ripple;
  objective o {
   verify r;
  }
 }
}
```
