# Controlled baseline transfer

> **Historical transfer evidence.** The one-time source-transfer instructions and initial refs below are not active development directions. See the [current checkpoint](REBASELINE_CHECKPOINT.md).

Status: pinned source snapshot transferred to rebaseline/source-import; qualification pending. This repository has independent initial commits, not a fork or mirror. Historical repo stays untouched until cutover.

## Source pins

- Historical main: spencerskelly/MDSE_v2 at efd4cc3a5e3b2e11b0ba159cb6de2fd72b58924b.
- Selected development candidate: PR 66 head d409b98645e4b776c993f19df50ea873682da2b7 (toolset 0.20.104). Includes main, GitLab helper, new-vault Git target and distribution changes. CI, version and operational package passed; native Windows/macOS workflow failed on Windows. Not production qualified.
- Redline/upgrade PR 65 head 9da93e931f22e4770d522cfd549e427d18c96614: nine source/test changes reconciled onto the independent baseline without importing Git ancestry. Runtime rebuilt at 0.20.105; populated synthetic upgrade test passed. Native desktop acceptance and reviewed redline cleanup remain open.
- importer-output-integrity and reconciliation/legacy-branches-20261214 are fully behind main (zero unique commits at review).

## Import method

The owner authorized public visibility during heavy development, with no proprietary information. A one-time source-transfer workflow runs from main after the authorization is committed (or manually if needed). It only imports the already-public pinned candidate and checks exact staged bytes and high-confidence disclosure patterns; no real engineering data is authorized. It transfers an explicit allowlist of tracked source, build scripts, synthetic tests, runtime contracts, pinned vendor payloads and selected operational docs into a separate review branch, with a byte-level provenance inventory. CI workflows were selected but transferred separately through a workflow-authorized repository integration, because the migration token cannot create workflow files. Do not increase token permissions or add credentials merely to bypass this boundary. No Git history, old decisions, roadmaps, self-model or historical product definition are copied. The compatibility inventory carries Active and Check rules as transitional evidence (not new normative governance), excluding specifically retired development-process rules; all omitted active requirements need disposition before cutover. No test should be weakened to force a pass.

Review the branch, independently check confidentiality and dependencies, open a PR, run full build and tests, reconcile redline work, then refine the Product Definition and eliminate the transitional rules inventory only after requirement coverage is confirmed. Some inherited docs may refer to archived paths; correct links and status during review. Preserve actual runtime paths initially. If a required file is omitted, add only the necessary reviewed file, not the entire historical directory.

## Acceptance

- Independent Git ancestry and no historical governance logs; exact source pins and inventory.
- Full source build and test suite; compare generated runtime and observed behavior.
- Reconcile all active/Check constraints and open functional risks; archive historical IDs without changing vault semantics.
- Existing vault upgrade, redline, native Windows recovery and GitLab qualification.
- Independent IT source build, security review, three distribution packages.
- Product owner approves cutover; archive old repo only after new baseline is accepted.

No change to existing engineering data or production systems is part of this migration.

## Migration verification

The source snapshot commit is 7428563311d4078d33fb79f0e8aabe0e2faac7da. The transfer retains no old Git ancestry and the inventory records original file hashes. The four CI workflow files are restored separately with rebaseline-specific review adjustments; acceptance gates use current requirements while retaining gate IDs/procedures. The previous native addon experiments are explicitly isolated at their historical public source, not imported history or evidence of current desktop qualification. The version policy compares against the exact imported runtime when main has no runtime version; later changes require normal version increments.

The one-time transfer workflow is retired from the imported review branch. Retain the inventory and migration scripts as temporary evidence until rebaseline qualification is complete; ongoing data screening is a read-only CI/local check.

