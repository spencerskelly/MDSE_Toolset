# Changelog

Notable changes to the toolchain and its governance. Newest first. Tool releases are also recorded in the release manifest once `tools/base-vault` exists.

## Unreleased

### Candidate toolset 0.20.176 — Combine the published branch with the source ZIP features (2026-12-26)

- **Workbench 0.17.118 / Testbench 0.2.80 / Importer and toolset 0.20.176:** Combine the published branch with the source ZIP features; clearer form responses and value checks
- **Release status:** internal candidate; not deployed.

### Candidate toolset 0.20.175 — Consolidate branch history, category hints, and stable flow disclosure (2026-12-26)

- **Workbench 0.17.117 / Testbench 0.2.79 / Importer and toolset 0.20.175:** Consolidate branch history, category hints, and stable flow disclosure
- **Release status:** internal candidate; not deployed.

### Candidate toolset 0.20.174 — Task-first browser regression reconciliation and stable model context (2026-12-26)

- **Workbench 0.17.116 / Testbench 0.2.78 / Importer and toolset 0.20.174:** Task-first browser regression reconciliation and stable model context
- **Release status:** internal candidate; not deployed.

### Candidate toolset 0.20.173 — Immutable Procedure lineage witness preview and checked proposal retention (2026-12-25)

- **Workbench 0.17.115 / Testbench 0.2.77 / Importer and toolset 0.20.173:** Immutable Procedure lineage witness preview and checked proposal retention; subsequent Apply held
- **Release status:** internal candidate; not deployed.

### Candidate toolset 0.20.172 — Close workflow recovery audit, preserve exact write guards and compile under strict… (2026-12-25)

- **Workbench 0.17.114 / Testbench 0.2.76 / Importer 0.20.170 / Toolset 0.20.172:** Close workflow recovery audit, preserve exact write guards and compile under strict TypeScript
- **Release status:** internal candidate; not deployed.

### Candidate toolset 0.20.171 — Reconcile fictional defaults and fixture privacy cleanup with recovered 0.20.170 baseline (2026-12-25)

- **Workbench 0.17.113 / Importer 0.20.169 / Toolset 0.20.171:** Reconcile fictional defaults and fixture privacy cleanup with recovered 0.20.170 baseline
- **Release status:** internal candidate; not deployed.

### Prior remote cleanup branch (0.20.127-cleanup.1) — Fictional defaults and fixtures (historical; ported into 0.20.171)

- Default product lines, product family words, BOM test rows and the single-note Workbench fixture are fictional (D-0174, DAT-002). No parser, write or review behavior changed.
- **Before the next import into an existing vault**, list your own product lines on the `- Product lines:` line of `99_System/06_Config/BOM Categories.md`. A vault without that line uses the fictional defaults, so its products would be filed as assemblies.
- The original cleanup branch used Importer 0.20.125-cleanup.1 and Workbench 0.17.83-cleanup.1 (both bundle the default list); Testbench and Bootstrap unchanged; no vault schema change.
- Five compatibility rules lost only their example names (IMP-095, BOM-029, BOM-067, WKB-068, WKB-085); the pinned inventory hashes were updated to match.

### Candidate toolset 0.20.129 — Workbench migration progress (2026-12-21)

- Existing intake review opens a validated, read-only location progress overview and searchable exception details, with old snapshot support; no new writer, automatic AI or file action.
- Workbench 0.17.85; Importer 0.20.127; Testbench 0.2.50 (shared bundled source version); candidate only.

### Candidate toolset 0.20.128 — Guided private intake action drafts (2026-12-20)

- Workbench Engineering imports drafts explicit scoped queue, preparation, manual returned JSON and reviewed decision actions against a private snapshot. Local companion checks current state and reuses existing queue functions; no vault writer or AI calls.
- Workbench 0.17.84; Importer 0.20.126; Testbench 0.2.49 (shared bundled source version); candidate only.

### Candidate toolset 0.20.127 — Read-only intake integration (2026-12-20)

- Existing Engineering imports and My work expose a vault-UID-bound, checksummed private intake snapshot. No AI calls, new register, file actions, or vault writes.
- Workbench 0.17.83; Importer 0.20.125; Testbench 0.2.48 (shared bundled source version); candidate only, not deployed.

### Candidate toolset 0.20.126 — Windows checkpoint package path correction (2026-12-19)

- Use canonical fixture paths in the extracted Windows package smoke; clarify checkpoint alias refusal. Strict no-redirect policy unchanged. Historical 0.20.120 to 0.20.125 upgrade passed with 38 protected files.
- Toolset 0.20.126; application components and vault model schema unchanged. Windows package validation pending.

### Candidate toolset 0.20.125 — Upgrade continuity (2026-12-19)

- Complete private checkpoint and non-overwriting restore CLI; offline Apply requires exact current checkpoint and verifies protected pre-existing bytes before recording completion. Add package smoke and historical populated-vault upgrade check.
- Toolset 0.20.125, Importer 0.20.124, Workbench 0.17.82, Testbench 0.2.47; vault model schema unchanged. Separate external and off-vault backups required. No automatic migration or rollback.

### Candidate toolset 0.20.124 — Durable private-stage source witness (2026-12-19)

- Bound staging retains exact candidate source in the schema-2 intent before Git writes. Git synchronizes new objects; immutable existing objects are verified without changing permissions. Historical checks hold on missing or altered source/object; no automatic repair or live-index installation.
- Importer 0.20.123, Workbench 0.17.82, Testbench 0.2.47. No vault model schema change; older applications conservatively hold new private-stage intent schema.
- Internal candidate; not deployed.

### Candidate toolset 0.20.123 — Scoped desktop durability host (2026-12-19)

- Workbench and Testbench managed leases, evidence, note/report target verification and redline output use an explicit scoped desktop host. Windows unbound writes hold before lease creation; read-only inspection remains available. Native candidate and host tests remain fixture-only. No loader or activation authority.
- Importer 0.20.122, Workbench 0.17.81, Testbench 0.2.46; no vault schema change.
- Internal candidate; not deployed.

### Candidate toolset 0.20.122 — Redline lease ownership (2026-12-19)

- Pull, export and recovery share the existing outer engineering mutation lease instead of attempting a non-reentrant second acquisition. Add actual plugin-shell regression coverage. Existing authorization, journals and persistence checks remain.
- Importer 0.20.121, Workbench 0.17.80, Testbench 0.2.45; no vault schema change.
- Internal candidate; not deployed.

### Candidate toolset 0.20.121 — Verified redline flow reconciliation (2026-12-19)

- Verify completed redline export against the retained intent, exact source/revision, destination binding and both file fingerprints before restoring the local flow link. Preserve all files and hold on changed data; no release authority.
- Importer 0.20.120, Workbench 0.17.79, Testbench 0.2.44; no vault schema change.
- Internal candidate; not deployed.

### Candidate toolset 0.20.120 — Private release review viewer (2026-12-19)

- Add read-only private release-summary viewer to Workbench Collaboration Review; no authority or historical path navigation.
- Importer 0.20.119, Workbench 0.17.78, Testbench 0.2.43; no vault schema change.
- Internal candidate; not deployed.

### Candidate toolset 0.20.119

- Serialize personal settings writes and snapshot mutable UI values before queueing; verify loaded baseline and identity before writes, compare readback, preserve unknown top-level fields and hold uncertain sessions. Keep existing Obsidian/legacy storage and JSON format. No identity or native durability claim.
- Importer 0.20.118, Workbench 0.17.77, Testbench 0.2.42; no vault schema change.

### Candidate toolset 0.20.118

- Complete Testbench synthetic path API with POSIX separator required for nested checkpoint directory identity checks; report local save errors directly during lifecycle testing.

- Extend Testbench browser fixture to exercise local-only filesystem staging, exact file identity and file flush calls; no directory-flush or managed-write emulation. Assert staging and rename are reached and surface initialization failures directly.

- Correct the standalone draft adapter contract: preserve the original two-argument write and expose compare-write separately. Run standalone save/reopen/stale-writer tests against both legacy and actual staged desktop hosts.

- Managed review-observation shards use exclusive creation or verified ignored sibling staging before replacement, independent target persistence checks before and after mutation and before receipt. Legacy readback-only paths remain unchanged.

- Stage and file-flush local desktop database replacement before same-directory rename; recheck baseline, preserve failed staging and verify retained checkpoint bytes. No native directory durability claim. Legacy personal adapter and browser paths unchanged.
- Importer 0.20.117, Workbench 0.17.76, Testbench 0.2.41; no vault schema change.

### Candidate toolset 0.20.117

- Correct browser integration oracle for session-owned preview paths, explicit cleanup and saved-canvas scope; assert foreign preview edits are refused and old previews survive startup/unload.

- Retain managed saved canvas creation and edits as text transactions with independent persistence verification; allow reviewed saved canvas recovery without model-index pollution. Use session-owned ignored scratch preview paths and stop automatic preview deletion. No native activation.
- Importer 0.20.116, Workbench 0.17.75, Testbench 0.2.40; no vault schema change.

### Candidate toolset 0.20.116

- Route managed Workbench and Testbench generated guides through retained text transactions. Require exact matching frontmatter generation markers and flow identity; preserve hand-kept guides. No native activation.
- Importer 0.20.115, Workbench 0.17.74, Testbench 0.2.39; no vault schema change.

### Candidate toolset 0.20.115

- Use exclusive managed Testbench binary capture and explicit retained-binary target verification before completion. Redline creation rechecks retained target before receipt. No native activation.
- Importer 0.20.114, Workbench 0.17.73, Testbench 0.2.38; no vault schema change.

### Candidate toolset 0.20.114

