# Release and distribution

Each release is built from a clean, reviewed commit using pinned dependencies and toolchain. Retain component versions and source commit; hashes verify integrity but do not alone authenticate provenance.

| Deliverable | Contents |
|---|---|
| Operational | Verified runtime plugins, offline tools, base vault, required admin dependencies, user/IT/approver/AI instructions, license notices, manifest |
| IT source | Complete relevant source, lockfiles, build and test scripts, synthetic fixtures, current Product Definition, security and deployment documentation, license notices |
| Qualification | Test evidence, platform and compatibility results, SBOM including vendored software, vulnerability/license review, provenance, hashes, known limitations, approval record |

No historical decision log, Git history, credentials, or proprietary engineering source data in distributions. Operational and IT source exporters are implemented for evaluation; the IT source ZIP verification and independent extracted build are being qualified. The qualification evidence package is still planned. See docs/distribution/README_IT_SOURCE.md. All deliverables remain candidates. Do not claim reproducible bit-for-bit builds until tested. Retain release evidence in an authorized channel; do not rely on expiring CI artifacts alone.

Release process: verify source and all applicable tests, build from pinned commit, check independent extraction and source build, collect evidence, resolve mandatory holds, obtain engineering and IT authorization, distribute through approved channels. Establish rollback and supported upgrade paths. A CI pass alone is not deployment approval.
