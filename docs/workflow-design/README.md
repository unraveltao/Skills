# Workflow composition for Unravel Skills

**Design proposal · tracking [#98](https://github.com/unraveltao/Skills/issues/98)**

The first user is a developer working with an external coding agent. The developer wants to reuse parts of two Skills, inspect the decisions, change one rule, and take the result to a different agent. The existing catalog and installation paths stay available.

Review the [sample workflow](readme-review.json) alongside the [acceptance criteria](acceptance.md). All proposed behavior below is pending implementation. The sample describes a design and grants no authority to act.

## A first session

1. Ask the agent to compose a README review from two local examples. It identifies candidate steps, the original passages, reuse terms and required files. The user can reference a dependency, extract a permitted part or write a replacement. Uncertain module boundaries stay visible.
2. The agent submits a proposed workflow to the CLI. The CLI checks the proposal without calling a model. Each step records who decides, what it consumes, what it produces and where failure goes.
3. Optionally open the local browser view. Change the approval rule, save it, then ask the external agent to continue. Its next read includes the revision and changed fields. A stale write returns a conflict.
4. Review the change summary and check results. Export the approved revision with a SKILL.md entry point, permitted supporting files, dependency instructions and provenance. The output should work without the designer for self-contained inputs.

## Design boundaries

| Requirement | Responsibility |
| --- | --- |
| WF-01 | The external agent interprets intent and suggests component boundaries. The CLI accepts structured input, validates it and returns machine-readable diagnostics. No built-in model or chat. |
| WF-02 | The local service and CLI share one workflow document. Store node IDs, control flow, locks and revisions separately from presentation. Compare the base revision and write changes as one operation. Reject any route around a required review. |
| WF-03 | An optional adapter converts a revision to [Archify workflow JSON](https://github.com/tt-a1i/archify/blob/main/archify/schemas/README.md). Preserve IDs across the conversion. Invoke validation before rendering. If rendering fails, label the last good preview with its revision. |
| WF-04 | The browser edits the same document through the local service. Archify layout patches affect presentation only. Rule and edge changes require explicit structured edits. Show the diff before applying AI suggestions. |
| WF-05 | L0 exports instructions. L1 checks structure, local references and evidence, reporting pass, fail, unknown or error. A missing result never counts as a pass. Independent execution and approval enforcement remain future work. |
| WF-06 | Keep design and acceptance revisions separate. A changed requirement marks its linked checks for review. Retain the prior baseline and failed evidence. Changes to thresholds, expected outcomes or required approvals need explicit owner review. |
| WF-07 | Export only reviewed inputs and allowed assets. Read imported material as data. Do not run its scripts on import. Report any required external integrations before export. |

## The two views under review

**Preview** gives the graph the full window. A user should be able to trace both checks, identify the mandatory decision and follow the return path without opening controls.

**Edit** keeps the same graph and selection. An inspector exposes the rule, rejection target and lock. A layout adjustment must never change execution order. Compare a persistent inspector with one shown only on selection. Both themes should support either view.

The sample tests approval routing. One wording conflict remains for design review. The final graph node reads **Export Skill**, which duplicates the toolbar action. Prefer **Deliver README** inside the workflow and **Export Skill** in the toolbar. Decide this before implementation. A preview does not constitute either approval.

## Integration boundaries

- Evaluate [#13](https://github.com/unraveltao/Skills/issues/13) and [draft #84](https://github.com/unraveltao/Skills/pull/84) before creating parallel authoring guidance. Keep the existing [Unravel explainer](../../skills/unravel/SKILL.md) independently usable. Decomposition and composition are roles pending package naming.
- Later components can use separate interface and acceptance files for a CLI, MCP tool or verifier. Implementation and independent verification precede registration.
- After review, the catalog can publish sanitized static previews and link to releases. Keep personal workflows and private evidence outside the public catalog.
- Defer the enforcement runtime, hosted execution, model adapters, event subscriptions, comparative benchmarks and a full canvas editor. No desktop shell is planned.
