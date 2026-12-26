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
| [Development documentation](development/README.md) | Mandatory for every development session: decisions, status, qualification, protocol and continuation |
| [Workflow experience](Workflow_Experience.md) | Task-first interface principles and acceptance |
| [Workflow catalog](workflows/README.md) | Review individual outcomes, steps, inputs, tools and open decisions |

**Authority:** these are the current product requirements, not an implementation or qualification claim. Approved product-owner changes update the relevant definition; machine-readable contracts must then be reconciled with it. Historical evidence, issue comments, code, candidate behavior and generated artifacts cannot silently redefine the product. Preserve existing IDs, headings used by the compatibility register, and valid inherited functionality.

Use the [editing guide](Editing_Guide.md) for manual or AI-assisted changes and the [current checkpoint](../REBASELINE_CHECKPOINT.md) to understand what's implemented at each baseline. No company data is permitted in this development workspace.

During cutover, `migration/constraint-disposition.json` tracks only where each inherited constraint was consolidated, explicitly superseded by the rebaseline, or remains under review. It is temporary migration evidence, not a new governing register. The original compatibility inventory remains unchanged until complete reconciliation and approval. Mapped requirements are not implementation or qualification claims.
