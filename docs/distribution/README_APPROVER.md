# Engineering reviewers and release authorities

The selected private GitHub or GitLab repository is the intended approval authority. This candidate's desktop author codes are not yet authenticated; do not approve a production release from this package alone.

## Proposal review (candidate)

Open Workbench → Review and approve, select an exact submitted Change proposal (or accept Request Review), inspect its pinned scope, evidence and original intent, then record one local recommendation with role, coverage, decision and rationale. The designated owner and impacted discipline reviewers must ultimately independently authorize the proposal; local codes and role assignments are advisory only. Do not implement, allocate parts, issue an ECO, release or close solely because a recommendation was recorded. Actual implementation authorization is held pending authenticated provider integration. See [Review guide](Workflow_Guides/REV_Review_and_approve.md).

The next stage, after separately qualified authorization and implementation/verification, requires distinct approval for the exact actual release scope. No-change/document-only closure needs owner-reviewed immutable rationale; ECO only when released definition or controlled document requires it. Current release authority also remains held.

## Before release review

Confirm the private repository/project, assigned branch and exact pull/merge-request head. Confirm the author is bound to the correct provider identity and the reviewer is independent. The protected baseline, required approvals, trusted CI and release-authority membership must be qualified by IT. Workbench reports and locally entered approval fields are engineering evidence, not authenticated approval.

## Review a change

1. Review the actual pull/merge-request diff and affected engineering objects, revisions, relationships, requirements, validation and downstream assembly impact.
2. Check all source BOM/EA evidence, import decisions and immutable receipt references. Missing revision or changed data needs explicit disposition; no automatic removal.
3. Verify drawing/SharePoint document revision and file hash. Review redlines and resulting design changes, not a mutable filename alone.
4. Check independent validation evidence, failures and deviations. A Testbench draft is not a submitted report.
5. Confirm CI and model integrity results on the proposed merge, including collisions with other changes. Require all discussions resolved.
6. Approve through your own authorized provider account only. New commits invalidate prior approval according to enforced policy. Re-review changed content.

Only designated release authorities merge through protected main after required checks and approval. Do not directly push, force-push, or use a locally entered approval as a substitute. Retain the PR/MR, exact reviewed head, reviewer and merge evidence. Any downstream ERP/PDM release remains subject to its own authorized process.

If CI, identity or evidence is missing, hold the release. The helper can navigate to an existing/openable PR/MR; it cannot approve or certify the diff. The final branch conventions and risk-based reviewer counts will be supplied by engineering after provider configuration.
