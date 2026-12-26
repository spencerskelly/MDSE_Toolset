# Product definition editing guide

Use the MDSE_Toolset checkout as a plain Markdown Obsidian vault for software development planning. It is not an MDSE engineering vault.

## Workspace

1. Open the checked-out **MDSE_Toolset root** using Obsidian's Open folder as vault. Open the root [README](../../README.md) as the home note; bookmark it if desired.
2. Use core Obsidian navigation, search, properties, backlinks and bookmarks. Keep Restricted Mode on; no MDSE Bootstrap, Workbench, Testbench or Importer setup is needed. Never point an engineering tool at this checkout.
3. Edit on a focused Git branch. Review precisely what changed with Git, commit only public-safe documentation, and use a reviewed PR. Root `.obsidian/` is local-only; do not commit workspace state, attachments, credentials, engineering examples or unpublished notes with company data.
4. Keep Obsidian and Git readable using relative Markdown links, stable file names and headings. Do not rename or move contract files merely to adjust the navigation tree. Use Git issues for implementation tasks, not as a second decision register.

## What to change

- [Product](01_Product.md): purpose, users, scope and non-goals.
- [Use cases](02_Use_Cases.md): actor, inputs, expected outcome, failure/hold behavior.
- [Requirements](03_Requirements.md): stable ID, observable behavior and verification method; preserve existing IDs.
- [Architecture](04_Architecture.md): component ownership, trust and storage boundaries.
- [Data contract](05_Data_Contract.md): meaning, identity, permitted changes, conflicts, compatibility.
- [Security](06_Security.md): roles, authorization, prohibited operations and failure modes.
- [Verification](07_Verification.md): evidence and acceptance; never mark an unrun test passed.
- [Roadmap](08_Roadmap.md): priority and decisions requiring owner/IT input.
- [Workflow experience](Workflow_Experience.md) and [workflow catalog](workflows/README.md): walk through individual task outcomes, classify steps/fields, agree the shortest safe path and supporting tools. Review the draft and preserve stored field/section compatibility before implementing.

For an approved change, update its owning definition directly and add one line to the [decision register](development/01_Decision_Register.md) that links to it. For an unresolved question, record it in the roadmap with the options, proposed direction, consequence and decision needed. Once resolved, update the definition and retire the question. Drafts do not authorize code changes. Material changes are reviewed; routine implementation fixes need no decision log.

## Acceptance of a definition

A useful definition says **what, why, inputs/authority, output, constraints, error behavior and verification**. Include only the detail needed for a developer and independent reviewer to implement/test the same behavior. Use synthetic examples only. Keep operational procedures tied to the exact software version, not in the normative product definition.

Before implementing, read [AGENTS.md](../../AGENTS.md), the relevant requirements and exact contracts, the current [baseline and holds](../REBASELINE_CHECKPOINT.md), and component tests. If a newer private development checkpoint exists, reconcile the reviewed definition (do not overwrite either baseline or publish private source). Record new implementation and verification evidence in the status page; preserve actual evidence separately. Do not weaken safety or change model meaning by implication.
