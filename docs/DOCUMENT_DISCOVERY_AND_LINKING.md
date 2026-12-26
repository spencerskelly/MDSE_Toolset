# Vault-wide document discovery and linking

Status: 2026-11-30 **source-level internal testing candidate**. Workbench has three scan commands with filename matching and preview/apply/undo. Generated bundled artifacts and full staging acceptance are pending. This specification also tracks future work (incremental scan, persistent registry, review classifications), which is not implemented.
Applies to MDSE Workbench and vault document ingestion. Supersedes the one-at-a-time-only user experience of D-0173 without changing the external-file ownership rule.

## Goal

At the beginning of a Workbench session, index all supported drawings and engineering documents across the active vault and user-configured external roots. Resolve candidate associations with model/part/revision notes once, display matched documents contextually in the existing Workbench, and make a reviewed bulk-link action available. Do not repeatedly walk the same folders when each part note opens.

## Existing baseline and migration constraints

- `tools/workbench/src/ext_files.ts`: `ExtRoot`, `ExtEntry`, `findExtFiles`, `nameMatchesPn`, `revFromName`, `ExtRef` and `mdse-file` blocks.
- `tools/workbench/src/plugin.ts`: `walkExt` recurses configured external directories, and `extEntries` caches each root per session; `ExtFileModal` filters this cache for one selected note. This is **not** yet an indexed vault-wide matching/linking pass.
- D-0173: PDM/external files remain in their owning system; paths are relative to a named, per-computer configured root. Do not copy them automatically.
- Current `withExtRef` replaces a note's existing drawing reference. This behavior **must change** before bulk linking so separate drawings are preserved.

## Scope

1. Scan vault attachments and supported local folders (configured drawing, datasheet and general document roots) with one initialization scan per root. Exclude `.obsidian`, hidden files, temporary Office locks, generated caches, Git internals and unnecessary duplicates.
2. Supported initial files: PDF, common raster drawings, DOCX, XLSX, CSV and HTML, with configurable extension-to-type classification. The initial operation indexes filenames, paths, sizes and mtimes, **not full PDF/Office content**. Content extraction/search is a separate gated increment.
3. Build an in-memory `DocumentRegistry` keyed by stable document identity and indexes on part-family PN, full revision PN, filename token, type, source root and checksum (hash lazily at verification/link time, not full-hash 100k attachments on startup).
4. Enumerate relevant model notes once and produce document-to-note candidate relationships. Part family and revision note links are independent, optional and many-to-many; a part does not require an element, nor vice versa.
5. Display matched documents on the selected note in the same Workbench panel, not a new Workbench tab. Opening the document itself can open an artifact tab or external application consistent with existing UX.
6. Offer bulk review: `Matched`, `Review`, `Unmatched`, `Missing`, `Changed`. Support preview, Apply and Undo with existing transaction/stale-file checks. Missing information uses `Review` rather than silently filling fictitious values.
7. Record link provenance (source root, normalized relative path, document kind, match basis, detected revision, confidence category, reviewer, timestamp, checksum once verified). Do not duplicate model relationship authority in YAML.
8. Keep the manual Find and add action as an override for ambiguous or exceptional cases.

## Matching precedence

- Explicit governed metadata/document number + exact revision identity: candidate for automatic association when unique.
- Exact part number + explicitly parsed revision (e.g. `5913495E`): suggest revision note and family note as separate links where policy requires; do not infer release/effectivity.
- Exact family PN bounded by filename separator (e.g. `5913495-01.pdf`): candidate for family note; `-01` may mean a document subtype, **not** automatically revision.
- Human-readable suffix and document type tokens (`-xx`, `schematic`, `assembly`, etc.): supporting ranking hints only; never sufficient for an authoritative link.
- Ambiguous PN prefixes, collisions, missing revision, multiple possible owners or different document hashes sharing a title: `Review`.
- No confident model match: `Unmatched` without deleting, inventing or changing model notes.

## Index lifecycle and scale

- Initialize once per vault open after the note index is ready, reporting progress and allowing cancellation. Do not block the Workbench's usability while scanning.
- Fast repeat start from a persisted local inventory (cache is **not** authority); validate source roots against file stats and per-folder change indicators where available.
- Incrementally update vault files on Obsidian create/modify/rename/delete events, and external roots on explicit Rescan (filesystem watching may be added with debouncing). Unknown/disconnected external roots retain references with `Missing/Unavailable` status rather than dropping links.
- Deduplicate by normalized root + relative path for inventory, optional checksum for identical content; retain distinct locations and distinct versions as evidence.
- A single external root's existing 200k-file cap must be signaled as incomplete; do not represent partial scans as complete.
- Persist no local absolute machine-specific paths in note records; per-computer root mapping remains in settings.
- Avoid repeated directory enumeration and repeated hashing during note selection. Target acceptance: 100k indexed files and 100k model notes without blocking UI; benchmark and set performance budgets from staging measurements.

## Proposed interfaces

```ts
type DocumentCandidate = {
  documentId: string;
  kind: "drawing" | "datasheet" | "document";
  root: string; relativePath: string;
  partNumber?: string; partRevision?: string;
  size: number; mtime: number; sha256?: string;
  matchState: "matched" | "review" | "unmatched";
  matchBasis: string[];
  candidateNotePaths: string[];
};
type RegistryState = {
  scanStatus: "not-started" | "scanning" | "complete" | "partial" | "failed";
  indexedDocuments: number;
  matched: number; review: number; unmatched: number;
  lastScanAt?: string;
};
```

