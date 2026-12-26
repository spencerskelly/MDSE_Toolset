# Session 1: Procedure revision

You will revise an example test procedure, undo the change, handle an edit made by hand, and handle a change in a note the procedure refers to. Nothing here uses real data.

## Prepare the test vault

You need Edge or Chrome and Obsidian 1.13 or newer. Keep the vault outside OneDrive. Do not add Git to it: this version refuses to write to a Git vault on Windows.

| Done | Step | You should see |
|---|---|---|
| [ ] | 1. Double-click the MDSE Importer HTML file of the version you are testing. Enter your full name and click **Save and continue**. | Your name and author code at the top |
| [ ] | 2. Leave the vault, EA model and BOM empty. Set **Vault name** to `MDSE Test A`. Click **Build empty base vault (ZIP)**. | `MDSE.zip` downloads |
| [ ] | 3. Right-click the ZIP, choose **Extract All**, and extract to `C:\MDSE_Test\A`. | `A` directly contains `99_System` and `README.md` |
| [ ] | 4. Extract the public example staging ZIP (0.20.172 or later). Copy the `Model` folder from `Typed_Training_vault` into `C:\MDSE_Test\A`. | `C:\MDSE_Test\A\Model` contains 10 notes |
| [ ] | 5. Copy the whole folder `A` and name the copy `A_backup`. | Two folders in `C:\MDSE_Test` |
| [ ] | 6. In Obsidian choose **Open folder as vault** and select `C:\MDSE_Test\A`. Click **Trust author and enable plugins**. | After a few seconds, a notice from MDSE Bootstrap |
| [ ] | 7. Press Ctrl+P and run **MDSE Bootstrap: Check and repair this vault**. | It says everything is in order |
| [ ] | 8. Press Ctrl+P and run **MDSE Workbench: Open MDSE Workbench**. | A panel with **My work**, **Work type…** and **Flow…** |

## How each form works

- Click a section title to open it. Tick **Submitted — I checked this section and the values are correct** at the bottom of each section when it is filled in.
- The panel refreshes about two seconds after a save. If a preview or section closes, open it again.

## Part 1: Preview

| Done | Step | You should see |
|---|---|---|
| [ ] | 9. Open PowerShell and run `Get-FileHash "C:\MDSE_Test\A\Model\Ripple procedure.md"`. Write down the first 8 characters of the hash: `________` | A long hash |
| [ ] | 10. In Obsidian open the note `Model/Ripple procedure`. In the panel choose **Flow… → Verification definition**, then **Start work**. | "Works on: Ripple procedure" |
| [ ] | 11. In section 1 set **Reason type** to Other and **Reason statement** to `Walkthrough test`. Submit the section. | Section 1 shows Submitted |
| [ ] | 12. In section 2 set **Definition type** to Procedure and **Action** to Revise existing definition. Click **Load exact Procedure for revision** before typing anything else. Submit the section. | The name and other fields are filled in for you |
| [ ] | 13. Open section 3. Check that the steps are in the order `step-0001`, `step-0003`, `step-0002`, and that `step-0002` is Withdrawn and cannot be edited. | As described |
| [ ] | 14. Click **Add row** under the steps. Enter Action `Record the open limit`, Expected condition `Limit recorded`, Evidence / measurement `Note`. Submit the section. | The new row is `step-0004` |
| [ ] | 15. In section 4 enter any reviewer name, enter `Training only` under open gaps, and set **Next action** to Review native draft definition. Submit the section. | All four sections show Submitted |
| [ ] | 16. Wait three seconds. Click **Preview native Draft Procedure section** and compare Before and After. | Only the new step is added. A line says "Apply also records version 1" |

## Part 2: Apply

| Done | Step | You should see |
|---|---|---|
| [ ] | 17. Tick the review box and click **Apply reviewed Draft Procedure section**. | "Native Draft content applied" with an **Undo** button |
| [ ] | 18. Look at the note. | It contains `step-0004`; the text above the MDSE section is unchanged |
| [ ] | 19. In File Explorer open `C:\MDSE_Test\A\_ops\DefinitionHistory` and its one subfolder. | One file, `v0001.md` |

## Part 3: Undo