Candidate 0.20.105 source and regenerated runtime: 816c0b3c07d9c39ba4877ff09a042132aeb88568. [Paired build and synthetic upgrade evidence](https://github.com/spencerskelly/MDSE_Toolset/actions/runs/50245029445): 626 targeted Node tests passed, TypeScript and generated-artifact checks passed, 17 protected synthetic files preserved, zero generic public-data holds. This is not native desktop or production acceptance. The temporary paired rebuild workflow is retired; normal PR verification remains required.

## Constraint reconciliation

The first pass consolidates governance, data policy, base/deployment, AI, validation and lifecycle workflow rules into the living Product Definition. See `migration/constraint-disposition.json` and run `node migration/check-constraints.mjs` to check source identity, unique dispositions and target headings. `--require-complete` deliberately fails while constraints are unreviewed or held. Retire both the transitional inventory and reconciliation map only after complete review; do not distribute them as user or IT source guidance. This pass does not change software behavior, activate deferred features or establish qualification.

The model-contract pass reviewed all MOD constraints. Straightforward identity, semantic, classification, naming, exchange and parser requirements were consolidated; incompatible historical identity/allocation, physical part/document, ECO, provenance and folder rules remain explicit review holds. The shipped detailed vault contract and operational schemas still need reconciliation and a paired rebuild before their historical language can be retired. No schema, allocation or application behavior was changed in this documentation pass.

Importer pass: all 64 IMP constraints reviewed. Consolidated merge, translation, path, preview, recovery, receipt and enhancement requirements; conflicting source provenance, relationship mappings, flags, identity and managed-write behavior remain explicit holds. No runtime or schema changes. The detailed importer specification remains in place pending targeted source/contract reconciliation.

BOM pass: all 72 BOM constraints reviewed. Current requirements preserve master/CL1/CL2 identity, source pins, effectivity, explicit structure scope, ownership, provenance, row accounting and approved classification. Legacy latest-only behavior, document/change metadata, sales/configuration, folder placement and lifecycle discrepancies remain review holds. No runtime/schema changes or actual company data were added. Keep detailed adapter tests and existing compatibility inventory until technical review is complete.

Workbench pass: all 82 WKB constraints reviewed. Consolidated navigation, modeling/editing, exploration, canvas presentation, flow/review, external evidence, redline and sourcing outcomes. Historical merge permissions, transaction atomicity, identity, display/size caps, association/ECO, CSV safety and desktop cleanup are explicit review holds. Every legacy constraint now has a disposition, but review holds block complete reconciliation; do not remove the inventory or declare equivalence. No runtime/schema changes.

## BOM integrity implementation candidate 0.20.107

Candidate source and paired runtime: f20575a349250dc7bc476b4984ad98e944a34b9e. [Verified paired build](https://github.com/spencerskelly/MDSE_Toolset/actions/runs/50251649325): 828 targeted tests passed, TypeScript, version and generated artifact checks passed, 719 indexed entries screened with zero generic holds. Same-revision import changes/removals require review, revision scan/apply honors BOM area ownership, and Workbench does not automatically apply line changes/removals from old or new review receipts. Invalid explicit ownership grants no BOM authority; unsupported declaration shapes need manual review. Retain original records. Complete-scope confirmation, precise member-target editing, actual desktop and Windows durability qualification remain outstanding. The updated exchange contract preserves older populated vaults. No schema change. Retire temporary paired build workflow; normal PR CI still required. No production approval.

## Candidate 0.20.108 verified

[Paired build evidence](https://github.com/spencerskelly/MDSE_Toolset/actions/runs/50339604724), generated runtime 2f2eb77e636b41d29018b122baff75f84a1bf611: 239 importer tests, 31 version-tooling tests, 66 Python/browser tests and four subtests passed; TypeScript and generated consistency passed; 719 tracked entries screened, zero generic holds. Corrected the obsolete browser expectations for automatic BOM replacement. Full PR checks on the bot commit required approval. Candidate 0.20.109 adds narrow independent quantity previews; verification pending, no write authority.

## 0.20.109 paired build and development workflow

[Verified paired build](https://github.com/spencerskelly/MDSE_Toolset/actions/runs/50341965041), runtime a9347c8632daf4c89c0b6981cd60dcd76f0fef29: 241 importer tests, 31 version-tooling tests, 66 browser/oracle tests plus four subtests passed. Parallel source-only PR checks failed on stale importer artifacts and parser provisioning (Maven HTTP 429); native Windows retained 19 EPERM failures. These are not equivalent outcomes. Consolidate automatic push validation into development.yml and retain all full qualification jobs as reusable workflows behind qualification.yml. Remove the ad hoc paired-build workflow. Do not declare native Windows, parser provisioning or final qualification passed. The new workflow requires independent verification; no runtime version change for this CI/docs change.

## Windows current-source integration

Development workflow 50344346110 succeeded as one automatic run, with matching runtime and isolated Linux operational package. Focused native investigation 50349042415 passed the current-source synthetic provider, private staging, leases and same-binary Electron. Candidate 0.20.110 integrates only the tested Core interface; native host binding, target persistence and all production native gates remain open. Retain historical source evidence; no native binary shipped. See [current Windows provider](WINDOWS_PROVIDER_CURRENT.md).

0.20.110 paired development validation and controlled publication passed ([run 50350388243](https://github.com/spencerskelly/MDSE_Toolset/actions/runs/50350388243)). Exact paired source e8493eef45ba32874cc643a2b06f18b552d2d2ac. Candidate 0.20.111 promotes reviewed lease and private-stage interfaces; no native activation. New development and native verification remain pending; acceptance gates stay open.

0.20.111 paired development and publication passed at f86f74fc50cea22553ec46cf79ea15e7cc7b7abe ([50394692986](https://github.com/spencerskelly/MDSE_Toolset/actions/runs/50394692986)). Candidate 0.20.112 routes three previously direct Workbench directory/creation paths through the shared root-bound desktop writer. Tests added; paired and native qualification pending. No Windows enablement or change to external redline storage.

The first 0.20.112 run 50405198725 failed at the existing Workbench shell API coverage test; desktopEvidenceWriter was missing from build.mjs's API list. Fixed the missing export without incrementing the unreleased candidate again. No runtime publication from the failed run. Added a bounded native desktop-writer fixture to the deliberate investigation, not the normal development run. Verify the paired runtime before a focused native run.

Corrected 0.20.112 development validation and publication passed at d0a9fca4a11a00484f9ec9853a98f48c820d1345 ([50430267838](https://github.com/spencerskelly/MDSE_Toolset/actions/runs/50430267838)). Deliberate native investigation [50430808068](https://github.com/spencerskelly/MDSE_Toolset/actions/runs/50430808068) uses that exact paired commit. Add non-loading IT candidate artifact diagnostic and synthetic negative tests, not an installation path or release authorization. No shipped version change.

[Native 50430808068](https://github.com/spencerskelly/MDSE_Toolset/actions/runs/50430808068) passed committed 0.20.112 synthetic desktop writer, Core/lease/private staging and same-binary Electron at d0a9fca4a11a00484f9ec9853a98f48c820d1345. [Development 50431006294](https://github.com/spencerskelly/MDSE_Toolset/actions/runs/50431006294) passed diagnostic and normal tests at b7854f82d45d556a3cadcf20d896b57510c55d76. Add independent IT source archive, allowlisted committed source, tests and current contracts, no history or real logs; verify ZIP and extracted build in same development workflow. Qualification package remains outstanding; no version or production status change.

IT source ZIP and independent extracted types/generated checks passed ([50436171823](https://github.com/spencerskelly/MDSE_Toolset/actions/runs/50436171823)) at e0b8ffd79ec1816c9267915af96a5da3c5fd39d8. Add evidence-only qualification ZIP in the same workflow, exact source/package pins, partial CycloneDX and vendor file inventory, observed Python environment, all 26 acceptance gates and explicit pending vulnerability/license/desktop/GitLab/approval review. No new automatic workflow or runtime version; new ZIP validation pending.
