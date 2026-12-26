# Document Management (DOC and shared collection)

Status: owner-approved direction; **0.20.156 association and draft-planning increment**, not operational release/retirement authority. No new document store or flow ID. See [collection](Collect_Engineering_Data.md), [storage authority](../../STORAGE_AUTHORITY_AND_AI.md), [discovery](../../DOCUMENT_DISCOVERY_AND_LINKING.md), and the experimental private register.

## Agreed choices

- Independent document work does not require an ECO; an ECO is required when the work affects a controlled engineering design/baseline. An ECO choice in a flow is intent, not approval.
- Normal drafts remain with their document owner in SharePoint or PDM. Released CAD and drawings remain in PDM; link in place by configured root and exact version. Do not copy proprietary files into source or extend access.
- Register discovery separately from verified bytes, applicable identity, approved revision, and stakeholder issue. The experimental append-only register remains the future common authority; integrate its existing event semantics rather than adding a competing register.
- Bulk inventory and recommendations are read-only; consolidation only after owner/custodian/IT approval, effective permission checks, replacement link/readback verification and recovery checkpoint. No automatic delete/move/overwrite/change ACL. Archive is a location disposition, not obsolete lifecycle; two-year inactivity requires actual last-open evidence.
- Missing source acquisition is engineer-directed, optionally private AI assisted. No autonomous retrieval, publication or engineering writes.
- Revision-controlled exact CL1 drawings may be displayed inline; specification-controlled parts have supporting document hyperlinks only. Control method is sourced from the master, exact revision from the selected definition. Missing/Review/ambiguous control or mismatched revision is link-only; legacy notes and historical references retained.
- Each existing manufacturer and exact ordering-code pair on a purchased part should have at least one reviewed applicable supporting document. A single document may support any number of pairs and engineering elements; do not duplicate bytes. Filename or internal PN association alone does not prove manufacturer applicability. Do not invent manufacturer numbers or conflate identical order codes from different manufacturers. Missing applicability is an enrichment finding, not an import or release assertion.

## User path

| Activity | Classification | Outcome |
|---|---|---|
| Find/open | V | Mapped source search and source inspection without a flow or write. |
| Select element / document / ECO | C for work; S official PN/CL1/UID | Exact target; inspect note in new tab, where-used and BOM when applicable. |
| Associate source | C when adding; S fingerprint | Select exact file, inspect identity and applicability, choose zero or more existing manufacturer/ordering-code pairs, confirm and guarded add. No implicit current designation or content copying. |
| Coverage review | S/V | Show recorded explicit supporting associations per pair and gaps. Legacy filename matches and generic links do not count. Coverage is not a live source/approval check. |
| Request or start DOC | C reason / target; K timing/ECO; S original request | Same flow identity. Preserve requester intent separately; editable reason, scope and planned documents. |
| Locate and plan | C scope and proposed action; S recorded links | Existing DOC fields record impact and change intent. Search missing sources separately; no automatic completeness or source release claim. |
| Draft and review | C document owner and draft location; K release path | Work in approved PDM/SharePoint. Record responsible owner, exact draft/evidence, change summary and timing. No auto-create or publication. |
| Issue / retire | C independent authorized review and exact original/published witness | Future controlled provider integration; no operational lifecycle mutation from current DOC completion. |
| Inventory | V; S bounded fingerprint | Exact bytes vs filenames/revisions; report only, protect restricted/official/issued/unknown sources. |
| Staged PN | V | Future pre-note source collection against exact staged PN and BOM witness; no creation or promotion until classification/identity reconcile. |
| Optional AI parameter extraction | V | Reuse existing private request/manifest/evidence package and review return. Only eligible unassigned scalar leaf CL1 additions via guarded writer. |

## Current field/selection map

C = critical (existing required gate); K = conditional; V = value-add; S = automatic. Request reason/urgency critical; intended PN/rev, document description/location, timing and recipient optional requester assertions. Existing request-specific reason and timing fields seed compatible editable values.

- Driving reason: reason type and reason statement C; source reference V; ECO choice and number K (new DOC defaults Standalone, historic records preserved); raised by V. ECO owner authorizes baseline changes.
- Find documentation: recorded links and planned update/retire count S; target title S; documentation owner V in existing form, required by document release policy, not enforced as release gate.
- Existing document rows: document, type, revision, location and action K when planning each; action blank/No change/Update/Retire/Not sure. Change reason and timing C (before/at/after release or independent document release).
- New/revised rows: name, type, New/Revise, owner, change summary K; actual permitted choices in generated guide. Draft location and release path C; reviewer notes V. Release path ECO or independent; no authorized issuance/retirement.
- Association: source kind drawing/datasheet/document; root scope kind/all; query and optional existing manufacturer ordering code; exact source selection C; pair checkboxes optional per source, none preselected; choosing none records generic evidence only. Source hash/size/date and existing identity S; approval of explicit pairs C when used. Scope warnings and missing support V. Removing reference does not delete bytes.
- All stored IDs and section keys retained, old values preserved. Existing DOC remains a planning form rather than a qualified lifecycle, register or deletion workflow; future work must preserve hashes, source evidence, approval and recovery boundaries.

## Acceptance

Check specification/review/unknown link-only, exact matching revision-controlled inline only, missing/mismatched/changed sources held, no path-specific absolute links. Native Obsidian exclamation embeds are suitable for local attachments but not portable verified external PDM/SharePoint references; use the existing guarded inline drawing renderer for mapped files instead of generating machine-specific exclamation embeds or copying files. Existing user-authored markdown is not rewritten.

Verify manufacturer pair exactness including same ordering code from two manufacturers, shared document across multiple pairs/notes, unchanged re-association, legacy unconfirmed coverage, source changed at same path, malformed/forged applicability, source locator and no hash-only alternate root fallback. Test existing redline, collection, flow and managed document behavior. Pin actual source paths, preserve original content and existing approvals; actual Windows/Obsidian, ACL, qualified publication/register integration and staged PN workflow remain open.


### Shared path execution (0.20.157 candidate)

Git stores logical source identity only. PDM and SharePoint remain source authorities; each user maps the same logical root ID and relative folder boundary to their own local drive/synced folder. Live verified bytes are required to open or render a registered reference; no offline-cache fallback or hash-only alternate path. Read-only per-PC audit is available in settings and command palette; access issues are not permission to copy or change the source. Legacy hash-only page links require a unique recorded identity, and newly copied links include the source locator. Native file-provider acceptance is pending.