| Done | Step | You should see |
|---|---|---|
| [ ] | 20. Click **Undo**. | "The version record is retained and its member IDs stay reserved" |
| [ ] | 21. Run the PowerShell command from step 9 again. | Exactly the same hash as in step 9 |
| [ ] | 22. Look in the history folder again. | `v0001.md` and `v0002.md` |
| [ ] | 23. Repeat steps 10 to 17 with the Action text `Second attempt`. | The new row is `step-0005`, not `step-0004`. After Apply there is a `v0003.md` |

If the Undo button is gone, note that and continue with step 23. The version stays in place, so the new row is still `step-0005` and the version number is one lower.

## Part 4: An edit made by hand

| Done | Step | You should see |
|---|---|---|
| [ ] | 24. In the note itself, change `Second attempt` to `Second attempt, corrected`. Change nothing else. Wait three seconds. | The note saves |
| [ ] | 25. Choose **Flow… → Verification definition → Start work** on the same note. Open section 2 and set **Definition type** to Procedure. | "The Procedure section was changed outside the reviewed revision path" |
| [ ] | 26. Click **Review adopting this edit** without entering a reason. | It asks for a reason |
| [ ] | 27. Enter the reason `Wording corrected by hand` and click the button again. Compare the two versions shown. | Only your wording differs |
| [ ] | 28. Tick the review box and click **Adopt reviewed edit**. | One more version file. The note still has your wording |
| [ ] | 29. Change the same words in the note to `Unwanted edit`. Wait three seconds, then repeat step 25. | The same warning |
| [ ] | 30. Click **Review restoring the retained section**, then **Apply reviewed recovery**. | The note again says `Second attempt, corrected` |

## Part 5: A referenced note changes

The procedure refers to the note `Bench setup`. You will change that note and then tell MDSE that the procedure still applies.

| Done | Step | You should see |
|---|---|---|
| [ ] | 31. Open the note `Model/Bench setup`. Under the heading **Capabilities** add a new line: `Training change: new connector.` Change nothing else. Wait three seconds. | The note saves |
| [ ] | 32. Open `Model/Ripple procedure` and repeat step 25. | "A note this Procedure refers to has changed: Model/Bench setup.md" |
| [ ] | 33. Set **Action** to Revise existing definition and click **Load exact Procedure for revision**. | It refuses and tells you to review the changed reference first |
| [ ] | 34. Under **Why the Procedure still applies** enter `Connector only, steps unaffected`. Click **Review updating this reference**. | "Changed part, current note" shows only your new line. You can open both full notes |
| [ ] | 35. Tick the review box and click **Update reviewed reference**. | One more version file |
| [ ] | 36. Repeat step 25, set **Action** to Revise existing definition and click **Load exact Procedure for revision**. | The steps load and there is no warning |

## Part 6: Restore from backup

| Done | Step | You should see |
|---|---|---|
| [ ] | 37. Close Obsidian completely. Rename `A` to `A_tested`. Copy `A_backup` and name the copy `A`. | `A`, `A_backup` and `A_tested` |
| [ ] | 38. Run the PowerShell command from step 9. | The same hash as in step 9 |
| [ ] | 39. Open `C:\MDSE_Test\A` in Obsidian and open the Workbench. | The original procedure and no version history |

Keep `A_tested` until the results are reviewed.

## When to stop

Stop if a message contains **held**, **blocked** or **changed** where the step does not expect it, or if a note changes in a way you did not ask for. Take a screenshot, write down the step number, and do not try to repair it. Close Obsidian and keep the vault folder as it is, because it holds the evidence. Use a fresh copy of the backup to continue.

## Record what happened

| Item | Your entry |
|---|---|
| Date and start / end time | |
| Windows version | |
| Obsidian version (Settings, General) | |
| Workbench version (Settings, Community plugins; expected 0.17.114) | |

| Part | Worked / failed / not done | Step number, exact message and what you expected |
|---|---|---|
| Preparation (1 to 8) | | |
| Preview (9 to 16) | | |
| Apply (17 to 19) | | |
| Undo (20 to 23) | | |
| Edit made by hand (24 to 30) | | |
| Referenced note changes (31 to 36) | | |
| Restore (37 to 39) | | |
| Overall result | | |

| Question | Your answer |
|---|---|
| Which step was unclear or slow? | |
| Which message did you not understand? | |
| Would you trust this with a real vault? If not, why? | |

This record describes one evaluation session. It is not an approval or a production qualification.
