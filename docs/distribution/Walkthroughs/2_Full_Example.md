# Session 2: Full example

Do session 1 first. You will complete a small fictional example from the test objectives to a draft test plan. Follow the order given: each later part refers to the notes before it.

## Prepare the test vault

You need Edge or Chrome and Obsidian 1.13 or newer. Keep the vault outside OneDrive. Do not add Git to it: this version refuses to write to a Git vault on Windows.

| Done | Step | You should see |
|---|---|---|
| [ ] | 1. Double-click the MDSE Importer HTML file of the version you are testing. Enter your full name and click **Save and continue**. | Your name and author code at the top |
| [ ] | 2. Leave the vault, EA model and BOM empty. Set **Vault name** to `MDSE Test B`. Click **Build empty base vault (ZIP)**. | `MDSE.zip` downloads |
| [ ] | 3. Right-click the ZIP, choose **Extract All**, and extract to `C:\MDSE_Test\B`. | `B` directly contains `99_System` and `README.md` |
| [ ] | 4. Extract the public example staging ZIP (0.20.172 or later). Copy the `Model` folder from `First_Additive_Training_vault` into `C:\MDSE_Test\B`. | `C:\MDSE_Test\B\Model` contains 10 notes |
| [ ] | 5. Copy the whole folder `B` and name the copy `B_backup`. | Two folders in `C:\MDSE_Test` |
| [ ] | 6. In Obsidian choose **Open folder as vault** and select `C:\MDSE_Test\B`. Click **Trust author and enable plugins**. | After a few seconds, a notice from MDSE Bootstrap |
| [ ] | 7. Press Ctrl+P and run **MDSE Bootstrap: Check and repair this vault**. | It says everything is in order |
| [ ] | 8. Press Ctrl+P and run **MDSE Workbench: Open MDSE Workbench**. | A panel with **My work**, **Work type…** and **Flow…** |

## How each form works

- Click a section title to open it. Tick **Submitted — I checked this section and the values are correct** at the bottom of each section when it is filled in.
- The panel refreshes about two seconds after a save. If a preview or section closes, open it again.
- In every flow, fill section 1 with **Reason type** Other and **Reason statement** `Walkthrough test`.
- In section 4 of parts 2 to 5, enter any reviewer name, enter `Training only` under open gaps, and set **Next action** to Review native draft definition.
- **Apply** below means: wait three seconds, click the **Preview native Draft …** button, compare Before and After, tick the review box, and click **Apply reviewed Draft …**.

## Part 1: Look at the objectives, cases and risks

| Done | Step | You should see |
|---|---|---|
| [ ] | 9. Open `Output regulation` and `Output ripple` in the `Model` folder. | Two test objectives, written as requirements |
| [ ] | 10. Open `Regulation verification` and `Ripple verification`. | Two test cases, each naming one objective |
| [ ] | 11. Open `Filter capacitance loss` and `Input filter fault`. | Two risks with no ratings |

## Part 2: Describe the test setup

| Done | Step | You should see |
|---|---|---|
| [ ] | 12. Open `Bench setup`. Choose **Flow… → Verification definition → Start work**. Fill and submit section 1. | Section 1 shows Submitted |
| [ ] | 13. In section 2 set **Definition type** Setup, **Action** Revise existing definition, name `Bench setup`, configuration `Fictional training bench`, rationale `Training only`. | |
| [ ] | 14. In section 3 enter equipment `Supply, load and oscilloscope`, connections `Unknown`, calibration `Unknown`, operating states `Powered off`, safety `No hardware is used`. | |
| [ ] | 15. Click **Add row**. Set **Knowledge** Unknown, capability `Input voltage`, source `Public guide, context only`, separate unknown rationale `Instrument and range are not known`. Leave unit, limits and precision empty. | |
| [ ] | 16. Submit sections 2 and 3, fill and submit section 4, then **Apply**. | "Native Draft content applied". The note has a new MDSE section |

## Part 3: Describe a failure mode

