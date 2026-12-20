# IT and repository administration

## Development repository

Public visibility is explicitly authorized during rebaseline; no proprietary data may enter this repo, including source examples and reconstructable derived data. Move to Private before the corporate handoff if directed. Use organization-owned storage/accounts if required by company policy; confirm source ownership and license obligations. Enable MFA/SSO as applicable, assign least-privilege maintainers, and set branch rules for main: PR review, required checks, resolved discussions, no force push/deletion; restrict administrative bypass. Confirm feature availability for the actual GitHub plan. Configure Actions with default read-only token, approved actions/runners, no secrets in untrusted PR jobs. Only explicitly reviewed automation may have contents-write permission; retire the one-time migration job after successful transfer.

Enable available dependency graph, Dependabot/security alerts, secret scanning and push protection; if unavailable, implement approved equivalent checks. Establish private vulnerability reporting and backups. These are setup requirements, not a claim that settings are currently enabled.

## Software evaluation

Review Product Definition, component boundaries, license notices and dependency lockfiles. Build with the pinned toolchain, run the full verification suite, independently check release hashes and source identity, and inspect the exact distributed runtime. Require threat model, SBOM, vulnerability and license disposition, test outcomes and known gaps. Review outbound network access and data storage. Use only synthetic test data in this repository.

GitHub or internal GitLab is a selectable deployment configuration: hostname, project ID, clone URL, tier, identity/approval policies, corporate TLS, roles, external document roots, backup and support. Obtain values via authorized internal channels; do not store credentials here. Operational instructions will be imported from the existing candidate and updated through review.

## Standards alignment (guidance, no certification claim)

ISO/IEC/IEEE 12207 lifecycle, ISO/IEC/IEEE 29148 requirements, ISO/IEC 25010 quality, NIST SP 800-218 SSDF, OWASP SCVS, SLSA provenance, CycloneDX or SPDX SBOM and OMG SysML v2. Use the applicable practices proportionally; record the evidence, not an assertion of certification.

CI setup: see [Development workflow](DEVELOPMENT_WORKFLOW.md). Require independent review and current exact-commit Candidate qualification gate before main integration; check GitHub required status configuration/merge policy and ensure qualification branches cannot become a bypass. No fork write tokens. The temporary rebaseline publisher alone has branch-scoped intended write use, with exact ancestry and allowlisted generated paths; remove that job at cutover. Do not grant broad automation write access. Personal notification settings remain with each user.

Windows native installation is not available yet. See [desktop provider trust boundary](WINDOWS_HOST_TRUST.md) for the proposed IT-owned installation, publisher, supported host and workspace enrollment responsibilities. No synthetic binary may be installed for production use; trust configuration remains pending IT review.

A development-only candidate provider diagnostic is available in scripts/windows-provider-diagnostic.mjs. It verifies signed candidate metadata and bytes against independently supplied pins, does not execute native code, and never grants installation or write authority. IT trust provisioning, ACLs, supported host/storage and approval remain separate; it is not included in operational packages.

IT source evaluation ZIP: see [source archive instructions](distribution/README_IT_SOURCE.md). Development CI assembles from the exact clean paired commit, screens selected Git blobs, checks ZIP inventory/hashes, extracts to an independent directory, and compares generated output with source there. A successful evaluation is not production approval. Full qualification evidence, independently reviewed publisher trust and actual host/provider acceptance are still required.

Development qualification evidence: see [qualification evidence instructions](distribution/README_QUALIFICATION.md). Review the exact matching operational and IT source manifests, partial dependency inventory/SBOM, current acceptance holds and actual CI run. Independent vulnerability/license, actual desktop and selected-provider qualification, and release authorization remain required. Do not treat a green development run as approval.

Release-review evaluation: see [archive-backed release review setup](RELEASE_REVIEW_SETUP.md). The private POSIX administrative host is an evaluation-only way to read retained evidence and produce a consolidated held assessment; it is not yet a Windows or Workbench runtime feature.
