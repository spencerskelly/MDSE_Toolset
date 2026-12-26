# Current development checkpoint

Reviewed 2026-12-26. This is the checkpoint history, not release approval. Read the [development documentation](product-definition/development/README.md) and [Product Definition](product-definition/README.md) first. The repository is documentation/software development only, never an engineering vault. No company data.

## Combined version: 0.20.176

Two versions had been numbered 0.20.171 to 0.20.175 in parallel, both from 0.20.170. This version starts from the published branch (0.20.175) and adds the work that existed only in the source ZIP: applied Procedure revisions with retained history, adoption of an outside edit, reviewed reference updates, the BOM completeness confirmation (DEC-043), decisions DEC-031 to DEC-043 and the two walkthroughs. The sections below headed "Published branch" and "Source ZIP" describe the separate versions. See [status](product-definition/development/05_Status_and_Roadmap.md).

### Branches contained in 0.20.176

Every commit of these branches is an ancestor of this version, so none has to be merged separately. Files that exist on a branch and differ here were changed by later work.

| Branch | Pull request | Head |
|---|---|---|
| `main` | — | `ee0a365` |
| `work/engineering-intake-queue` | 11 | `37b240d` |
| `docs/product-definition-refresh` | 12 | `c2b05ba` |
| `claude/project-thread-mxnrmr` | 13 | `94cc4e9` |
| `work/recover-0.20.170` | 14 | `56564fc` |

The packaging checks had not run on any of them since 0.20.170. Two faults were found and fixed: the package lock kept the previous toolset version, which the source package refuses, and the operational package test did not know the shipped guides. `npm run bump` now updates the lock and `check-versions` compares it.

## Published branch — Branch reconciliation: 0.20.175

See [branch reconciliation](development/BRANCH_CONSOLIDATION_0.20.175.md). Exact 0.20.174 source remains the base; preserve newer intake and workflow integrity, reconcile divergent branch histories and fix the final Change disclosure race. Full qualification and actual desktop acceptance remain unobserved.

## Published branch — Task-first browser reconciliation: 0.20.174

Built from exact published 0.20.173; corrected model context follow/pin, disclosure redraw, and stale importer work-folder display. Updated browser oracles for approved task-first navigation and retained numbered-identity Undo. See [browser checkpoint](development/BROWSER_REGRESSION_0.20.174.md). Subsequent Procedure revision Apply stays held; no desktop qualification or merge claimed.

## Published branch — Flow update closeout: 0.20.172 (not Procedure lineage)

Exact remote 0.20.171 branch published and independently checked; all 21 saved flow source candidates 150–170 audited. Narrow IT-source boundary restored and inherited strict TypeScript issues corrected without weakening guards. See [flow closeout](development/FLOW_UPDATE_CLOSEOUT.md). Protected main remains unchanged pending required review/qualification. No subsequent Procedure Apply, real desktop or production qualification claimed.

## Published branch — Repository reconciliation: 0.20.171 (not Procedure lineage)

Exact archived 0.20.170 source recovered. Ported the recent remote synthetic/defaults cleanup onto it. See [recovery register](development/RECOVERY_REGISTER.md), [decision index](development/DECISION_REGISTER.md), and [continuation](development/CONTINUATION.md). Repository synchronization and human confidentiality review remain outstanding until observed and recorded. No release qualification or native Procedure revision Apply.

## Source ZIP — 0.20.175 — category hint words

Toolset 0.20.175, Importer 0.20.173, Workbench 0.17.117, Testbench 0.2.79, Bootstrap 0.1.10. The category keyword hint reads product family words from the vault's `Company Terms.md`. Everything else is as in 0.20.174.

## Source ZIP — 0.20.174 — newer BOM for an existing revision

Toolset 0.20.174, Importer 0.20.172, Workbench 0.17.116, Testbench 0.2.78, Bootstrap 0.1.10. Built on the 0.20.173 source. A person can confirm in the Importer that a file is the complete, latest BOM for an existing revision; its changed and removed lines are then applied and the earlier lines stay in the note (DEC-043). Redline, older and partly unread files cannot be confirmed. The Workbench checks each confirmed package again. PROP-13 to PROP-15 await the owner. No Windows, Obsidian or real BOM qualification, and no remote writes.

