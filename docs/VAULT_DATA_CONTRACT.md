# MDSE vault data contract

Version: `mdse-vault/0.1` · exchange format `mdse-exchange` 1

This contract says what another tool, another team or a next-generation MDSE vault may rely on in an MDSE vault, and how data moves in and out. It is written for people who build converters and for AI agents (Rovo, Claude) reading a vault or an exchange package. This is the detailed exchange and compatibility contract referenced by the Product Definition. Machine-readable schema and migration contracts define precise semantics; resolve conflicts through reviewed changes.

## 1. What is stable

| Part | Contract |
|---|---|
| `uid` | Permanent identity of a note. Never changes, never reused. Converters key on it. |
| `id` | Active legacy stored numbered identifier (`OBJ-00001`, `REQ-00012`). Unique in a vault. New disconnected claims are provisional until protected publication; established IDs cannot be silently reassigned or reused. Reviewed migration is separate. |
| `type`, `subtype` | Class of the note, from `tools/core/src/classes.json`. |
| Frontmatter properties | Keys and meanings in `governance/schemas/properties.json`. A key's meaning changes only with a schema version bump. |
| `## SysML v2` block | The authority for relationships. Typed usages (`part x : PKG::SYM`) and specialization (`:>`) name other notes by their `primarySymbol`. |
| YAML relationship fields | Readable copies of the SysML relationships (D-0108). On a note with a SysML block they are never the authority. |
| Text above the managed sections | Belongs to people. No tool rewrites it. |
| `## Source: EA` section | Written by the importer from the source (provenance). |
| Import receipts (`_ops/ImportReceipts/`) | Source identity, hash and outcome of each import. |

The active storage format remains `mdse-vault/0.1`. Exact PN and CL1 are concrete and immutable; UID remains permanent. An offline-only new numbered ID may be reconciled before protected publication against actual target reservations. The proposed escaped PN format is not deployed; no automatic schema relabeling. See the [product data contract](product-definition/05_Data_Contract.md) for definition and migration boundaries.

**Not part of the contract: folder placement.** Where a note sits (`BOM/Parts/Part/Mechanical/…`) is derived from its properties and the current placement rules (D-0208), and it can change between releases. A converter must find notes by `uid`, `type` and properties, never by path. BOM citation filenames remain unique; moves require reviewed link/path reconciliation and must not change UID, PN, revision or semantic relationships.

## 2. Schema version

`.vault.yaml` carries `schema: mdse-vault/<major>.<minor>` and `mdse_release`.

- **Minor bump** (0.1 → 0.2): additive only. A new optional property, a new note type, a new folder. Older readers keep working.
- **Major bump** (0.x → 1.0, 1.x → 2.0): a property renamed or removed, a meaning changed, a required field added. Needs a migration step.
- Every bump has a reviewed contract change and an entry in the migration registry `tools/core/src/vault_migrations.ts`, even when the step changes nothing. The registry is the ordered list of steps from each schema version to the next.
- `0.1` is the schema as of toolset 0.20.95 (D-0208). Older vaults can also declare `0.1` while using earlier folder layouts. Preserve their UIDs, records, revision pins and relationships. Configuration deployment does not migrate model semantics or change the schema marker. A populated vault is never replaced merely because its layout differs; any required relocation or semantic migration needs a separately qualified, guarded plan and recovery evidence.

## 3. Exchange package (`<vault>-<date>.mdse.zip`)

One ZIP that holds the whole vault twice: byte-exact files for a lossless copy, and plain JSON/CSV for converters that do not read Markdown.

```
manifest.json        what the package is and what it holds
notes.jsonl          one governed note per line (JSON)
relationships.csv    one relationship per row
notes.csv            one note per row, every property a column (for Excel and Rovo)
CONTRACT.md          this page, as of the export
files/<vault path>   every shared vault file, byte for byte
```

### manifest.json

```json
{
  "format": "mdse-exchange",
  "formatVersion": 1,
  "vaultSchema": "mdse-vault/0.1",
  "mdseRelease": "0.20.96",
  "exportedAt": "2026-12-10T21:30:00",
  "exportedBy": "syntheticuser",
  "vaultUid": "…",
  "counts": { "notes": 0, "relationships": 0, "files": 0, "attachmentsListedOnly": 0, "bytes": 0 },
  "files": [ { "path": "BOM/Parts/Part/Mechanical/P1.md", "sha256": "…", "bytes": 812, "role": "note", "included": true } ],
  "notesSha256": "…",
  "excluded": [".git/", ".obsidian/", ".mdse/", ".trash/", "_ops/Transactions/", "99_System/22_Views/ (scratch views)", "OS leftovers"]
}
```

`role` is `note` (governed Markdown note), `markdown` (other Markdown), `config` (`.vault.yaml`, `.gitignore`, `99_System/`), `record` (`_ops/`) or `attachment` (any other file). An attachment left out of the ZIP (the export option "Include attachments" off) is still listed with its hash and `"included": false`.

Excluded: what the vault's `.gitignore` keeps on each machine (per-user state, local databases, private transaction evidence, scratch views, OS files), plus `.git/` and `.obsidian/` (the tool installation; the target vault has its own).

