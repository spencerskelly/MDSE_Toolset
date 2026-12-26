# Everyday Workbench navigation

**0.20.150 evaluation candidate.** A newly opened Workbench starts at **My work** (recent work and drafts; recent raised or addressed requests). Choose **Work type** to explore Document, Define, Structure or Verify; choose **Flow** and then Start work or Request work. The request form saves a distinct original record; Start work from a request confirms the selected target and prepopulates compatible fields. No automatically shared requests or approval decisions.

Use **Workspace** for deeper administration or review; All work & approvals opens the full existing work queue. Search in Requests finds original wording and asserted part numbers. In a work type, Search and Function remain visible; other controls are in Tools & model context. For an active flow the details are collapsed by default. Search result titles investigate directly in the Workbench and pin the element; Open note opens an artifact tab. Follow resumes automatic selection. The contextual Actions menu retains related work, imports and document scanning. Request submission is not Git publication; peer visibility depends on configured authorized private collaboration. Unsubmitted request form text is not stored as a durable draft.

Recent contexts retains up to 16 read-only element/view combinations with UID, path, area, view and table mode. Restore requires a unique current UID; moved notes may be recovered without guessing. Last pinned context and trail use local Obsidian storage if available, otherwise session memory. No vault file created. Normal commands reveal the current panel; explicit pop-out permits relocation from My work or a read-only engineering view; it refuses edit, flow or other review views. Common explicit navigation away from the note editor requires acknowledgement. Unapplied note forms, flow forms and workspace previews are not automatically restored; use Local drafts for durable flow work. Review subviews are rebuilt on navigation. No full session persistence or new mutation authority.

### Release review (private summary)

Within Workspace management → Collaboration, expand Release review (private summary) to view an explicitly selected JSON summary from the administrative review host. Filter checks and historical finding references by name, path or UID. The view is unverified and held; no release action, note navigation, persistence or remote request is triggered by the imported summary. See [release review setup](RELEASE_REVIEW_SETUP.md).

Candidate 0.20.151: active RDL uses Source → Markup → Review → Follow-up. All active flow contexts expose independent note-tab opening, direct where-used and applicable BOM inspection. The selected element remains pinned until explicit target correction or task exit. Request redline seeds the same task; original request remains read-only. Draft evidence and follow-up planning do not imply distribution or disposition.

## How a form responds (0.20.176)

- **Submitted** checks the section. If it is refused, the reason is shown beside the tick and each field to fix is marked. A mark clears when you type in that field.
- Other messages, such as a failed preview, stay at the top of the form while you scroll. Dismiss them with the cross.
- Dates use a date picker. A test, sent, closing or review date cannot be in the future, and a planned end cannot be before the start. Older text that is not a date stays readable and must be corrected before that section is submitted again.
- **Part of ECO** starts unanswered in most forms. Choosing an existing ECO requires its number.
- Requirements, FMEA, Verification definition and Test plan show the comparison with the linked item as one line while nothing has changed. Select it to see the details.
- In Change, an item without a part number offers a part search. Choosing a part starts a new Change and keeps the earlier draft.
