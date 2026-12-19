# Workspace management — Workbench

Select **Workspace** at the top of the existing Workbench sidebar/pop-out. The overview is a point-in-time local inspection; it does not reserve the workspace, approve a release or authorize mutation. Refresh explicitly after an operation or administrative intervention. No automatic full journal scan on note selection.

- **Identity / enrollment / coordination:** vault UID, enrollment journal status, current lease owner and operation when readable. Contact an administrator for missing or inconsistent enrollment. See [workspace enrollment](WORKSPACE_ENROLLMENT.md).
- **Integrity findings:** filter by operation type or ID. Open transaction, import, document or Git investigation directly in the existing Workbench. Enrollment, deployment, private staging and legacy browser import findings show the administrative handoff; no fabricated recovery action.
- **Local drafts:** list all personal flow drafts, including edits to previously submitted flows; filter, inspect, explicitly save and resume eligible drafts. From a verified retained checkpoint restore only a missing, eligible row into a healthy local database. Existing local rows, stale shared baselines, incompatible authors and unreadable databases are held for review. Full checkpoint JSON remains available. No automatic restore, database replacement or engineering publication.
- **Engineering work:** open My work from the header or Workspace overview for active flows, assignments, related elements, overlapping claims and handoff candidates. See [engineering work queue](ENGINEERING_WORK_QUEUE.md).
- **Imports:** source selection guidance, package/source fingerprint review, proposed row reconciliation, change/decision filtering, approval and history in one workflow. Embedded drawing scans and managed-document actions. See [engineering imports](ENGINEERING_IMPORTS.md).
- **Handoff:** prepare a review-only engineering manifest from the work queue or Workspace → Handoff. See [engineering handoff](ENGINEERING_HANDOFF.md).
- **Collaboration:** review local Git state and explicit shared-branch observation; neither commits nor pushes. Existing recovery checks remain enforced.
- **Installed versions:** manifest observations only; not artifact attestation or compatibility approval.

Select **Workspace overview** to return from a review section; **Engineering** returns to the preserved Workbench model selection, lens and context. Notes and saved canvases still open as artifacts in their own tabs. A command-palette entry opens the same workspace management panel. Transaction and local draft review commands also navigate there.

No new writer, administrative approval, or release capability is introduced. Browser and Testbench remain unchanged in this increment. Large journal scans and installed desktop behavior require qualification. Do not treat the overview as an all-clear for unmanaged writers or external editors.
