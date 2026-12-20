# Release-review pilot protocol

Status: unexecuted procedure, not acceptance evidence or production authorization. Supplements AC-013, AC-016, AC-018, AC-024, AC-025 and AC-026. AC-018 remains a production gap until actual authority, flow carry-forward and applicable ERP handoff are demonstrated.

## Setup

Use two disposable private Git clones and a disposable remote for the selected GitHub or GitLab provider. Use synthetic parts (one master, two distinct CL1 revisions, one assembly with an explicit pinned child revision), one requirement and one verification case, two ECOs with different responsible persons, and one unfinished saved engineering flow. Keep the toolset public checkout free of engineering evidence. Use the current exact paired candidate, not a mixed set of generated files. Record private source/artifact hash, vault UID, host/project, OS/Obsidian/Node/Git versions, operator, independent reviewer and date. Use the existing private pilot record; all steps start Not run.

For local archive-backed review, use a qualified local POSIX evaluation environment. Windows may display an explicitly selected summary but must not be treated as a qualified archive host. No proprietary data in public CI, no production credentials in fixtures, no production remote, and no actual NetSuite write.

## Execute and record

| ID | Exercise | Expected observation | Gate |
| --- | --- | --- | --- |
| RR-01 | Inspect matched build and install on disposable vault | Exact manifests and paired artifact; no implicit enrollment or vault schema change | AC-025 |
| RR-02 | Register two distinct accounts and bind to expected private project; test mismatched origin/account/enrollment | Identity mismatch held; no fallback to other provider or anonymous approval | AC-016/018 |
| RR-03 | Create two independent ECO requests: same UID or PN/CL1, then distinct revision | Same UID/exact revision flagged, distinct revisions not automatically conflated; master/revision overlap explicit | AC-018 |
| RR-04 | Remove a drive, assign an unknown or inactive author, or rewrite established revision identity | Publication/scope/accountability findings retained; not a successful release | AC-018 |
| RR-05 | Leave a saved verification flow unfinished; edit a submitted section without resubmission | Affected open flow and stale section detected; original record preserved for review | AC-018 |
| RR-06 | Capture pre-merge evidence and concurrency; advance competing head during capture | Stable exact pins retained; changing inventory refuses capture | AC-018 |
| RR-07 | Reconcile controlled synthetic merge with exact parents/tree and retain disposition | Pinned scope matches; wrong head, tree, digest or policy held | AC-018 |
| RR-08 | Generate private host review with and without retained concurrency | Summary exit 2 is held; omitted evidence explicit; referenced missing or corrupted record refuses | AC-018/024 |
| RR-09 | Select actual host output in Workbench Collaboration → Release review | Provider, request, commit, digest, checks, counts and references match host output; all displayed results unverified | AC-013 |
| RR-10 | Filter references, replace with invalid summary, clear during pending read, close/reopen panel | No stale display; no file written, request sent, or note opened automatically | AC-013/024 |
| RR-11 | Select summary from another vault or wrong provider; include forged authority flags and paths | No current-vault binding or navigation inferred; authority claims rejected; no path execution | AC-013/018 |
| RR-12 | Preserve competing commit objects, then repeat review after branch deletion; remove object in separate disposable fixture | Replay succeeds only with required objects; incomplete/unavailable evidence holds | AC-018 |
| RR-13 | Exercise private archive permission/alias/interruption boundaries and original evidence retention | Unsafe or unresolved archive held; no overwrite/automatic cleanup | AC-024/026 |
| RR-14 | Repeat against actual supported Windows desktop and trusted host with qualified native provider | **Not currently enabled:** installation, binding, root identity and durability must be qualified before activation | AC-018/026 |
| RR-15 | Verify live protected-branch policy, independent approval, actual next-branch flow carry-forward, applicable ERP reconciliation and rollback | **Not currently qualified:** independent authority and acceptance required; review-only output is insufficient | AC-018/026 |

## Evidence and stop conditions

Record each step against the same exact candidate in the private pilot record (status, observed result, evidence reference, issue ID). Capture actual host output and compare to Workbench display; keep screenshots and full assessment out of the public repository. Record before/after Git state and vault file inventory; display-only inspection must not change either. Any unintended write, incorrect identity, unreported conflict, incorrect release authority, missing evidence presented as clear, or lost saved flow is a stop condition. A correctly reported hold is evidence of refusal, not proof that the underlying operation is qualified.

The automated synthetic host-to-viewer contract test exercises the actual host summary through the Workbench parser; it does not prove actual desktop UI, provider authentication or native storage behavior. Run the independent Windows native investigation against the exact paired source only after normal development validation; preserve its synthetic-only classification. Do not install its binary in an engineering vault. IT must separately approve native publisher/installation trust, filesystem and real desktop host binding. See docs/WINDOWS_HOST_TRUST.md.

No acceptance statuses are advanced by this procedure. Record live provider and production authorization evidence independently.
