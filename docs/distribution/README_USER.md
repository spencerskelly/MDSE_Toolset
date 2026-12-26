# Engineer setup and daily use

## 1. Before setup

Receive the package and a completed setup sheet from IT. Install approved Obsidian (the packaged plugin lock requires at least version 1.13.0), Git, the selected provider CLI (gh for GitHub, glab for GitLab) and Node.js 22+ as directed. Use a short local path, e.g. C:\MDSE\Vault, **outside OneDrive and synced SharePoint folders**. SharePoint is for supporting files only. Do not create a SharePoint vault or register a SharePoint identity.

**Until IT confirms Git hosting configuration and engineering approves the integrated identity/runtime:** use only a disposable local evaluation vault with synthetic data. The current desktop plugin uses legacy author metadata; a successful provider identity lookup is not a desktop write authorization. Do not enter another engineer's name or reuse an existing author code.

## 2. Evaluate without a Git hosting connection

1. Extract and verify the package (see README.md). Open offline/mdse_importer.html in an IT-approved desktop Chromium browser (Edge or Chrome). No web upload is required.
2. Enter a synthetic evaluation author when prompted. Leave the existing-vault selector empty to create a new ZIP. Provide a vault name and optional supported source; build a new vault ZIP. The collaboration target is Git; the ZIP is not an enrolled Git repository.
3. Extract that ZIP to a separate local folder. Do not open base-vault directly as an initialized vault: its identity is blank. Never overlay an existing vault with a fresh ZIP.
4. In Obsidian use Open folder as vault and select the extracted vault root, not the package. Only trust and enable plugins after IT verifies the source and lock. Open Workbench from the ribbon/command palette. Open Testbench for validation tasks. Check the installed versions and plugin status.
5. Keep temporary import working files outside the vault. Save drafts explicitly. Do not treat the candidate as a production approval system.

## 3. Connect to the approved private Git repository (after authorization)

IT will provide the selected provider, HTTPS hostname, repository/project numeric ID, clone URL and assigned author binding. GitHub also requires the owner/repository name. Do not substitute the public development repository.

From the extracted package directory, with IT-approved credentials and tools:

    glab auth login --hostname GITLAB_HOST
    node scripts/gitlab-workspace.mjs identity GITLAB_HOST PROJECT_ID

For GitHub, instead use:

    gh auth login --hostname GITHUB_HOST
    node scripts/github-workspace.mjs identity GITHUB_HOST OWNER/REPO REPOSITORY_ID

All uppercase arguments are placeholders, not actual values. Verify that the returned author code is your own assigned code; stop on mismatch or missing account binding. IT manages the protected identity registry. Do not store tokens in the package or vault.

Clone only the approved private vault project using the IT-provided clone URL and approved Git client. IT must complete workspace enrollment before opening a managed vault for writing. Do not bypass enrollment or manually change .vault.yaml. Until the plugin identity integration is qualified, use the clone for the authorized evaluation scope only.

In Workbench settings, configure the logical external roots provided by IT: drawings, datasheets, documents, design files, validation, source archive and redlines as applicable. Use the approved mapped/synced SharePoint folders, not a separate copy of the vault. Make required originals available locally and verify revision/hash before review. Missing documents should be reported, not replaced by guesses.

## 4. Daily operation (target process; current tools require some manual steps)

Use the [user workflow reference](Workflow_Guides/README.md) for all form options, requirements, conditions, request paths and next steps. Open **?** in Workbench form flows for the matching generated guide. BOM and engineering collection have separate numbered guides. Only reviewed designs are identified as such.

| Task | Where |
| --- | --- |
| Start/resume a change branch | Approved Git client; branch convention from engineering |
| Find parts, requirements and relationships | Workbench |
| Create engineering changes | Workbench, in the authorized change workspace |
| BOM/EA intake | Offline Importer for preview/export; Workbench for supported reviewed import packages |
| Drawing review and redline | Workbench external document tools and Inkling; retain original revision/hash |
| Testing and draft reports | Testbench |
| Review and release | GitHub pull request or GitLab merge request; independent approval, CI and authorized merge |

For a managed Git vault, the browser Importer is **preview/export only**. Select the correct vault and source; inspect the proposed changes and use the supported export/package route. In Workbench Workspace → Imports, select the package, verify the declared source bytes and review the complete dependency group. Do not directly write to a managed Git vault from the browser or disable any guard.

For redlines, check the drawing's part and revision first, use the authorized working-copy operation, and export to the configured redline folder. Do not overwrite the original drawing. Retain the reference and hash; do not commit private scratch files.

For Testbench, save local runs explicitly; save to vault or submit only under authorized change control. Local drafts are not shared through Git. Back them up through the approved local-data process.

The candidate's GitLab helper can locate a merge-request link for a clean local branch whose exact commit is already pushed to the same GitLab project:

    node scripts/gitlab-workspace.mjs review GITLAB_HOST PROJECT_ID "C:\MDSE\Vault"

For GitHub, use `node scripts/github-workspace.mjs review GITHUB_HOST OWNER/REPO REPOSITORY_ID VAULT_ROOT` instead. Neither helper stages, commits, pushes, approves or merges. Check the actual diff on the selected provider. Until integrated controls are approved, IT/engineering will specify the allowed manual pilot steps.

## 5. Updates and issues

Receive a new verified package; do not extract it over your existing vault. Save drafts and test runs, close Obsidian, and follow IT's reviewed update process. Preserve all note UIDs and old approval records.

If identity, file hashes, plugin versions, conflicts or journal status are wrong: stop writes, keep the original files and recovery evidence, and contact IT. Never delete .mdse journals, reset local databases, force-push, edit author codes or retry an interrupted write just to clear a warning. Include the package version, operation, timestamp and error in your private support request; avoid sending proprietary files outside approved channels.

## Keep your collected data when updating

Never replace a populated vault with a new base vault or importer ZIP. Save Workbench drafts and Testbench runs, then close Obsidian. Ask IT to make and verify a full private checkpoint (including local-only files), apply the reviewed configuration update in place, and reopen the same vault after version checks. Confirm existing parts, revision links, redline working copies and saved test runs reopen. Keep previous tool packages and checkpoints. SharePoint originals and any data outside the vault require their own backup. If an update is interrupted or schema differs, stop and retain the old vault and all evidence; do not reimport or delete.

### Separate storage locations (candidate)

Open **Workspace Location Manager.html** from the matching distribution. Enter the initialized vault UID; use the local workspace and optionally override the vault path, SharePoint document folders and existing network PDM references. Retain existing root IDs for linked files. Map optional PDM roots only when distinct from existing drawing/design roots. Never map the same location twice or nest one configured root in another. Save the private map outside Vault; load it in Workbench and Testbench and explicitly select read-only locations in Importer. On relocation create a reviewed map for the same vault UID. Keep AI proposal roots separate and never place them in the engineering vault. No files are moved or published by mapping.


### Verify shared file access

Git holds the vault; CAD/drawings remain in the approved PDM network location and other documents in SharePoint. A root ID is a logical folder boundary shared across users, not a drive letter. Configure each user's actual local path for that same boundary; keep the private map out of Git. Use **Verify shared document references on this computer** in the command palette or Workbench settings. Choose all roots or one root and run the check. Fix missing/unmapped/held sources without editing the shared paths or hashes; changed content requires deliberate source version review. A cached copy cannot establish shared availability. Ask IT to correct ACLs or connectivity instead of copying a restricted file. See DOC Association guide.
