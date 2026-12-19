# MDSE qualification evidence — development candidate

This evidence archive accompanies the separately verified operational and IT source packages. It is **not** a qualification pass, security clearance, approval or installation package. Verify the ZIP hash through an authorized channel and use a trusted source copy of `python scripts/package-qualification.py verify <archive>`. The internal inventory detects file changes; it is not a signature.

- development-evidence.json: exact paired source/release, triggering commit, CI run and attempt, observed host/toolchain, completed development check groups and outstanding qualification checks. Confirm the referenced actual CI run completed successfully; this is not a signed attestation.
- operational-package-manifest.json and it-source-package-manifest.json: matching source pins and per-file hashes. The operational manifest file hash and IT source ZIP hash are recorded. The actual software is distributed separately.
- acceptance-status.json: all 26 baseline gates, with recorded versus candidate acceptance. Development checks never qualify these gates or transfer earlier acceptance.
- dependency-inventory.json and sbom.cdx.json: npm lockfile components, declared vendored plugin/library inventory and source file hashes; Python environment is observed separately. CycloneDX 1.5 output is intentionally incomplete, not independently schema-certified or a complete transitive plugin dependency graph.
- security-review.json: open license, vulnerability, confidentiality, publisher trust and dependency locking review. No vulnerability scan was run by this exporter, and no assertion of zero vulnerabilities is made.

Full candidate qualification, actual standard-user desktop/Windows persistence, populated vault upgrades, redlines, private GitLab two-user approvals, security/IT and engineering acceptance remain separate. Keep real-data evidence and approval records in approved private storage. Retain the exact verified packages and evidence outside the public repository. CI artifacts expire. Do not distribute native synthetic providers or enable Windows managed writes.

The source archive includes the current build and review utility; the evidence package contains no executable scripts, binaries, credentials, raw logs, private data or history.
