# Document associations and manufacturer applicability (0.20.157)

Read-only find/open does not create a work record. Use the selected note Workbench document context or the existing Find and add action; for multi-element evidence search use Workspace → Collect engineering data. Open the element in a new tab or inspect BOM and where-used without leaving the task.

## Find and add

- Kind: **Drawings / Datasheets / Documents**. Supporting datasheets and documents are normal hyperlinks; only exact revision-controlled drawings display inline. Other/unknown/review drawing references remain links, not released drawings.
- Scope: **Folders of this kind / All folders**. Search by PN or manually type filename/path words; optional **Search by manufacturer PN…** choices come from the note's exact existing manufacturer/ordering-code pairs; select a pair to search its code as a datasheet. Change kind as needed.
- **Search** / **Rescan folders** / **Show more**: inspect matches; see limits or root errors. **Open source** opens the candidate in its owning application for inspection. Do not treat filename match as applicability.
- **Manufacturer document coverage** appears when the note has ordering codes. Each exact pair with no explicitly reviewed supporting document is a gap; previous generic links remain intact. Recorded coverage does not establish live accessibility, current version or approved alternate status.
- In a supporting document result expand **Manufacturer applicability (optional)**. Select any existing exact pairs supported by the actual document. Default: none (generic link). If already associated, select additional applicable pairs to extend the same unchanged content reference, not another copy. Confirm the exact selected pairs in **Add / review applicability**; review before change, and verify the resulting note. Missing or changed source, changed note, unrecognized pair, or same path/different bytes holds; resolve exact version without overwriting.
- **Link redline to baseline** belongs to redline evidence, never manufacturer evidence or a released drawing. See Redline guide.
- Close/cancel leaves the note unchanged until the explicit add. Guarded undo when offered reverses the note reference only; removing a reference never deletes the file.

## Collection

See Collect engineering data. Search scope as listed there; **Manufacturer evidence gaps** shows at most the first 100 missing pairs. Inspect each candidate; for a supporting document choose explicit manufacturer applicability checkboxes, then select the link, preview, check exact inspected link approval and apply. Default no manufacturer applicability. Use Find and add to extend an existing association. A shared datasheet can apply to multiple PNs or pairs without copying. Do not select a manufacturer code based on similarity, an assumed suffix or an unreviewed alternate.

## Opening and document work

New links include a normal **Open source** hyperlink with exact logical root, relative path and hash. A supporting-document block also provides **Open supporting document**; verified-open requires the mapped source and original bytes (max 25 MiB); unavailable/changed files need review. No alternate location is silently substituted. Revision-controlled drawing inline display uses the guarded plugin renderer, not a workstation-specific native embed. Existing user-authored embeds remain untouched. No new automatic source copies, deletes or releases. Actual desktop verification pending.

Create/revise/retire planning uses the DOC guide. Standalone documentation is independent of ECO unless it changes an engineering baseline; approval and publication remain separate. Inventory and duplicates remain read-only; no move or deletion. Missing source acquisition and AI are engineer-directed; staged-not-yet-created items and controlled register integration remain future increments.


## Different computers, same source

Use IT's shared root names and exact folder boundaries. For example, both `C:\Users\EngineerA\PDM\Drawings` and `P:\Drawings` may map to `pdm-drawings` if they represent the same PDM folder. The vault records only `pdm-drawings:Released/12345678 A.pdf` plus its identity; another user can open the same version from their own approved mapping. SharePoint synced folders use the same principle. No provider credentials or absolute workstation paths belong in notes.

Open **Settings → MDSE Workbench → External file folders → Verify shared document references** (or command palette **Verify shared document references on this computer**). Choose All roots or one root; select Verify selected roots. A read-only audit counts distinct recorded identities and lists every non-verified result. Verified means the live bytes match; unmapped means configure the root; missing means check folder/file and connectivity; changed means do not overwrite the recorded reference; held means check permissions, provider safety, recorded identity or 25 MiB limit. Rerun after correcting mappings. The check assesses this computer only and does not grant access. Existing native embeds and ordinary manually-authored links are not part of the managed-reference audit.
