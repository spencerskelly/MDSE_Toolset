# Proposed shared directory durability provider

Status: investigation contract only; not governed authority, implementation, or approval. Reviewed head 93bf17197de57398b946e9c9ba1b9828c2683e38. Related [Windows durability evidence](WINDOWS_DURABILITY_REVIEW.md), [application mutation route inventory](../testing/acceptance/application-write-paths.json), [targeted Windows route overlay](../testing/acceptance/windows-durability-routes.json). The latter supplements rather than replaces the existing application-route inventory.

## Goal and non-goals

Preserve Markdown and SysML v2 authority, existing retained evidence format, transaction semantics, cooperative lease, approval boundaries and generated tool distribution. Address Windows directory handle compatibility once, not separately in every workflow. No new model database, no live vault mutation in experimental tests, no automatic production Git changes. A flush result is not proof of power-loss persistence, an exclusive operation is not an atomic compare-and-swap against arbitrary writers, and a provider is not an authority check.

## Proposed logical contract

One trusted desktop provider per host, resolved explicitly before a managed mutation. Core remains platform-neutral; browser bundles must not import a native module. Inject provider through the desktop host boundary. The synchronous path is required by existing core stores and CLI callers; asynchronous Workbench callers use the same semantics and provider identity. Do not block the Electron UI with repeated process launch; measure first, then choose packaging (small native addon or local helper/service) with signed/pinned artifacts and compatible Electron/Node ABI.

Illustrative TypeScript (not a new API in the current runtime):

~~~ts
type DirectoryIdentity = { volume: string; fileId: string };
type DirectoryBinding = {
  canonicalRoot: string;
  rootIdentity: DirectoryIdentity;
  relativeDirectory: string; // existing directory, validated within bound root
  expectedIdentity: DirectoryIdentity;
};
type FlushEvidence = {
  providerVersion: string;
  providerArtifactHash: string;
  observedIdentity: DirectoryIdentity;
  nativeResult: 0;
  operation: "directory-flush";
};
interface DirectoryDurabilityProvider {
  // Read-only capability identification; not permission to write.
  identity(): { platform: string; version: string; artifactHash: string };
  // Returns only after actual successful native flush and identity checks.
  flushDirectory(binding: DirectoryBinding): FlushEvidence;
}
~~~

The host supplies a trusted canonical root and expected identity; the provider verifies identity using an opened directory handle, rejects reparse paths and aliases, checks same volume and root containment, and checks the live path identity again after flush. The illustrative contract must be reviewed against native file ID/volume representation, ACLs, path race constraints and supported storage. No arbitrary paths, shell command interpolation, user-controlled helper executable, implicit provider fallback, or elevation. Reject unsupported network/removable/sync-backed storage until independently qualified; fixed NTFS alone does not establish suitability. Helper authentication/artifact pin, configuration, supported root enrollment and approval are separate from the call result. Keep the existing error boundary: unavailable, mismatched identity, nonzero error or uncertainty means hold. No silent retry as legacy. On post-mutation failure preserve the retained intent and inspect exact states.

## Required integration sequencing

1. Build a synthetic-only provider and test stable directory identity, write-capable handle flush, missing path, reparse/alias and unavailable provider refusal. Native file flush and write-through replacement remain distinct primitives; do not silently introduce a replacement algorithm as part of directory support.
2. Confirm non-admin full workflow on a standard-user local NTFS desktop. Restricted-token flush is positive capability evidence but not a complete user test. Record elevated and non-elevated results separately.
3. Qualify process interruption at prepare, target write, parent flush, and receipt; verify source bytes, retained original evidence and no misleading success. VM abrupt interruption is separate from process termination.
4. Integrate the shared boundary and all direct bypasses listed in the route overlay together. Validate the lease directory-entry gap separately. Retain current refusal until full provider integration, trust checks and route-specific target write guarantees are established. Obsidian adapter readback is not native target durability.
5. Rebuild and synchronize distributed artifacts, bump versions for shipped changes and update existing acceptance route inventory and documentation. Verify native Windows/macOS, browser hold, importer, Workbench, Testbench, enrollment/deployment and private stage tests. All AC gates remain pending.

## Exit evidence

A provider returning success is insufficient. Require exact artifact hash, runtime/OS/filesystem/user context, expected/observed directory identity, native result and tests for missing/changed identity, locked target, unsupported storage, stale baseline, overlapping writer, missing/corrupt retained evidence, and recovery after process and machine interruption. Actual source mutations require independent authority; synthetic probe may never authorize production writes. This is a proposed interface; no user approval of new packaging or architecture is inferred.

## Increment 10 — isolated provider prototype