| Done | Step | You should see |
|---|---|---|
| [ ] | 17. Open `Filter capacitance loss`. Choose **Flow… → FMEA → Start work**. Fill and submit section 1. | |
| [ ] | 18. In section 2 set **Action** Revise existing definition, name `Filter capacitance loss`, configuration `Fictional training item`, rationale `Training only`. | |
| [ ] | 19. Open **Browse native catalog**, search `Example regulator`, open the result **Example buck regulator**, and click **Select exact reference**. Enter `Affected item` as its applicability / purpose. | The reference is listed |
| [ ] | 20. Set **Exact Failure Mode subject** to Example buck regulator. | |
| [ ] | 21. In section 3 enter `Filter the output` as function, `Capacitance is lost` as failure mode, `Fictional example` as evidence, and `Unknown` in the other required fields. Set **Risk assessment basis** to Unrated — review pending. | No field asks for a severity or risk number |
| [ ] | 22. Submit sections 2 and 3, fill and submit section 4, then **Apply**. | "Native Draft content applied". The note says the rating is Unrated |

## Part 4: Write the procedure

| Done | Step | You should see |
|---|---|---|
| [ ] | 23. Open `Regulation procedure`. Choose **Flow… → Verification definition → Start work**. Fill and submit section 1. | |
| [ ] | 24. In section 2 set **Definition type** Procedure, **Action** Revise existing definition, name `Regulation procedure`, configuration `Fictional training item`, rationale `Training only`. Add `Bench setup` as a reference in the same way as step 19, with purpose `Setup used`. | "No retained Procedure versions" |
| [ ] | 25. In section 3 enter entry `Setup reviewed`, exit `Observations stored`, safety `No hardware is used`. Add three rows: `Record the setup` / `Setup recorded` / `Note`; `Record the output voltage` / `Voltage recorded` / `Note`; `Store the observations` / `Observations stored` / `Note`. | IDs `step-0001` to `step-0003` |
| [ ] | 26. Submit sections 2 and 3, fill and submit section 4, then **Apply**. | Version 1 is recorded |

## Part 5: Revise the procedure

| Done | Step | You should see |
|---|---|---|
| [ ] | 27. On the same note choose **Flow… → Verification definition → Start work** again. Fill and submit section 1. | |
| [ ] | 28. In section 2 choose Procedure and Revise existing definition, then click **Load exact Procedure for revision**. | Three steps and the reference are loaded |
| [ ] | 29. In section 3 add a row: `Record any open question` / `Question recorded` / `Note`. | `step-0004` |
| [ ] | 30. Submit sections 2 and 3, fill and submit section 4, then **Apply**. | Version 2 is recorded |

## Part 6: Draft the test plan

| Done | Step | You should see |
|---|---|---|
| [ ] | 31. Open `Example regulator`. Choose **Flow… → Test plan → Start work**. | 7 matching elements: 1 object, 2 risks, 2 requirements and 2 verification cases |
| [ ] | 32. Fill and submit section 1. In section 2 check the two requirements and submit it. | "2 linked, 0 with no test" |
| [ ] | 33. In section 3 set **Include** to Yes for both test cases. Submit it. | Both cases included |
| [ ] | 34. In section 4 set **Plan name** `Walkthrough plan` and **Level** Component. Submit it. | |
| [ ] | 35. Open section 5. Do not expect to issue the plan. | "Draft issue preparation · NOT issued" |
| [ ] | 36. Choose **My work**. | Your test plan is listed |

The setup and procedure are not added to the plan automatically. That is a known gap, not an error.

## Part 7: Close and reopen

| Done | Step | You should see |
|---|---|---|
| [ ] | 37. Close Obsidian completely, open the vault again and open the Workbench. | |
| [ ] | 38. Open `Regulation procedure`, start a Verification definition flow and set Procedure in section 2. | "Procedure version history · 2 retained" and no warning |
| [ ] | 39. Open the test plan from **My work**. | Your selections are still there |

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
| Objectives, cases and risks (9 to 11) | | |
| Setup (12 to 16) | | |
| Failure mode (17 to 22) | | |
| Procedure (23 to 26) | | |
| Procedure revision (27 to 30) | | |
| Test plan (31 to 36) | | |
| Close and reopen (37 to 39) | | |
| Overall result | | |

| Question | Your answer |
|---|---|
| Which step was unclear or slow? | |
| Which message did you not understand? | |
| Would you trust this with a real vault? If not, why? | |

This record describes one evaluation session. It is not an approval or a production qualification.