- Verify redline working copy, export intent and destination file/directory persistence; bind retries to local destination identity and hold legacy unbound intents. No provider activation or automatic cleanup.
- Importer 0.20.113, Workbench 0.17.72, Testbench 0.2.37; no vault schema change. Existing unbound export intents require review.

### Candidate toolset 0.20.113

- Independently verify managed Workbench and Testbench text target bytes, file flush and directory flush before a completion receipt; preserve held intent on refusal. No native activation.
- Importer 0.20.112, Workbench 0.17.71, Testbench 0.2.36; no schema change.

### Candidate toolset 0.20.112

- Consolidate Workbench Git journal, import receipts and managed document creation behind the shared root-bound desktop evidence writer.
- Importer 0.20.111, Workbench 0.17.70, Testbench 0.2.35; no schema change.

### Candidate toolset 0.20.111

- Integrate explicit directory durability ports into cooperative workspace leases and private Git staging; no native activation.
- Importer 0.20.110, Workbench 0.17.69, Testbench 0.2.34; no schema change.

### Candidate toolset 0.20.110

- Integrate explicit Core directory durability port without binding a native provider or enabling Windows writes.
- Importer 0.20.109, Workbench 0.17.68, Testbench 0.2.33; no schema change.

### Candidate toolset 0.20.109

- Generate exact, read-only quantity edit previews; hold ambiguous members and non-quantity changes.
- Importer 0.20.108; no schema change.

### Candidate toolset 0.20.108

- Export exact private BOM revision scope evidence without authorizing writes; align browser regression tests with guarded import.
- Importer 0.20.107; no schema change.

### Candidate toolset 0.20.107

- Enforce BOM ownership in revision imports and hold automatic Workbench structure resolution.
- Importer 0.20.106, Workbench 0.17.67, Testbench 0.2.32. No schema version change.

### Candidate toolset 0.20.106

- Hold unconfirmed BOM structure changes for review; correct vault compatibility contract.
- Importer 0.20.105, Workbench 0.17.66. No schema version change. Evaluation only.

### Candidate toolset 0.20.105 — redline and vault update continuity (2026-12-17)

- Reconcile redline export provenance and retry; retain editable source; block implicit vault schema migration.
- Workbench 0.17.65, Testbench 0.2.31, Importer 0.20.104. Evaluation only; desktop qualification pending.

### Candidate toolset 0.20.104 — GitLab identity preflight and retire new SharePoint vault creation (2026-12-17)

- **Importer and toolset 0.20.104:** GitLab identity preflight and retire new SharePoint vault creation
- **Release status:** internal candidate; not deployed.

### Candidate toolset 0.20.103 — Vault update accepts Obsidian's object-form core-plugins.json and names the file it… (2026-12-14)

- **Importer and toolset 0.20.103:** Vault update accepts Obsidian's object-form core-plugins.json and names the file it holds on
- **Release status:** internal candidate; not deployed.

### Candidate toolset 0.20.102 — Legacy reconciliation (2026-12-14)

- **Importer and toolset 0.20.102:** Legacy reconciliation: strict Markdown reads, separate reconciliation outcomes, staged-run safety and full-row regression
- **Release status:** internal candidate; not deployed.

### Candidate toolset 0.20.101 — Engineering intake candidate preflight and workspace contract (2026-12-14)

- **Importer and toolset 0.20.101:** Engineering intake candidate preflight and workspace contract
- **Release status:** internal candidate; not deployed.

### Candidate toolset 0.20.100 — Workbench search and Add to Canvas fixes (2026-12-13)

- **Workbench 0.17.64 / Importer 0.20.99 / toolset 0.20.100:** Search results: row layout fixed, add result shown beside the buttons, Canvas zooms to added cards, open Canvas found without clicking into it, clearer SharePoint author message.
- **Release status:** internal candidate; not deployed.

### Candidate toolset 0.20.99 — Standalone redline flow (2026-12-11)

- **Workbench 0.17.63 / Importer and toolset 0.20.99:** Standalone redline flow: pull any linked file, mark up in Obsidian, export to the redlines folder (D-0210 stage 3)
- **Release status:** internal candidate; not deployed.

### Candidate toolset 0.20.98 — Full view and page and comment links for external PDFs (D-0210 stage 2) (2026-12-11)

- **Workbench 0.17.62 / Importer and toolset 0.20.98:** Full view and page and comment links for external PDFs (D-0210 stage 2)
- **Release status:** internal candidate; not deployed.

### Candidate toolset 0.20.97 — External file search, kept folder listing and file cache (D-0210 stage 1) (2026-12-11)

- **Workbench 0.17.61 / Importer and toolset 0.20.97:** External file search, kept folder listing and file cache (D-0210 stage 1)
- **Release status:** internal candidate; not deployed.

### Candidate toolset 0.20.96 — Vault data contract, exchange package export and bring-in (D-0209) (2026-12-10)

- **Importer and toolset 0.20.96:** Vault data contract, exchange package export and bring-in (D-0209)
- **Release status:** internal candidate; not deployed.

### Candidate toolset 0.20.95 — Parts and assemblies filed by type (BOM/Parts/<Part|Assembly>/<Type>) (2026-12-10)

- **Workbench 0.17.60 / Importer and toolset 0.20.95:** Parts and assemblies filed by type (BOM/Parts/<Part|Assembly>/<Type>); keyword table is the all-BOMs taxonomy with first-word rules and the older names as also names; Demostation product line; ASSY before a product line (D-0208)
- **Release status:** internal candidate; not deployed.

### Candidate toolset 0.20.94 — Products are the product lines and top non-product assemblies sit in Assembly (D-0206) (2026-12-10)

- **Importer and toolset 0.20.94:** Products are the product lines and top non-product assemblies sit in Assembly (D-0206); reference designators split over rows are one line; the latest BOM import replaces a revision's structure lines, keeping the old ones in the note (D-0207)
- **Release status:** internal candidate; not deployed.

### Candidate toolset 0.20.93 — Toolset review (2026-12-10)

- **Importer and toolset 0.20.93:** Toolset review: BOM folders follow the file's Subtype column (D-0204); import check accounts for kept history rows and lists everything; redline dates kept in revision notes; line differences offered with a new CL2 (D-0205); Windows-safe category names, scan read retry, writable released on failure
- **Release status:** internal candidate; not deployed.

### Candidate toolset 0.20.92 — SharePoint vaults (D-0203, GOV-038) (2026-12-10)

- **Workbench 0.17.59 / Bootstrap 0.1.8 / Testbench 0.2.30 / Importer and toolset 0.20.92:** SharePoint vaults (D-0203, GOV-038): only registered people import or edit; each PC keeps the person's identity, Workbench/Testbench drafts, settings and databases outside the synced folder; Users panel in the Importer and Manage SharePoint users in Bootstrap register people; no separate profile activation
- **Release status:** internal candidate; not deployed.

### Candidate toolset 0.20.91 — Importer guarded retries on the D-0200 pipeline (2026-12-10)

- **Importer and toolset 0.20.91:** Importer guarded retries on the D-0200 pipeline: a transient sync/antivirus error is retried only after a fresh read shows the target unchanged; existing targets never recreated; new files created once and only their own empty placeholder retried; reads retried; planned file/folder name collisions and ambiguous folders held; BOM Apply rechecks source fingerprints
- **Release status:** internal candidate; not deployed.

### Candidate toolset 0.20.90 — Importer output integrity (2026-12-10)

- **Importer and toolset 0.20.90:** Importer output integrity: ZIP32 path/collision hardening and explicit directories; every ZIP verified entry by entry before download; failed EA/BOM generation writes nothing; recovery ZIP if a new-vault write fails; write-phase progress
- **Release status:** internal candidate; not deployed.

### Candidate toolset 0.20.89 — Base vault (2026-12-10)

- **Bootstrap 0.1.7 / Importer and toolset 0.20.89:** Base vault: SysML v2 relationship reference notes in 99_System/04_Language/Relationships (generated, not model authority); review-only endpoint matrix and EA crosswalk in governance/language
- **Release status:** internal candidate; not deployed.

### Candidate toolset 0.20.88 — EA conflicts (2026-12-10)

- **Workbench 0.17.58 / Importer and toolset 0.20.88:** EA conflicts: one review callout per import (IMP-083)
- **Release status:** internal candidate; not deployed.

### Candidate toolset 0.20.87 — Import check counts review items (2026-12-10)

- **Importer and toolset 0.20.87:** Import check counts review items; copies kept until complete (D-0202)
- **Release status:** internal candidate; not deployed.

### Candidate toolset 0.20.86 — Cache work-folder runs (D-0200) (2026-12-10)

- **Importer and toolset 0.20.86:** Cache work-folder runs (D-0200)
- **Release status:** internal candidate; not deployed.

### Candidate toolset 0.20.85 — Automatic BOM rescan after changed notes (D-0200) (2026-12-10)

- **Importer and toolset 0.20.85:** Automatic BOM rescan after changed notes (D-0200)
- **Release status:** internal candidate; not deployed.

### Candidate toolset 0.20.84 — Previous-value source from import records (D-0199) (2026-12-10)

- **Importer and toolset 0.20.84:** Previous-value source from import records (D-0199)
- **Release status:** internal candidate; not deployed.

### Candidate toolset 0.20.83 — Testbench bundles compare and redlines (2026-12-10)

- **Testbench 0.2.29 / Importer and toolset 0.20.83:** Testbench bundles compare and redlines
- **Release status:** internal candidate; not deployed.

### Candidate toolset 0.20.82 — Vault records its collaboration mode (D-0196) (2026-12-10)

- **Importer and toolset 0.20.82:** Vault records its collaboration mode (D-0196)
- **Release status:** internal candidate; not deployed.

### Candidate toolset 0.20.81 — Work folder runs belong to their vault (2026-12-10)

