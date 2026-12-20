# Product Definition

These living documents define intended product behavior, scope and acceptance. Operational schemas and language contracts define exact data and interface semantics. If they disagree, resolve the inconsistency through review; neither historical decisions nor current code silently changes intended behavior.

| Document | Purpose |
|---|---|
| [01_Product](01_Product.md) | Scope and stakeholders |
| [02_Use_Cases](02_Use_Cases.md) | User workflows |
| [03_Requirements](03_Requirements.md) | Observable requirements |
| [04_Architecture](04_Architecture.md) | Component boundaries |
| [05_Data_Contract](05_Data_Contract.md) | Data authority and compatibility |
| [06_Security](06_Security.md) | Security and trust boundaries |
| [07_Verification](07_Verification.md) | Verification and acceptance |
| [08_Roadmap](08_Roadmap.md) | Prioritized work |

**Rebaseline seed:** this concise definition is not yet an exhaustive reconciliation of the legacy active rules or a claim of implementation. Preserve existing IDs where possible; new IDs here identify cross-cutting requirements and do not replace existing semantic identifiers. Trace current requirements to tests and reconcile all retained constraints before cutover. Historical evidence is outside the normative hierarchy.

During cutover, `migration/constraint-disposition.json` tracks only where each inherited constraint was consolidated, explicitly superseded by the rebaseline, or remains under review. It is temporary migration evidence, not a new governing register. The original compatibility inventory remains unchanged until complete reconciliation and approval. Mapped requirements are not implementation or qualification claims.
