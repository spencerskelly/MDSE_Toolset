# Staging checklist — first real-Obsidian and real-data pass

For toolset **0.17.0** (Importer 0.17.0, Workbench 0.14.0, Testbench 0.2.0, Bootstrap 0.1.0), `main` at `3df88fe` or later. Copy this note into the **staging vault** and tick it there; mark each row **P** (pass), **F** (fail) or **–** (not run), with a note. Keep real data and screenshots in the staging vault or private storage, never in this repository (DAT-002). A failed row with real data goes in [REAL_DATA_TEST_LOG.md](REAL_DATA_TEST_LOG.md) by file name only.

The detailed expectations behind each section are in [docs/TOOLSET_UPDATE.md](../docs/TOOLSET_UPDATE.md) (dated entries at the top and Step 4).

## 0. Prepare

| # | Step | Expected | P/F | Notes |
|---|---|---|---|---|
| 0.1 | Copy the real vault folder to a new staging folder (a plain folder copy). Close Obsidian on the real vault. | The real vault is untouched for the whole pass. | | |
| 0.2 | From `main`, take `tools/importer/dist/mdse_importer.html`, `tools/workbench/dist/plugin/` and `tools/testbench/dist/plugin/`. | Importer header shows Importer 0.17.0 and toolset 0.17.0. | | |
| 0.3 | Open the importer in Chrome or Edge, enter your name, choose the staging folder. | "existing vault · read & write". | | |

## 1. Toolset update

| # | Step | Expected | P/F | Notes |
|---|---|---|---|---|
| 1.1 | **Preview vault update**, then **Apply**. | Plugins and templates updated, backups under `99_System/11_Import/Update …/Replaced/`; no engineering note changed. | | |
| 1.2 | Open the staging vault in Obsidian; run **MDSE Bootstrap: Check and repair this vault**. | Everything in order; Workbench 0.14.0 enabled. | | |
| 1.3 | Copy `tools/testbench/dist/plugin/` to `.obsidian/plugins/mdse-testbench/`, enable **MDSE Testbench**. Leave Bootstrap's lock check off (Testbench is not in the lock yet). | Testbench ribbon icon appears. | | |

## 2. Company terms (D-0174)

| # | Step | Expected | P/F | Notes |
|---|---|---|---|---|
| 2.1 | Open or create `99_System/06_Config/Company Terms.md` (the first import writes it with made-up values). | The note lists *EA profiles*, *EA stereotypes*, *Product families*. | | |
| 2.2 | Fill in the real EA profile name (for `Company Profile`), the real requirement stereotype (for `Company Requirement`), and the real Charger words, Charger prefixes and BMID words. | Saved in the vault only. | | |

## 3. BOM import and import check (D-0172, D-0175)

| # | Step | Expected | P/F | Notes |
|---|---|---|---|---|
| 3.1 | Choose the BOM files in the import order (newest first) and **Write to chosen folder**. | Write and verify succeed; **Import check** appears under the result. | | |
| 3.2 | Open `99_System/11_Import/Import Check <time>.md`. | *Complete*, or each record not imported with a reason. Note every *Not in the vault*, *Different* and *Left alone* row. | | |
| 3.3 | Open `BOM Findings …` and compare with 3.2. | Counts in line with the 11-26 data review (pins, documents, prototypes, `-0`, Z revisions). | | |
| 3.4 | Choose the same files again and press **Check import**. | *Complete*; nothing is written (no new file in `11_Import`). | | |
| 3.5 | Spot-check five assemblies: open each revision note and its BOM in the source. | Lines, child revisions, quantities and units match the source's rows in effect. | | |

## 4. BOM update safety (D-0172 Apply, ADP-002)

| # | Step | Expected | P/F | Notes |
|---|---|---|---|---|
| 4.1 | Choose a newer BOM, **Scan for BOM changes**. | Changes listed; additions ticked, changes and removals not. | | |
| 4.2 | Edit one listed note by hand in Obsidian, then **Apply**. | Apply refuses ("edited during import preparation"); your edit is kept; nothing else written. | | |
| 4.3 | Scan again, Apply. | Applied and verified; recovery copies in `11_Import/Import …/Replaced/`; the import check lists the unticked changes as *Different*. | | |

## 5. EA import and import check

| # | Step | Expected | P/F | Notes |
|---|---|---|---|---|
| 5.1 | Choose the QEAX, **Check for flags first**. | No warning about an unlisted EA profile (2.2 done). | | |
| 5.2 | **Write to chosen folder**; open the import check note. | *Complete*, or each element and connector not imported with a reason; *Not imported by a rule* grouped by reason. | | |
| 5.3 | **Check import** with the same QEAX. | *Complete*; nothing written. | | |