- **Importer and toolset 0.20.81:** Work folder runs belong to their vault; staged runs promote oldest first; work-folder access asked at click; run ids avoid work-folder runs; a changed run note is held
- **Release status:** internal candidate; not deployed.

### Candidate toolset 0.20.80 — Import pipeline and guard find BOM parents by note id (linear index) (2026-12-10)

- **Importer and toolset 0.20.80:** Import pipeline and guard find BOM parents by note id (linear index); iterative children-first order
- **Release status:** internal candidate; not deployed.

### Candidate toolset 0.20.79 — IMP-142 import pipeline (2026-12-10)

- **Importer and toolset 0.20.79:** IMP-142 import pipeline: local work folder, children first, failed files pause the run with Resume, changed notes not overwritten, Stage only and Promote, about 30 s write retries
- **Release status:** internal candidate; not deployed.

### Candidate toolset 0.20.78 — WKB-084 change resolution (2026-12-10)

- **Workbench 0.17.57 / Importer and toolset 0.20.78:** WKB-084 change resolution: note-by-note and change-type views over import records, filters by import and status, Keep existing / Accept imported / Enter value with comment, bulk Accept for earlier-import values, resolver recorded
- **Release status:** internal candidate; not deployed.

### Candidate toolset 0.20.77 — GOV-035/D-0201 (2026-12-09)

- **Workbench 0.17.56 / Testbench 0.2.28 / Importer and toolset 0.20.77:** GOV-035/D-0201: in a SharePoint vault, Workbench and Testbench crash-recovery logs are written on this PC (local app data), checked there, and read there for import history; a Workbench import with decision and reconciliation records is finished for the import guard
- **Release status:** internal candidate; not deployed.

### Candidate toolset 0.20.76 — Fix (2026-12-09)

- **Workbench 0.17.55 / Testbench 0.2.27 / Importer and toolset 0.20.76:** Fix: Workbench and Testbench bundles include import_receipt, so schema-3 import records read as finished (0.20.73-0.20.75 read them as unfinished); bundle name check added
- **Release status:** internal candidate; not deployed.

### Candidate toolset 0.20.75 — Fix (2026-12-09)

- **Importer and toolset 0.20.75:** Fix: BOM decision lookups tolerate a scan without the item index (smoke test regression in 0.20.74)
- **Release status:** internal candidate; not deployed.

### Candidate toolset 0.20.74 — D-0199 BOM updates (2026-12-09)

- **Importer and toolset 0.20.74:** D-0199 BOM updates: additions applied; changes and removals flagged on the note and recorded as review items, never applied; unstamped notes compared, not skipped; EA receipt entries carry values
- **Release status:** internal candidate; not deployed.

### Candidate toolset 0.20.73 — IMP-141 import record (2026-12-09)

- **Bootstrap 0.1.6 / Importer and toolset 0.20.73:** IMP-141 import record: schema-3 JSON receipt written last, hash in the changelog; Workbench reads schema-3 receipts; Git vaults commit receipts (D-0198)
- **Release status:** internal candidate; not deployed.

### Candidate toolset 0.20.72 — IMP-143 import write guard (2026-12-09)

- **Importer and toolset 0.20.72:** IMP-143 import write guard: finished logs and receipts never block; unfinished operations hold only their notes (D-0201)
- **Release status:** internal candidate; not deployed.

### Candidate 0.20.69 — Revision-bound redline working copy

- Create a revision-bound vault redline working copy from a fingerprinted linked drawing; embed on the revision note and open for editing in the existing desktop editor. Standalone pilot only. Retain original source hash and initial binary transaction, never overwrite the source or an existing redline. Existing managed write gates unchanged; actual page markup editor, stamping and managed operation recovery pending.

### Candidate 0.20.68 — Record-only BOM observation export

- Record-only description observation export retaining pending and denied before/observed values, source identity and related source cells without engineering writes. First slice only, no integrated cross-import register or automatic resolution. Pending build and regression qualification.

### Candidate 0.20.67 — BOM classification correction

- Separate commercial Product classification from source BOM position; preserve existing paths and flag disagreements for review. Experimental 0.20.66 Core delta remains separate and is not integrated. Rebuild and verify all paired artifacts before distribution.

### Candidate 0.20.65 — Vault-first Importer

- Working vault selection follows author identification. Keep selected vault across BOM selections, switch between import and maintenance, explicitly clear sources or choose new ZIP. Invalidate stale plans on source/target/author change and lock interaction during in-flight operations. Read-only selection never retains a previous writable target. Existing-vault tool updates are opt-in; managed deployment gates unchanged. Session-only folder retention; no permanent browser authorization.

### Candidate 0.20.64 — Importer startup hotfix

- PILOT-001 (P1): raw embedded Testbench phone-page closing script tag terminated the containing Importer script, rendering source text and preventing source selection. Serialize all inline JSON with HTML-safe Unicode escapes while preserving decoded plugin bytes. Verify actual HTML script boundaries and syntax at build time; require real Chrome offline startup, author registration, synthetic BOM recognition and embedded plugin SHA-256 before publishing the integrated artifact. Withdraw 0.20.63 Importer from pilot use.

### Candidate 0.20.63 — Large-vault responsiveness

- Workbench 0.17.53 uses bounded top-K search with unchanged ranking, cancellable batched asynchronous search, 150 ms input debounce and search-only DOM refresh. Flow menu uses My work/Local drafts instead of scanning all notes on every draw. Dashboard reused for unchanged model index, relationship resolution yields while retaining complete edge rebuild, initial reads preserve enumeration order, and plain-note changes avoid unnecessary panel refreshes.

### Candidate 0.20.62 — Contextual navigation

- Workbench 0.17.52 separates investigation from artifact opening, restores recent read-only contexts by unique UID, remembers pinned context locally, adds contextual actions, suspends selection during workspace review and prevents ordinary-command panel relocation. Common explicit navigation protects active editor forms. No new shared data writes.

### Candidate 0.20.61 — Unified engineering imports

- Workbench 0.17.51 adds shared import intake, original source fingerprint matching before UI approval, BOM category/decision review, current versus projected source reconciliation, searchable note changes and history, explicit review and dependency-closed Apply/Deny. Existing BOM + sales and QEAX planners retained. Drawing/document scan views embedded in Workspace; managed document and inventory actions accessible. New Base Vault ignores import receipts.

### Candidate 0.20.60 — Offline toolset deployment

- Bootstrap 0.1.5 provides installed/locked/loaded version and activation inspection; startup is read-only. Base Vault includes Testbench alongside Workbench and Bootstrap. New administrative `toolset:deploy` command reuses the existing deployment planner/journal for approved offline updates and separate activation-list changes, preserving user settings, engineering notes and databases. No downgrade, automatic activation/restart or remote version polling.

### Candidate 0.20.59 — Engineering handoff manifest

- Workbench 0.17.50 prepares a review-only flow/ECO-scoped manifest of engineering records, elements, documents, verification reports, source fingerprints, approval references, integrity findings and Git scope. Re-inspection before export, no stage/commit/push/release action. Policy-excluded paths and external document locations withheld.

### Candidate 0.20.58 — Engineering work queue

- Workbench 0.17.49 adds My work: active personal flows, pending approval assignments (recorded versus proposed), related work, overlapping exact claims, next sections, deferred fields and handoff candidates. Uses existing records without new authority. Correct malformed panel navigation tail.

### Candidate 0.20.57 — Testbench unfinished runs

- Testbench 0.2.26 adds Local runs with progress, current save status, saved in-progress report access, first unfinished step resumption, explicit local save and selective missing-run checkpoint recovery. Exact report baseline guards changes; retained measurements and evidence references are never replaced automatically. Evidence readback before report save and checkpoint recovery; submitted reports remain immutable. No full-database restoration.

### Candidate 0.20.56 — Personal engineering drafts

- Workbench 0.17.48 lists all private flow drafts, including local edits to submitted flows, supports filtering, explicit save, resume and selective restore of an eligible missing row from verified checkpoints. Exact shared-flow baseline hash guards resume and submission; stale/legacy submitted drafts are preserved instead of silently deleted. Immediate local SQLite capture with coalesced disk saves; no whole-database replacement or engineering publication during recovery.

### Candidate 0.20.55 — Unified workspace management

- Workbench 0.17.47 provides a Workspace overview in the existing sidebar/pop-out with identity, enrollment, lease, cached Git status, local draft status, installed manifest versions, and searchable integrity findings. Contextual transaction, import, document, collaboration and local checkpoint review stays inside the same panel; Engineering returns to the preserved model context. Local Git review remains available without valid enrollment; remote observation and mutation authority unchanged. No new recovery authorization.

### Candidate 0.20.54 — Administrative workspace enrollment

- New `npm run workspace:enroll -- ...` administrative command provisions a missing local schema-2 marker or migrates schema-1 from an already committed shared enrollment policy. Exact approved preview, shared lease, retained intent, durable readback and terminal receipt; reviewed reconciliation only for an intact already-applied marker. Shared coordination and desktop journal gate hold interrupted or contradictory enrollment evidence. Browser/Bootstrap refuse enrollment evidence. Workbench 0.17.46; Testbench 0.2.25; Bootstrap 0.1.4. No policy publication or release authority.

### Candidate 0.20.53 — Workspace enrollment and downgrade protection

- Git-backed desktop workspaces require a local managed coordination marker. Optional shared enrollment policy binds schema-2 marker to stable vault UID; missing/conflicting witnesses hold. Browser/Bootstrap cannot mutate Git-backed or policy-managed vaults; non-Git legacy compatibility remains. Desktop local draft checkpoint route stays separate and honors the shared lease; import and document history use read-only inspection. Workbench 0.17.45; Testbench 0.2.24; Bootstrap 0.1.3. No production authorization.

### Candidate 0.20.52 — Cross-tool legacy import holds

