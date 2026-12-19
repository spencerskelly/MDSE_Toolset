# Windows transaction durability review — 2026-12-08

Status: P0 pilot blocker; investigation only, no production implementation or acceptance change. Reviewed candidate 7c10700b0633f75ea2817930ca435df967edbe17. Evidence: [native Windows job](https://github.com/spencerskelly/MDSE_v2/actions/runs/48143359991/job/147750669469).

## Problem

tools/core/src/workspace_coordination.ts opens a directory with Node fs.openSync and calls fsyncSync. On the Windows runner the capability check reports EPERM. transaction_evidence.ts requires directory durability before journal creation and syncs parents after creating directories and records. It refuses rather than falsely acknowledging a write. 19 final core tests fail; importer, Workbench and Bootstrap tests pass but do not qualify managed writes. The earlier five terminal cases were only a subset. Do not convert expected positive-path failures to a production pass by bypassing the gate.

## Options and recommended experiment

1. **Native Win32 capability adapter**: test ordinary-user local NTFS directories using CreateFileW with directory-capable flags, appropriate access and sharing; test FlushFileBuffers and metadata durability separately. Use exact path identity, reject reparse/alias paths and enforce exclusive creation and readback. Microsoft documents file flushing and write-through metadata semantics, but this does not prove that the specific directory operation succeeds or persists across power loss. Do not require administrator privileges or flush a whole volume as a normal workflow. No silent fallback, no directory fsync no-op. References: [CreateFile](https://learn.microsoft.com/en-us/windows/win32/api/fileapi/nf-fileapi-createfilea), [FlushFileBuffers](https://learn.microsoft.com/en-us/windows/win32/api/fileapi/nf-fileapi-flushfilebuffers), [MoveFileEx](https://learn.microsoft.com/en-us/windows/win32/api/winbase/nf-winbase-movefileexa). Start with bounded synthetic probe; only integrate if positive capability and failure semantics are demonstrated.
2. **Existing experimental native SQLite journal and integrity host**: native-journal.mjs uses SQLite DELETE and synchronous EXTRA, with retained full images and transaction state; filesystem transaction and staged replacement tests pass on Windows in the inspected run. Reuse these experiments rather than invent a second service. Evaluate an already-provisioned journal, native VFS and exact artifact pin, durable enrollment/lineage, replay after interruption, source-target verification and separate publication. SQLite settings do not prove external Markdown writes or directory entry durability; see [SQLite atomic commit](https://www.sqlite.org/atomiccommit.html) and [synchronous](https://www.sqlite.org/pragma.html#pragma_synchronous). Do not switch authority to a DB or change deployment architecture without scoped approval.
3. **Read-only refusal** remains current behavior on unsupported hosts; not an engineering rollout solution.

## Minimum verification matrix

- Ordinary Windows user, local NTFS, no elevation; record Windows/Node/Electron/filesystem and adapter versions. Explicitly refuse unsupported remote/synced filesystem or uncertain identity until qualified.
- Test directory creation, exclusive journal creation, file flush, metadata persistence, replacement, existing-target conflict, lease contention and cleanup. Verify exact source bytes and retained intent/receipt on success and failure.
- Kill a child process before/after preparation, target mutation, readback and terminal record; restart and reconcile. Process termination tests are not power-loss evidence. Controlled VM abrupt power interruption and restart with journal and target checks are separately required before claiming power-loss durability.
- If directory capability cannot be demonstrated, evaluate the existing integrity-service/native-journal experiment with same tests and prove fail-closed behavior for missing/reverted journal/witness. Retain historical journal compatibility and no-write inspection. No production bypass.
- Integrate one shared adapter across Workbench, Testbench, enrollment, deployment and supported recovery routes; update transaction route inventory and run full acceptance AC-001/002. Preserve independent authority and external writer limitations.

No new native helper has been compiled or run in this increment. Windows qualification and all relevant acceptance gates remain pending.

## Increment 7 — bounded native probe

The [probe](../scripts/experimental/windows-durability-probe.ps1) is a synthetic PowerShell 7 / PInvoke experiment called by the Windows native CI workflow before production-path regressions. It creates its own exclusive random temporary directory on fixed NTFS, refuses reparse ancestors, does not accept a vault path, does not open a volume or request elevation, and cleans up only known synthetic files. It records filesystem, OS, Node/PowerShell versions and whether the current token is administrative.

It measures CreateFileW/FlushFileBuffers results for directory and file handles with read, write and read-write access, with and without WRITE_THROUGH, after directory creation, exclusive file creation and replacement. It checks duplicate-create refusal, occupied destination without replacement, sharing-locked destination, and same-directory MoveFileExW WRITE_THROUGH replacement. Exact readback is required. Failed capabilities are recorded as numeric Win32 errors, not converted to production success. Unexpected conflict behavior fails the probe. All results explicitly carry authorizesWrite=false, productionQualified=false and powerLossQualified=false. No claim of crash or namespace persistence from API success alone. See Microsoft [directory handles](https://learn.microsoft.com/en-us/windows/win32/fileio/obtaining-a-handle-to-a-directory), [FlushFileBuffers](https://learn.microsoft.com/en-us/windows/win32/api/fileapi/nf-fileapi-flushfilebuffers), and [MoveFileExW](https://learn.microsoft.com/en-us/windows/win32/api/winbase/nf-winbase-movefileexw). Next: inspect actual CI JSON, repeat as ordinary user if runner elevated, and choose architecture only after reviewing evidence. This increment does not implement an adapter or change managed-write gates.

At prior pin 51364dfa3d4cdc109437af239d49bec78bba3487, browser regression completed 61/61 plus four subtests, macOS native passed, and Windows remained failed (19 core failures: eight isolated Git staging and eleven transaction evidence). See the [exact commit checks](https://github.com/spencerskelly/MDSE_v2/commit/51364dfa3d4cdc109437af239d49bec78bba3487/checks) for the new results.

## Increment 8 — native capability evidence and selected investigation path

Evidence: [Windows CI job 147762538395](https://github.com/spencerskelly/MDSE_v2/actions/runs/48146708609/job/147762538395), review head 0bab6e7c56b6d1ae557ce47cc6d014e4d31c752f, actual PR merge test f1a076706312a0da9e5603791c3d3367238bf5f2. Windows Server 2025 (10.0.26100), fixed NTFS, Node v22.23.5, PowerShell 7.6.10; administrative token true. No power-loss qualification.

| Operation | Result |
| --- | --- |
| Directory read handles | 0/8 flushes succeeded; all opened, flush error 5 |
| Directory write handles | 8/8 flushes succeeded |
| Directory read/write handles | 8/8 flushes succeeded |
| File read handles | 0/4 flushes succeeded |
| File write and read/write handles | 8/8 flushes succeeded |
| Exclusive create on existing target | Refused, original preserved |
| Occupied no-replace move | Error 183, both images preserved |
| Locked-target replacement | Error 5, both images preserved |
| Write-through same-directory replace | Error 0; exact intended bytes verified, stage absent |

All 14 other passing CI checks retained; Windows production-path regression still 19 failures and independent SysML parser skipped. These are API/readback results only.

**Preferred next design investigation:** keep the existing transaction evidence format, Markdown/SysML source authority, cooperative lease and guarded mutation ordering. Replace neither the authority model nor the journal architecture solely because the POSIX-style Node directory flush does not work. Investigate a single native Windows directory flush provider using write-capable directory handles with reparse/path identity checks. Do not simply change Node open flags, require administrator rights or silently retry with weaker durability. Existing SQLite service remains the alternative if the provider cannot qualify. This is an engineering recommendation, not an approved architecture change.

### Bounded follow-up

The probe now also uses CreateRestrictedToken with DISABLE_MAX_PRIVILEGE and the Administrators SID disabled (deny-only); impersonation is scoped to the native calls against the existing disposable fixture, with no ACL or account changes. It records effective admin membership, same-user check, token creation error, and three open/flush results. This does not represent a separate ordinary-user login or prove the fixture's creation and replacement under such an identity. If unavailable, report the limitation; don't count it as a pass.

For a genuine standard-user test, use a trusted checkout of the exact candidate on a Windows desktop with local NTFS and a non-admin account; open PowerShell 7 normally, verify Node 22+, and run from the toolset repository: pwsh -NoProfile -File scripts/experimental/windows-durability-probe.ps1. The script generates only its own disposable temporary folder. Save the JSON from stdout privately with source SHA, OS, filesystem and token status. Require administratorToken=false; repeat on the actual intended supported storage type. Do not pass a vault path or use a live vault.

### Integration boundary (not implementation)

- tools/core/src/workspace_coordination.ts: shared assertDirectoryDurability is the first adapter boundary; retain fail-closed refusal and actual-root preflight.
- tools/core/src/transaction_evidence.ts: journal creation and parent flush use the shared boundary; preserve exclusive create, exact images, file flush, parent flush and readback.
- scripts/isolated-stage-host.mjs: separate local syncDir calls still use read-only directory open; unify these calls rather than fix only the preflight. Keep Git private-index preparation distinct from live index mutation.
- Existing application write-route inventory tracks the Windows backend gap. Before implementation, inventory all remaining direct directory flushes (including enrollment/deployment) and establish one provider contract for Node and Obsidian/Electron. Test provider absence, invalid binary/version, invalid path identity, blocked directory flush and locked targets before any side effect. Preserve native macOS behavior and browser managed-write hold.
- Evaluate packaging choices (small signed native helper vs persistent local service / native addon) against runtime compatibility, installation burden, verified artifact identity, call latency and failure reporting. No production provider selected or shipped. AC-001/002 and all other gates remain pending.

## Increment 9 — restricted-token result and route review

At exact head 93bf17197de57398b946e9c9ba1b9828c2683e38, [native Windows job 147768178419](https://github.com/spencerskelly/MDSE_v2/actions/runs/48148294619/job/147768178419) tested PR merge bae9f37. Restricted token created, administrator membership false, same user true, token error 0. DirectoryWrite, DirectoryReadWriteThrough and FileWrite each returned [0,0] (open and flush success). Original administrative-token full experiment again verified replacement and conflict refusals. This is evidence of capability under a restricted token, not a separate standard-user login, and not power-loss qualification. Fourteen of sixteen checks passed; Windows still failed 19 core tests; independent parser skipped.

Targeted source audit of 15 selected modules identifies 13 route groups, including four direct directory-flush bypasses (private staging and three Workbench paths) and the separate cooperative lease directory-entry gap. See [route overlay](../testing/acceptance/windows-durability-routes.json) and [proposed provider contract](WINDOWS_DURABILITY_PROVIDER.md). The overlay is not a complete replacement for the existing application-write-path inventory. Do not implement only the root preflight and leave direct parent flushes broken. No production changes or qualification.

## Increment 10 — prototype implementation

At inspected head 4c8f20b5809e4ccbdaaa11cf790ac1b64498191f, 14/16 check runs passed, Windows native failed and independent parser was skipped. New synthetic provider source and test runner are integrated into Windows CI; see [provider contract and experiment](WINDOWS_DURABILITY_PROVIDER.md). Scope deliberately excludes real vaults and production adapter selection. No new native results available when authored.

## Increment 11 — native prototype result

At exact source head ad1dc269aff90133f2e4012f07294b450080955c, [Windows CI job 147794705701](https://github.com/spencerskelly/MDSE_v2/actions/runs/48155811295/job/147794705701) compiled and ran the native prototype. All 14 cases passed (including 10 refusals), source SHA-256 23ffb256ddf724d6e6a00ecabefca4006f961070770faf580a25fa583058ef4f. Windows Server 2025 10.0.26100.0, Node 22.23.5, PowerShell 7.6.10, administrative token. Overall 14/16 checks passed; independent SysML parser skipped and native Windows production-path job failed. No qualification inferred.

Added a synthetic process-termination matrix; details and pending verification in [provider contract](WINDOWS_DURABILITY_PROVIDER.md). No runtime or acceptance changes.

## Increment 12 — successful process termination evidence

At exact source head 51c9610346089f88772fad49bac2a81f5b840bfc, [Windows CI job 147801859755](https://github.com/spencerskelly/MDSE_v2/actions/runs/48157805463/job/147801859755) passed all six process-termination cases: untouched before intent, held-before after intent/stage, held-after after replacement/target flush, receipt and intended content observed after receipt flush. Provider source SHA-256 27dc75128a7c0ac967428219e2a93c16a8950f835e59f0773b6b5a520b54f474. Windows Server 2025 NTFS, Node 22.23.5, PowerShell 7.6.10, administrative token. Overall 14/16 checks passed; 19 core failures remain and parser skipped.

Added synthetic native-to-Core evidence inspection matrix (13 cases); see [provider contract](WINDOWS_DURABILITY_PROVIDER.md). New tests unexecuted at authoring; no production qualification.

## Increment 13 — evidence observer correction

At review head 60970e00b8bc7113aa16f7772535709ea772d69c, [Windows job 147806429166](https://github.com/spencerskelly/MDSE_v2/actions/runs/48159091614/job/147806429166) stopped in the new Core recovery observer at line 54 (missing expected rejection); the job did not reach the final production core suite. The first observer branch grouped missing/corrupt prepared intent and corrupt receipt together. Source inspection shows review() parses prepared intent, but inspectOne() catches malformed receipt and retains a review state; reviewWithEligibility() catches refused terminal preview and returns held with authorizesWrite=false. Corrected the corrupt-receipt test to require diagnostic inspection, nonnull receipt hash, exact after target, held eligibility, no disposition, explicit terminal refusal and uncleared write gate. Missing/corrupt intent still require rejection. Added scenario and completed-case names to failure diagnostics. No production logic or safety assertion was relaxed. New pin not yet executed. Overall previous head 14/16 check runs passed, one failed, one skipped.

See [packaging evaluation](WINDOWS_PROVIDER_PACKAGING.md) for preferred native addon investigation; no runtime changes.