## Source ZIP — 0.20.173 — fictional names

Toolset 0.20.173, Importer 0.20.171, Workbench 0.17.115, Testbench 0.2.77, Bootstrap 0.1.10. The 0.20.172 source with fictional product lines, product family words and test data. No logic change. List your own product lines in `BOM Categories.md` before the next import.

## Source ZIP — 0.20.172 — reviewed adoption, reference update and first user test

Toolset 0.20.172, Importer 0.20.170, Workbench 0.17.114, Testbench 0.2.77, Bootstrap 0.1.10. Continues directly from local commit f31dc49 (0.20.171). Any registered author can adopt a reviewed outside edit to a typed Procedure section as a new version. A changed reference can be updated after comparing the exact earlier and current note. Owner answers DEC-031 to DEC-042 recorded. Two Windows and Obsidian walkthroughs added; every form step rehearsed in the built plugin with an Obsidian stand-in. No real desktop, provider or production qualification, and no remote writes.

## Source ZIP — 0.20.171 — native definition lineage candidate

Toolset 0.20.171, Importer 0.20.169, Workbench 0.17.113, Testbench 0.2.76, Bootstrap 0.1.10. Exact 0.20.170 candidate, 49 outer checksums and 923 source files verified first. Draft Procedure revisions can now be reviewed and applied on the guarded desktop host, with create-only hash-chained version records, Undo evidence and reviewed recovery. Setup and Failure Mode revisions stay guarded. Canonical [development documentation](product-definition/development/README.md) added: decision register, integrity rules, workflow and qualification registers, AI protocol, provenance and continuation. Source-level tests only; two inherited failing checks are listed in the [qualification register](product-definition/development/06_Qualification_Register.md). No real Windows/Obsidian, provider, PDM/SharePoint/SMB, parser or production qualification, and no remote writes.

## Latest local continuation: 0.20.170 — populated native definition candidate

Toolset 0.20.170, Importer 0.20.168, Workbench 0.17.112, Testbench 0.2.75, Bootstrap 0.1.10. Exact 0.20.169 source verified; public-source fictional buck regulator fixture retained with regression tests. First additive guarded plain Draft Procedure, explicitly Unknown Setup and Unrated Failure Mode (one explicitly selected active exact subject; suspected legacy rating holds); source/proposal/author fresh guard with exact byte preservation. Existing Procedure revision can seed exact current members and compare a new preview preserving lineage and order; no revision Apply. Existing Setup/FM sections read-only. No authority or relationship semantics change. Native Verification mirrored YAML uses remains non-authoritative: manual Setup selection, inspect Procedure; explicit cross-model relationship contract remains open. Physical workflows unchanged. No deployed qualification, real Windows/Obsidian, populated desktop upgrade/restore, external parser, online PN broker, controlled nonpart authorization, owner issue/amendments or remote writes. See [native authoring](product-definition/workflows/Native_Definition_Authoring.md) and public example fixture.

## Latest local continuation: 0.20.169 — native definition authoring candidate

Toolset 0.20.169, Importer 0.20.167, Workbench 0.17.111, Testbench 0.2.74, Bootstrap 0.1.10. Exact 0.20.168 supplied archive and 908 enclosed file hashes verified before modification. Owner decisions A/B/C/D implemented incrementally as documented in [native authoring](product-definition/workflows/Native_Definition_Authoring.md). First additive existing Draft Procedure section guarded preview/apply, read-only schema inspection for unknown Setup and unrated Failure Mode, unrated-only new FMEA and retained historical ratings, read-only nonpart handoff via Specify/Change, owner issue preparation always held. No native member revision, declared quantity binding, controlled nonpart submission, actual issue/amendment or release. Real populated upgrade/restore and authenticated provider/desktop qualification held. No remote writes or ancestry claim.

## Latest local continuation: 0.20.168 — reviewed native wording integrity and decision review