- Shared browser import journal reader checks historical prepared/receipt pairs without claiming durability or current content verification. Desktop and browser outer write gates hold incomplete/conflicting records. Browser direct Apply and deployment require desktop handoff when native journal evidence exists, even without a coordination marker. Workbench 0.17.44; Testbench 0.2.23. No production authorization.

### Candidate 0.20.51 — Private staging in shared integrity gate

- Workbench 0.17.43 and Testbench 0.2.22 inspect private Git staging history at existing outer managed desktop operation boundaries. Native read-only Git verifies retained index entries and reviewed evidence; unresolved, corrupt or unsupported metadata holds. No new recovery action, installation, automatic deletion or production authorization.

### Candidate 0.20.50 — Shared Bootstrap deployment inspection

- Bootstrap 0.1.2 bundles the exact shared deployment reader in its locked main.js. Read-only inspection reports deployment holds and reviewed history; reviewed history does not authorize repair or activation. Managed repair remains blocked. Tests exercise actual shipped bytes and shared-reader parity. Component version triggers include shared reader dependencies. Workbench and Testbench versions unchanged. No production authorization.

### Candidate 0.20.49 — Recovery build correction

- Separate documentParentHash (exact UTF-8 SHA-256) from documentParentIsHash (format validation). Correct three predicate call sites while preserving content digest call sites. Add known-vector regression. No new recovery scope, Bootstrap changes or production authorization. Workbench 0.17.42; Testbench 0.2.21.

### Candidate 0.20.48 — Pinned deployment recovery

- Correct document parent helper names for flattened bundle scope. New deployment intents pin every bundled configuration path and exact before/after hashes, including unchanged files. Candidate-only terminal recovery accepts only all-after and independently verified pinned release, retains separate resolution and does not activate plugins. Legacy and prior-state cancellation stay held. Bootstrap remains conservative on reviewed deployments. Workbench 0.17.41; Testbench 0.2.20. No production authorization.

### Candidate 0.20.47 — Reviewed document parent terminal disposition

- Narrow candidate-only document parent resolution: exact retained intent and review outcome, validated binary/note children, current content/association and original semantic planner recheck. Historical gate validates separate resolution and retained child evidence without asserting future live equality. Legacy, reuse and no-op operations remain outside this terminal contract. Workbench 0.17.40; Testbench 0.2.19. No production authorization.

### Candidate 0.20.46 — Reviewed import parent terminal disposition

- Candidate-only contract for a missing import reconciliation: bind exact intent/decision, independently validated completed child and full reviewed current row/fact findings in a separate append-only resolution. Shared historical gate recognizes validated record without requiring future live target equality. Approved imports with EA attachments remain held pending explicit child provenance. No production writer or recovery activation. Workbench 0.17.39; Testbench 0.2.18.

### Candidate 0.20.45 — Parent recovery diagnosis

- Correct synthetic recovery host Git check-ignore invocation (literal pathspec option unsupported). Parent import eligibility verifies decision, completed child, current notes and attachment witnesses without clearing its hold. New managed document intents bind binary/note transaction IDs before either child executes; read-only recovery compares explicit completed children and current association. Legacy unbound intents remain held. Workbench 0.17.38; Testbench 0.2.17. No new recovery execution or production authorization.

### Candidate 0.20.44 — Read-only terminal recovery eligibility

- Workbench transaction review shows exact before/after eligibility, historical terminal state or a specific hold reason, with no terminal execution control. Read-only desktop inspection no longer requires managed enrollment, Git ignore checks or filesystem lease creation; existing review observation writes remain guarded. Shared terminal preview checks overlapping or unidentified pending intents. Workbench 0.17.37; Testbench 0.2.16. No production authorization.

### Candidate 0.20.43 — Exact-state terminal recovery contract

- Shared transaction evidence store previews and records a separate exclusive reviewed terminal disposition for a missing receipt only when every target matches one retained before/after state. Preserve original intent/observation; bind exact hashes and target witnesses. Gate recognizes valid terminal record, rejects corruption and late receipts. Authority port required; no UI or production host activation. Workbench 0.17.36; Testbench 0.2.15. No production authorization.

### Candidate 0.20.42 — Controlled Git mutation readiness

- Controlled commit, publish, fast-forward and isolated/private staging require explicit workspace journal readiness before intent and mutation. Live staging stays disabled in Workbench; conflict proposal archive and recovery inspection remain separate. Real Node isolated-stage host uses common filesystem gate under lease. Workbench 0.17.35. No production authorization.

### Candidate 0.20.41 — Bootstrap repair protection

- Bootstrap 0.1.1 verifies the complete locked release before mutation, rejects malformed settings, recognizes pending deployment evidence, and blocks managed/occupied repair until a coordinated host exists. Read-only release inspection remains available. Guard settings and author identity baseline/readback; no automatic disable of already enabled plugins. Workbench and Testbench source versions unchanged. No production authorization.

### Candidate 0.20.40 — Controlled configuration update

- Replace legacy browser vault update rollback with retained deployment intent and hold-on-failure; replan and reject newer installed components or malformed governed configuration; verify full bundled configuration before completion. Desktop and browser import preflights recognize unresolved deployment journals. Managed browser writes remain disabled. Workbench 0.17.34; Testbench 0.2.14. No production authorization.

### Candidate 0.20.39 — Unified workspace journal holds

- Workbench and Testbench inspect transaction, import, managed document and Git journals before outer coordinated engineering operations; separate recovery and read-only commands remain available. New read-only integrity-hold command reports unresolved records. Workbench 0.17.33; Testbench 0.2.13. No production authorization.

### Candidate 0.20.38 — Shared per-user database evidence

- Shared observation append transactions retain complete before and after shard images, preserve explicit absence for creation, and verify both archives in the common desktop gate. Existing owner/type paths and append-only query/conflict behavior remain. Existing unreadable/empty shards are not reset. Workbench 0.17.32; Testbench 0.2.12. No production authorization.

### Candidate 0.20.37 — Read-only local database recovery

- Local checkpoint hashing uses the existing incremental SHA-256 implementation, without a WebCrypto secure-context dependency. Workbench and Testbench add a command to inspect verified local checkpoints and copy kept-row JSON without restoring or modifying primary data. Workbench 0.17.31; Testbench 0.2.11. No production authorization.

### Candidate 0.20.36 — Recoverable local database drafts

- Workbench and Testbench reject unreadable, empty, foreign or incompatible local draft-bearing databases rather than resetting. Retain verified private content-addressed snapshots on first save and kept-row changes; compare primary baseline and verify readback, with visible save holds. Derived-only saves do not generate additional checkpoints. Workbench 0.17.30; Testbench 0.2.10. No production authorization.

### Candidate 0.20.35 — Managed binary document integration

- Workbench new managed document and approved EA attachment copies use shared retained binary creation; preserve existing document and import evidence, verify native file identity on reads and recheck binary content after note association. Workbench 0.17.29; Testbench 0.2.9 unchanged. No production authorization.

### Candidate 0.20.34 — Retained binary test evidence

- Testbench evidence creation uses a shared binary hold transaction, retaining and verifying the full binary image before target creation. Desktop evidence inspection detects missing or corrupt retained images. Browser oracle host updated to simulate desktop reads, without a production bypass. Candidate build runs rebuilt browser/fixture oracles. Workbench 0.17.28; Testbench 0.2.9. No production authorization.

### Candidate 0.20.33 — Shared desktop mutation holds

- Workbench desktop note and shared review database transactions preserve unresolved intent on failure, matching Testbench. Shared evidence gate covers coordinated report, evidence, guide and saved-Canvas changes; legacy desktop checks pending intent without claiming durability. Local drafts and read-only/recovery inspection remain separate. Workbench 0.17.27; Testbench 0.2.8. Existing managed Windows restrictions remain. No production authorization.

### Candidate 0.20.32 — Shared Testbench report transactions

- Testbench text plans and explicit Undo use common guarded transaction orchestration with hold-on-failure, retained intent and receipt, current-content reread, and managed desktop evidence preflight. Legacy desktop readback evidence is not durability qualification. Existing Workbench/Importer compensation policy unchanged. Workbench 0.17.26; Testbench 0.2.7. No production authorization.

### Candidate 0.20.31 — Native filesystem identity and durability guard

- Native filesystem identity for Git roots; explicit directory durability preflight before managed journal and evidence writes; unsupported managed Windows writes remain blocked. Workbench 0.17.25; Testbench 0.2.6. No pilot or production authorization.

### Candidate 0.20.30 — Recovery disposition and lease diagnostics

- Correct binary recovery inspection Web Crypto type incompatibility. Record explicit local recovery observations in separate exclusive evidence records without clearing transaction blocks. Inspect one retained transaction without rescanning every other journal. Display cooperative lease state without acquiring or removing the lease. Workbench 0.17.24, Testbench 0.2.5 (shared coordination update).

### Candidate 0.20.29 — Transaction recovery and integrated regression

- Correct ordinary undo status without changing number retention. Add managed transaction current-target recovery inspection, check unresolved journals before import or managed-document side effects, and reject shallow/substituted Git history and hidden index entries for controlled mutation. Verify synthetic desktop clone and artifact baselines. Workbench 0.17.23; Testbench unchanged.

### Candidate 0.20.28 — Qualification and integrity corrections

- Align browser API test doubles and transaction recovery expectations; require final transaction-wide postimage readback. Managed Workbench transaction journal uses exclusive creation and file/directory flush, with incomplete/conflicting evidence blocking additional managed transactions. Add synthetic disposable desktop fixture and local private-identifier audit; replace identified discussion-derived test literals. Workbench 0.17.22, Testbench unchanged.

### Candidate 0.20.27 — Index performance and scalability

