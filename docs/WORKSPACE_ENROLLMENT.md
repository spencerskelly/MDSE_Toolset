# Workspace enrollment — candidate contract

A vault with a Git marker or an explicit shared enrollment policy must not silently become a legacy writable workspace when its local coordination marker disappears.

## Records

Shared administrative configuration, at the vault root: `.mdse-workspace.json`:

```json
{"schema":1,"mode":"managed","vaultUid":"20261207000000000aaaaaaaaaaaaa","enrollmentId":"enrollment-000001"}
```

The local per-worktree marker is `.mdse/workspace-coordination.json`:

```json
{"schema":2,"mode":"managed","vaultUid":"20261207000000000aaaaaaaaaaaaa","enrollmentId":"enrollment-000001"}
```

Both examples are synthetic. The actual UID must match the single canonical `vault_uid:` in `.vault.yaml`. Use an independently assigned enrollment ID; all clones of the same approved shared policy use that ID. Local marker and leases stay ignored and untracked. The shared policy must be distributed through a separately reviewed administrative baseline, not ordinary engineering publication scope. Do not place credentials in either record.

## Migration

Existing schema-1 markers remain accepted when the shared policy is absent. Non-Git unmarked vaults retain legacy compatibility during transition. A Git-backed vault without its marker is held, including a linked worktree. A schema-2 marker without its policy is held, as is a policy without the matching local marker. Do not remove the marker, fabricate a replacement, or change the UID to bypass a hold. Browser direct Apply/deployment and Bootstrap repair do not provide enrollment or upgrade authority.

## Administrative enrollment command

Use the candidate repository with Node 22 or newer. First have the administrator create and separately approve the shared policy shown above, commit it with the correct vault identity, and distribute the approved baseline. Close Obsidian and stop all external Git/sync/editing processes for the target vault. Independently verify the compatible installed builds. The command never writes shared policy or Git refs, and does not authenticate the stated actor or approval reference.

From the toolset repository (save the preview outside the target vault):

```sh
npm run --silent workspace:enroll -- preview "/path/to/vault" admin-code ADMIN-123 > enrollment-plan.json
# Independently review the exact plan and retain it with the approval.
npm run --silent workspace:enroll -- apply "/path/to/vault" enrollment-plan.json admin-code ADMIN-123
npm run --silent workspace:enroll -- inspect "/path/to/vault"
```

The plan binds the canonical root and filesystem identity, committed Git HEAD, vault identity hash, exact policy and before/after marker bytes, actor and external approval reference. Apply requires exact unchanged preview, no unresolved other journals, ignored/untracked private evidence, no active Git operation, and directory durability. It acquires the shared exclusive cooperative lease, records the intent, provisions or replaces the local marker (retaining the schema-1 original in the intent), and verifies readback before recording the receipt.

If interrupted, inspect the private journal. If the exact approved marker is already applied and the original policy and Git baseline are unchanged, an administrator can record reviewed completion without modifying the marker:

```sh
npm run --silent workspace:enroll -- review "/path/to/vault" > enrollment-review.json
npm run --silent workspace:enroll -- reconcile "/path/to/vault" enrollment-review.json reviewer-code ADMIN-124
```

Missing/partial marker, incomplete intent, staging file or changed policy/HEAD remain held for manual administrative investigation. No automatic replay, rollback or lock removal; no replacement of existing schema-2 records. This is a single local enrollment journal; re-enrollment after a later administrative policy change needs a separately designed migration protocol. Use disposable test workspaces only until the acceptance gates are closed.

Local database checkpoint operations use the separate draft route, not a governed transaction exemption. They honor the common lease when managed evidence or Git metadata is present. Existing local DB snapshot checks and platform restrictions remain. Read-only history and integrity inspection do not authorize writes.

## Limits

This is an on-disk consistency contract, not authenticated enrollment or independent host attestation. Simultaneous removal of all policy, marker and Git evidence can still hide prior enrollment; noncooperating editors, older clients and external Git processes are not excluded. Root identity is canonical path, not a hardware-bound identity. Enrollment changes detected after a write are reported as held, not rolled back. New managed deployment/Bootstrap activation and Windows durability still need qualification.
