# Security and trust boundaries

Threats: unintended writes, path traversal, symlink substitution, stale approval, spoofed author metadata, dependency compromise, accidental disclosure and interrupted filesystem operations. Review threat coverage for each changed trust boundary.

Use least privilege, corporate authentication, approved credential stores and verified TLS. Git metadata alone is not authenticated approval. GitLab account-to-author binding, branch protection, independent approval, stale approval reset, exact-commit validation and server-side integrity checks require qualification. No shared credentials; no tokens in vault or release files.

Browser importer is offline by design; managed vault write policy must not be bypassed. External network access, third-party code, Obsidian plugin permissions, AI-assisted workflows and telemetry must be inventoried and reviewed by IT. No claim of absence of network traffic without source and runtime evidence.

Controls for dependency scanning, secret detection, licenses, SBOM and build provenance are release deliverables, not assumed implemented. Windows durability failures are holds; do not weaken or bypass safeguards.
