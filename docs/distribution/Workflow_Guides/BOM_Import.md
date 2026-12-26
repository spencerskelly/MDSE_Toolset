# BOM collection — engineer quick start (0.20.154)

Use the matching approved candidate toolset on a backed-up disposable vault for evaluation. This guide is not production approval. A BOM import collects source facts and structure; it does not release a product, close an ECO or publish to Git.

## 1 · Start and prepare the source

- **Workbench → Flow → Import BOM → Start work.** A requester may instead select Request work. The engineer opens the original request from My work; that original intent stays read-only. A request is not an approval.
- Open the matching supplied MDSE Importer HTML. Choose the **same existing target vault read-only**, the exact BOM workbook/CSV/TSV, and the intended worksheet when offered. Sales is optional. Select Scan for BOM changes.
- Review the proposed additions and source observations. Existing notes and identities are reused; conflicting changes, removed lines, missing data and uncertain scope are not permission to overwrite or delete. Select the dependency-closed group you intend to add.
- If additions are selected, click **Export BOM proposal for Workbench**. Return to the open Workbench workflow with the exported MDSE-BOM-… JSON and original BOM/sales file(s). **Do not use legacy local apply** for governed work.
- If no additions are selected, click **Export read-only reconciliation**, retain the JSON with the original source privately, inspect pending/held/different rows and stop or rescan after resolving them. This report is not a Workbench transaction receipt, an import package, or approval. Do not force a write to finish a scan.

## 2 · Select exported package

In Workbench select the MDSE-BOM-… JSON; a previously saved reviewed package can resume from source verification. The exact target and snapshot must still match. If not, prepare a new proposal from the current source and vault.

## 3 · Classify new PN families

If no new PN families appear, enter work reason, validate the empty classification set and continue. Existing family classification/location are retained.

If new families appear, choose either:

**AI-assisted (recommended for large sets)**

1. Click **Export private AI classification request**. This JSON contains the exact PN list, source clues, eligible abstract concept catalog with roles and folder routes, original fingerprint and detailed AI instructions.
2. In your approved private AI account, attach that JSON and say: "Follow the instructions embedded in the attached MDSE classification request. Return the requested MDSE_BOM_Classification_Response.json file. Do not invent missing facts, identities or folders." Keep the original request and returned response privately; do not provide the complete engineering vault or unauthorized sources.
3. Select the returned JSON in Workbench. Correct the proposed roles, abstract definitions and evidence reasons directly in the PN editor. An incomplete response does not fill remaining decisions; an invalid fingerprint, duplicate PN or disallowed abstract is held. Filter unfinished decisions. For any physical module, independently confirm actual CL1 and revision control, or explicitly select Review. AI cannot confirm this gate.

**Manual (no AI required)**

Open each PN family row and select physical role, eligible abstract or explicit Structure Review, and a concise evidence-based reason. For a physical module, confirm actual CL1 and revision control. Do not select arbitrary folders. Existing family notes are not reclassified or moved.

For either route: enter the engineering work reason, click **Validate all classification decisions**, inspect grouped proposed placements, confirm every decision, then click **Prepare reviewed package and continue**. No vault change until explicit apply. Save the reviewed package if you need to resume. Changed source or vault/catalog invalidates it.

## 4 · Verify original files

Select the original BOM and any sales export named in the package. A Workbench source match requires exact SHA-256; this establishes byte identity, not correctness or release.

## 5 · Review changes and coverage

Inspect proposed notes, existing versus projected source row coverage, denied/pending/held/different rows, source-derived facts, and any related existing note, BOM or where-used. Return to Importer and rescan if the selected dependency group or source changes. Never treat absence from a partial source as a deletion.

## 6 · Decide and verify

Check that you reviewed the complete group and unresolved findings, then Approve and apply entire group, or Deny group and record decision. Workbench applies via guarded writer and verifies the result. Inspect current reconciliation and historical evidence. Preserve the original source. An interrupted/failed operation requires evidence inspection before another attempt; no blind retry. Applied data is verified local collection, not release. If a new group is required, prepare a fresh scan.

## 7 · Optional: collect engineering data

After a verified BOM apply, click Collect documents and parameters for BOM items; or open the same function independently from Workspace. Exact PN/CL1, assembly/product descendants, last imported witnesses or entire vault can be selected.

