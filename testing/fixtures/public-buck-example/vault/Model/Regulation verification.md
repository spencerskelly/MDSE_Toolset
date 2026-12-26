---
type: Verification
id: VER-990101
uid: 20261225000000007publicexample
status: Draft
fixture: true
subtype: test
primarySymbol: ExampleTest::RegulationCase
uses: "[[Bench setup]], [[Regulation procedure]]"
---
# Regulation verification

> Training fixture — fictional, unqualified, no hardware operation or released evidence.

## Test setup

Bench context; actual safety and instrument suitability unknown.

## Initial state

Review-only fixture, no energized operation.

## Final state

Observations recorded and limit unresolved.

## Measurement parameters

Output voltage (V), input voltage (V), output load (A).

## SysML v2

```sysml
package ExampleTest {
 verification def RegulationCase {
  requirement r : ExampleReq::Regulation;
  objective o {
   verify r;
  }
 }
}
```
