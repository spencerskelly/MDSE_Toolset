# Development status and roadmap

Updated 2026-12-26 for toolset 0.20.176. This is a local evaluation candidate. It is not a release and is not approved for production. Product priorities are in the [roadmap](../08_Roadmap.md); older increments are in the [checkpoint history](../../REBASELINE_CHECKPOINT.md).

## Versions

| Component | 0.20.171 | 0.20.172 | 0.20.173 | 0.20.174 | 0.20.175 | 0.20.176 |
|---|---|---|---|---|---|---|
| Toolset | 0.20.171 | 0.20.172 | 0.20.173 | 0.20.174 | 0.20.175 | 0.20.176 |
| Workbench | 0.17.113 | 0.17.114 | 0.17.115 | 0.17.116 | 0.17.117 | 0.17.118 |
| Importer | 0.20.169 | 0.20.170 | 0.20.171 | 0.20.172 | 0.20.173 | 0.20.174 |
| Testbench | 0.2.76 | 0.2.77 | 0.2.77 | 0.2.78 | 0.2.79 | 0.2.80 |
| Bootstrap | 0.1.10 | 0.1.10 | 0.1.10 | 0.1.10 | 0.1.10 | 0.1.10 |

The published branch used the numbers 0.20.171 to 0.20.175 for different work. The table and the sections up to 0.20.175 describe the source ZIP; see the [checkpoint history](../../REBASELINE_CHECKPOINT.md) for the branch.

## Implemented in 0.20.176

- The published branch and the source ZIP are combined (DEC-044).
- A refused section explains itself beside its Submitted box and marks each field. Other messages stay in view while the form is scrolled.
- Requirements, FMEA, Verification definition and Test plan fold the linked-item comparison to one line while nothing has changed.
- Dates must be real dates. An existing ECO needs its number. Earlier submitted records are not reopened.
- Change offers a part search when the selected item has no part number. New part and requests name what is missing. A request warns when its part number is not in the vault.
- The Importer browser smoke check, the package lock version and the operational package test match the current tool.
- Documentation corrected: replaced Procedure version design, dead links to MDSE_v2 documents, component READMEs and form behavior.

## Implemented in 0.20.175

- The category keyword hint skips the product family words listed in the vault's `Company Terms.md` instead of a built-in list.
- One example number in a Workbench source comment is fictional.

## Implemented in 0.20.174

- A newer BOM can change and remove lines of an existing revision after a person confirms that the file is complete for that revision (DEC-043). The earlier lines stay in the note as history.
- The Importer refuses the confirmation for a redline or indented file, an older file, a file with an unread row that may belong to the revision, and a note with an unresolved import hold.
- The Workbench shows the confirmation to the reviewer and checks each changed or removed line against the source rows and the retained earlier text.
- Without the confirmation nothing changes: differences are review items.

## Implemented in 0.20.173

- Product lines, product family words and test data are fictional. No logic change.

## Implemented in 0.20.172

- An edit made outside MDSE to a typed Procedure section can be reviewed and adopted as a new version by any registered author, with a reason. The note is not written.
- An edit that reuses a reserved ID, changes or reactivates a withdrawn step, removes or reorders steps, changes existing references, or cannot be read is refused.
- When a referenced note changes, a reviewed step compares the exact earlier and current note, asks why the Procedure still applies, and updates that one reference as a new version. It can be undone. A renamed note is handled the same way.
- Each version now also retains the exact text of the notes it references, once per text. For older references the user selects a matching backup copy.
- The owner's answers on PROP-01 to PROP-07, OPEN-14 and the first user test are recorded.
- Two [test walkthroughs](../../distribution/Walkthroughs/README.md) for Windows and Obsidian are included.

## Implemented in 0.20.171

- A reviewed Draft Procedure revision can be applied on the guarded desktop host. Earlier it was preview-only.
- Each applied version keeps a create-only record with the exact note before and after and the exact proposal.
- Member IDs stay stable across proposals. Withdrawn content is kept, and withdrawn or undone IDs are not reused.
- Stale, conflicting, unchanged and already applied proposals are rejected.
- Undo restores the exact note and records its own version.
- Interrupted versions, outside edits to the typed section, and changed or missing applied proposals are shown, with reviewed recovery actions.
- Tool writes and the publication check refuse changed or removed history.

No vault migration is needed. Setup and Failure Mode revisions, Verification writers, controlled nonpart submission, plan issue and release are still held.

## Next work, in order

1. The owner runs the two [walkthroughs](../../distribution/Walkthroughs/README.md) on Windows and returns the completed records.
2. Fix what they find. A failure in session 1 comes before any new feature.
3. Define how an operator resolves a mixed transaction journal (OPEN-12). This is the main remaining recovery gap.
4. Before a second tester joins, solve OPEN-03. On Windows this version refuses to write to a Git or managed vault, so shared testing cannot start.
5. Simplify the forms further: one form each in Change and New part, fewer answers to log an Issue, and common tasks on My work. Changing which answers are required needs owner approval.
6. Design reviewed removal or substitution of a reference whose note is retired or deleted (rest of OPEN-14), and explicit reordering of Procedure steps.
7. Get owner confirmation of PROP-08 to PROP-18.
8. Decide which archived MDSE_v2 documents are still worth bringing over. Links to them are now marked as archived.
9. Qualify Setup revision with the same history method, then Failure Mode revision, one at a time.
10. Define the native relationship from Verification to Procedure and Setup without inventing SysML symbols.
11. Continue controlled nonpart review and authenticated plan issue after provider qualification.