1. Find documents in approved mapped folders; review actual identity, revision, exact MPN/ordering code and document applicability. Select links, fingerprint, explicitly approve, and verify additive links. References do not copy, release, replace or delete source files.
2. Select linked sources for up to 20 parts and preview private evidence with current location map. Confirm private handling and export the verified evidence ZIP. If native capture is unavailable, export request JSON and use Importer's mapped evidence capture.
3. Extract the ZIP. In the approved private AI account, provide **AI_REVIEW_INSTRUCTIONS.txt**, **Part_Refresh_Request.json**, **Evidence_Manifest.json**, and exactly the original captured **Evidence/** files. Say: "Follow AI_REVIEW_INSTRUCTIONS.txt. Inspect the actual evidence for the exact selected identities and inherited fields. Return Part_Refresh_Proposals.json; report holds for unknown, conditional or conflicting data." Keep originals unchanged.
4. In Workbench, Review returned AI proposals, select the original request and manifest, the returned proposal JSON and all original unique evidence files. Inspect citations, values, units and applicability. Select eligible rows, acknowledge inspection, prepare reviewed changes, optionally save the reviewed handoff, explicitly approve application and verify the transaction.
5. Incorrect existing values, new fields, complex/conditional parameters, released notes and broader assignment require separate engineering review. This path accepts only eligible unassigned inherited canonical scalar fields on authoritative draft/development CL1 leaf notes.

Optional enrichment is not a BOM completion gate. Both AI outputs are advisory, private and reviewed; no autonomous AI, automatic vendor retrieval, unsupported inference, automatic edits, or publication.

## Reference: selectable options and their effect

| Stage / control | Available choices | Meaning and condition |
| --- | --- | --- |
| Entry | Start work / Request work | Direct engineer task or original request intake. My work resumes requests; do not duplicate work. |
| Request urgency | Routine (default) / Time-sensitive / Urgent | Elevated requires justification. What needs to be done and why is required. Needed-by, known PN/revision/description, requested engineer (Unassigned or registered author), Source file or location, Worksheet / scope are optional. |
| Target and source | Same existing vault Read-only / exact BOM file / workbook worksheet / optional sales ledger | Workbook sheet options come from selected file. Select exact scope; CSV/TSV has no worksheet choice. Clear sources (keep vault) to correct selection. |
| Scan | Scan for BOM changes | Read-only analysis; no notes created. |
| Additions | Pending / Approve / Deny | Additions initially proposed as Approve; Pending excludes from apply group, Deny records refusal; Approve selects eligible addition for package, not final approval. Dependencies must travel together. |
| Differences/removals | Review in Workbench / Deny (wrong source) | Default Review. Neither authorizes overwrite/deletion. |
| Category/kind bulk actions | Approve all / Deny all / Reset to pending | Apply the corresponding eligible selection across the category or kind; changes/removals remain review-only or denied. Show next to inspect more rows. |
| Optional revision scope review | Existing exact revision (live source targets); Partial / uncertain (default) / Assert complete | Type exact PN and revision as shown plus source-scope justification. Export private scope review; assertion proves neither release nor removal authority. |
| Export | Export BOM proposal for Workbench / Export read-only reconciliation / Export description observations (when available) / Legacy local apply | Use proposal if additions selected; otherwise retain read-only reconciliation. Observations are non-authorizing evidence. Legacy local apply is compatibility only; do not use for the governed route. |
| Classification route | Export private AI classification request + select returned JSON (optional) / manual entry / no new families | AI advisory; same manual editor for corrections. No new families means reason and validate empty decisions. |
| Physical role | Select role (unfinished) / Product / Assembly / Part | Required per new family. Module control is an abstract specialization, not a fourth role. |
| Eligible abstract | Select abstract (unfinished) / Explicit Structure Review (no specialization) / catalog concepts filtered by role | The actual eligible names and folders come from the current approved abstract catalog. Do not type arbitrary paths. Structure Review deliberately leaves specialization unresolved. |
| Module control | unchecked / I confirm actual source CL1 and revision control | Conditional for physical module abstractions. If unsupported, choose Structure Review rather than falsely confirm. |
| Classification evidence | Evidence / classification reason; engineering work reason | Required. Show unfinished decisions only (on/off), Filter PN / description, Previous / Next. |
| Classify and prepare | Validate all classification decisions / confirm reviewed decisions / Prepare reviewed package and continue / Save reviewed package for later | No write yet. Confirmation required. Package invalid if source/target/catalog changed. |
| Verify original source | Select exact BOM and required named sales files | Required SHA-256 match; source identity, not truth. |
| Coverage filter | review / changed / all / present / missing / differs / held / by-rule | Read-only views. Show more rows. Review unresolved findings; by-rule is intentional exclusion, not automatic acceptance. |
| Proposed note filter | all / add / replace | Inspect proposed note postimages and relevant evidence. Replace shown for inspection is not authority to overwrite protected data. Show more notes; show more decisions; contextual note/BOM/where-used. |
| Final decision | review checkbox, Approve and apply entire group / Deny group and record decision | Explicit whole-group action only. If held or stale, inspect current evidence and rescan. |
| After apply | Import history and reconciliation / Collect documents and parameters for BOM items | Verify what was written; collection optional. |
| History filter | all / applied / denied / unresolved / recovered / legacy | Inspect current state / retained evidence. Where offered, Record current recovery evidence only after inspection; this is not a retry. |
| Historical reconciliation row filter | all / missing / differs / held / by-rule / present | Filter/search and Show more. Preserve historical and current differences. |

The optional Document and drawing intake and Reviewed part parameter refresh controls are supporting/legacy routes, not required BOM steps. See [Collect engineering data](COL_Engineering_Data.md), and use the current scoped collection route. New document management decisions are queued.
