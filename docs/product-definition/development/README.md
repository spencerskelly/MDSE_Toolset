# Development documentation

This folder is the starting point for every development session, human or AI. Read all of it before changing anything, and update it before handing over. It contains no company data.

| Document | Answers |
|---|---|
| [01 Decision register](01_Decision_Register.md) | What has the owner approved, what did development propose, and what is unresolved? |
| [02 Architecture and data ownership](02_Architecture_and_Data_Ownership.md) | Which component and which system owns what? |
| [03 Data integrity rules](03_Data_Integrity_Rules.md) | What must no change ever break? |
| [04 Workflow register](04_Workflow_Register.md) | What does each workflow do today, and what is held? |
| [05 Development status and roadmap](05_Status_and_Roadmap.md) | What is implemented, and what is next? |
| [06 Qualification register](06_Qualification_Register.md) | What was actually run, what failed, and what has never been run? |
| [07 AI development protocol](07_AI_Development_Protocol.md) | How must an AI session work? |
| [08 Release provenance](08_Release_Provenance.md) | Which exact inputs, versions and hashes does this source come from? |
| [09 Continuation instructions](09_Continuation.md) | What should the next session do first? |

The folder [docs/development](../../development/CONTINUATION.md) records the published branch from 0.20.171 to 0.20.175, before it was combined with this line. It is history; this folder governs.

## Authority

1. An explicit product owner decision comes first. Record it in the decision register.
2. The numbered [Product Definition](../README.md) and the machine-readable contracts define behavior in detail.
3. These documents summarize and link. If a summary here disagrees with its owning definition, treat that as a defect and report it. Do not choose one silently.
4. Code, tests, checkpoints and AI output are never decisions.