## Write behavior

- Preserve all distinct drawing links; replace only a link with the **same document identity** when updating its metadata; do not replace the whole drawing section.
- Compute a proposed delta for each note. Apply only after preview and approval; idempotent re-scan/relink produces zero writes and no changelog.
- Check against current note contents, paths and file fingerprints immediately before Apply; reject stale writes with an actionable review result. Offer Undo.
- No document-content import, no PDM lifecycle determination and no release-state assertion from filename alone.
- Follow vault source-of-truth conventions: `mdse-file` references are external document evidence; SysML relations stay in SysML v2 text.

## Acceptance tests

1. A vault drawing is detected without configuring an external folder.
2. Two valid drawings for one part remain separate, visible links after bulk Apply.
3. `5913495E.pdf` proposes a revision relationship; `5913495-01.pdf` does not automatically claim revision `01`.
4. `5913495` never matches `59134950.pdf` by substring.
5. A drawing in PDM export remains in place, linked through named root + relative path.
6. Duplicate paths/identical bytes are not double-added; distinct revised files are retained.
7. Ambiguous filename matching is `Review`, never silently auto-linked.
8. Rescanning unchanged folders does not rewrite notes or create changelogs.
9. A renamed, moved, inaccessible or modified file is reported; linked references are not silently removed.
10. Bulk preview/Apply/Undo respects note stale-file checks and preserves unrelated content.
11. Documents surface in the current Workbench context; the navigation panel remains where the engineer is working.
12. Scan limits, cancellation, missing roots and unreadable folders are visibly reported; no false all-clear.

## Implementation sequence

1. Add registry/index abstraction and Obsidian vault attachment provider; test parsing and identity cases.
2. Add startup and refresh orchestration, local cache and progress status; test large fixtures.
3. Add candidate matcher and review UI; test ambiguous matches.
4. Change drawing-link replacement semantics to identity-based multiple links; add bulk transaction, idempotency and Undo tests.
5. Connect Workbench document view and manual Find and add to the same registry; run staging acceptance before release.

Do not mark this feature released until runtime integration and tests pass.

## Current source-level commands (candidate)

- **Scan drawings and documents — entire vault**: configured external folders and vault attachments, links proposed for governed part notes.
- **Scan drawings and documents — current part**: selected part or part-revision note only.
- **Scan drawings and documents — parts in current ECO**: explicitly referenced note links or part-number tokens, avoiding unrelated revision notes.

Master notes (no revision) receive matching master and revision-specific documents; revision notes receive only filenames identified with that exact revision. Manufacturer part-number aliases are searched when present in frontmatter. A preview is shown before bulk Apply. Repeating a scan avoids duplicating an unchanged reference. No full-text PDF search is included. Existing external reference behavior remains machine-root based.

**Required to test in Obsidian:** from a fresh clone run `npm ci && npm run build` and install the resulting Workbench candidate in a disposable vault. Check repository CI, especially generated artifact freshness, before considering a controlled update. This is not a production release.


## Redline working copy — 0.20.69 candidate

Owner direction 2026-12-09: select the element/revision in Workbench, start the Redline flow, choose an existing linked baseline drawing under Make the markup copy, then Create vault redline copy. Initial bytes copied unchanged, destination Redlines/<revision-note-UID>/<flow-GUID>/<source-identity-hash>-REDLINE.<ext>. Embed and provenance are added to that exact revision note, not the master or a newer revision. Author can open working copy using the OS default app and edit/save in place. PDF/PNG/JPEG only, up to 25 MiB. Initial file and hash retained in existing private binary transaction evidence; separate note transaction preserves original and other links. An edited working copy is expected to differ from original hash; do not designate it current. If binary succeeds but association fails, preserve it and report path; automatic replay/recovery disabled. One drawing per flow; missing, changed, unsupported or ambiguous source held. No page-level redline stamp or built-in annotation editor; use an installed editor that saves into the vault. First implementation explicitly limited to standalone desktop evaluation; managed/Git-backed creation rejected without any downgrade. No automatic release, effectivity, publication, or approval. CI and actual Obsidian editing/reopen acceptance pending.

## Workbench engineering collection (0.20.153)

Use Workspace > Collect engineering data for reviewed per-association links on authoritative, unique model notes (including classified Structures). Scope can be current part, exact structure, whole vault or last verified BOM. Internal PN/revision and vendor ordering-code candidates are distinguished, existing references retained; inspect document contents before confirming. The exact physical fingerprint is rechecked during guarded application. Optional evidence ZIP uses supported fingerprinted linked sources and the current location map; private request/manifest and evidence are retained for review. No autonomous retrieval or designation of released/current sources. See [collection workflow](product-definition/workflows/Collect_Engineering_Data.md).


## Owner-reviewed document management increment (0.20.156)

See [Document Management](product-definition/workflows/Document_Management.md). New references include portable root/path/hash hyperlinks. Supporting documents are link-only; inline drawing display requires revision control plus an exact applicable CL1. Explicit manufacturer/ordering-code applicability is additive per source; same bytes may be linked to multiple notes/pairs. Legacy links remain readable and do not assert manufacturer coverage. This is not a register migration, provider publication or file cleanup authorization.
