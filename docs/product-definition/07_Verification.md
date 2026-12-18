# Verification

Evidence is pinned to source commit, dependency versions, platform and artifact hashes. Track intended behavior, implementation, automated verification and production qualification separately.

Mandatory release gates: unit and integration tests; TypeScript checks; independent parser and fixture checks; native filesystem and recovery behavior; offline browser workflow; upgrade of supported populated vaults; redline integrity; package extraction and independent build; security/dependency/license evaluation; actual internal GitLab two-user approval and denial tests; IT and engineering release authorization.

Use ISO/IEC 25010 quality characteristics as an evaluation framework (functional suitability, reliability, performance, compatibility, interaction, maintainability, flexibility, security and safety). Track measured benchmarks before choosing numeric performance targets.

Failure of a mandatory gate blocks production release; it does not prohibit work on a candidate. Do not mark an unrun, cancelled or unsupported test as passing. Synthetic fixtures are appropriate for CI; privately controlled representative data is required for operational qualification.

## Acceptance register

The machine-readable [acceptance register](../../testing/acceptance/register.json) retains all 26 baseline gate IDs and procedures. It traces to current MDSE requirement IDs rather than a historical decision log. Run `node scripts/check-acceptance.mjs` to validate the register and `--require-pilot` or `--require-production` to enforce readiness. These commands validate recorded evidence, not execute acceptance procedures. All inherited gates remain pending until qualified against a reviewed source. Adding or changing requirements must preserve appropriate gate coverage.