The [C# prototype](../scripts/experimental/windows-directory-provider.cs) and [PowerShell test runner](../scripts/experimental/windows-directory-provider.test.ps1) exercise the provider contract using a private, one-child-deep synthetic fixture under the OS temporary directory. No public arbitrary-path method or vault argument. PowerShell compiles the source in-process for the experiment; this is not a packaged native addon/service. It records the source SHA-256 (not a signed binary hash), OS/runtime/admin context, exact case results and explicit non-qualification flags.

Native FILE_ID_INFO (volume serial plus 128-bit file ID), FileAttributeTagInfo and normalized final paths bind the root and target. Ordinary directory handles are held without delete sharing across identity/flush/reopen checks; directory flush uses GENERIC_WRITE and WRITE_THROUGH. Before and after observations must agree with the supplied binding. No fallback, no authorization, no claim of adversarial race exclusion. Root ancestry, exact child spelling and local fixed NTFS are checked. Synthetic tests require root and child flush, wrong root and target refusal, missing/aliased/traversal/absolute/file/reparse paths refused, unavailable provider refused, actual directory substitution refused, explicit fresh binding accepted and unchanged file content. Symbolic-link fixture creation is required, not skipped. This does not demonstrate full production path containment, supported storage enrollment, trusted binary loading, runtime ABI, non-admin full workflow or crash durability.

The prototype is wired into the Windows CI job before the production-path suite. At the time of commit no Windows execution or compilation of this new code has been observed. Preserve existing production gates and all 26 pending acceptance items. Next: verify native results, fix any prototype failure, then test interrupted transaction boundaries using the bounded provider.

## Increment 11 — observed verification and process-termination experiment

At exact source head ad1dc269aff90133f2e4012f07294b450080955c, [Windows CI job 147794705701](https://github.com/spencerskelly/MDSE_v2/actions/runs/48155811295/job/147794705701) compiled and ran the native prototype. All 14 cases passed (including 10 refusals), source SHA-256 23ffb256ddf724d6e6a00ecabefca4006f961070770faf580a25fa583058ef4f. Windows Server 2025 10.0.26100.0, Node 22.23.5, PowerShell 7.6.10, administrative token. Overall 14/16 checks passed; independent SysML parser skipped and native Windows production-path job failed. No qualification inferred.

The companion [process-termination test](../scripts/experimental/windows-directory-crash.test.ps1) adds six independent disposable fixtures and child-process stop boundaries: before intent; after intent and directory flush; after staged bytes and directory flush; after same-directory write-through replacement before explicit parent flush; after parent flush and target readback; after receipt and directory flush. A parent process waits for the exact boundary signal and forcibly kills the child, then freshly observes the bound directory identities, exact target, intent/stage/receipt bytes and presence, and absence of extra artifacts. It does not perform recovery writes, infer authorization from receipt existence, or treat process termination as power loss. Before/after images and receipt are synthetic constants, not the actual production journal schema. This is a narrow experiment (one replacement, no concurrent external writer, fixed local NTFS). Child paths are token-derived, marker and expected root/child IDs checked; no real vault arguments. The new code is not yet compiled or executed on Windows. Next: inspect CI, then test incomplete/corrupt evidence and recovery refusal, actual standard-user run and further packaging/integration choices. No existing failure is suppressed.

## Increment 12 — process termination results and native-to-Core recovery inspection

At exact source head 51c9610346089f88772fad49bac2a81f5b840bfc, [Windows CI job 147801859755](https://github.com/spencerskelly/MDSE_v2/actions/runs/48157805463/job/147801859755) passed all six process-termination cases: untouched before intent, held-before after intent/stage, held-after after replacement/target flush, receipt and intended content observed after receipt flush. Provider source SHA-256 27dc75128a7c0ac967428219e2a93c16a8950f835e59f0773b6b5a520b54f474. Windows Server 2025 NTFS, Node 22.23.5, PowerShell 7.6.10, administrative token. Overall 14/16 checks passed; 19 core failures remain and parser skipped.

The new [native-provisioned evidence test](../scripts/experimental/windows-evidence.test.ps1) writes actual Core-format synthetic prepared/receipt/archive fixtures using file flush and bound native directory flush. Its [Node observer](../scripts/experimental/windows-evidence-observer.mjs) calls the existing transactionEvidenceStore and assertApplicationWriteReady using a deliberately read-only filesystem port; compares full before/after fixture snapshots. Thirteen cases cover exact before/after without receipt (eligible only; hold persists), missing/malformed prepared, malformed receipt, mismatched receipt targets, mixed targets, external edits, invalid resolution, overlap, corrupt binary archive, valid completion and historical completion with changed current content (current child witness refused). No recovery execution, no authorization, no write-port fallback. The actual historical gate distinguishes historical terminal evidence from current-content validity; the latter case is not expected to reopen completed history automatically. Complete disappearance of all evidence is not detectable by this store alone; independent durable lineage/inventory is a separate qualification gap. These fixtures are not generated by the production transaction writer and do not combine real crash termination with Core-format evidence in one execution. Native provider source and observer hash are logged; not a production binary pin. CI not yet verified at authoring. No governing rule or production code changed.

## Increment 13 — evidence oracle correction and packaging direction

At review head 60970e00b8bc7113aa16f7772535709ea772d69c, [Windows job 147806429166](https://github.com/spencerskelly/MDSE_v2/actions/runs/48159091614/job/147806429166) stopped in the new Core recovery observer at line 54 (missing expected rejection); the job did not reach the final production core suite. The first observer branch grouped missing/corrupt prepared intent and corrupt receipt together. Source inspection shows review() parses prepared intent, but inspectOne() catches malformed receipt and retains a review state; reviewWithEligibility() catches refused terminal preview and returns held with authorizesWrite=false. Corrected the corrupt-receipt test to require diagnostic inspection, nonnull receipt hash, exact after target, held eligibility, no disposition, explicit terminal refusal and uncleared write gate. Missing/corrupt intent still require rejection. Added scenario and completed-case names to failure diagnostics. No production logic or safety assertion was relaxed. New pin not yet executed. Overall previous head 14/16 check runs passed, one failed, one skipped.

[Packaging evaluation](WINDOWS_PROVIDER_PACKAGING.md) recommends an isolated Node-API addon load spike before any integration. Existing C#/PowerShell experiments remain the reference. Executable and local service remain alternatives; no shipped packaging choice is approved.

## Increment 14 — recovery verification and packaging spike

At exact review head 212429e9403a613eceea99804aae31ae03988985, [Windows CI job 147812610378](https://github.com/spencerskelly/MDSE_v2/actions/runs/48160845899/job/147812610378) passed all 13 Core evidence cases, including corrupt-receipt diagnostic inspection while held. Provider source SHA-256 fadeec4d45fbe1f80af441506dac7ad5adc7648fd78b149db8104811e38510bc; observer 30e9ae0e0239adaab9ebd080a88aecd2557a8f2c00173611ec4905f496ea6ee2. Prior 14 provider and six termination cases reran before this matrix; 33 synthetic cases passed. The job reached the existing native Core suite and still failed 19 tests. 14/16 checks passed and parser skipped. No production qualification.

[Packaging evaluation](WINDOWS_PROVIDER_PACKAGING.md) now records a minimal native Node-API build/load spike in a separate Windows CI job. No application integration or authority changes. Pending new CI evidence.

## Increment 17 — C++ identity implementation

At exact review head 6ecb19128806b8b982bcd4c0f2722735ae05ecf9, [Node CI job 147901202547](https://github.com/spencerskelly/MDSE_v2/actions/runs/48186035930/job/147901202547) and [Electron CI job 147902500217](https://github.com/spencerskelly/MDSE_v2/actions/runs/48186035930/job/147902500217) passed all eight verification groups. Both loaded binary SHA-256 f685aa38f4753f93979a999a745ac2c843b26803eb8c6038223bbf0488930116, Node 22.23.5 on Server 2022 (modules ABI 127) and Electron 45.6.0 main process / Node 24.23.0 on Server 2025 (modules ABI 150); both runtime N-API 10. Electron archive digest db3d574a51ccedc5b113002b364a9f5d89def2764dc42f9c3bbcf4fb49759ce9. Node load 26.3358 ms, probes 3.4003/3.1167/2.7818/2.5389/2.4935 ms; Electron load 1.6259 ms, probes 3.7837/3.4331/3.2372/3.2865/3.5278 ms. Exact binary transfer and loading succeeded; no Obsidian plugin or production claim. All 18 checks completed, 16 success, existing Windows native failure, independent parser skipped.

[Packaging evaluation](WINDOWS_PROVIDER_PACKAGING.md) records the first bounded C++ identity port and matching 14-case test in both runtimes. Pending new CI. C# reference tests remain unchanged; no shipped provider or production mutation changes.

## Increment 18 — combined native interruption and Core-format recovery

At exact review head 120443eafa78e2071d8eddd9db940c1910527b6e, [Node CI job 147903599513](https://github.com/spencerskelly/MDSE_v2/actions/runs/48186721980/job/147903599513) and [Electron CI job 147904412336](https://github.com/spencerskelly/MDSE_v2/actions/runs/48186721980/job/147904412336) passed nine verification groups, including all fourteen C++ identity cases in each host. Both loaded SHA-256 3fa9835806019dacfb4a0d822b6b4419c1340e92dad3d5e900c4ef73b2275732. The [native Windows production-path job](https://github.com/spencerskelly/MDSE_v2/actions/runs/48186721980/job/147903599412) still failed 19 core tests. One benchmark check showed inconsistent in_progress/success metadata when inspected; no new all-check completion claim.

Native addon now has bounded synthetic crash-boundary creation and actual Core inspection after worker termination; see [packaging evaluation](WINDOWS_PROVIDER_PACKAGING.md). No production runtime or transaction writer changed, no acceptance gate closed.

## Increment 19 — verified combined interruption and loading boundary

At exact review head 10be4a339f696d3c007be3f574ca6d3ebd3cf6d8, [Node CI job 147910333243](https://github.com/spencerskelly/MDSE_v2/actions/runs/48188649183/job/147910333243) passed all six native worker termination/Core recovery cases and nine load/identity groups. [Electron CI job 147911258425](https://github.com/spencerskelly/MDSE_v2/actions/runs/48188649183/job/147911258425) passed all nine load/identity groups. Both used binary SHA-256 1d0506f2ebfbc15f91cd5d36bb0196ac107adb5ccfc149fbb0358901956c2a60. Overall 16/18 checks passed; existing Windows production-path job failed and independent parser skipped.

[Packaging evaluation](WINDOWS_PROVIDER_PACKAGING.md) records the signed synthetic load-gate interface and its remaining production trust/installation requirements. No runtime integration, no production authorization. Next slice is host-owned root binding and actual shared Core transaction writer integration in disposable fixtures.

## Increment 20 — signed loading verified; actual evidence writer experiment

At exact review head f6e77215e3c06cd01349e15fdc161cfc6db12943, [Node CI job 147915376727](https://github.com/spencerskelly/MDSE_v2/actions/runs/48190103191/job/147915376727) passed all sixteen signed synthetic loader cases, binary SHA-256 da878fb8851fb60f6b74667469ae87e28fc6d56101ca3e248167d07f0b30ecb4. The same job also completed earlier native and combined interruption tests. At inspection, dependent Electron and native Windows regression were still running; 15 checks succeeded, one skipped, two in progress. No production trust or release qualification.

[Packaging evaluation](WINDOWS_PROVIDER_PACKAGING.md) describes the new test-only native-backed filesystem port for the existing Core evidence writer. Scoped registered directory chain; actual exclusive records and actual native flushing. Pending CI; no production port or authorization.

## Increment 21 — actual writer verified; explicit interface candidate

At exact review head f018a3bf90f8af3319b16d54b4cc42829f4171dd, [Node CI job 147917575425](https://github.com/spencerskelly/MDSE_v2/actions/runs/48190742752/job/147917575425) passed seven native-backed actual Core evidence writer cases with 20 successful directory flushes. Binary SHA-256 a00cd7fbffff9f16468a5da3857f17683c634c98a61f1721e9990670490b2434. Tests verified unavailable provider refusal, exclusive intent, authority refusal, terminal evidence, actual directory replacement refusal and restored-identity receipt. Subsequent check snapshot: 16 passed, one skipped, native Windows regression in progress. No production qualification.

[Packaging evaluation](WINDOWS_PROVIDER_PACKAGING.md) records the explicit host-owned DirectoryDurabilityPort source candidate tested in a detached temporary worktree. The prior synthetic filesystem port remains only a reference test. Existing application code and default write refusal unchanged; CI pending for the explicit interface and generated build.

## Increment 22 — explicit interface verified; synchronized candidate handoff

At exact review head 30cf97df34fba76b69541d57e16aebaa5f862083, [Node CI job 147919365890](https://github.com/spencerskelly/MDSE_v2/actions/runs/48191260514/job/147919365890) passed all eight explicit Core provider cases with 20 actual native flushes, SHA-256 3d215e8f15d2e04f97ce8fbed0b180e25fe9a81f3dbd380188f76fd13a196f6c. Disposable Core candidate passed TypeScript and Workbench, Testbench, Importer build and generated checks. Six files changed in that unversioned build. Full source head checks: 16 passed, existing Windows regression failed, independent parser skipped. No distributed code was changed or qualified.

[Packaging evaluation](WINDOWS_PROVIDER_PACKAGING.md) records a versioned disposable build and exact Git blob delta handoff. No production loader, native provider activation or committed runtime change yet. New build/export pending CI.
