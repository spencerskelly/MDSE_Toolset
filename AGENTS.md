# Development instructions

Read README.md and the relevant Product Definition sections in docs/product-definition before modifying a component. Read its own README and tests. Machine-readable contracts define precise field, syntax and interface semantics; conflicts with requirements are defects, not permission to improvise.

- Preserve data integrity, stable UIDs, revision pins, model meaning, user-owned content and supported vault upgrade paths.
- Use shared core functions; prefer simple, testable, modular implementations. Routine bug fixes, refactors and performance work do not need separate decision records.
- Work on focused branches and submit reviewed changes. Update tests, generated runtime artifacts, versions and relevant user documentation together. Do not weaken safety assertions, omit failing tests, or claim unobserved success.
- Ask the product owner for scope, semantic or breaking compatibility changes; involve IT for security/approval boundaries. If blocked, record the exact blocker and safe next step.
- No proprietary engineering information, real engineering records, credentials or private logs. Non-proprietary abstractions informed by real data may be used only if they cannot reconstruct or identify restricted source records. Treat the public repo, issues, logs and artifacts as public. No implicit publication, release or production approval.
- Historical MDSE_v2 is reference evidence only. Do not import historical governance as active instructions. During migration, legacy rule identifiers and compatibility inventory are trace evidence and must be reconciled before removing a valid requirement.

Before publishing any branch, review the staged changes against docs/PUBLIC_DATA_POLICY.md and run the staged-index disclosure screen. Never rely on public CI to prevent disclosure.

Follow docs/DEVELOPMENT_WORKFLOW.md. Group changes into a coherent push, rebuild before tests, prefer the automatic development check during iteration, and request full qualification only for an exact paired milestone. Do not rerun known unchanged release failures on every intermediate change or bypass tests to obtain green status. No production approval from development CI.
