# MDSE operational package — Start here

**Development candidate / evaluation only.** This package is not approval to deploy a production engineering vault. Approved Git hosting connection details are not yet available, and the desktop plugins do not yet enforce authenticated GitHub or GitLab identity. Do not publish engineering changes or create a shared production baseline with this candidate.

| Audience | Start here |
| --- | --- |
| Engineers and validation personnel | [README_USER.md](README_USER.md) |
| IT, vault administrators and security | [README_IT.md](README_IT.md) and [IT_SETUP_TEMPLATE.md](IT_SETUP_TEMPLATE.md) |
| Engineering leads, reviewers and release authorities | [README_APPROVER.md](README_APPROVER.md) |
| AI-assisted data preparation | [README_AI.md](README_AI.md) |

## Contents

- `offline/mdse_importer.html`: self-contained Importer, also used for new offline vault creation.
- `offline/mdse_workbench.html`: standalone Workbench for read-only model exploration.
- `base-vault/`: complete generated blank-vault template, including hidden .obsidian files, pinned plugins, schemas, templates, AI instructions and reference notes. Do not use this template to overwrite an existing vault.
- `scripts/`: read-only GitHub and GitLab inspection, package verification, and guarded administrative enrollment and deployment commands.
- `tools/`: only the source modules required by the administrative commands; no development build system is required on the user's computer.
- `package-manifest.json`: source commit, component versions, candidate status and SHA-256 inventory.

Extract the whole package to a short local folder outside SharePoint/OneDrive (for example C:\MDSE\Package). Keep the extracted distribution unchanged. IT should copy the setup template outside the package before filling it out. Use another directory for engineering work, temporary imports, reports and approved plans. Obtain the package and archive checksum through an authorized distribution channel; a checksum is not a signature.

On a computer with the IT-approved Node.js runtime, verify the extracted package before using it:

    node scripts/package-integrity.mjs

The Importer and offline Workbench need no Node.js installation, internet connection or development repository. Desktop operation also requires IT-approved Obsidian; Git hosting use requires separately installed Git and the selected provider CLI (gh or glab). The package intentionally does not include corporate credentials, a real model, Git history, decision logs, tests, development roadmaps or source BOMs. The operational schemas, AI instructions and SysML reference notes remain because they are part of the deployed model contract.

If any file fails verification or the release is not authorized, stop and contact IT. Keep existing vaults and prior verified packages intact.

## First team evaluation: local, disposable copies only

Use the exact committed evaluation ZIP and its separate checksum after the development run and Windows package smoke both pass. This is not managed-workspace qualification. Use a new local synthetic vault, not a production or synced vault; do not enable the experimental native provider or bypass a held operation.

1. Extract the entire ZIP, verify the checksum and inventory, and record the source commit and versions.
2. Create a disposable vault through the offline Importer; import a small synthetic BOM, inspect revision links and search, and reopen it in the supported desktop only where authorized.
3. Exercise the redline workflow using a disposable PDF or image and separate local original/output roots. Where writes are held, record the operation as blocked, not passed. Never edit the original.
4. If export stops, retain the note, working copy, external output and export intent. Compare the flow GUID, target UID/revision, source and copy digests, and exact destination binding before an authorized retry. Do not delete either file, allocate a second export by hand, or clear retained evidence to bypass a hold. If the note already links the export but the flow is incomplete, reopen your own flow and select Verify export and restore flow link. It checks the retained intent, source/revision, destination identity and both files without making another export. Submit the flow section after a successful check; if it holds, preserve all evidence and report it privately.
5. Reopen the vault, verify outputs and note links, and record unexpected behavior privately. Test GitHub and GitLab with separate disposable private projects when IT supplies the account and policy. No production merge, release or ERP write.

Native activation, actual desktop target persistence, live account enforcement, and managed redline writes on Windows remain held until qualified. The packaged evaluation does not include a native addon.