- Reuse unchanged note parses in Workbench and Testbench, regenerate global relationship maps, coalesce refreshes against stable snapshots, and reuse baseline parses during import validation. Batch snapshot SHA-256 without changing fingerprint format. Add index metrics and 10,000-note synthetic parity benchmark. Workbench 0.17.21, Testbench 0.2.4.

### Candidate 0.20.26 — Bulk document integration

- Shared byte identity across document inventory, managed copies, EA attachment handoff and Testbench evidence. Bounded duplicate report and export, read-only managed-document recovery review, approved EA attachment creation/reuse before note transaction, and attachment readback in import history. Preserve partial files, no automatic deletion or replacement. Workbench 0.17.20, Testbench 0.2.3.

### Candidate 0.20.25 — Managed document copy pilot

- Add an explicit desktop managed-document import with content fingerprint, duplicate detection inside the managed store, revision-aware existing mdse-file association, exclusive binary creation and durable intent/outcome. Preserve original external documents and existing references; retain verified binary if association fails. Workbench 0.17.19.

### Candidate 0.20.24 — Import coverage expansion

- Fix row evidence export for worksheet rows without generated targets. Extend shared packages to EA model notes and governed BOM document notes; retain EA ledger witnesses and pending attachment fingerprints. Block incomplete binary additions. Compare selected scalar source-derived facts separately from row coverage. Explicitly reconstruct missing reconciliation only after verified terminal receipt and matching current target states, preserving original evidence. Workbench 0.17.18.

### Candidate 0.20.23 — Import reconciliation and history

- Retain structured worksheet-row witnesses and proposal decisions in BOM packages. Reconcile generated relationships and required note identities against the actual post-transaction vault, preserve linked intent/transaction/outcome evidence, and inspect historical versus current results in Workbench. Unresolved imports block new package application; no automatic replay or rollback. Workbench 0.17.17.

### Candidate 0.20.22 — Coordinated desktop BOM import pilot

- Export dependency-closed reviewed BOM note changes as a fingerprinted JSON package; Workbench contextual review verifies vault snapshot, path scope, protected identities and recognized model relationships, then records an explicit group approval/denial using the existing coordinated transaction service. No automatic file deletions, toolset update, binary import, Git publication or release. Workbench 0.17.16.

### Candidate 0.20.21 — Unified writer coordination pilot

- Common exclusive filesystem lease for managed Workbench/Testbench writes, Git observation and private staging, category changes routed through common transaction, browser importer managed-workspace direct-write guard. Workbench 0.17.15, Testbench 0.2.2. No automatic Git mutation or production enrollment.

### Candidate 0.20.20 — Private-index staging and workspace coordination

- Core workspace lease and journaled staging preparation, Node-only private-index adapter, exact reviewed blob and index checks, restart inspection, real disposable Git regression fixtures. No live index or worktree installation; Workbench 0.17.14 unchanged.

### Candidate 0.20.19 — Controlled resolution proposals

- Explicit choices and reasons for supported scalar index conflicts, pinned three-object identity, workspace identity and relationship checks, exclusive local source-version archive, and staging capability contract. Desktop proposal recording only; index/worktree unchanged. Workbench 0.17.14.

### Candidate 0.20.18 — Engineering-aware conflict review

- Three-way raw property comparison, protected identity/revision/lifecycle/approval and sourcing fields, narrowly scoped draft scalar proposals, advisory SysML usage and relationship comparison, append-only user DB record comparison. No automatic merge or data mutation. Workbench 0.17.13.

### Candidate 0.20.17 — Collaboration recovery and conflict comparison

- Correct publication settings variable collision from 0.20.16. Compare pinned common ancestor and competing index/commit blobs without checkout; explicit exact-state journal recovery with append-only resolution and exclusive desktop writes. No file/index resolution, commit, push or merge control enabled. Workbench 0.17.12.

### Candidate 0.20.16 — Workbench collaboration review

- Inline Collaboration view with local changes, cached/observed branch history, configured path eligibility, and local operation journal. Explicit shared-branch review can fetch objects without moving refs. No commit, publish, merge or recovery mutation controls. Workbench 0.17.11.

### Candidate 0.20.15 — Controlled commits and publication safeguards

- Explicit staged-tree commits with attributable actor, full introduced-history checks, append-only operation journal contract and uncertain-outcome gate. Core only; desktop mutations remain disabled.

### Candidate 0.20.14 — Guarded committed synchronization

- Core-only preview and explicit application of ancestry-verified publication and incoming fast-forward, endpoint fingerprint, exact remote lease, stale plan rejection, divergence review and uncertain outcome reporting. Synthetic local Git repositories exercise operation and concurrent remote change. No production or desktop mutation integration.

### Candidate 0.20.13 — Desktop Git collaboration monitor

- Explicit remote/branch, bounded read-only Git checks, periodic and manual Workbench status, transaction gate for planned note edits, Undo and shared observations. Automatic Git mutations remain disabled. Fix Node strip-only syntax in synchronization controller.

### Candidate 0.20.12 — Model-guided verification reuse

- Explicit requirement candidates, setup/state grouping, case source snapshot and submitted report preservation.

### Candidate 0.20.11 — Unified contextual Workbench

- Explicit Canvas context, search artifact isolation, pinned flow selection and combined scoped review, guarded review mutations. D-0189.

### Candidate 0.20.10 — Common property validation

- Approved PLM and ECO bindings share Core field registry and validation. D-0188.

### Candidate 0.20.9 — Per-user shared operational databases

- Explicit shared review observations, per-owner/type SQLite shards and duplicate diagnostics. D-0187.

### Candidate 0.20.8 — Shared guarded transactions

- Shared Workbench and importer transaction orchestration, durable intent, verified writes, guarded undo and conflict-preserving rollback. D-0186.

### Candidate 0.20.7 — Progressive BOM reconciliation

- Compare generated relationship and required note identities against current vault and expose missing/different/held rows. D-0185.

### Candidate 0.20.6 — BOM row accounting

- Every selected-grid row gets a primary generation disposition with evidence for non-generated rows; findings and update report ledger. D-0184.

### Candidate toolset 0.20.5 — Drawing and redline associations (2026-12-06)

- Revision-aware drawing match, numbered manufacturer PNs, explicit current designation and redline baseline; changed drawing hashes held. D-0183.

### Candidate toolset 0.20.4 — CL1/CL2 normalization (2026-12-06)

- CL1-only definition metadata, explicit legacy normalization, CL2 body observations, historical BOM report guard. D-0182.

### Candidate toolset 0.20.3 — Forward control-method transitions (2026-12-06)

- Master-only control-method preview with reason; specification imports record observations and preserve historical pins, while holding changed facts for engineering review. D-0181.

### Candidate toolset 0.20.2 — Part master classification (2026-12-06)

- Governed broad objectType and partCategory metadata, conservative BOM mapping, controlMethod review on master only, Workbench classification editing. Historical identities and revisions unchanged. D-0180.

### Candidate toolset 0.20.1 — BOM decisions (2026-12-06)

- Importer: explicit Approve, Deny and Pending; bulk by kind/category; no denied dependency can be implicitly approved; denied and pending proposals reported.
- Release status: source candidate, not deployed; paired build and acceptance required.

### Candidate toolset 0.20.0 — Controlled number registry (2026-11-30)

- **Workbench 0.17.0:** candidate PN range is a draft configuration; controlled part numbering is disabled until approved. New unnumbered part definitions carry `numberingStatus: Review`. New and newly numbered part/ECO notes append to `_ops/Numbering/Number Register.md`, with provenance; Undo voids allocations and they cannot be reused. The Structure Workbench includes Numbers for policy review, candidate next numbers and reconciliation findings. The ISO date-style `ECO-YYMMDD[-NN]` scheme is retained.
- **Production boundary:** cross-vault/branch reservation and central serialization remain future work. Source/build acceptance and Obsidian staging are required.


### Candidate toolset 0.19.0 — Tables and controlled numbering (2026-11-30)

- **Workbench 0.16.0 / Importer and toolset 0.19.0:** restore Create table in the Workbench; select Parts / BOM, Where used (parents), Relationships or Usages. New part masters receive sequential part numbers beginning 42000000. New ECOs use ECO-YYMMDD, with -02, -03 on same-day collisions; ECO date and identifier are saved separately from SysML model identity. Changes remain candidate until CI and staging checks pass.


### Candidate toolset 0.18.0 — Scoped document discovery (2026-11-30)

- **Workbench 0.15.0 / Importer and toolset 0.18.0:** source-level three-mode document scan (vault, current part, ECO), revision-exact note linking, manufacturer-part-number candidates, multi-drawing preservation, preview/Apply/Undo; generated bundles and staging acceptance pending.


### Candidate toolset 0.17.0 — Import check (2026-11-29)

- **Importer and toolset 0.17.0:** Import check: after every import the vault is read again and every record of the source is looked for in it; Check import runs it without writing (D-0175, IMP-140)
- **Release status:** internal candidate; not deployed.

### Candidate toolset 0.16.0 — Company terms (2026-11-29)

- **Workbench 0.14.0 / Importer and toolset 0.16.0:** Company terms: the repository uses made-up company data; the company's EA profile and stereotype names and product family words are read from 99_System/06_Config/Company Terms.md in the vault (D-0174, IMP-139)
- **Release status:** internal candidate; not deployed.

### Candidate toolset 0.15.0 — External files (2026-11-29)

- **Workbench 0.13.0 / Testbench 0.2.0 / Importer and toolset 0.15.0:** External files: drawings and datasheets stay in their folders and are shown in notes from an mdse-file block; separate drawing and datasheet folders per computer; Find and add commands and the Change flow's Pull the drawing section (D-0173, WKB-080)
- **Release status:** internal candidate; not deployed.

### Candidate toolset 0.14.1 — Write safety (2026-11-29)

