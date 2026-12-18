# Architecture

| Component | Responsibility |
|---|---|
| Core | Shared model, contracts, transaction and integrity logic |
| Workbench | Interactive engineering navigation, editing, review and redline workflows |
| Importer | Offline ingestion, reconciliation, vault creation and supported package transfer |
| Testbench | Verification workflows and local/controlled evidence |
| Bootstrap | Controlled initialization, plugin activation and upgrade checks |
| Base Vault | Managed initial payload, templates and pinned plugin settings |
| Collaboration | GitLab identity, publication and review (integration incomplete) |
| Deployment | Guarded update, enrollment and recovery |
| Distribution | Build, package, manifest and qualification evidence |

Target: independent local vault clones; private internal GitLab controls shared model changes and approvals; SharePoint only for supporting files. User-local state stays local. Development source lives separately from engineering vaults.

Initially retain inherited source paths to avoid breaking build-time dependencies. Refactor only after a demonstrated baseline. External interfaces and ownership belong in component READMEs. Changes to implementation preserving contracts do not need a separate decision record.
