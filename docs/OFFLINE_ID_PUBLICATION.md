# Offline numbered IDs and publication reconciliation (0.20.149 candidate)

> **Version boundary:** this reference documents incremental evaluation work through 0.20.149 (not all present in the GitHub 0.20.129 checkout). Use any commands or UI instructions only with the matching candidate source/runtime. See [current baseline and qualification holds](REBASELINE_CHECKPOINT.md). No deployment or live migration is authorized.

## Owner-approved identifier lifecycle

- **UID** is permanent at creation (time + author). It is the machine identity,
  including when collaborators independently choose the same provisional number.
- **Model ID** (OBJ, REQ, DOC, etc.) is provisional on an offline/private change
  branch, authoritative after publication to the protected engineering vault.
  No manually authored direct references to provisional IDs before publication.
  This does not permit changing any ID already present on the protected target.
- **Part number** is concrete from first assignment, including on an offline
  branch. It never changes automatically. Physical revision identity remains
  exact PN + CL1. Duplicate PN assigned to two UIDs is a real engineering/ERP
  conflict; hold both proposals for review rather than allocate a replacement PN
  or silently merge parts. An internal legacy OBJ storage identifier for a new
  part may be reconciled without changing PN, CL1, UID or the PN-based filename.
- A provisional number displaced at integration is recorded in the private
  reconciliation plan and integration commit message, not as a Former ids
  claim: that number may already belong to another UID. Published retired and
  former numbers are never recycled. The new PN schema remains inactive.

## Candidate integration workflow (GitHub or GitLab)

Use a trusted administrative checkout of this exact toolset, outside the
private engineering repository under review. Node 22+ and Git required.
No candidate executable, untrusted policy or network credentials are used.
The private engineering repo must contain complete, freshly fetched Git
history; protect main and select the exact current protected tip and proposal
head. Never run this script against the public tool repository for engineering
records. Keep preview reports and proposal history in authorized private storage.

Preview (example arguments, replace them with real absolute paths and full SHAs):

```sh
node scripts/reconcile-vault-publication.mjs /private/vault TARGET_SHA OFFLINE_SHA /private/policy.json
```

The policy is the same independent roots/extensions JSON as the existing
publication validator. The CLI reports the common fork, target/head pins,
UID-bound original/final IDs, filenames, symbols, content hashes and holds.
Review the actual proposal and affected notes alongside the plan; it does not
replace engineering approval. Keep its exact planSha256 in the private review.

When the preview is accepted and target/head remain fresh, prepare the integration
candidate (same arguments plus the exact digest):

```sh
node scripts/reconcile-vault-publication.mjs /private/vault TARGET_SHA OFFLINE_SHA /private/policy.json PLAN_SHA256
```

The helper recomputes the plan; an altered digest or held plan refuses to write.
It constructs a **detached candidate commit** with the latest target as its sole
parent using a private temporary Git index. Original source branch, target ref,
worktree and ordinary index remain untouched. The commit message records source
and target pins and each provisional UID reassignment. Retain the original
private source branch/history as provenance (including if the integration commit
squashes its changes). Preserve the full private review report.

The existing independent publication validator must accept the prepared tip.
A passing result does not authorize merge. IT must publish only the exact
prepared commit to a reviewed private integration branch, obtain normal
engineering approval, and enforce a fresh-target/fast-forward publication gate.
If the protected target moves, recompute against the new tip and re-review.
Never force-push protected history or move it directly with this helper.
Fetch, PR/MR orchestration, remote enforcement and desktop integration are not
automated by the candidate script.

## Scope and deliberate holds

- Valid new numbered claims above target high-water are reserved first; colliding
  and stale lower numbers then advance by governed prefix, deterministically
  ordered by UID. Known UID already reconciled with exactly equivalent content
  is skipped. Concurrent edits to an existing note hold rather than overwrite.
- Only the generated ID field, ID-based filename and recognized own SysML package
  and primarySymbol are rewritten. Exact PNs, revision fields, user content and
  independent native symbols are preserved. Simple literal incoming references
  to a displaced provisional ID (Markdown, package spelling, encoded path) hold
  for review; no generic text replacement or claim of a complete reference
  graph. Do not create cross-element connections by provisional ID in offline
  work. Non-Markdown changes (including Canvas) hold in this initial candidate;
  unsupported package forms, mixed encodings and ambiguous paths also hold.
- Canonical append-only controlled PN/ECO ledger tails are reconciled while
  preserving existing rows; known new note path can follow its provisional
  ID rename. Any consumed PN, stale controlled part number below the approved
  issuance high-water, altered prior entries, or unapproved allocation holds.
  Do not bypass the business-number gate to make an offline merge succeed.
  Use ERP/PDM-issued PNs or an explicitly governed reservation policy before
  allowing competing offline authors to issue permanent PNs independently.
- No changes to released IDs, PN values, schema markers or approved numbering
  policy. PN mutation after first assignment in commit history is held even
  if final bytes restore the original PN. No real source records in this repo.

Development tests use disposable synthetic repositories. Private representative
data, Windows/Obsidian, both actual provider workflows and independent runner
security/approval qualification remain required.
