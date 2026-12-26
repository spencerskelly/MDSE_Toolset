# Data integrity rules

These rules apply to every change. The [requirements](../03_Requirements.md) and [data contract](../05_Data_Contract.md) hold the full text. A failing rule blocks the change; it is not a reason to weaken the check.

## Identity

1. A UID is permanent and never reused.
2. A part number is exact and permanent after assignment. A physical revision is identified by part number and CL1.
3. A numbered ID is allocated above the highest number ever used, including retired and former IDs. Gaps are not refilled.
4. An offline ID is provisional until protected publication. Reconciliation never changes an established ID.
5. A member ID, such as `step-0003`, is unique within its owner UID and keeps one meaning forever.

## Writes

6. Every write is previewed, compared with the exact current source, guarded, read back and recorded. A stale or conflicting source holds the write.
7. Bytes outside the approved change stay identical.
8. Unknown stays unknown. No default unit, limit, rating, relationship, compatibility or result is invented.
9. An interrupted write is recovered exactly or held visibly. No repair happens on read.
10. Undo is a new guarded write and never erases evidence.
11. Existing vault content is not migrated or relabeled silently.

## Imports

12. Every source row gets a disposition. Quantities, revisions and parent-child relationships are preserved.
13. A conflict shows both values and their sources. It is never overwritten automatically.
14. Engineering change classification is an explicit engineering choice.

## History and evidence

15. Submitted requests and Procedure version records are create-only.
16. An applied Procedure proposal is locked. Its exact text is retained in the version record. An adopted outside edit has no proposal; its record keeps the exact edit, the adopter and the reason.
17. Withdrawn members stay in the section and in history. They cannot be changed or reactivated.
18. A reference pin names an exact note hash. A changed source is shown as stale and is never refreshed automatically. A Procedure reference is updated only through a reviewed comparison of the exact earlier and current note, recorded as a version.
19. A hash proves that content is unchanged. It does not prove who wrote it or that it is approved.

## Authority

20. A local author code, checked section or typed name is not authentication or approval.
21. AI output is a proposal until an authorized person reviews it.
22. No company data, credentials or private logs in this repository.