Toolset 0.20.168, Importer 0.20.166, Workbench 0.17.110, Testbench 0.2.73, Bootstrap unchanged 0.1.10. Exact enclosed 0.20.167 source reconstructed and independently hash-verified; no remote ancestry or writes. Existing checked Draft Requirement wording path now holds duplicate UID/ID/qualified symbol claims, incompatible primary metadata, ambiguous/incomplete source fences and non-representable wording; preserves original footer and other bytes and rechecks native recognized structure. No new writer, schema, lifecycle authority, plan issue or runtime mutation. Owner decision review: [native definition and plan issue boundaries](product-definition/workflows/Native_Definition_And_Plan_Issue_Review.md). Legacy and representative private populated source, provider and desktop qualification remain held.

## Latest local continuation: 0.20.167 — Requirements, FMEA and plan instances

Toolset 0.20.167, Importer 0.20.165, Workbench 0.17.109, Testbench 0.2.72, Bootstrap 0.1.10. Exact archived 0.20.166 source used, independently verified before local changes; no remote ancestry or writes. One task-first direct/request RQD and FME proposal each, manual AIAG–VDA DFMEA/PFMEA S/O/D and AP with source rationale (no tables or RPN); existing native unrevisioned Draft Requirement wording only can be previewed and explicitly applied/undone through guarded desktop with exact saved proposal and current full source review. Proposal and transaction evidence retained. Native new/revise other content, Failure Mode/Procedure/Setup schema and release remain held. TPL explicitly repeats exact cases with stable draft occurrence keys, manual exact Setup catalog selections and retained withdrawal evidence. Workbench/Testbench shared draft write fresh guard; run schema unchanged. See [requirement and FMEA contract review](product-definition/workflows/Requirements_FMEA_Native_Definition.md). No production approval; real Windows, Obsidian, provider and populated upgrade holds retained.

## Latest local continuation: 0.20.166 — reusable verification definition draft

Local evaluation candidate (not remote ancestry or release). VCS is a common Verify flow (direct or request) for one Verification case, Procedure or Setup proposal. Exact model target and selected references are pinned, prior scope capture and withdrawn refs retained; explicit catalog/filter/source comparison and handoff support manual decisions. Criteria identify exact requirement objectives, specify condition/method/source and literal unit/bounds basis or qualitative outcome. Procedure draft steps have stable local IDs, Setup records declared or explicitly unknown capabilities. No native model write, actual model relationship, compatibility judgement, FMEA score, plan issue or runtime amendment is produced. Existing TPL and run evidence are unchanged. Actual native authoring, requirement/FMEA work, TPL occurrence and setup assignment expansion, reviewed evidence/report and role policy remain next. See [verification definition draft](product-definition/workflows/VCS_Verification_Definition.md).

## Latest local continuation: 0.20.165 — validation plan visibility

Owner priority for team adoption is data clarity and engineering judgement before discretionary automation. The shared TPL view compares any retained capture against current exact context and provides per-element parameter/relationship inspection, explicit native specialization and attribute-source context, incoming explicit ECO/Issue sources and saved CHG identity-overlap candidates. No implicit impact judgement, selection, plan issue or authorization. Historical and other-author plans with scope can be inspected read-only. Different target UID blocks capture, old scope and selected rows retained. No model/run migration or mobile interface. See [connected validation planning](product-definition/workflows/Validation_Connected_Planning.md) and user guide. Local candidate only; previous qualification and remote reconciliation holds remain.

## Latest local continuation: 0.20.164 — connected validation planning

See [connected validation planning](product-definition/workflows/Validation_Connected_Planning.md). Existing TPL flow captures explicit pinned requirement/risk/case/setup/procedure scope, shows missing selected coverage, retains old snapshots on explicit recheck, and records draft setup/sequence/gap and measurement inputs. Exact working-tree revalidation, no model mutation or issue authority. Reusable-case authoring, FMEA, actual capability optimization, plan issue and execution integration remain next; mobile deferred. Existing Testbench runtime and previous controlled workflows retained. No remote writes or verified remote ancestry.

## Prior local continuation: 0.20.163 — pinned Review recommendation

See [Review & approve](product-definition/workflows/REV_Review_and_Approve.md). Owner agreed distinct authenticated proposal authorization and release review, designated owner and impacted roles with no self-approval, and controlled owner-reviewed document-only/no-change closure. Local candidate implements exact CHG intake, pinned source and fresh scope validation, local author-code role match/advisory critique, immutable recommendation record and truthful held status. Legacy REV is read-only. No provider authority, ECO, model release, ERP, or production approval; all prior qualification holds remain.