- **Workbench 0.12.5 / Testbench 0.1.5 / Importer and toolset 0.14.1:** Write safety: BOM update Apply uses the guarded import write, recovery copies are not read as notes, local databases count as saved only after the write, failed rebuilds retry, Testbench compares inside the write (ADP-002, ADP-004, ADP-006, ADP-009)
- **Release status:** internal candidate; not deployed.

### Candidate toolset 0.14.0 — BOM import data handling (D-0172) (2026-11-26)

- **Importer and toolset 0.14.0:** BOM import data handling (D-0172): dates imported and the revision in effect pinned; document lines by name, suffix and ZST; struck text never current; standard values; make/buy only from a source value; revision marks listed for review; ECO numbers per part; prototypes as CL1 #; -0 not a revision; Z revisions checked
- **Release status:** internal candidate; not deployed.

### Candidate toolset 0.13.4 — Speed and stability (2026-11-26)

- **Workbench 0.12.4 / Testbench 0.1.4 / Importer and toolset 0.13.4:** Speed and stability: plain-note changes no longer rebuild the model index; flow and run records are parsed once and their databases rebuilt only when a record changes; prepared statements reused; Testbench no longer redraws (and drops typing) on every inbox poll, reads the inbox asynchronously, and the phone server drops stalled uploads.
- **Release status:** internal candidate; not deployed.

### Candidate toolset 0.13.3 — Type check in CI, one-command bump, names filled in (2026-11-26)

- **Workbench 0.12.3 / Testbench 0.1.3 / Importer and toolset 0.13.3:** Type check in CI (GOV-002) with the errors it found fixed, including two display bugs (Keywords examples column, ECO add button) and a duplicate importer message; one-command version bump; Raised by and Tested by filled from the person note; handover refreshed.
- **Release status:** internal candidate; not deployed.

### Candidate toolset 0.13.2 — flow guide wording (2026-11-26)

- **Workbench 0.12.2 / Testbench 0.1.2:** guide placeholders read as plain text; required fields that only apply sometimes are marked in the section table (for example Material, mechanical only).

### Candidate toolset 0.13.1 — flow guides (2026-11-26)

- **Workbench 0.12.1 / Testbench 0.1.1 / Importer and toolset 0.13.1:** a **?** button at the top right of an open flow opens that flow's guide, a Markdown note in `99_System/07_Guides/Flows/`, at the first section not yet submitted. Each guide covers the flow's purpose, where to start, when it is finished, how flows work, a table of sections, and for each section its goal, questions, fields (required, what to enter, options), tables and when it is done. Fields and tables are read from the flow definitions, so the guide matches the form; goals and questions are in `tools/workbench/src/flow_guide.ts`. The Base Vault ships all eleven guides (D-0171, WKB-079).

### Candidate toolset 0.13.0 — local databases and the Testbench (2026-11-26)

- **Core:** `mdse_db.ts`, a SQLite layer over vendored sql.js 1.17.0 (MIT): open, migrate (kept tables survive a schema change), export; derived tables are rebuilt from the vault (D-0170, TST-010). Vendored files and hashes in `tools/core/vendor/README.md`.
- **Workbench 0.12.0:** flow tracking in `.mdse/workbench.db`: flows, sections, events, approvers and claims rebuilt from `_ops/Flows`; drafts keep edits between submits and restore them on reopen; never-submitted flows listed under **Drafts on this computer**; a flow shows other open flows on its element (WKB-078). Typing in a flow field no longer rebuilds the form, so tabbing to the next field or clicking Submitted right after typing works.
- **Testbench 0.1.0 (new plugin, desktop):** Plan (test cases with last result, Test plan flow, runs in progress, evidence search) and Run (unit and setup, equipment with calibration dates, steps from the case with Pass/Fail/N/A, conclusion). Evidence by phone (QR code to a local capture page), capture inbox folder, or drop/paste/pick; stored as files beside the report with SHA-256, photos shrunk to 2000 px; CSV exports summarised. Reports in `Test Reports/<run ID>/` (TBN-001 to TBN-005). Not in the base vault yet.
- **Base vault / Importer 0.13.0:** `.mdse/` added to the vault's `.gitignore`.
- **Release status:** internal candidate; real Obsidian, phone capture on the company network and Git LFS for evidence are open.

### Candidate toolset 0.12.0 — PLM flows in the Workbench (2026-11-26)

- **Workbench 0.11.0 / toolset and Importer 0.12.0:** a **Flow** drop-down beside Document, Define, Structure and Verify starts one of eleven PLM flows on the selected note, or reopens a saved one: Change, New part, Redline, Issue, Review and approve, Options and alternates (Change); Specify, Firmware, Document (Define); Test plan, Test report (Verify). The flow opens in the same Workbench panel (D-0169, WKB-076).
- Each flow is the prototype's form, section by section: Driving reason first, Files and evidence last, a **Submitted** box on every other section. Required fields block a submit; editing a submitted section marks it "edited since submitted". Fields are filled from the selected note and show their starting value when changed; where-used, BOM children, linked requirements, open issues and verifications are computed from the vault. The prototype's sample values and rows are gone (DAT-002).
- Submitting a section saves the flow, unsubmitted edits included, to `_ops/Flows/<flow ID>.md` with an Undo. The record is not a model note (no `type` or `uid`) and the index skips it; its body is the evidence of the submitted sections (WKB-077, Proposed).
- **Not yet:** flows write only their own record (part, ECO, ECN, deviation and test files are made with the Edit lens or by hand); approvals are fields, not enforced; no cancel or delete; no Test plan canvas file. Tests: 10 unit tests and one browser test against the fake Obsidian API.
- **Release status:** internal candidate and test-vault only pending real Obsidian acceptance.

### Candidate toolset 0.11.4 — Inkling in the base vault; d3-dag canvas ordering (2026-11-24)

- **Base vault / Importer 0.11.4:** Inkling 1.0.1 (MIT) ships unmodified, pinned and hashed in `plugin-lock.yaml`, for marking up copies of drawing PDFs (D-0167, BAS-012, BOO-001). Its `main.js` adds about 2.4 MiB to the Importer page.
- **Workbench 0.10.4:** d3-dag 2.0.0 is vendored inside the Workbench (`src/dag_lib.ts`, licences in `vendor/d3-dag/`). Auto-layout uses it for the order of cards with no parent on the canvas, kept only when it gives fewer crossing lines than name order; D-0166 blocks are unchanged (D-0168, WKB-038). ELK is reserved for exported views.
- **Release status:** internal candidate and test-vault only pending real Obsidian acceptance.

### Candidate toolset 0.11.3 — shared parts between their parents on canvases (2026-11-24)

- **Workbench 0.10.3 / toolset and Importer 0.11.3:** Auto-layout and the row of children (Add all N children, Expand, ticked direct parts) group the cards of a row by their parents on the canvas. Parts of only the left parent go left, shared parts between the parents, parts of only the right parent right; where an assembly sits directly above its subassembly, the assembly's own parts go left, shared next, the subassembly's own parts right (D-0166, WKB-038, WKB-039). Adding cards still moves nothing; Auto-layout remains the only rearranging action.
- **Release status:** internal candidate and test-vault only pending real Obsidian acceptance.

### Candidate toolset 0.11.2 — context-only Workbench workflows (2026-11-22)

- **Workbench 0.10.2 / toolset and Importer 0.11.2:** Removed the vault-wide scope choice from Function, Requirements and Tables, the All notes table, and the unrelated vault-wide parts registry inside Structure. No-selection views now request a model note instead of enumerating the vault. The Structure part lifecycle filter continues to apply only to the selected element's related BOM entries.
- **Deliberate cross-context addition:** Search/Find remains able to query the vault for unconnected concepts and add selected notes to the named open Canvas. Canvas placement does not imply a SysML relationship. Global review queues and diagnostics remain independent administrative views, not workflow scope choices.
- **Release status:** internal candidate and test-vault only pending real Obsidian acceptance. Generated plugin and bundled importer must be rebuilt and checked together.


### Candidate toolset 0.11.0 — explicit Importer version progression (not deployed)

**Versioning decision (2026-11-21):** This and subsequent `0.x.x` builds remain **development/testing only**; `0.11.0` is the next development baseline, small changes advance PATCH (`0.11.1`, `0.11.2`), broader features advance MINOR (`0.12.0`), and significant breaking changes remain explicitly marked within `0.x`. **`1.0.0` is reserved for an explicitly approved first release for use.** No go-live decision or live-vault deployment is authorized by this version entry.

- **Importer 0.11.0**: first independently tracked Importer release number; previously the Importer displayed only the inherited toolset 0.10.0 plus a content hash. Its offline HTML also contains a bundled, expandable version-history panel showing explicit lineage from the legacy inherited version. The offline header now displays **Importer**, **toolset**, and content build fingerprint separately.
- **Toolset 0.11.0**: coordinated packaging version for the new Importer and bundled Base Vault.
- **Workbench 0.10.0 / Bootstrap 0.1.0**: unchanged component implementations and versions; do not claim they were updated or acceptance-tested by this metadata change.
- Introduced [versioning policy](docs/VERSIONING.md), monotonic component version checking against changed source in CI, and explicit upgrade/downgrade interpretation. Staged runtime and parser acceptance remain separate from merging source.


