# Controlled Windows operation — delivery and qualification path

> **Version boundary:** this reference documents incremental evaluation work through 0.20.149 (not all present in the GitHub 0.20.129 checkout). Use any commands or UI instructions only with the matching candidate source/runtime. See [current baseline and qualification holds](REBASELINE_CHECKPOINT.md). No deployment or live migration is authorized.

**Target:** one governed mutation path across offline workstations and future private Git-backed workspaces. No lower-integrity write mode, AI-as-approver, native trust inferred from settings, or use of public CI for company files. This is an implementation and acceptance plan, not production authorization.

## What the engineer must be able to do

1. Initialize or relocate one vault without changing existing identities.
2. Review/import BOMs and selected evidence, redline the exact drawing revision, save and export the marked-up copy, and preserve original drawing bytes and older engineering definitions.
3. Recover from unexpected interruption without guessing which edits completed; explicitly review retained evidence and resume only the verified operation.
4. Update the paired toolset and native capability without replacing model data, losing receipts, or weakening schema and approval checks.
5. Collaborate using independently authenticated GitHub **or** GitLab accounts and protected review; engineering operations remain possible without a network connection where locally authorized, but offline attribution is not shared publication approval.

## Selected design, not a workaround

Retain the existing native root-scoped directory capability, Core writer, lease, retained intent, exact target readback, independent review, and terminal receipt/recovery gates. Build one approved Windows x64 native provider distributed by IT, shared by desktop plugins and the administrative host. Keep the existing synthetic provider distinct. No native runtime discovery from a vault, Git, local user settings, AI, synced files, or arbitrary path/environment input.

Use local NTFS for the active vault, recovery work and redline output; each active vault is one managed working copy. SharePoint remains the external document repository. Read verified original drawing/document bytes from mapped and authorized source roots. For redline working/export bytes use dedicated local NTFS roots; transfer to an approved synced/SharePoint document library only through an explicit verified publication/association stage. The remote/synced publication stage must retain its own fingerprint, version/approval and conflict evidence; local NTFS test evidence does not establish SharePoint durability. Do not point the current native writer at synced storage until that specific path is qualified.

When corporate Git access is pending, IT may authorize an isolated local managed pilot repository and local author binding, with no remote or production publication. Retain the same vault UID and history on later private enrollment. Local Git can run offline; Windows user identity, self-entered author code and Git metadata alone do not provide corporate authenticated approval.

## Trust and transaction boundary

| Capability | Independent authority | Required behavior |
|---|---|---|
| Provider binary and app version | IT-approved, reviewed, exact signed artifact and protected installation | Verify installed binary and host compatibility; reject changed/missing binary, ACL or signature. |
| Vault and output scope | IT-approved root inventory; independent native identity and enrollment witness | Separate canonical root binding per vault and redline output; reject aliases, reparse paths, overlap, unsupported storage and mismatched/expired binding. |
| Operator/approver | Approved company account mapping and roles (offline limits documented) | Author association only is not approval; AI cannot grant authority. |
| Writes | Core transaction engine | Acquire exact lease; retain verified before/after intent; validate input fingerprints and target baseline; flush exact file and directory; verify result; retain terminal evidence before releasing lease. No blind retries. |
| Recovery | Separate authorized reviewer / exact-state proof | Uncertain/mixed state held; no deletion or fabricated receipt; review before/after evidence, record approved disposition under the same native host and lease, then resume idempotently. |
| Publication | Private Git host + approved document library | Separate author and independent review, protected branch/ACL; verify exact source/destination and prevent conflicting publication. |

AI handles approved read-only evidence, classification, comparison and proposal preparation. AI can invoke a synthetic qualification task through a restricted task interface; it cannot install native code, select trust keys, write authoritative files, clear holds or approve release. Operations affecting real records use reviewed, exact MDSE operation packages and the same authority checks as human operations. Run real private data tests only on an approved disposable copy and private execution environment.

