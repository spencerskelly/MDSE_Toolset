# Product

MDSE enables engineering teams to capture knowledge once, establish traceable product models and reuse them across product development, change control and verification. Plain Markdown/YAML and SysML v2 are intended to remain usable independently of the toolset.

Users: engineering, validation, product owners, reviewers, adjacent business stakeholders, IT and software maintainers. Core scope: ingestion and reconciliation of source data, navigation, model editing, configuration and revision traceability, document/redline workflows, verification, controlled collaboration, deployment and maintenance.

Experience goal: engineers start with the outcome they need, execute the shortest safe path and invoke relevant specialist functions in context. Keep critical evidence and controls explicit; progressively disclose optional value-add capabilities. Use [workflow experience](Workflow_Experience.md) as the interface direction.

Development workspace: the MDSE_Toolset repository is solely for defining, implementing and qualifying the software with public-safe generic material and synthetic fixtures. Obsidian is a documentation editor here, not an operational application. Private engineering records belong exclusively to their authorized systems; private AI work is separate.

Out of scope initially: inventory/production system replacement, mandatory formal certification, unrestricted AI transfer of corporate data, automatic engineering approval. Actual supported capabilities and gaps must be demonstrated, not inferred from intended scope.

## Model authority and scope

The toolset manages one engineering vault at a time; cross-vault semantic relationships remain deferred. Engineering vaults contain model and supporting operational records, not development source or its governing documents. Model definitions and engineering evidence are primary; documentation and views are derived. One semantic authority exists per definition; multiple typed usages may reference it. Use only applicable native SysML v2 constructs for semantic relationships; unresolved or MDSE-only evidence remains explicitly distinguished. Trace relationships must have engineering justification; flag missing or disputed relations, never invent them to increase coverage. Note counts are not evidence of model completeness. Canvas geometry is presentation, not semantic authority.

## External engineering systems

Target boundary: source CAD/PDM controls its assigned part number and revision; the engineer transcribes them until an approved feed exists. CAD remains external; compare a released drawing or schematic revision with its source CAD revision and flag mismatches. Authoritative BOMs govern supplied part facts and structure; the model governs remaining engineering semantics. A concrete PN is immutable from first assignment; approved PDM/ERP issuance or an approved reserved allocation policy is required before disconnected issuance of permanent PNs. MDSE-owned numbered model IDs follow the distinct provisional-to-published lifecycle in the [data contract](05_Data_Contract.md). Reconcile remaining part/ECO allocation against external authority before release. Inventory and production remain external.
