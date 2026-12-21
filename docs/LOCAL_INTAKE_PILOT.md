# Local intake pilot — evaluation only

This companion uses the existing intake, review, document register, vault-context and Office round-trip functions. It is not an installed Workbench feature or a new operational release.

## Start

1. Extract the entire starter to a new, short, nonsynchronized local folder. Use approved Node.js 22.18+ (24 LTS recommended). No npm install or Git needed.
2. Run CREATE-LOCAL-VAULT.cmd and complete setup. If you already have a working vault, do not run blank setup over it.
3. Run START-INTAKE-PILOT.cmd. Enter a short synthetic reviewer label (letters, numbers, hyphens). Open the newest Review HTML in Intake/Pilot/Reviews. The launcher initializes the private queue and register once and generates a new review snapshot on every run.
4. Review the walkthrough in ENGINEERING_INTAKE_QUEUE.md. Its repository-relative commands can be run from PilotTools; substitute absolute paths to your local Intake/Pilot/Queue, Intake/Pilot/Register and Vault. Use synthetic files only.
5. Use the existing queue commands to prepare one synthetic family, retrieve the AI instructions and submit a result manually. The context-enabled route automatically reads the selected vault scope when preparing a task and checks freshness when previewing returned data. Review every item; approvals are candidates, not changes to the vault.
6. Refresh the overview by launching again. For Office previews, explicitly configure the office entries in Intake/Pilot/request.json per the detailed guide. Keep the private files outside Vault and PilotTools.

## Safety and updates

- The initial setup creates the existing 198-folder layout. The companion does not alter vault notes, source files or permissions and does not call AI.
- Existing native import and redline/ECO routes remain the authority. Do not mistake a proposed change, review HTML or register entry for an applied change.
- This single-operator local prototype is not authenticated, multi-user or qualified for production. Windows desktop/native managed writes and Git are not qualified. Keep the workspace disposable; no proprietary data in this evaluation.
- Back up Vault and Intake separately, including register, queue, request, and evidence. Never copy over an existing workspace with the starter. Shared pilot storage/migration and native UI integration require later qualification.
- Manifest checksums detect accidental packaging corruption; they are not code signing or release approval.