## Prior local continuation: 0.20.162 — pinned Change proposal

See [Change workflow review](product-definition/workflows/CHG_Change_Review.md). Owner agreed proposal-only Change with explicit route/compatibility; Review & approve owns authorization and separate release/publication evidence. Added context inspection and persisted immutable pinned proposal, exact target/occurrences/source hashes, reviewed impact/route, guarded fresh scope validation. Legacy release section held; existing planning field gates and saved histories retained. Reviewer intake, actual ECO, provider publication, ERP and operational qualification remain held. See exact candidate verification.

## Prior local evaluation: 0.20.160 — preliminary references and sequential PN request path

NEW concept drafts have a stable PRE-UID reference and exact draft snapshot numbering requests. Existing guarded coordinator preview/apply preserves UID and rejects stale sequencing; protected validation rejects skipped explicit Assigned numbers. Serialized online allocation and provider authority remain operational procedure/qualification, not an implemented remote broker. See NEW product definition and guide.

## Prior local evaluation: 0.20.159 — common NEW rapid definition

NEW now covers product, assembly and part. Guided reuse creates one linked unnumbered draft, preserving direct BOM occurrences and exact child references, with selective replacement/removal and immutable child NEW requests for changed specifications. Source stays unchanged; unsupported structures hold. Separate controlled classification, numbering, definition and release remain necessary. See the NEW workflow definition and guide.

## Prior local evaluation: 0.20.158 — NEW reuse inspection and review

See [NEW review](product-definition/workflows/NEW_Create_Part.md). Read-only search, correct blank start and truthful planning guidance. Integrated creator, central PN authority, task-to-element association and lifecycle approval remain decisions/holds; no schema or writer changes. Exact test evidence accompanies package.

## Prior local evaluation: 0.20.157 — portable document access

Preserves logical root/path references, adds strict live byte verification for registered source display and open, scoped page links and a read-only workstation document audit. No cache fallback, no new source copies or data migration. Windows/PDM/SharePoint and per-user permissions remain to be tested.

## Prior local evaluation: 0.20.156 — document association and draft planning

Owner-approved [Document Management](product-definition/workflows/Document_Management.md) direction, with exact manufacturer applicability and coverage, scoped document hyperlinks and control-method drawing presentation, independent DOC default and recorded-document read-only scope. Source-only candidate, no register custody migration, actual desktop/provider qualification or lifecycle execution. See accompanying verification.

## Prior local evaluation: 0.20.155 — user workflow reference

Continue the next owner walkthrough with Document Management. BOM and Redline reviewed designs are retained. Eleven Workbench form guides now enumerate all declared field/table/request options from the implementation; Redline stage help is accessible via **?**; the separate BOM and collection guides document the non-form routes. The [user workflow reference](distribution/Workflow_Guides/README.md) identifies the ten other existing forms as pending individual walkthrough. Do not confuse recorded form state with authorized approval or actual lifecycle changes. No engineering schema/write contract changes. This candidate is evaluation only. Verify the exact handover and source archive, not remote ancestry by assumption.

## Baselines (do not confuse)

