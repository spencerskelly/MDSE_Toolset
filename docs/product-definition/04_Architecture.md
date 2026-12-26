# Architecture

| Component | Responsibility |
|---|---|
| Core | Shared model, contracts, transaction and integrity logic |
| Workbench | Interactive engineering navigation, editing, review and redline workflows |
| Importer | Offline ingestion, reconciliation, vault creation and supported package transfer |
| Testbench | Verification workflows and local/controlled evidence |
| Bootstrap | Controlled initialization, plugin activation and upgrade checks |
| Base Vault | Managed initial payload, templates and pinned plugin settings |
| Collaboration | GitHub or GitLab adapters; shared Git publication and validation (integration incomplete) |
| Deployment | Guarded update, enrollment and recovery |
| Distribution | Build, package, manifest and qualification evidence |

Target: independent local vault clones; a private approved GitHub or GitLab repository controls shared model changes and approvals; SharePoint only for supporting files. User-local state stays local. Development source and its Obsidian documentation workspace are never engineering vaults; they contain no company data.

## Task orchestration

Workbench is the task entry, context and return surface; existing specialist tools retain responsibility for their operations. Context is pinned by stable identity and source/revision, not the active Obsidian note. Task presentation selects applicable steps and opens existing functions with explicit context, capability/preflight, effect and result. Importer retains offline source translation and package planning, Workbench uses the existing review/writer interfaces, Testbench retains test execution/evidence, and external editors operate on verified copies. A capability unavailable in the current host remains held; no simulated success, duplicate writer, or implied permission across components.

A request is an optional initiation/handoff for a task definition, not a parallel copy of that definition or authorization. Preserve original submitted inputs, map them into compatible editable work fields, and resolve official display values through the existing authoritative model/index by stable identity and revision. Request wording and reviewed aliases/former names supplement permission-aware search, never constitute automatic canonical metadata. See [request provenance](05_Data_Contract.md#request-provenance-and-authoritative-context). Reuse the existing flow, Issue, work-queue, assignment/ownership and provenance contracts where compatible; review the smallest storage change necessary, including shared visibility, local drafts, stale state and conflicts. No separate generic request database, invented flow ID or automatic privileged write is approved by the UI direction.

Reuse `flow_defs.ts`, `flows.ts`, `flows_ui.ts`, My work, local draft and history infrastructure first. Existing section keys derive from headings, fields and section hashes are persisted, and completion has defined semantics; separate display labels/order from stored identity and qualify any schema/meaning change. Do not introduce a generic workflow engine or new record format just to simplify the interface. See [workflow experience](Workflow_Experience.md).

Initially retain inherited source paths to avoid breaking build-time dependencies. Refactor only after a demonstrated baseline. External interfaces and ownership belong in component READMEs. Changes to implementation preserving contracts do not need a separate decision record.

## Maintainer and runtime boundaries

Prefer TypeScript and shared core logic; keep the engineering desktop/browser workflow free from requiring users to install Python or Java for ordinary operations (maintainer/IT tools may use them). Prefer native Obsidian representations, then conventional Markdown/YAML; introduce custom syntax only where required. Workbench owns UI/navigation, disposable indexing, review disposition and schema-valid editing; Importer owns source translation, naming/identity allocation subject to the data contract, import evidence and reconciliation; Bootstrap owns safe activation/repair and verified actor resolution; Base Vault owns runtime payload and governed configuration. None may redefine semantic contracts implicitly. Maintain the [Importer specification](../../tools/importer/SPEC.md) as the translation contract: read QEAX directly rather than requiring intermediate CSV translation. Routine implementation changes need tests and interface documentation, not historical decision records.

## Managed base and dependency policy

Importer and base payload are a matched toolset release, checked before planning/writing. The build produces an explicit versioned plugin inventory; candidates may pin candidate components and must be labeled evaluation-only, while a qualified distribution pins only its reviewed release components. Never select a different plugin by an implicit latest-version lookup.

Current managed stack: Bootstrap, Workbench, Testbench and pinned vendor Templater 2.25.0, Advanced Canvas 7.1.0, Obsidian Git 2.40.0 and Inkling 1.0.1. Vendor payloads remain unmodified from their approved release; dependency changes require source/license/security and functional review. Bases and Workbench replace Dataview; do not reintroduce it without a demonstrated requirement. The base builder and plugin lock carry actual version, source, license, governed settings and SHA-256 file hashes, not unavailable payload placeholders. The managed core plugin set enables bases, canvas, properties, file-explorer and command-palette; built-in Templates is off. Installation seeds plugin data; updates preserve user-owned data. Bootstrap may merge only explicitly governed keys, retaining other user settings. Third-party notices accompany the runtime.

After local Obsidian trust and layout, Bootstrap checks all locked files, enables only matching managed plugins, merges governed settings, reconciles required/prohibited core plugins and reports results. Missing or mismatched plugins stay disabled and are identified. It never downloads. The Check and repair this vault command reruns these checks.

## Independent release architecture

The new repository builds independently of retired V1/V2 development workspaces. Preserve approved compatibility contracts, managed release/schema/plugin configuration, personal preferences, preview/dry-run diff, retained originals, reviewed migration and rollback. Cross-vault resolution remains deferred until single-vault qualification. Use the reviewed component and contract versions from the current pinned source, not an unqualified implicit latest version. The exact versions belong in source metadata, schema files and release manifests.

The shared transaction evidence store exposes an optional host-owned root-bound directory durability port. Host binding is distinct from authorization, target persistence and lease durability. An unbound browser or desktop caller cannot provide trusted native durability. Candidate native host/lease integrations and synthetic tests are not qualification of an actual Windows/Obsidian installation. Failed or unavailable flush does not fall back to weaker writes; unqualified Windows managed mutations remain held. See [Windows current provider evaluation](../WINDOWS_PROVIDER_CURRENT.md).

The administrative collaboration interface selects one provider explicitly and returns provider/host-scoped identity observations. Numeric account IDs must never be equated across hosts. The shared selector uses the existing provider adapters; it does not create credentials or authorize desktop writes. Desktop host binding remains a separate qualification step.

The standalone workstation binding diagnostic compares the selected provider's live account and protected baseline with the local schema-2 enrollment, vault UID, committed policy and actual Git origin. Read-only host integration candidate; existing desktop mutation gates unchanged.

## Distributed authority and AI

The [storage and AI architecture](../STORAGE_AUTHORITY_AND_AI.md) defines the approved direction: one engineering semantic authority (private protected Git vault) linked to authoritative SharePoint evidence, native PDM files and ERP operational records. Local working and recovery data are not authoritative. AI task definitions and proposals use a separate private Git workspace; large proposed documents/evidence use a restricted AI SharePoint library. Neither is part of the approved engineering baseline. The same controlled operation architecture serves engineers and authorized agents; AI cannot approve or clear holds. Platform/provider integration must be independently qualified.

## Validation work

Requirements, FMEA and validation are connected flows, using one shared model and Workbench entry rather than separate competing user tools. Retain Testbench runtime until an exact shared workflow handoff is qualified. See [connected validation planning](workflows/Validation_Connected_Planning.md). Mobile transport is intentionally deferred; keep model, plan and run records UI-independent.
