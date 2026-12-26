# Collect engineering data — optional evidence and parameter enrichment

## Start and choose scope

Open Workbench → Workspace → Collect engineering data (or **Collect documents and parameters for BOM items** after verified BOM apply). Use approved mapped external roots; verify the actual PN/revision and manufacturer ordering code. This is a separate additive collection process, not a stored Workbench request flow, a release, or an autonomous AI agent.

| Choice / control | Options and action |
| --- | --- |
| Scope | **One exact element**: select one concrete PN note. **Exact assembly/product and descendants**: collect the actual contained structure. **All concrete PN notes**: broad scope; narrow as needed. **Last applied BOM items**: only when available after a verified apply. |
| Target | Find PN, revision or title; select one live search result for element or descendants. Open contextual note, BOM or where-used. |
| Load / refresh scope | Re-read current vault, inspect scope findings. Refresh resets document selections; do not assume stale choices are retained. |

## 1. Find and associate evidence

- **Find documents in scope** reads the authorized mapped document inventory, not the internet. Drawing, datasheet and document candidates depend on real configured locations. Filename matches are suggestions; never link solely because a name looks similar.
- **Previous / Next** pages through results (50 per page). Check/uncheck each proposed association (up to 100 per review). **Inspect source / element** → **Open source in default app** and contextual note tools to verify identity, revision, exact ordering code and applicability.
- **Inspect source / element** also offers unchecked manufacturer/ordering-code applicability choices on supporting documents. Select each existing pair the source explicitly supports; leave blank for a generic association. The scope shows pairs with no explicitly reviewed supporting links (not live verification). Use the manual Find and add route to extend an existing unchanged reference.
- **Preview selected links** fingerprints exact source bytes. Inspect note path, logical root, file, size and SHA-256. If missing, ambiguous, conflicting, unauthorized or wrong revision, leave the item unselected and retain finding.
- Check **I inspected document identity, revision and applicability; approve these exact additive links** only after verification. **Apply approved document links** rechecks and verifies additions. No copies, moves, replacement, deletion or release of sources.

## 2. Prepare private AI evidence

| Control | Choices and action |
| --- | --- |
| Filter scope by PN or title; Previous / Next | Dynamic list of exact notes; view unassigned/modeled parameter counts and issues. |
| Linked evidence | Check/uncheck exact linked fingerprinted documents; held associations cannot be selected. Limit: 20 parts and 100 associations. |
| Workspace Location Manager JSON | Select current approved location map (max 1 MiB). Do not invent roots or send credentials. |
| Preview private evidence | Verify bytes and inspect manifest. Confirm private handling checkbox, then Export verified private AI evidence ZIP. |
| Export request JSON (Importer fallback) | Use when native capture unavailable. Supply request to matching Importer with approved mapped evidence locations. Require verified evidence ZIP before AI review. |

Extract `Part_Refresh_Private_AI_Evidence.zip`. In your approved private AI account supply **AI_REVIEW_INSTRUCTIONS.txt**, **Part_Refresh_Request.json**, **Evidence_Manifest.json**, and precisely the original captured **Evidence/** files. Ask AI to follow the embedded instructions, inspect the actual cited source, report holds rather than guesses, and return **Part_Refresh_Proposals.json**. Do not send the whole vault or additional unauthorized documents. Keep original files unchanged and private. No AI output is authoritative by itself.

## 3. Review returned AI proposals and decide

1. Select **Original request**, **Original evidence manifest**, **Returned AI proposal JSON**, and all original unique **Extracted Evidence files**. Select **Review exact evidence and proposals**.
2. Inspect each proposal: current and proposed values, units, exact source/locator/hash, conditions, confidence and rationale. Select/unselect **Select proposed parameter** only for eligible rows; held rows cannot be applied. Missing evidence, existing-value conflicts, unmodeled fields, complex/conditional values, and non-eligible lifecycle/identity are held. Do not reinterpret a held value as a new fact.
3. Check **I inspected the cited source passages, values, units and applicability for each selected proposal**. Select **Prepare selected reviewed values**. This prepares the exact intended additions, not a write.
4. Inspect resulting rows. Optional **Save reviewed handoff JSON**; then check **Approve these exact additions (not release or publication)** and select **Apply approved values**. The guarded writer revalidates the current note and evidence. Only eligible unassigned inherited canonical scalar values on authoritative draft/development CL1 leaf notes can apply.
5. Inspect verification and refresh the scope. If offered, **Undo this verified transaction** → confirm reversal of the exact unchanged postimage; stale postimage holds. Do not blindly retry a failed or interrupted action.

Stop after you have the data needed. No document discovery/handoff or AI parameter extraction is required to complete a verified BOM. Document register, deduplication, document acquisition from outside mapped roots, archive/retirement, and broader field changes remain separate workflows requiring review.