| Baseline | Exact evidence | Status |
| --- | --- | --- |
| GitHub protected main 0.20.126 | [ee0a365](https://github.com/spencerskelly/MDSE_Toolset/commit/ee0a365abb02b060f1ec7f198a1b07469f976497); [qualification run](https://github.com/spencerskelly/MDSE_Toolset/actions/runs/50601474752) | Failed qualification; no production release |
| GitHub development 0.20.129 | [37b240d](https://github.com/spencerskelly/MDSE_Toolset/commit/37b240d984624c2e34db1bd8a9fdacdde7a99478); [draft PR #11](https://github.com/spencerskelly/MDSE_Toolset/pull/11); [development run](https://github.com/spencerskelly/MDSE_Toolset/actions/runs/50986447827) | Development validation passed |
| Previous local evaluation 0.20.149 | Local source a1edc2acd2dad50f78e80fb8bc705ae5f2268011; verified source ZIP and verification report from the 0.20.149 evaluation candidate | Not published; reconstructed local history is not the remote ancestry |

The previous local 0.20.150 candidate (Importer 0.20.148, Workbench 0.17.92, Testbench 0.2.55) adds a personal work landing, four primary navigation controls, all eleven existing flows with Start work / Request work, preserved original request records and guarded request-to-draft links. See [workflow experience](product-definition/Workflow_Experience.md), [request field mapping](product-definition/workflows/README.md) and [navigation](WORKBENCH_NAVIGATION.md). This candidate is local evaluation, not a published branch or production release. No changes to active model schema. Desktop UX, production request routing, duplicate acceptance across divergent branches, and provider gates are open. Exact test/delivery evidence accompanies the candidate.

0.20.149 pairs Importer 0.20.147, Workbench 0.17.91 and Testbench 0.2.54. Active schema remains **mdse-vault/0.1**. Candidate 0.20.149 release evidence reports 1,212/1,213 Node tests passed (one skipped, zero failed), 34/34 focused publication and reconciliation tests, paired reproducibility and version/rule/language/relationship checks. Source archive and delivery hashes were checked during documentation review. TypeScript qualification remains unestablished; actual private data, Windows/Obsidian/Inkling and live GitHub/GitLab protected-runner integration are unqualified.

The current acceptance-register validation reports 17/17 pilot and 9/9 production gates open, zero accepted; five production entries are gaps. The compatibility register accounts for 367 inherited constraints (240 mapped, 6 superseded, 121 still under review; zero unreviewed). Mapping is not semantic equivalence. Earlier branch/CI directions are historical; inspect current refs before resuming. Do not merge or publish a newer snapshot simply because it is described here.

## Current feature disposition

The table identifies candidate behavior, not deployed or qualified functionality. Version-specific instructions require the corresponding checkout/runtime.

| Area | Latest candidate evidence | Hold / next step |
| --- | --- | --- |
| Local starter, updates | 0.20.143–145 source-free initialization, separation of software/model, location maps and populated synthetic upgrade/relocation checks | Actual desktop pilot and verified backup/restore; one designated writer |
| BOM/QEAX | Revision-aware import, source coverage, additive reviewed enhancement, fresh-vault hybrid placement and existing-vault read-only relocation review | Representative private fidelity, controlled complete-scope updates, review all unresolved mappings |
| Abstracts/parameters | Draft generic concepts, native specialization/scalars, effective parameter explorer, reviewed additive local bindings and guarded refresh candidate | Validate native quantity/interface semantics; explicit catalog migration, no blind overwrites |
| Documents/redlines | Fingerprinted collection/mapped-root review, association candidates, guarded redline export/recovery with compiled bundle in synthetic POSIX fixture | Approved Windows native host and actual Inkling; PDM revision verification, authorized SharePoint publication and register integration |
| AI/storage | Disjoint roots, private AI context matching and evidence/proposal isolation | Physical path/ACL verification, common permission-aware read interface and independently authorized operations |
| Identity | 0.20.147 PN-format qualification-only preview; 0.20.148 shared consecutive reservations; 0.20.149 detached offline reconciliation with pinned target | PN format still inactive; no legacy ID/PN migration; actual protected runner and approval qualification |
| Testbench/release | Synthetic run/evidence and package/build validation | Private desktop/phone capture where applicable, full acceptance gates, independent IT build/security and package review |

## Workflow design review

Owner-reviewed RDL path implemented in local 0.20.151 (Importer 0.20.149, Workbench 0.17.93, Testbench 0.2.56). See [RDL definition](product-definition/workflows/RDL_Create_Redline.md). Two entry points converge on one task, retain original request and baseline, permit explicit pre-work retarget, present note/BOM/where-used inspection, and record verified draft evidence without lifecycle closure. Follow-up owner/date can be recorded; controlled issue/delivery/disposition held. Existing data and section keys retained, with additive optional flow fields. Review BOM next using [workflow catalog](product-definition/workflows/README.md); retain direct model observation versus authoritative BOM distinction. Exact verification and packaging evidence accompanies the candidate.

Local 0.20.152 (Importer 0.20.150, Workbench 0.17.94, Testbench 0.2.57) implements the owner-reviewed classification-first BOM intake increment: explicit worksheet selection; source-bound staged proposals; Workbench private AI/manual classification response by exact new PN and eligible abstract UID, deterministic folder and native specialization, existing family retention, explicit Review; direct/request entry and original hash-bound request context in evidence. Existing governed writer retained. Legacy fresh/local route and older packages have the prior behavior. Full decision editing, persistent discrepancy register/no-write and request status integration remain open. See [BOM workflow](product-definition/workflows/Import_BOM.md). The archived exact local verification accompanies the candidate; no deployment or production approval.


Local 0.20.153 (Importer 0.20.151, Workbench 0.17.95, Testbench 0.2.58) adds the owner-agreed [optional engineering collection](product-definition/workflows/Collect_Engineering_Data.md) workflow: scoped existing/imported concrete parts, authorized mapped filename candidates, exact fingerprinted additive links, shared private evidence capture, exact AI review/handoff and existing guarded scalar writer. No autonomous AI, vendor retrieval, pre-classification automated evidence collection, or broader parameter correction/assignment capability. Actual Windows/Obsidian and private mapped roots remain unqualified. Retain earlier release gates.

Local 0.20.154 (Importer 0.20.152, Workbench 0.17.96, Testbench 0.2.59) closes the defined BOM operator path: [quick start](distribution/BOM_Workflow_Quick_Start.md), direct/request contextual step guidance, private classification AI instructions with exact role/abstract catalog, editable manual/AI decisions, explicit engineer module confirmation, read-only no-write reconciliation report, and stronger shared AI parameter extraction instructions. Persistent no-write history and discrepancy/task resume remain follow-up; actual Windows/Obsidian and private AI/source review unqualified. Proceed to document workflow definition after candidate qualification; no production approval.

## Resume in order

1. Verify active remote refs/CI and exact candidate hashes; reconcile newer local reviewed source with the current public branch. Preserve both. Screen before publication; never bring engineering evidence into public development.
2. Qualify offline data collection and continuity on an approved disposable Windows/Obsidian vault: actual BOM/QEAX, redline/Inkling, Testbench, interruption/recovery, upgrade/restore and source association. No weaker native-write path. Use generic fixtures first, then authorized private representative data.
3. Implement and qualify provider-neutral protected publication: fresh-target reconciliation, immutable UID/PN/CL1, no direct provisional-ID links, two distinct accounts and denial/approval evidence. Complete private IT trust/configuration.
4. Continue controlled document and PDM/SharePoint workflows, catalog migration, standard quantity support and safe AI read/proposal interfaces according to the [roadmap](product-definition/08_Roadmap.md).
5. Reconcile remaining legacy constraints; qualify exact paired operational/IT source/evidence deliverables, confirm approved PCBA kit/inventory, and obtain engineering/IT authorization. No production release until all applicable gates pass.

## References

- [Engineering imports](ENGINEERING_IMPORTS.md) · [Abstract concept library](ABSTRACT_CONCEPT_LIBRARY.md) · [Identity transition](IDENTITY_TRANSITION.md) · [Offline ID publication](OFFLINE_ID_PUBLICATION.md)
- [Storage authority and AI](STORAGE_AUTHORITY_AND_AI.md) · [Controlled Windows operation](CONTROLLED_WINDOWS_OPERATION.md) · [Acceptance register](../testing/acceptance/register.json)
- [Historical evidence through 0.20.145](history/REBASELINE_CHECKPOINT_THROUGH_0.20.145.md) (repository only; not active guidance) · CHANGELOG for implementation history.

Do not use this page as a substitute for current source, exact test evidence or human authorization.


Local candidate 0.20.161 builds from the exact 0.20.160 evaluation source, with [Specify workflow](product-definition/workflows/SPC_Specify.md) proposal-only review. Pinned target and inheritance, reusable source references, typed proposed scalar fields with applicability and bounds, explicit identity route and requirement-quality gates. Full context checked under the desktop write guard. Existing required gates retained; authoritative edits, follow-up launch, review and release remain separate. Historical completed SPC without basis read-only. No remote ancestry or production approval; previous desktop/provider/numbering/restore holds retained. See candidate verification for observed results.


## 0.20.173 — Procedure lineage candidate
Continue from exact published 0.20.172 (59a9c36), not main. [Lineage checkpoint](development/PROCEDURE_LINEAGE_0.20.173.md) records immutable proposal and source-level version-witness design, CI failure and qualification holds. Subsequent Procedure Apply remains blocked.
