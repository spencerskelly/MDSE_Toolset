# Engineering intake queue — first experimental increment

Purpose: prepare explicit suspected duplicate file sets, route them to an external approved AI, and collect individual engineering review decisions. Local single-operator evaluation only. No AI provider, automatic scheduling, authenticated identity, vault writer or server cleanup is implemented. No source files are altered. Do not place private queues inside Git, the toolset, a synchronized directory or the engineering vault.

Use Node 22 or later, canonical local paths and a separate private queue directory. Select files that may be related, including old versions; files with different contents are all retained. Unsupported types and oversized batches are held outside the queue. No ZIP extraction, macro execution or document parsing. AI must be approved for the selected private data.

From the repository:
```
node scripts/experimental/intake-queue.mjs init C:/MDSE/PrivateQueue
node scripts/experimental/intake-queue.mjs enqueue C:/MDSE/PrivateQueue C:/MDSE/Intake engineer1 a.xlsx b.xlsx
node scripts/experimental/intake-queue.mjs next C:/MDSE/PrivateQueue engineer1
node scripts/experimental/intake-queue.mjs inbox C:/MDSE/PrivateQueue engineer1
```

Next creates an exclusive batch ai directory containing copied bytes, manifest, exact duplicate groups, instructions and JSON result template. Give only this folder to the approved AI. Return its result as a separate JSON file and run submit QUEUE BATCH RESULT. An incomplete preparation is held; no automatic reset. A repeated identical source set is rejected. Owners are local labels, not authentication. Never upload queue data or output to public GitHub.

Morning review: inbox QUEUE OWNER lists each batch state. Open result.json; prepare a decision JSON with batchId, resultSha256 (SHA-256 of retained result.json), and decisions [{id,action,comment}]. Actions accept-proposal, reject, revise, hold. Run review QUEUE BATCH OWNER DECISIONS. All items require explicit disposition. Review is an immutable candidate record, not release, deletion or import authorization. Source file dispositions and engineering proposals stay separate. For revised values, retain the original result and create a later reviewed candidate; the first increment does not implement revision/resubmission.

Future: workbook/inventory adapters, grouping by exact PN/revision, approved abstract/dictionary context and enhancement-contract conversion, visual inbox and edits, resumable leases and worker adapters, private scheduled AI processing with limits and audit, validated transactional enhancement writer, separate IT-authorized file disposition plan with fresh hashes, access/reference/retention checks and recovery. Overnight processing needs an actual approved scheduler and AI connection; this CLI does not schedule or call AI. Use only synthetic fixtures in this repo.

Test: node --test scripts/intake-queue.test.mjs. The tool is experimental and excluded from operational ZIP until promotion.
