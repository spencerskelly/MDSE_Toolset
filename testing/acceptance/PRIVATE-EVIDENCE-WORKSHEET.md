# Private qualification evidence worksheet — 0.20.30

Copy this blank worksheet to a **private location outside the tool repository and outside any synchronized engineering vault**. Do not commit completed worksheets, filenames, screenshots, real part numbers, private source hashes, credentials, or operator identifiers to the tool repository. The canonical procedures and gate classifications remain in [register.json](register.json). This worksheet captures evidence; it does not authorize a pilot, a release, or a merge.

## Session identity

| Field | Record |
| --- | --- |
| Qualification candidate | Toolset 0.20.30 / Workbench 0.17.24 / Testbench 0.2.5 |
| Pinned source commit | 0a41e6f4723bc6ee0ccef6697118cd369971344c |
| Pinned artifact commit | 4160d49ae3ef5bec5a566b4e6598d947f60dc905 |
| Qualification procedure checkout SHA | |
| SHA-256 manifest verification result / private reference | |
| Fixture manifest reference | |
| OS / version / architecture | |
| Obsidian version | |
| Operator and independent reviewer | |
| UTC start/end | |
| Synthetic or separately authorized sanitized dataset | |
| Baseline hardware / memory / storage | |
| Existing production vaults untouched? | |
| Automatic synchronization disabled? | |
| Evidence storage location (private) | |

## Preflight

- Verify exact artifact bytes and generate a new fixture using `node scripts/verify-qualification-build.mjs --create-fixture` from a clean qualification checkout.
- Record the eight artifact hashes, fixture manifest and version set. If pin verification fails, stop. Do not repin to make a failing verification pass.
- Open only the disposable fixture. Confirm owner settings differ between operator-a and operator-b; these settings are not authenticated identities.
- Do not enable live Git mutations or enroll an existing vault. Network tests need a separately approved disposable endpoint.
- Record preimages, initial counts, expected operations and a recovery copy. Preserve originals and journals. Do not remove unresolved journal evidence.

## Evidence collection and disposition

Use one private evidence entry for each execution of a gate, including failed and interrupted attempts. Never overwrite prior evidence. Re-execute impacted gates after source or artifact changes. The canonical register's review source must be reconciled with the candidate before any acceptance entry is promoted. No gate is passed solely by a green automated test, a screenshot or a write receipt.

For each execution record: gate ID, attempt ID, source and artifact SHA, environment, exact fixture inputs and setup, procedure steps actually executed, expected/observed result, before/after hashes and counts where applicable, timestamps, private artifact references, deviations, unresolved findings, operator, reviewer, and disposition. For a failure include reproducible steps and a defect reference. For unsupported or unexecuted scope use Blocked or Not run, not Passed. Use opaque references only when sharing reviewed acceptance metadata.

## Gate evidence index

The following expected outcomes are reproduced from the existing register as a convenience. Execute the corresponding full procedure in that register. All entries are blank; no evidence is asserted.

| Gate | Scope | Area | Expected outcome | Result | Private evidence ref |
| --- | --- | --- | --- | --- | --- |
| AC-001 | pilot | Transactions | No unreviewed overwrite, no lost preimage, no silent success or automatic retry. | Not run | — |
| AC-002 | pilot | Transactions | Participating writers exclude each other; nonparticipating changes are detected or workflow blocks; stale lease never silently stolen. | Not run | — |
| AC-003 | pilot | Part identity | Stable UID and historical pins; CL1-only definition, CL2 body history, no inferred revision or incompatible substitution. | Not run | — |
| AC-004 | pilot | BOM | Every audited row accounted for; no automatic deletion; denial retained; independently compare actual BOM and note identities. | Not run | — |
| AC-005 | production | BOM | All source records present or explicitly disposed with reason; no false complete verdict. | Not run | — |
| AC-006 | pilot | EA import | Stable own source GUIDs, protected fields preserved, pending or unsupported mappings reported, hashes and receipts match. | Not run | — |
| AC-007 | production | EA import | Semantic validity and exact source coverage or explicitly approved exceptions; no target-only connector claim. | Not run | — |
| AC-008 | pilot | Import recovery | Preserve partial files, record unresolved state; no replay, no binary rollback claim. | Not run | — |
| AC-009 | pilot | Documents | Correct candidates, no silent replacement or current designation, historical references retained. | Not run | — |
| AC-010 | pilot | Documents | Content matches, duplicates reported, original file preserved and partial association visible. | Not run | — |
| AC-011 | production | Documents | No geometry or unintended copy, no overwrite of authority; mapping agreed. | Not run | — |
| AC-012 | pilot | Properties and gates | Invalid edits rejected, legacy preserved, deferral visible, stale submission not accepted. | Not run | — |
| AC-013 | pilot | Workbench UX | One contextual panel/popout, artifact tabs remain available, correct context and relationship direction. | Not run | — |
| AC-014 | pilot | Shared records | Valid rows visible, duplicate and incompatible data flagged, local drafts never published. | Not run | — |
| AC-015 | production | Shared records | No spoofed approvals, no unauthorized writes, shared operations auditable. | Not run | — |
| AC-016 | pilot | Collaboration | Guarded scope and lease checks, no protected-branch mutation, no automatic overwrite; unresolved evidence retained. | Not run | — |
| AC-017 | production | Collaboration | Exact source versions preserved; only approved path staged; no uncertain auto-retry. Desktop live installation remains disabled. | Not run | — |
| AC-018 | production | Release | Only approved element changes merge; unfinished flows carry forward; role enforcement and approval authority agreed; ERP handoff verified. | Not run | — |
| AC-019 | pilot | Verification reuse | No inferred coverage or default inclusion; missing metadata visible, selected context stable. | Not run | — |
| AC-020 | pilot | Test execution | Source identity/hash retained; bytes verified; submitted report not overwritten. | Not run | — |
| AC-021 | production | Test execution | Traceable requirements, procedures, configurations and immutable original reports; approved correction and planning behavior. | Not run | — |
| AC-022 | pilot | Performance | Exact parse-count assertions, no stale relationship output; record elapsed time and memory. | Not run | — |
| AC-023 | production | Performance | Record baseline and candidate timings, peak memory and responsiveness; approve practical limits before rollout. | Not run | — |
| AC-024 | pilot | Data policy | No real engineering data or identifiers in public repository; history exposure reviewed separately. | Not run | — |
| AC-025 | pilot | Build and update | All automated gates pass at pinned source; compatible desktop versions and rollback verified. | Not run | — |
| AC-026 | production | Release | No loss of source data or unsaved drafts; explicit approval and release record; no automatic production enrollment. | Not run | — |

## Individual gate execution (duplicate per attempt)

- Gate / attempt:
- Candidate source / artifact / procedure SHA:
- Dataset and environment:
- Initial state / preimage / counts:
- Steps performed:
- Expected / actual results:
- Final state / postimage / counts:
- Observed error / unresolved state:
- Evidence references:
- Operator / UTC time:
- Independent reviewer / UTC time:
- Disposition: Not run / Blocked / Failed / Passed
- Defect or follow-up:

## Session closeout

Record the number of gates actually executed, passed, failed, blocked and not run. Identify all integrity, privacy, authority, recovery and configuration-specific blockers. Confirm no production data was changed and no live collaboration mutation was enabled. Keep this worksheet private; update the canonical register only through the reviewed evidence process with a matching source SHA and opaque record reference. A session with partial coverage is not a release decision.