### notes.jsonl

```json
{"uid":"20261108100000000syntheticuser","id":"OBJ-00001","type":"Object","subtype":"part","status":"Draft","title":"P1","path":"BOM/Parts/Part/Standard Hardware/P1.md","properties":{"partNumber":"P1","bomCategory":"Screw","bomType":"Standard Hardware","tags":[]},"userText":"","sourceText":"- BOM Part Number: P1\n- Name: SCREW MACH 8-32","sysml":"package OBJ_00001 { … }","primarySymbol":"OBJ_00001::P_P1"}
```

- `properties`: every frontmatter key except `uid`, `id`, `type`, `subtype`, `status`. Values are strings, numbers, booleans or lists of strings as written.
- `userText`: the text between the title heading and the first managed section.
- `sourceText`: the body of `## Source: EA`, or null.
- `sysml`: the SysML v2 text inside the fenced block, or null.

### relationships.csv

`from_uid, from_id, kind, to_uid, to_id, to_symbol, label, via, detail`. `kind` is `hasPart`, `specializes`, `satisfies`, `verifies` and so on, as the Workbench shows them. `to_uid` is empty when the target is not in the vault; `to_symbol` keeps the name. `detail` carries usage attributes such as `line=3; childRevision=-A01`.

## 4. Bring-in (migrating into a vault)

The Importer's Maintenance step "Bring in an exchange package" reads a package and plans writes into the open vault. It follows the legacy intake contract (`MDSE_Legacy_Source_Intake`):

1. **Never overwrites, never deletes.** A file already in the vault is never replaced.
2. **Every entry gets an outcome**, and the counts add up to the package's counts:
   - `add`: the path is free and the note does not interfere; written. A note whose `id` is already taken in the vault by another note is renumbered to the next free id of its class, and every reference to it inside the package follows (the SysML package name is the id).
   - `same`: the vault already has it (same bytes at the path, the same `uid` with the same content elsewhere, or a notes-only note brought in earlier from the same package); nothing written.
   - `conflict`: written nowhere and listed with the reason: the path holds a different file; the `uid` is in the vault with different content; a part note with the same part number and revision is already in the vault (for example, re-imported from a BOM); or another note already uses the file name (links would become ambiguous). Where the vault already has the same part or note, references to it from the notes that do come in are pointed at the vault's note.
   - `skipped`: the target vault keeps its own configuration (`.vault.yaml`, `.gitignore`, `99_System/`) and records (`_ops/`), and an attachment the package lists without its bytes.
3. **Older schema**: migration steps from the registry run on the package's notes before planning. **Newer schema or unknown format**: refused; update the toolset first.
4. **A receipt** names the package (file name, SHA-256, format, source vault uid), every file written, every conflict and skip with its reason, and the count of each outcome.
5. **Bringing in the same package again changes nothing.**

### Notes-only packages (other teams)

A team that does not use MDSE can migrate in by writing `manifest.json` and `notes.jsonl` only, with no `files/` folder. Each line needs `type` and `title`; `uid`, `id`, `path`, `properties`, `userText` and `sysml` are optional. The importer:

- gives a note without `uid` a new uid (time + the person's author code) and a note without `id` the next free id of its class;
- writes it at `path` when given and safe, else at `Imported/<package name>/<type>/<title>.md`;
- writes the SysML text it was given as the note's `## SysML v2` block. It does not invent relationships. Relationships stay as the sending team wrote them, and the parser check reports any that do not resolve.

## 5. Migrating out (next-generation vault)

The exchange package is the hand-off. A next-generation tool reads `manifest.json` (check `vaultSchema`), `notes.jsonl` and `relationships.csv`; it does not need to parse Markdown or know the folder rules. The `files/` copy keeps everything a converter does not yet understand. When MDSE itself changes the schema, the migration registry carries existing vaults forward; when a new tool replaces MDSE, the package is its input.

## Not yet built

- "Upgrade vault": running the migration registry on a vault in place, including re-filing notes when placement rules change (BOM-041 keeps paths today). The registry exists; general in-place semantic migration remains deferred. A valid matching marker is required for configuration deployment. Do not substitute a new vault for an unqualified migration.
- Export of linked SharePoint documents' bytes (they are outside the vault; their references are exported).
- Packages above the ZIP32 limits (65,535 entries including folders, 4 GB). Large-vault support requires separate qualification.

## 6. Upgrade continuity and retained data

Toolset release and vault model schema are independent. An ordinary release upgrade must retain all existing engineering UIDs, revision pins, authoritative SysML, human text, import and release evidence, attachments, redlines, local drafts and test databases. Offline administrative deployment requires a separately stored complete byte checkpoint of the current closed vault and verifies existing non-deployment files before completion. An exchange package is NOT this checkpoint: it excludes local-only state, Git metadata and some records. A future schema change must have an explicit migration and independent populated-vault backup/restore and semantic validation; no schema relabel, fresh-vault replacement or silent reimport. External files and local data outside the vault need separate approved backup. Support for future incompatible schema migrations is a release obligation, not a claim that an in-place migration executor is already implemented.
