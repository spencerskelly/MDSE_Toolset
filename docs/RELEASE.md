# Release and distribution

Each release is built from a clean, reviewed commit using pinned dependencies and toolchain. Retain component versions and source commit; hashes verify integrity but do not alone authenticate provenance.

| Deliverable | Contents |
|---|---|
| Operational | Verified runtime plugins, offline tools, base vault, required admin dependencies, user/IT/approver/AI instructions, license notices, manifest |
| IT source | Complete relevant source, lockfiles, build and test scripts, synthetic fixtures, current Product Definition, security and deployment documentation, license notices |
| Qualification | Test evidence, platform and compatibility results, SBOM including vendored software, vulnerability/license review, provenance, hashes, known limitations, approval record |

No historical decision log, Git history, credentials, or proprietary engineering source data in distributions. Operational and IT source exporters have passed development evaluation, including independent extracted source checks (run 50436171823). The development qualification evidence ZIP exporter passed assembly, integrity verification and artifact upload in run 50437649928 (source 5547a0816109e9a1ce3452b92bc478c1312ab5ba). Companion-package verification is a subsequent hardening step: it checks the actual operational directory and IT source ZIP against the evidence; its new regression results remain separate. It includes matched package manifests, partial CycloneDX and observed dependency inventory, acceptance status and explicit unrun security/qualification gates. It is not a complete qualification record. See docs/distribution/README_IT_SOURCE.md and docs/distribution/README_QUALIFICATION.md. All deliverables remain candidates. Do not claim reproducible bit-for-bit builds until tested. Retain release evidence in an authorized channel; do not rely on expiring CI artifacts alone.

Release process: verify source and all applicable tests, build from pinned commit, check independent extraction and source build, collect evidence, resolve mandatory holds, obtain engineering and IT authorization, distribute through approved channels. Establish rollback and supported upgrade paths. A CI pass alone is not deployment approval.
