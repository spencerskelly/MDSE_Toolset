# Toolset deployment and activation

Use an independently approved, trusted toolset checkout and Node 22+. The complete Base Vault lock now includes Testbench, Workbench, Bootstrap and the pinned third-party plugins. Build the candidate once before distribution with `npm run build`; the deployment command checks Workbench and Testbench artifacts against the source build. This is not signature verification or release qualification.

## Engineer preparation

Save local Workbench drafts and Testbench runs using their explicit save actions. Close Obsidian and stop every other vault writer and Git/sync process. The command does not prove applications are closed or authenticate the actor or approval ticket. A Git vault needs valid local enrollment, no active Git operation or unresolved journals, and ignored/untracked private evidence. Non-Git initialized legacy vaults can use the offline route. New/uninitialized vault creation stays in Importer.

The existing planner retains old copies under `99_System/11_Import/Update .../Replaced/` and a Vault Update report. For Git vaults the administrator must ensure these specific update backup/report paths are ignored and untracked before preview (for example approved local Git exclude patterns `99_System/11_Import/Update */` and `99_System/11_Import/Vault Update *.md`). The journal and lease under .mdse must also be ignored and untracked. Do not commit the retained copies.

## Update

From the approved toolset checkout, save the preview outside the vault:

```sh
npm run --silent toolset:deploy -- preview "/path/to/vault" update admin-code ADMIN-123 > update-plan.json
node scripts/vault-checkpoint.mjs create "/path/to/vault" "/approved/backup/new-update-checkpoint" --closed
npm run --silent toolset:deploy -- apply "/path/to/vault" update-plan.json admin-code ADMIN-123 --closed --backup "/approved/backup/new-update-checkpoint"
```

Review the plan before apply. Exact target fingerprints, root identity, actor, approval reference, release fingerprint, installed/shipped version rows and change scope must match. Update only the controlled schema/template/instruction tree, plugin build files, lock and release/schema fields in the existing vault identity. No seed/example notes, per-user plugin data.json, draft/run database, engineering data, Git refs, or deletion. Downgrades and malformed installed manifests are held. Backups and intent are retained before changes, file and directory durability and readback required. Interrupted updates remain held; do not retry or delete evidence. Native Windows durability limitations may block Apply.

## Activation (separate decision)

After the update verifies, with Obsidian still closed, prepare a second plan:

```sh
npm run --silent toolset:deploy -- preview "/path/to/vault" activate admin-code ADMIN-124 > activation-plan.json
node scripts/vault-checkpoint.mjs create "/path/to/vault" "/approved/backup/new-activation-checkpoint" --closed
npm run --silent toolset:deploy -- apply "/path/to/vault" activation-plan.json admin-code ADMIN-124 --closed --backup "/approved/backup/new-activation-checkpoint"
```

Activation verifies the installed controlled release is already current, then adds missing locked IDs to community-plugins.json, retaining other entries. It does not load executable code, disable unrelated plugins, change core plugin states, reapply governed settings or restart Obsidian. Reopen the vault only after the administrator verifies the result and follows the existing trust policy. Use Bootstrap's **Toolset versions and activation status** to see locked/disk/loaded versions, enabled state, file hash matches, core settings gaps and deployment evidence. Startup now inspects only; legacy Check and repair remains explicitly invoked and managed repair remains blocked. Manually resolve remaining settings/trust/core activation through the approved process. No remote update feed; availability is compared to the supplied build.

No live vault is changed by building the candidate. The host requires independent operator writer exclusion, lacks authenticated approvals and has no automatic rollback/replay. Native journal recovery for interrupted deployment is a separate administrative process. Do not distribute candidate artifacts as production until qualified.


## Pilot continuity requirement

Before adopting a build, apply its reviewed update to a separate complete snapshot of a populated pilot vault and prove prior work reopens, including hidden local databases, settings, redlines and evidence. See [Pilot upgrade continuity](PILOT_UPGRADE_CONTINUITY.md). Preserve ongoing working vaults and matching prior tool packages; no fresh Base Vault over existing work. Incompatible schema/data migrations require independent review; a failed native gate is not permission to bypass it.

## Complete private checkpoint required before offline Apply

The new `vault-checkpoint.mjs` captures every regular file and empty directory in the closed vault, including hidden Git metadata, local databases, settings, drafts, pending evidence and untracked content. It verifies the copied inventory and SHA-256 against a fresh source scan. Offline deployment refuses a missing, stale or tampered checkpoint and verifies existing non-deployment data before writing completion. No overwrite or deletion, no link following, no linked worktree or alternate object store. Restore to a new directory with `node scripts/vault-checkpoint.mjs restore <backup> <new-folder>`; do not overlay or open a restored managed clone until enrollment and identity are reviewed. Checkpoints contain private engineering data and possibly private Git configuration; store outside the vault and public repo in IT-approved protected backup storage. External SharePoint files, data stored outside the vault, unsaved memory, OS ACLs, timestamps, alternate streams and power-loss durability are not included or proven. Back them up separately with IT. No automatic rollback. Normal tool updates never migrate model semantics; an incompatible schema holds.

On Windows specify full canonical local paths for the vault, checkpoint parent and restore parent. Do not use abbreviated DOS 8.3 paths (for example `RUNNER~1`), mapped aliases, junctions or symbolic links. The checkpoint rejects path aliases by design. The Windows package test uses the actual path reported by `fs.realpathSync.native` for its disposable fixture.