- **2026-11-21 branch consolidation:** [PR #8](https://github.com/spencerskelly/MDSE_v2/pull/8) merged the persistent one-panel Document/Define/Structure/Verify Workbench, stable note/Canvas artifact tabs, discovery, member view and preview-first engineering workflows. [PR #9](https://github.com/spencerskelly/MDSE_v2/pull/9) merged the unique guarded importer/vault-update work and Windows/macOS automated regression tests from old PR #5. The detailed acceptance contracts from the closed test/acceptance branches are retained in [testing/WORKBENCH_IMPORTER_ACCEPTANCE.md](testing/WORKBENCH_IMPORTER_ACCEPTANCE.md). **Code integration is complete; real-Obsidian/physical NTFS+APFS and independent SysML parser sign-off are not claimed.** Earlier "review branch/unmerged" bullets below are historical development notes, not a statement of current branch state.


- Review-branch connection-discovery increment (unmerged): **Find shared terms** searches governed names, aliases, descriptions, bodies, SysML and identifiers with exact words/AND; shows cross-element-type common-word frequencies and per-type results, excerpts, type facets and selected notes. The default action opens a new type-grouped scratch Canvas with only existing model links; explicit Add to current Canvas is separate. Index builds incrementally; broad result ranking is bounded per type. No automatic relationship inference or edit. See [docs/TERM_CONNECTION_DISCOVERY.md](docs/TERM_CONNECTION_DISCOVERY.md). Real Obsidian acceptance pending.

- Review-branch build synchronization (unmerged): regenerated and committed matching Workbench HTML/plugin and importer HTML at `5735b195`, with `check:workbench`, `check:importer`, 207 Workbench, 140 importer, 15 core and 5 Bootstrap tests passing. Obsidian runtime acceptance remains open; see [docs/STAGING_VALIDATION_PR4.md](docs/STAGING_VALIDATION_PR4.md).

- Review-branch UX increment (unmerged): **Canvas connections** on an individual SysML member opens a separate scratch Canvas of explicit connectors, bindings and directional flows, with unresolved endpoint markings, shared endpoint cards and 24-line default cap. No new model notes or semantic relationships; Obsidian runtime acceptance still required.

- Review-branch UX increment (unmerged): expandable and filterable **Members and explicit connections** inspector. Distinguishes owner-local usages from reusable type definitions and shows only explicit `connect`/`bind`/`flow` endpoints, including unresolved references. Member detail persists across 40-at-a-time paging; viewing typed definitions preserves the original workspace. Source-only; real Obsidian acceptance pending.

- Review-branch UX increment (unmerged): preview eligible native SysML relationships and direction *before* creating a governed note by indexing the hypothetical new file in memory. No implicit links or changes to the original index; final relationship still requires a separate explicit post-create Apply. Real Obsidian acceptance pending.

- Review-branch UX increment (unmerged): contextual creation from a selected engineering note offers an optional second **Review relationship** dialog with eligible native SysML direction/type, diff, explicit Apply and independent Undo. Creating a note does not silently link it, and canceling connection leaves the note independent. Runtime acceptance pending.

- Review-branch UX increment (unmerged): contextual **+ New…** menu in each work area. Document supports ordinary Markdown Daily, Meeting, Transcript and Engineering notes without UID/SysML; the other work areas use the existing governed model creation planner (ID, UID, SysML, preview, Apply and Undo). Base Vault now generates the matching four ordinary Templater-compatible templates. Not accepted in real Obsidian; see [docs/TOOLSET_UPDATE.md](docs/TOOLSET_UPDATE.md).

- Review-branch UX extension (draft PR #4, unmerged): resolved relationship results now offer **↗ Workflow…** in the Note, Find similar and Common related views, opening the target note in an independent workflow tab while preserving the source view.
- Review-branch UX prototype (draft PR #4, unmerged): Document/Define/Structure/Verify work areas, ranked N-of-N through 1-of-N related-element discovery, workflow-aware temporary Canvas candidates with Keep/Dismiss and safe Save, automatic scratch-preview discovery, new-tab workflow opening, per-view Follow/Pin, and explicit Open in workflow from selected items and note menus. Source tests pass; full generated-artifact/runtime release gates remain open. See [docs/TOOLSET_UPDATE.md](docs/TOOLSET_UPDATE.md). This entry does not claim a release or new governance decision.

- Governance: posts in a body section, tags as a property, variants not in the Product list, every view opens in a new tab. IMP-138, WKB-072, D-0160, OD-39, OD-40, OD-43, OD-44
- Governance: Product keeps Charger, BMID and Kit as categories; V1 behaviours replaced with SysML except discussion posts and text tags; old notes are re-imported. IMP-138, D-0159, OD-39, OD-42, OD-43
- Workbench: Open note and note links now open in a new tab. Governance: the sales ledger defines the top products. WKB-073, WKB-072, D-0158, OD-39, OD-40
- Governance: open decision for cache cost and unchecked generated SysML found in the Oct 22 audit chat (unverified here). OD-41
- Governance: Product is every sold product below the packaging; each Workbench view opens in a new main window (not built). WKB-072, D-0157, OD-39, OD-40
- Governance: product identity (Charger, BMID, Kit), shippable level optional, no new-product marker. D-0156, OD-39
- Governance: the Product category is positional (not built) and PLM maps of content are wanted. BOM-041 (changed), D-0155, OD-34, OD-39
- Governance: Workbench single-function icons in the right sidebar (not built) and approvers in Jira recorded. WKB-071, GOV-030 (changed), D-0154, OD-25
- Governance: Publisher decisions recorded (five outputs, scope, content rules). PLM-005 to PLM-008, D-0152, OD-37
- Governance: legacy test plans and drawing intake direction recorded; the intake proposal stays open. PLM-009, D-0153, OD-38
- Workbench: the indented BOM folds by assembly, with Expand all parts, Collapse all parts and Show to level; the table says how many parts it leaves out. WKB-069, D-0150
- Workbench: the Structure view walks 10 levels and 200 parts under one assembly (was 6 and 40), in the table and the offline Parts tree; the main-window table draws up to 5,000 rows (was 1,000). WKB-070, D-0151

## 2026-11-08 — Release 0.10.0: sales source, Product BOM report

- Workbench: Structure lens button "Export Product BOM report (CSV)": an indented BOM of the selected note from the vault notes, with level, part number, description, quantity per parent, revision, category, make/buy and manufacturer and part number, as a CSV for Excel. WKB-068, D-0148
- BOM import: `CATEGORY_CONFLICT` finding when one part number has different categories on different BOM lines (filed under the latest line's, as before). BOM-062, D-0149
- BOM import: an optional NetSuite sales-actuals file. Each BOM part gets `salesRole` (product, spare, PIA); a sold part gets `avgSalePrice` and `annualVolume` over the whole file; a sold top-level part is filed under its family (Charger, BMID, Kit); a sold part number in no BOM gets a spare note. Customer columns are never read. The update scan adds the values to existing notes. `properties.json` 1.4. BOM-067, BOM-041 and BOM-062 (exceptions), D-0147
- Workbench: Keywords view for Uncategorized BOM parts, with a preview of each word and an undoable Apply to the category list and the parts. WKB-066, WKB-067, D-0146
- BOM import: a first import writes `99_System/06_Config/BOM Categories.md` when the vault has none (`CATEGORY_RULES_WRITTEN`). BOM-044, D-0145
- BOM categories: the built-in table uses the owner's categories (Panel, Lid and Door are ME Part), the word nearest the start of the description decides, and a table line `- Category also: Name, Name` names a category's other names. BOM-041, BOM-044, BOM-063 (changed), D-0144
- Workbench panel: views chosen from one grouped drop-down instead of a button column; Edit tasks in a drop-down; All and None on every ticked list. WKB-033 (changed), WKB-065, D-0143
- BOM update scan reads and writes revision notes: a BOM added to a vault with parts adds new part numbers, new CL1 notes, new CL2 values, lines, manufacturers, descriptions and categories, and removes nothing. BOM-066 (built), D-0142
- BOM import: a category the BOM names is used as written (new `CATEGORY_NEW` and `CATEGORY_WORDS` findings replace `CATEGORY_UNKNOWN`). Workbench Structure view: Parts by category. BOM-062 (changed), WKB-064, D-0141
- Workbench: every canvas view opens a new preview canvas; canvas lines are labelled with the relationship only and coloured by relationship kind. WKB-061, WKB-062, WKB-063, WKB-038 (changed), D-0140
- BOM import: the `Part Name` column is read as the description; blank-number manufacturer rows are no longer also listed as skipped; the line 1xx alternate rule is withdrawn and `ALT_BY_LINE` is gone. BOM-003, D-0138
- Workbench shows a note by its description with the part number in smaller type beneath. WKB-060, D-0139
- BOM import (first import only): the part number's note has no structure; each CL1 revision a BOM names has its own note `<PN> <CL1>` that specializes it and holds the description, manufacturers, revision and structure, with a section for each CL2 value when there are several; usages are typed by the pinned revision's note. The update scan still uses the old shape, so build a vault fresh for now. New property `revision` (`properties.json` 1.3). BOM-017, BOM-048, BOM-049, D-0134, D-0135, D-0136
- Workbench ECO tab (Edit lens): writes one ECO note with reason, description, owner, ECR date, Jira link and the changed parts (generated `drives` list, responsible person per part); shows where the parts are used; blocks a part already driven by an unapproved ECO note in the same vault. No branch handling, no approval, no new parts. WKB-059, D-0131, D-0133
- Properties `reason`, `owner`, `ecrDate` added for ECO notes; `properties.json` 1.2. No ECO tag (D-0132). GOV-026, MOD-175, BOM-051, D-0131
- Workbench Revisions section in the Note lens: every note of a part number in revision order with what changed from the one before. WKB-058, D-0130
- Workbench Part and links tab and Part, Implements and Implemented by sections in the Note lens; `implementedBy` is not counted as a second relationship. WKB-053, WKB-054, MOD-185, MOD-186, D-0128
- Rule change, importer not yet changed: every revision a BOM defines becomes a note; an old revision called by an old BOM is that revision's note; the `earlierRevisions` keep/drop option and the `EARLIER_REV_*` findings are to go; each revision note gets a "Changes from" section; a revision no BOM defines gets no note. This replaces the "latest revision only" entry below. BOM-006, BOM-007, BOM-017, BOM-038, BOM-046, BOM-048, BOM-065, D-0129
- BOM import: `REV_SCHEME` finding when a part's revisions break the scheme (letter and two digits, a rising number, no rollover past Z or 99). BOM-018, D-0126
- BOM import: new part notes go to `BOM/Parts/<Product|Assembly|Part>/<category>/<PN>.md` and carry `level`, `makeBuy` and `bomCategory`; an optional `category` column outranks the word table; `ENCL` and `PNL` map to Enclosures and mechanical, `BRKT` to Brackets; findings `CATEGORY_UNKNOWN` and `MAKEBUY_OTHER`. Update scan does not yet add the new properties to existing notes. BOM-041, BOM-061, BOM-062, BOM-063, D-0125
- Schemas: `properties.json` 1.1 (`level`, `sourcing`, `makeBuy`, `businessLine` with governed values) and `relationships.yaml` 1.37 (`implements` / `implementedBy`, YAML only). D-0124
- Rules only: revision scheme A01, B02, B03, C04 with CL1 as the letter and CL2 as the number; prototype part numbers `<base>#NN` held in one `<base> PROTO` note; PDM sets part number and revision and the engineer types them until a feed exists; ECO process starts at A01; archive of documents in git. BOM-018, BOM-064, PLM-001, GOV-025, MOD-181, D-0123
- EA import: relationships in the SysML block are also YAML link properties (hasPart, specializes, satisfies, performs, allocatedTo and the rest); requirement wording is also the first lines of the body; notes that say the same thing are listed in `Review - Possible Merges.csv`. IMP-136, IMP-137, IMP-097 (changed), D-0108
- BOM import: the latest revision only. Earlier revisions of an assembly are not written unless asked for; a part called at an older revision is one line in the assembly's body. BOM-046, BOM-038 (changed), D-0107
- EA import: parts and ports are named from their name, type, a flow, or just `part`/`port`; untyped usages, ports added from an assembly and elements that could not be placed are lines above the SysML block, not flags. IMP-134, IMP-132 (retired), D-0106
- EA import: a short EA login takes the full 13-letter code of the person it fits. IMP-135, D-0105
- Workbench Compare notes: parts and assemblies only one of two assemblies has, shown as the path down to each unique part, as a table and as a canvas. WKB-051, D-0104
- Workbench colors: one hex color per kind of note on every canvas, graph and page (was missing for many kinds, two kinds shared one, presets mixed with hex); interface objects darker; ports, retired and missing links reserved; inherited cards a lighter mix. WKB-050, D-0103
- Workbench automatic placement: notes go in rows by kind, top to bottom: actor, use case, requirement, functions (states and tests beside), interface objects, objects; issues, info, documents and other kinds in a right-hand column. Auto-layout, Add to canvas and generated canvases. WKB-049, WKB-038 (changed), D-0102
- Workbench: Internal structure can also show ports and parts inherited from general, specific, parent assembly and child parts (four switches, specialization and assembly in separate tables, each member marked with its direction and source note); the internal canvas draws them purple on the note's edge and inside it. WKB-047, WKB-048, D-0101
- EA import: a Part or Port inside a Part usage is written on the block that Part points at, so no part or port is held only by a usage (`PUSHED_UP_TO_BLOCK`). IMP-133, D-0100
- EA import: untyped usages, ports added from an assembly and unmapped elements are one flag per kind per note, listing each item (was one flag each). Expected 1,819 → 415 flags on the test vault; every item keeps its ledger row. IMP-132, D-0099
- BOM import: identical repeated lines are dropped and counted; effectivity dates are not imported (an update can bring them back); a used part's revision property is its latest revision, older revisions in use are listed in the assembly body and raise no flag. Expected to remove about 21,000 of 24,453 flags on the test vault. BOM-012, BOM-024, BOM-045, D-0098
- Workbench internal canvas: port cards are larger (260×56, was 180×40) so port name and type fit. D-0097
- Workbench fix: a table (or panel) opened after the vault index was built stayed on "Reading notes…" until the next rebuild. A view is now handed the index when it opens, and a failed read shows the reason. Regression check added to the plugin test.
- Workbench Internal structure canvas: the note is one large card with its parts inside it and its ports on the edge of each card; wires join port cards. An object with no port shows a placeholder port (nothing written); the Dashboard and Review count objects without a port. Cards are skipped by Refresh and Auto-layout so they can be moved by hand, and Save canvas offers the object's own folder first. WKB-045, WKB-046, D-0097
- Workbench canvas spacing: cards of related notes stay three card widths or heights apart; cards of unrelated notes are one apart (a row of parts is tight, the row sits three heights under its assembly). Applies to every canvas view, Pick notes, Add to canvas, Add children and Auto-layout. WKB-030, D-0096
- Workbench canvas: Collapse layer, Expand layer, Collapse all and Expand all for the chosen cards (panel buttons and commands). Expand all stops at 200 cards on the canvas. WKB-044, D-0095
- Workbench canvas: collapse and expand note cards. A collapsed card hides its parts (and their parts) and shows "▸ +N hidden"; expand puts the direct parts back one layer at a time. Panel button and command "Collapse or expand the selected canvas cards". WKB-043, D-0094
- Workbench merge: choose the owner of each area. Merge shows seven areas (part facts, structure, properties, interfaces and connections, behavior, requirements, other relationships) with the recommended owner preselected; the other note's members go under "Not carried over". The choice is saved as `bomOwns` so later BOM updates change only what the BOM still owns. BOM-035 (changed), BOM-036, WKB-027, D-0053; OD-14 closed.
- BOM updates after an EA merge: the importer owns only its own members and properties inside a part note and never reads or changes what the model added; the Workbench merge keeps the BOM description, manufacturer data and import stamp; revisions are always written as text. BOM-031 (changed), BOM-035, WKB-026, OD-14, D-0052.
- Importer: "Update an existing vault from a BOM". A later BOM file is scanned against the vault, changes are listed by category, and the owner ticks a category or single items; only those are written, with a report note. Edited and unstamped notes are left alone. BOM-032 to BOM-034, D-0051.
- BOM import: every BOM note carries an import stamp (`importSource`, `importedOn`, `importHash`) so later update scans can tell a changed BOM from a hand edit without rewriting notes. BOM-031, D-0050.
- BOM import: replaced part numbers that no BOM lists get a stub note, so `supersedes` always resolves; CI parser job now also accepts a generated BOM sample model (run 40040942222 passed). BOM-030, D-0049.
- BOM import: all relationships are SysML text (no `hasPart`/`references` YAML; drawings as `ref item`; renumbered parts as `dependency … // supersedes`); manufacturer data as `manufacturer1`, `mfgPn1`, `manufacturer2`, … YAML; assemblies already in the vault are not re-read; findings note capped at 40 rows per code; import order written down. D-0048, BOM-025 to BOM-029.
- BOM import follows the owner's decisions: every part of every product gets a note; the latest revision is chosen by a stated order (no part is held back); standard units, `YYYY-MM-dd` dates, no lifecycle state, the part name as a `description` property, a Replaces section for renumbered parts, and a `flagValue` callout when one assembly line has two sets of values. D-0047, BOM-018 to BOM-024. Closes OD-10 to OD-13.
- BOM import: tested on the real BOM set. The `x` end-of-data row no longer becomes a part, `partNumber` is always a string, and uid allocation is no longer quadratic (172,000-row export: 189 s to 64 s). Data decisions opened as OD-10 to OD-13. D-0046, IMP-129.
- Language reference: 123 notes in three groups (109 language constructs, 12 standard-library concepts, 2 modeling patterns). Adds conditional succession, derivation, causation, multicausation, trade study, verdicts, verification methods, quantities and units, rationale/issue/status/refinement metadata, shape items. Corrects the succession, use case and individual notes. Each note separates documented, recognized, written by the importer, and parser-accepted (not established). D-0044, MOD-165, MOD-166. 
- Native SysML v2 forms: requirement derivation is written `#derivation connection` and refinement `#refinement dependency`, by the importer and the Workbench Edit lens; the old comment-tag forms are still read. Rules can be tagged `live` to find documentation updates. D-0045, MOD-168, MOD-169, IMP-128, WKB-025. Closes OD-09.
- Workbench: draw a line between two note cards on the canvas preview, pick the relationship kind from a drop-down, review the diff and apply (undoable). WKB-024, D-0043. Tested against the fake Obsidian API only.

## 2026-10-21 — Release 0.9.0: Workbench views, import checks, toolset version, usage naming

- Workbench 0.9.0: separate Structure, Design types, Internal, Function, States and Requirements views; every section and list group folds; Notes list can be grouped; measured quantities print their unit (was `NaN`). WKB-022, WKB-023.
- Importer: "Check for flags first" (dry run, verdict, grouped flag list, CSV); version table of the vault's toolset against the importer's with an update on/off tick box; usage and definition names keep `+`, `-`, decimals and numbers, and same-named ports are told apart by type. IMP-124, IMP-125, IMP-126.
- First real version: the repository and the vault release were `0.0.0-dev`; both are now `0.9.0`. D-0041.

## 2026-10-19 — Repository established

- Created from the owner-reviewed Rules Register and the proven parts of `Test_Vault_` (see [docs/HISTORY.md](docs/HISTORY.md)).
- `governance/RULESET.md` is the single ruleset: 327 rules (100 Active, 3 Proposed, 3 Check, 221 Unreviewed) and 38 retired.
- Carried with their tests: core note-format library, QEAX reader, single-file importer build, Python oracles, Golden Charger and Sample Instrument fixtures, schemas, EA family mapping, AI-CR-01.
- Decisions D-0000 to D-0014 recorded.
