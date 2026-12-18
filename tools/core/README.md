# core

The one implementation of the MDSE model contract. Every tool that reads or writes a note calls this library; none re-implement it (ARCHITECTURE.md, shared contract 3).

**Rules:** RULESET.md section MOD.

## Owns

- Note parsing and serialization: frontmatter keys and order, user zone, `## Source: EA`, `## SysML v2` (last, one fenced block).
- Note validation against `governance/schemas/element-types.yaml` (via `src/classes.json`).
- Replacing the SysML block while returning everything above it byte-for-byte.
- `mergeNote` (ADR-V2-07 behaviour) is carried but no tool calls it: the Importer merges with `tools/importer/src/merge.ts` under the approval-only rules. Remove it or port it with the TypeScript port.
- ZIP writing (stored, no compression) for the new-vault output.

- The local operational database layer (`src/mdse_db.ts`, D-0170): open, migrate and export a SQLite file through the vendored sql.js; `saveDbFile` writes it through the host one save at a time and counts it saved only once the write succeeded (ADP-004); tables are rebuilt from vault files except those a tool marks kept. `src/sqljs_node.ts` loads the engine under Node for tests. Vendored libraries and their hashes: `vendor/README.md`.

## Does not own

UI, file-system access, network, plugin APIs. Inputs and outputs are strings and bytes.

## State

| Part | State | Evidence |
|---|---|---|
| `src/mdse_core.js` | Carried, working, **JavaScript** | 13 unit tests (`test/`), cross-checked against the Python oracle on 20 mutated notes |
| `src/classes.json` | Generated from `element-types.yaml` | `testing/oracles/test_core_crosscheck.py` fails if stale |
| TypeScript port | Not started | First task (GOV-002) |
| UID/id allocation, flag callouts, changelog model | Not built | Needed for importer M2 |

## Run

```bash
npm run test:core        # unit tests
npm run test:oracles     # cross-checks with testing/oracles/mdse_note_format.py
```

## Next

1. Port to TypeScript (`src/*.ts`, extend `../../tsconfig.base.json`), keeping the existing tests green and the importer build working.
2. Remove the unused `mergeNote`, or move the Importer's merge here if a second tool needs it.
3. Add UID/id allocation (MOD, Identity), flag callout read/write (MOD, Flags) and the changelog entry model.