## Qualification task — evidence first

The new `scripts/qualification/controlled-workbench.mjs` runs the exact compiled Workbench class with a minimal file-backed Obsidian API adapter. It creates a fresh disposable synthetic local Git fixture, enrolls it, exercises the actual application mutation methods and inspects real transaction journals. It does not accept a path to a real vault. A fixture callback or synthetic identity is never production authorization.

The single focused test is `node --no-warnings --test scripts/controlled-workbench-qualification.test.mjs` (POSIX). It checks 10 operation cases, with Windows refusal explicitly not run. The existing `investigation/windows-provider/actual-root-*` Windows CI route now runs the same fixture with the exact built native directory provider and separate bound roots. It must also pass unbound refusal before changes. CI emits a machine-readable record pinned to exact source SHA, native binary SHA, Workbench artifact SHA and individual dispositions; a missing or failed result fails the job. Run from a reviewed exact candidate, not repeatedly on every edit. Synthetic evidence does not activate any provider.

| Acceptance milestone | Evidence required | Current status |
|---|---|---|
| Committed compiled redline path: copy/open/interruption/hold/reviewer denial/terminal exact-state review/retry/reconcile | Real filesystem fixture; original unchanged; same destination reused; zero unresolved transaction holds at completion | POSIX passed; Windows test wired but not executed here |
| Actual native provider through compiled Workbench | Dedicated Windows fixture job; exact artifact hash, distinct native roots and unbound refusal | Pending Windows execution |
| Approved installed host | IT-owned protected installation and independent signer, account, enrollment and root verification; actual standard-user Obsidian/Electron plus administrative CLI; no unqualified fallback | Requires IT-approved trust material and installation |
| Actual editor and import | Real Windows Obsidian/Inkling annotations, save/reopen/export; initial and revised BOM through approved import; conflicting data, relocation/upgrade/restore; no duplicates or lost evidence | Pending controlled desktop exercise |
| Recovery under interruption | Reject stale authority, revoked provider, altered files, concurrent writers; abrupt process exit and controlled power interruption on representative hardware; exact-state review and reliable restore | Synthetic injected exception passed; process and power interruption still pending in actual environment |
| Corporate collaboration and document publishing | Two authenticated users, wrong-role and stale-approval refusal for both private Git providers, verified SharePoint publication/association, backup restore | Pending site-specific qualification |

## Deployment decision and implementation sequence

1. Complete the actual native Windows test against an exact paired artifact (not yet run in Linux environment). Treat failure as a defect to resolve, not an exception to policy.
2. Implement and independently review the trusted IT-owned installation/activation entrypoint using the existing candidate activation/diagnostic contracts. Provision publisher and artifact pins from an independent IT-controlled mechanism, protect the directory and key policy, verify host versions/architecture, bind exact approved local NTFS vault/output roots, and use a separately approved account/role enrollment. The same host must serve Workbench, Testbench and administrative deployment/recovery. No developer or AI-generated test key is production authority. Provide rollback and revocation procedures and test against installed bytes.
3. Qualify the actual native host in a standard-user Windows desktop and independent CLI: initialize, managed BOM enrichment, redline with real editor, interrupted writes/recovery, relocation, update, restoration. Cover all applicable existing acceptance-register gates and retain exact evidence, including failures and unrun cases. IT and engineering approve exact release independent of the automated evidence.
4. Distribute approved paired installer/toolset and private project configuration; do not merge/publish a candidate until authorized public-data screening, review and exact-commit qualification. Private data never enters source repo/public CI. Run the qualification task on deliberate paired changes and on a private Windows test workstation after deployment updates.

**Required IT decision:** choose the supported standard-user workstation/VM and installation/trust owner, approve local NTFS locations for vault and redline staging, define corporate signer and account-to-role mapping. Until independently provisioned and qualified, current holds remain. No alternate weaker mode. No production releases rely on a synthetic recovery callback or unauthenticated local Git approval.
