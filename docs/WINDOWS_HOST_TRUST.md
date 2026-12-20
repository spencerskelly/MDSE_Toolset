# Windows desktop provider trust boundary — proposal, not installation

The native addon remains a synthetic fixture-only implementation. It cannot be enabled for actual engineering vaults by changing a configuration flag. No production provider is shipped or authorized. The signed synthetic load gate is evidence about validation mechanics, not a trusted production publisher.

## Proposed ownership

IT owns the installed native binary, protected installation directory and independent trust policy; engineering owns the reviewed source, reproducible build manifest and qualification evidence. The plugin and administrative CLI share one explicit host service that resolves the trusted installed provider and binds an enrolled canonical root. Core and browser bundles never discover, download or load native code themselves. A Git-controlled note, vault configuration, external redline folder or local user setting must not select a native executable, signer or trust root.

| Boundary | Required evidence before activation |
| --- | --- |
| Build and publisher | Exact source commit, toolchain, artifact hash/size, platform/architecture, provider contract and independently trusted signature; approved release identity |
| Local installation | IT-approved local installation outside Git/vault/synced data; protected ancestor and file ACLs; no user-writable replacement or reparse/alias path; standard-user operation |
| Host compatibility | Actual supported Obsidian Electron and CLI Node versions/architecture, compatible Node-API and exact loaded artifact evidence; x64 first, others held |
| Workspace binding | Explicit enrolled vault UID, Git project/workspace identity, canonical root and native volume/directory identity; local supported filesystem and no sync/removable/network path unless separately qualified |
| Application operations | One host-owned port per exact bound root; distinct bindings for external storage; preserve independent authentication, scope, lease, retained intent, target persistence and recovery checks |
| Failure handling | Missing, stale, incompatible or untrusted provider means read-only/held; no fallback after provider refusal, no automatic repair, no silent publication |
| Update and revocation | IT installs a separately reviewed version with explicit source/artifact pins; close desktop before replacement; requalify supported host and roots; revoked/mismatched artifact holds |

## Verification sequence

1. Finish the native fixture matrix against the actual committed Core and shared writer, not a patched production implementation.
2. Implement a non-loading installation/manifest diagnostic, with an independently provisioned trust policy, after IT's installation/trust mechanism is established. Diagnostics never grant write authority.
3. Develop a bounded actual-root provider and host binding; independently review native path/handle identity, permissions, verify/load races and root enrollment. The current synthetic API must remain fixture-only.
4. Qualify ordinary engineering note persistence, managed binary and evidence creation, lease recovery, external redline roots, Git object/index publication and all route-specific guards. Current directory flush evidence alone is insufficient.
5. Exercise a standard-user actual desktop on supported local storage with intentional process interruption, stale/changed identity, unavailable provider, and machine interruption testing. Retain exact artifact/host/fixture evidence.
6. Only after all relevant acceptance and IT gates pass, approve a distribution and activation plan. Do not infer authorization from a successful provider probe.

Decisions still open: IT installation location/ACL policy, signing/publisher authority, supported Obsidian host version, storage eligibility, and release approval process. No credential, certificate, production path or real engineering data belongs in this public repository.

## Read-only candidate diagnostic

`scripts/windows-provider-diagnostic.mjs` now provides `inspectProviderCandidate({installationRoot,manifestBytes,signature,policy})` for development/IT review. It validates a distinct candidate-review-only canonical signed manifest, an independent caller-supplied Ed25519 public key and release/source/artifact/contract pins, fixed binary name, size/digest and observed file/ancestor identities. It reports the current Node/Electron platform separately. The result never verifies publisher authority, ACLs, supported storage or production readiness; even a valid result has `authorizesWrite:false`, `nativeLoaded:false`, `productionQualified:false`. No loading, installation, download, CLI auto-discovery or runtime packaging. The key and trusted installation mechanism remain IT decisions; do not derive them from candidate files or vault configuration. Use synthetic inert bytes for tests (no binary needed). Real artifact review records and keys stay in approved private channels. The diagnostic is an engineering review utility, not a substitute for the separate synthetic native load gate.

## Windows synthetic evidence (0.20.118)

Investigation run 50456319035 succeeded at 356e7cf05b7206f724cfd5f3c2458c6d6db53652 (paired application baseline 4a4350170ea6397bf03d86254b7b4625755af1ce; investigation-only changes). The exact same synthetic binary SHA-256 a4645a874e1354d80b24e323dcc37fcd57d10d46deb00ef71a56307d6e1931f1 passed Node-API/Core and Electron jobs. Six desktop writer cases, nine private-stage cases, ten lease cases and 31 ordinary database/lifecycle tests passed. The initial expanded fixture run failed because its wrong-size input correctly triggered the size guard before content comparison; corrected assertions independently test both. Evidence remains synthetic, no production or power-loss qualification. See https://github.com/spencerskelly/MDSE_Toolset/actions/runs/50456319035.

## Existing-root native implementation candidate (not installed)

A separate candidate under scripts/experimental/windows-actual-root now implements the narrow directory flush interface against ordinary existing local NTFS roots, not only a native-created fixture. The original synthetic addon and its signed synthetic load gate remain unchanged. The candidate exports root identity observation, explicit binding to an independently supplied native volume/file-ID pin, registration of newly created directories and synchronous flush. It holds checked ancestor handles without delete sharing during each flush, pins observed identities for the binding lifetime, refuses replacement/alias/reparse/remote/mounted-volume paths, and keeps separate binding objects for vault and external destinations. No native file creation, replacement or deletion API. Existing roots and first-observed child directories still require trusted cooperative storage; IT must exclude synced roots and independently approve installation and native pins. The adapter does not load a binary, authenticate an account or grant write authority.

The targeted Windows CI route builds this distinct candidate and exercises the actual committed Core writer, target persistence, retained transaction store and separate redline output root with disposable fixtures. It does not distribute the binary. It leaves the previous synthetic investigation and full qualification gates intact. Actual standard-user Obsidian, Electron loading of this distinct binary, enrollment, trusted loader and host wiring are still pending. Do not supply a root pin derived from the candidate's own observation as production authorization. No runtime/schema version change or production activation in this increment.

The first existing-root build (run 50590387022) failed at C++ compilation because the Node-API type-tag check omitted its expected tag argument. The source now passes the explicit binding tag. No Windows execution or qualification was established by the failed run; rerun only the dedicated existing-root candidate job. Separately, the redline desktop shell now uses the outer engineering mutation lease rather than a nested non-reentrant lease. This is independent of native provider activation.

## Scoped desktop host connection

The existing-root native candidate passed its corrected targeted Windows run 50593396308. Shared Core now has an explicit immutable host capability registry and a resolver. Workbench and Testbench route managed lease, retained journal and target writes through it, including distinct vault and redline-output scopes. An unbound Windows port refuses before lease acquisition; read-only diagnostics remain available. The targeted native fixture uses the same registry and exercises a real bound lease. The plugin field is intentionally unpopulated in ordinary builds: a trusted installed entrypoint must supply the independently approved native ports. No settings/global discovery, loader, production activation or release authorization. First observation of child directories still assumes cooperative storage. Admin deployment/enrollment/private stage and local-only settings/cache/database routes still require integration and qualification.
