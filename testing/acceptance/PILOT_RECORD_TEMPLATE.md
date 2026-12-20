# Private engineering pilot record — template

Copy this file into authorized private evidence storage outside the vault and tool repository. Do not commit completed records containing engineering data, absolute private paths, credentials, user-specific identity, screenshots or raw logs. This template is intentionally empty. One pilot record is the evidence index; do not duplicate issues across registers. The existing REAL_DATA_TEST_LOG.md can carry only permitted filename and sanitized summary for problematic runs.

## Run identity

| Field | Actual |
| --- | --- |
| Pilot ID / date | |
| Operator / independent reviewer | |
| Approval reference for isolated pilot | |
| Toolset/source commit/artifact commit/hash | |
| Obsidian / OS / filesystem / RAM | |
| Private pilot vault UID / enrollment ID | |
| Isolated repository and branch (verified no production target) | |
| Note and relationship counts | |
| Baseline HEAD and private snapshot inventory reference | |
| Original input files / worksheet / SHA-256 references | |
| Selected assembly UID / PN / CL1 / known child | |
| Flow GUID / ECO / test case / run GUID | |

## Execution and evidence

Status: Not run, Pass, Fail, Held, Not applicable (reason required). Do not prefill Pass. Evidence can be a private file reference, receipt ID, approved plan fingerprint or observed data comparison.

| Step | Status | Observed result / expected difference | Evidence reference | Issue ID |
| --- | --- | --- | --- | --- |
| P00 | Not run | | | |
| P01 | Not run | | | |
| P02 | Not run | | | |
| P03 | Not run | | | |
| P04 | Not run | | | |
| P05 | Not run | | | |
| P06 | Not run | | | |
| P07 | Not run | | | |
| P08 | Not run | | | |
| P09 | Not run | | | |
| P10 | Not run | | | |
| P11 | Not run | | | |
| P12 | Not run | | | |

## Mutation accounting

Each approved mutation gets a row; record before baseline and exact intended versus observed paths. If a preview changes authoritative notes, stop.

| Step | Approval/plan fingerprint | Intended changes | Actual changes | Receipt / before-after evidence | Unexpected differences |
| --- | --- | --- | --- | --- | --- |

## Performance observations

| Operation | Sample size / scope | Cold / warm | Trial 1 | Trial 2 | Trial 3 | Median / max | Peak memory if observed | Issue |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Model usable | | | | | | | | |
| Exact search | | | | | | | | |
| BOM / where-used | | | | | | | | |
| Save / reopen | | | | | | | | |
| Import preview / apply | | | | | | | | |

## Issue register

One row per symptom, stable pilot issue ID (e.g. PILOT-001). Link all affected step IDs. Severity: P0 integrity, P1 functional blocker, P2 usability/performance, P3 enhancement. Status: Open, Investigating, Fix ready, Retest, Resolved, Deferred. Deferred P0/P1 is not permission to accept affected scope.

| ID | Step(s) | Severity | Summary | Owner | Status | Evidence reference | Fix version/commit | Retest result |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |

### Issue detail (repeat only for each new issue)

- ID:
- Environment/build and exact initial state:
- Minimal reproduction steps:
- Expected / observed:
- Actual writes, holds, transaction IDs and source/target hash differences:
- Safe workaround, if independently approved:
- Scope affected; severity justification:
- Evidence file references:
- Corrective action and commit:
- Focused retest and final state comparison:
- Reviewer disposition:

## Acceptance disposition

- [ ] Baseline and terminal file inventories compared independently.
- [ ] No unexpected deletions, replacements, identity drift, private publication or lost local work.
- [ ] All approved mutations have retained verified terminal evidence; no unresolved holds.
- [ ] All applicable P00–P12 passed with evidence; exclusions justified.
- [ ] Zero open P0/P1 for proposed scope; P2 decisions recorded.
- [ ] Platform and dataset limitations recorded; follow-on gates not treated as passed.

Decision: Not run / Held / Accepted for bounded pilot only.

Reviewer, date, approval reference:
Remaining limitations and next qualification:
Production release approval: **not granted by this record**.
