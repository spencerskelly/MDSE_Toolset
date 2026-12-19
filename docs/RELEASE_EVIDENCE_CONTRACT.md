# Candidate private release evidence contract

Status: pre-merge record serialization and two-parent post-merge observation implemented as development candidates; remaining phases are design only; not release authority, production qualification, or a new vault schema. Traces GOV-027, GOV-038 and MDSE-PLM-004. Applies equally to GitHub and GitLab. No data from engineering vaults belongs in this public repository.

## Boundary

The Git host remains the authority for review and protected-branch merge. The existing read-only provider adapters observe pre-merge approval and check state. They do not independently attest the actual merge, and the GitLab approval-state API does not independently attest the exact approved source SHA. Neither an observation, local receipt, local Git identity, passing CI, nor a SHA-256 digest authorizes release.

Capture three separate records, never rewrite one phase into another:

| Phase | Required binding | Result |
| --- | --- | --- |
| Pre-merge observation | Provider, approved host, immutable project ID, authenticated observer ID, protected target branch and observed base OID, request ID, exact source OID, observed reviewers, rules/check or pipeline IDs, timestamp | Evidence of observations only; incomplete/ambiguous reads are held |
| Post-merge observation | Same provider/project/request, observed final source and target, provider-reported merge result OID and merge metadata, protected branch observation, trusted Git object inspection | Reconcile actual merged result to reviewed scope; do not assume equality with source OID or current branch tip |
| Release disposition | References to both record digests, review policy identity/version, actual released OID, approved change scope, authority decision and any required ERP handoff status | Separate controlled decision; never synthesized from two observations |

## Record mechanics

Use a versioned, strictly validated envelope with explicit record type, deterministic serialization, domain-separated SHA-256 digest, and cross-record references to exact evidence bytes. Verify digests against retained bytes. A digest is integrity evidence, not authenticity. The independently authorized private archive must provide authenticated writer identity, create-only/immutable retention, restricted access, backup, and recovery. Do not write to a candidate checkout or add new shared publication paths. Store credentials nowhere in evidence; omit raw provider responses by default. Do not conflate engineering approval with a toolset software release.

The pre-merge observation must bind the expected provider and target rather than accept a provider choice from the candidate. GitHub review commit IDs and trusted application check IDs are provider observations; GitLab rule IDs, approver IDs and MR pipeline IDs are observations, with the exact-SHA limitation preserved. Neither implies effective-policy certification. Qualification must establish permission, pagination, API version behavior, and actual provider policy enforcement.

Post-merge reconciliation must hold stale review, project/host mismatch, changed base requiring a renewed review, missing or inconsistent merge result, unavailable history, direct protected-branch modification, and insufficient proof that the approved scope is the scope merged. Fast-forward, merge commit, squash and rebase require explicit strategy-specific validation; never infer a reviewed tree from a commit message or branch name. If the current protected tip has advanced, establish the released commit through independently inspected ancestry and host evidence rather than equating tip with merge result.

## Implementation and verification sequence

1. Pure strict record builders and readers: deterministic encoding, tamper tests, cross-provider mismatch, invalid or missing identity, stale head, and no authority flags. Synthetic fixtures only.
2. Read-only post-merge adapters with mocked success and negative tests for each supported provider. Record provider limitations explicitly. Reject unverified merge strategies.
3. Private evidence persistence with a qualified create-only writer; independently test duplicate IDs, interrupted writes, corrupted bytes, access controls and archive recovery.
4. Bind release disposition to externally authorized review/merge records and released Git objects. Reconcile ECO scope and applicable ERP handoff without automatic approval or release.
5. Qualify both providers against real approved internal instances; negative tests for policy bypass, stale approvals, permission failure, concurrency and unavailable evidence. No production claim until these gates pass.

No new policy granting approval, retention duration, storage backend, or supported merge strategy is established by this design. Those must be agreed and qualified separately. The existing publication guard continues to exclude private import receipts, transactions and synchronization records.

## Implemented candidate: pre-merge record

`scripts/release-evidence.mjs` builds and reads canonical, bounded schema-1 pre-merge observations from the existing normalized provider adapter results. It requires independent expected provider, host, project, observer, request, base and source-head binding; stores only allowlisted review/check or rule/pipeline observations; and validates exact retained bytes against a separately retained domain-separated digest. Duplicate keys, noncanonical encoding, invalid identities, mismatched heads, malformed provider evidence and authority flags are rejected. GitHub review commit IDs are observed, not certified; GitLab approval binding remains explicitly unattested. No API invocation, clock, storage, post-merge proof, release decision or authority is provided by this module. The host must supply the observation completion time and independently sourced binding; use a trusted archive for the expected digest. The module and synthetic tests are in the IT source package, not installed as a user-facing release action.

## Implemented candidate: post-merge observation

`scripts/release-post-merge.mjs` uses the existing independently supplied read-only Git provider transport and the same active registered observer as the pre-merge record. It verifies the merged PR/MR request identity and source, observes protected main, and uses a trusted complete local Git object store to require exact merge parents (reviewed base then reviewed source), base ancestry of the source, equality of source and merge tree OIDs, and presence of the merge on the protected tip's first-parent chain within 500 advances. It repeats request and identity observations to hold detected races. The record binds the retained pre-merge digest, provider-reported merge time/actor, actual merge commit, observed protected tip and inspected tree. Both phases are observations; no effective-policy, authenticity or exact-approved-SHA attestation is conferred. A canonical post-merge record and domain-separated digest are emitted. The strict reader checks canonical bytes, both independently retained digests, exact cross-record binding, merge-proof consistency and false authority flags; it does not re-observe the provider or Git history. Archive persistence and release disposition remain pending. The caller must independently provision a trusted complete repository and transport; this script never fetches or checks out candidate data. Only explicitly selected two-parent merge commits are handled; squash, rebase and fast-forward remain held, and merged request metadata missing required fields is held. The strategy is an evaluation restriction, not a production merge policy. Same-second timestamp ambiguity, changed base, unavailable history, moved requests and changed merge trees hold. Live provider API behavior and policy remain unqualified.