## 6. External files (D-0173)

| # | Step | Expected | P/F | Notes |
|---|---|---|---|---|
| 6.1 | Settings → MDSE Workbench → External file folders: set `drawings` to a copy of a PDM drawing folder, `datasheets` to a datasheet folder. | Saved per computer. | | |
| 6.2 | On a revision note: **Find and add a drawing to this note…**. | The part's PDFs listed, the note's revision first, another revision marked *differs*. | | |
| 6.3 | **Add**. | `## Drawing` above `## Source: EA`; the first three pages draw in reading view and live preview; nothing copied into the vault. | | |
| 6.4 | Undo from the notice; add again; **Show all pages**; **Open in default app**. | Undo removes the section; all pages draw; the PDF opens outside Obsidian. | | |
| 6.5 | Rename the PDF in its folder; reopen the note. Restore it, then edit and save it; reopen. | "Cannot reach …", then "The file has changed …". | | |
| 6.6 | **Find and add a datasheet…** twice on one part. | Two entries under `## Datasheets`. | | |
| 6.7 | Run a BOM update scan and Apply on that part. | The Drawing and Datasheets sections are unchanged. | | |
| 6.8 | Time the search on the full PDM folder (first search, then a second one). | Note the seconds; the second is fast (folders read once per session). | | |

## 7. Workbench basics

| # | Step | Expected | P/F | Notes |
|---|---|---|---|---|
| 7.1 | Open the Workbench; switch Document, Define, Structure, Verify. | One panel, no new tabs. | | |
| 7.2 | Follow and Pin while changing notes. | Pinned view stays. | | |
| 7.3 | Structure on a large assembly; Export Product BOM report. | Indented BOM matches the source; CSV opens in Excel. | | |
| 7.4 | Find → Find shared terms; New grouped Canvas. | Canvas shows only real model links. | | |
| 7.5 | Note the time to first index on the full vault. | Seconds: | | |

## 8. Flows (D-0169, D-0176)

For each flow: start it from the **Flow** drop-down on a suitable note; check the fields filled from the note; submit **Driving reason**; open **?** (guide); close and reopen from **Open a saved flow**.

| # | Flow | Opens in panel | Filled from note | Submit writes `_ops/Flows/…` only | Reopen keeps edits | Guide opens | P/F | Notes |
|---|---|---|---|---|---|---|---|---|
| 8.1 | Change (part, then assembly) | | | | | | | |
| 8.2 | New part (copy of a part) | | | | | | | |
| 8.3 | Redline (drawing note) | | | | | | | |
| 8.4 | Issue | | | | | | | |
| 8.5 | Review and approve (ECO note) | | | | | | | |
| 8.6 | Options and alternates | | | | | | | |
| 8.7 | Specify | | | | | | | |
| 8.8 | Firmware | | | | | | | |
| 8.9 | Document (ECO note) | | | | | | | |
| 8.10 | Test plan (ECO note) | | | | | | | |
| 8.11 | Test report | | | | | | | |

| # | Step | Expected | P/F | Notes |
|---|---|---|---|---|
| 8.12 | In a flow, type without submitting; restart Obsidian; reopen. | The typed text is back. | | |
| 8.13 | Change flow → **Pull the drawing** → *Find and add the drawing…*. | Drawing added to the note; Drawing = *Added to the note*; submit works. | | |
| 8.14 | Edit a submitted field. | "Edited since submitted". | | |
| 8.15 | Start a second flow on the same part. | The first is listed as another open flow. | | |

## 9. Testbench (D-0170)

| # | Step | Expected | P/F | Notes |
|---|---|---|---|---|
| 9.1 | Open Testbench; **Start run** on a verification case with a numbered procedure. | Steps from the case. | | |
| 9.2 | Attach a photo with **＋ File**; set the capture inbox to the scope's export folder and attach a CSV. | Photo shown; CSV summarised. | | |
| 9.3 | **📱 Phone**: scan the QR code on office Wi-Fi, guest and lab networks. | Photo arrives under the step. Network results: | | |
| 9.4 | Set every step, the overall result; **Submit report**. | Report and files in `Test Reports/<run ID>/`; no model note changed. | | |

## 10. Close

| # | Step | Expected | P/F | Notes |
|---|---|---|---|---|
| 10.1 | `git status` in the staging vault. | `.mdse/` not listed; only expected files changed. | | |
| 10.2 | List every F with its row number and send it back. | | | |
