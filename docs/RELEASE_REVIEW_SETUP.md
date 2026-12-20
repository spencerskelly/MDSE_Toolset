# Private release-review setup (evaluation only)

This is for IT/engineering administrators evaluating the source build on Linux or macOS. Do not install it as a production release authority. Use the approved Node 22+ and Git environment, exact tested source, an independently selected complete private vault repository, and the private archive described in [Release evidence contract](RELEASE_EVIDENCE_CONTRACT.md). The public toolset repository must never contain engineering requests, output or evidence.

## One review entry point

1. Provision a canonical private local directory (owner only, mode 0700), outside the vault and any Git checkout. Retain pre-merge, post-merge and disposition records via the existing archive API; retain concurrency if captured. Preserve the referenced Git objects independently. No fetching, branch updates or evidence recovery is done by the review host.
2. Independently establish the selected host/project/request/observer and the expected protected base and source SHA, exact approved scope and policy reference. Store the request descriptor as a new owner-only 0600 or 0400 JSON file directly inside that archive directory. Use actual independently retained digest references. Do not derive them from a candidate report.
3. Run from the approved source directory:

```sh
node scripts/release-review-host.mjs /absolute/vault /absolute/private-archive /absolute/private-archive/request.json
```

The request schema is an object with exactly these required keys:

| Key | Meaning |
|---|---|
| schema | 1 |
| expected | Provider, host, projectId, observerId, requestId, baseline, sourceHead as defined for pre-merge evidence (provider key is lowercase) |
| preDigest | Independently retained pre-merge SHA-256 |
| postDigest | Independently retained post-merge SHA-256 |
| dispositionDigest | Independently retained disposition SHA-256 |
| scope | Independently reviewed ECO scope object (exact endpoint changes, ECO UID/number/path) |
| policy | Independent disposition policy reference (id, version, sha256) |
| publicationPolicy | Independent publication scope (schema: 1, roots array, extensions array) |
| assessedAt | Explicit assessment UTC time, ISO 8601 including milliseconds |

Optional key: concurrencyDigest (independently retained pre-merge concurrency SHA-256). Omit only when not available. A supplied reference that cannot be read holds the review rather than silently falling back.

The JSON summary lists check states, counts, limited finding references and the digest of the freshly computed full assessment. All results remain held. Exit 2 means a review summary was generated, not approval; exit 1 means evaluation unavailable. Do not use a shell success code as approval. Output contains private engineering metadata and must stay outside the toolset checkout, shared logs and email. The administrator API returns the full assessment separately in memory; the CLI deliberately emits only the bounded summary.

## Known limits

- Local POSIX archive only, externally serialized, no Windows durability qualification.
- The request descriptor and retained digests are independent trust inputs, not provider-certified records. Policy content/authenticity is not established.
- No retained summary or full assessment archive, no release/closure/ERP mutation.
- Current model navigation must validate vault identity, path and UID; a historical reference is not a command to open a file.
- Unsubmitted work, complete area of effect, actual provider authority, external documents, ERP mapping and operational qualification remain unresolved.

## Workbench summary viewer

In Workbench, open Workspace management → Collaboration → Release review (private summary). Select the private JSON summary emitted by the review host. The viewer validates presentation shape and false authority flags, but does not authenticate the file, independently replay the assessment, or establish current vault identity. It displays the reported provider/project/request, assessment timestamp and digest, checks, and filterable historical finding references. Clear the summary to remove it from the panel; nothing is written or retained by the viewer. Do not place the file in the vault or toolset checkout. No historical path is opened automatically; use Engineering to independently locate the current element. Native trusted-host integration remains pending.

Selecting a different, invalid or empty file selection clears the previous displayed assessment; a delayed read cannot replace a cleared selection. Both supported provider identifiers are checked explicitly. This remains presentation-only.

For operational evaluation, use the [release-review pilot protocol](../testing/acceptance/RELEASE_REVIEW_PILOT.md) and retain the completed record privately. The protocol separates current display-only capability from native trusted-host and actual release requirements.
