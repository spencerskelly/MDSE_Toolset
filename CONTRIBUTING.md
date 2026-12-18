# Contributing

1. Start with a current requirement or issue. Define observable acceptance criteria and identify affected contracts/components.
2. Follow [the development workflow](docs/DEVELOPMENT_WORKFLOW.md): use focused work/* branches (the rebaseline branch during cutover), group source/tests/versions/generated files, validate before publishing, and avoid repeated intermediate pushes.
3. Use the pinned toolchain and lockfiles. After source transfer, use npm ci, npm run build and npm test; also run affected browser/native/package checks. Follow component version rules. Capture source commit, platform, exact command and result; pending/failed is not passed.
4. Before publication, review the staged diff for proprietary content and run `python3 scripts/check-public-data.py`; use an authorized local private denylist when data-informed. CI is a backstop, not prevention. See docs/PUBLIC_DATA_POLICY.md.
5. Open a PR with rationale, affected requirements, data/security impact, verification and migration/rollback notes. An independent reviewer checks the change. Do not merge with failing required checks.
6. Update the Product Definition only when intended behavior changes; update technical documentation when interface/operation changes. Git and issues provide ordinary history; architectural records are optional for exceptional long-lived choices.
7. Product owner approval is required for scope, data semantics and breaking compatibility changes; IT/engineering approval for security or approval authority changes. Routine implementation improvements need technical review, not product-owner approval.
8. A development merge is not production authorization. Release evidence and approval are separate.

The runtime has been imported. Development validation is distinct from deliberate full qualification of the exact paired commit; all mandatory release gates remain required. Do not treat the rebaseline candidate as a working production release.
