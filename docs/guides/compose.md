# Build and export a workflow

Start with a copy of **UI Design** to see how Compose connects steps, decisions and deliverables. You can inspect and export the draft without running an agent.

## Open a draft

1. Choose **Templates → UI Design → Open in Compose**. Use **Compose → Resume** to continue an existing draft instead.
2. Select a step to inspect it. Double-click a group to see its contents. Drag a node or focus it and use the arrow keys to move it.
3. Open **Compose rules** to inspect the additional checks. Use **Simulate** to see how the workflow responds to missing evidence. A simulation cannot approve a decision.

To build your own process, choose **Compose → Start blank**. Open **Files and views** beside the workflow title. Use **Add step** and **Edit connections** to arrange work around the three owner reviews. Check the purpose of a lock before applying it. Undo cannot remove locked notes or references.

## Choose a file

| Goal | Control | Can I reopen it? |
| --- | --- | --- |
| Keep an editable backup | **Files and views → Save workflow JSON** | Yes |
| Inspect the complete Skill draft and keep its workflow | **Export Skill → Download Skill ZIP** | Yes |
| Share just the readable instructions | **Files and views → Download light ZIP** | No. Keep the JSON or full ZIP separately. |

Review notes, source references and permissions before sharing a file. Keep referenced assets separately. An export records resource metadata and does not bundle every external file or install dependencies.

## Reopen and verify

1. Save a JSON copy and note the workflow title and revision in **Workflow settings**.
2. Choose **Import workflow** and select the JSON or full ZIP. If a migration report appears, inspect it and keep the original file.
3. Compare the title, steps, rules and notes. Check that the expected connections are present before making more edits.
4. For a file-level check, follow the [CLI round trip](../compose/cli.md#round-trip). To reuse a starting point, [save a template](library.md#save-a-template).

If you only have a light ZIP, you can read the instructions. To resume editing, recover the original browser draft, workflow JSON or full ZIP.

## Before using the Skill

Inspect the exported instructions and dependencies. A workflow can describe a review step, but only a person or a trusted host can authorize work. Follow the [installation guide](../getting-started/installation.md) for your agent client.
