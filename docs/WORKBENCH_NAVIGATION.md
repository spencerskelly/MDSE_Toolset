# Everyday Workbench navigation

> **Current source vs target:** the interaction below documents existing navigation. The [task-first workflow experience](product-definition/Workflow_Experience.md) and [task review queue](product-definition/workflows/README.md) define the next design direction; no existing controls or gates have been removed.

Search result titles investigate directly in the existing Workbench and pin the element; Open note opens an artifact tab. Show current note and the file context menu explicitly focus the requested element even when pinned. Follow resumes automatic selection. Document / Define / Structure / Verify remain primary; the compact duplicate workflow selector is removed. Actions opens related work, drafts, imports, document history or applicable part/ECO document scan. Workspace review suspends external selection; Engineering returns to the retained context. Document scans can return to Imports.

Recent contexts retains up to 16 read-only element/view combinations with UID, path, area, view and table mode. Restore requires a unique current UID; moved notes may be recovered without guessing. Last pinned context and trail use local Obsidian storage if available, otherwise session memory. No vault file created. Normal commands reveal the current panel; explicit pop-out refuses relocation during edit, flow or review. Common explicit navigation away from the note editor requires acknowledgement. Unapplied note forms, flow forms and workspace previews are not automatically restored; use Local drafts for durable flow work. Review subviews are rebuilt on navigation. No full session persistence or new mutation authority.

### Release review (private summary)

Within Workspace management → Collaboration, expand Release review (private summary) to view an explicitly selected JSON summary from the administrative review host. Filter checks and historical finding references by name, path or UID. The view is unverified and held; no release action, note navigation, persistence or remote request is triggered by the imported summary. See [release review setup](RELEASE_REVIEW_SETUP.md).
