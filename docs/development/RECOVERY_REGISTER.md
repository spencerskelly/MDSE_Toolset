# Recovery and source provenance — 0.20.170 to repository reconciliation

This is a recovery record, not a qualification or deployment authorization. The development checkout is not an engineering vault. Never put private inventory, real engineering notes, private evidence, or raw chat transcripts in the public repository.

## Baselines

- Remote main before recovery: `ee0a365abb02b060f1ec7f198a1b07469f976497` (0.20.126).
- Exact 0.20.170 outer candidate: SHA-256 `77e768230a7245e2632064f01629687d3e7077222116bbe4730a5e787929c921`; 49 checksum entries verified.
- Enclosed source SHA-256: `49f60756251200dfaa1e828e2f9cc9b99f1b198fc4c77cac3bb7ccd58af127be`; 923 exact manifest payloads independently verified, no extra or missing payloads. Recorded candidate local source commit `b44abbdaf910fad026246ea41dc8982b711db913` is not a commit reachable from remote main; no fabricated Git ancestry.
- Reconciliation ports the newer remote fictional-defaults/privacy cleanup `05098ec3b628a97ab0c82bfcd7c5921c0a962dc7` onto recovered source, without importing older component versions. Conflicting browser oracle retains the current same-content identity check and updates only synthetic PN. Generated artifacts are rebuilt (never hand-merged). Resulting source version 0.20.171 is **repository reconciliation**, not the planned Procedure lineage implementation. Importer 0.20.169, Workbench 0.17.113; Testbench 0.2.75 and Bootstrap 0.1.10 unchanged.
- Remote historical branches `docs/product-definition-refresh` and `work/engineering-intake-queue` remain preserved; their exact shared paths are represented by the newer candidate; changed paths need semantic disposition before branch retirement. Source packages intentionally omit archival docs and migration/admin metadata; retain remote-only paths and restore the six historical documentation paths identified below, plus the archived checkpoint. Do not treat those older documents as current execution instructions.

## Archive coverage

Saved file inventory located every version 0.20.127 through 0.20.170. Presence is not a guarantee of source completeness. 54 intermediate versioned ZIPs were locally inspected; these include operational-only packages, source deltas, source snapshots and private collateral. Only public development code and reviewed generic documentation belong here.

| Versions | Evidence recovered | Reconciliation status |
|---|---|---|
| 127–143 | Distribution/operational manifests, maintainer deltas, documents | Archive presence inspected; 0.20.143 maintainer delta has all 66 paths in the reconciled checkout (36 exact, 30 evolved). Not a source-equivalence claim. |
| 144–149 | Full source snapshots with path/byte comparison | Six missing historical docs identified and restored from preserved remote definition branch. Historical source ZIPs lack IT source manifests. |
| 150–166 | 17 source manifests independently checked | All historical manifest paths are present in exact 170; latest edits supersede earlier bytes, not proof of behavioral equivalence. |
| 167–169 | Saved archive metadata, 170 embedded checkpoint, decision reviews and verification evidence | Reopened and independently verified during 0.20.172 closeout; see FLOW_UPDATE_CLOSEOUT.md. |
| 170 | Exact verified outer/source and documented native authoring, fictional example | Verified and recovered; current baseline with all its source files. |

Restored from existing remote history: ABSTRACT_CONCEPT_LIBRARY, CONTROLLED_WINDOWS_OPERATION, ENGINEERING_INTAKE_QUEUE, IDENTITY_TRANSITION, LOCAL_INTAKE_PILOT, OFFLINE_ID_PUBLICATION and history/REBASELINE_CHECKPOINT_THROUGH_0.20.145. These are archived historical evidence. Current decisions and model definitions take precedence.

## Open holds
- Flow-review source audit 150–170 closed; residual historical semantic differences and earlier distribution-only archives remain separate evidence; see FLOW_UPDATE_CLOSEOUT.md.
- No independent desktop/Windows/provider qualification, protected Git role qualification, actual engineering data upgrade/restore, external SysML parser or PDM/SharePoint/SMB observation is claimed. No production deployment or issue/approval authorization.
- Generic screen cannot replace human confidentiality review or authorized local private denylist. Do not push a public branch containing uncleared data.

## Verification of reconciliation (local Linux, Node 24.24.0)

| Suite | Passed | Failed | Skipped |
|---|---:|---:|---:|
| Importer | 315 | 0 | 0 |
| Workbench | 481 | 0 | 0 |
| Core | 264 | 0 | 0 |
| Testbench | 16 | 0 | 0 |
| Bootstrap | 15 | 0 | 0 |
| Scripts | 235 | 0 | 1 |

Total 1,326 passing, no failing Node tests, one skipped. Paired generated runtime checks, guide/location/rules/language/relationship/EA-path checks and seven internal golden-charger tests passed. The public synthetic fixture was re-pinned after replacing a company mention (including dependent synthetic Setup pins); all five focused fixture cases and the complete Workbench suite passed. npm offline dependency installation failed on uncached dependency; TypeScript and external pytest/oracles were not run. GitHub CLI read via authenticated proxy CA worked; Git push authentication unavailable in this executor. Publication requires separately authorized route and human confidentiality review.

## Remote branch differences

Definition refresh: 51 exact, 24 evolved, 10 absent in the IT-source payload (existing remote/history documents restored as applicable). Intake queue: 36 exact, 16 evolved, 3 absent (restored historical documentation). Preserve the branches; no claim that all evolved semantic differences were independently dispositioned. The recent fictional-defaults cleanup was ported as described above; no branch deletion or forced update.

## Publication evidence

0.20.171 was published as `c7828353245ab9b06650fea3620aa3415a509a33` on `work/recover-0.20.170`; independent fetch verified tree `0e7f34aceaa3c68791eadc6536cb2ff98bbc5db3` exactly matches the local candidate (961 files). Draft PR #14; first CI failed at IT-source scope, addressed by the 0.20.172 closeout without changing protected main. See [flow update closeout](FLOW_UPDATE_CLOSEOUT.md).
