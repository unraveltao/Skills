# Workflow protocol 1

Draft for #98. This editor prepares instructions for a separate agent host. Loading a file, saving, checking, simulating or exporting it grants no permission. Only the owner can authorize the exact work in a trusted environment. Release requires another decision.

## Source identity

| Recognized input | Discriminator | g1 | g2 | g3 |
| --- | --- | --- | --- | --- |
| Pinned Python export or base | name ui-design, profile two-gates-A, format 1 | design | delivery | absent |
| English composite | schema ui-design-composite/1 | requirements | design | delivery |
| Current document | schema unravel-workflow/1 | use semantic IDs | use semantic IDs | use semantic IDs |

The Python plan with just select, edges, notes and locks lacks a schema. Export it with the original pinned CLI before migrating. Never infer a version from the number of gates. A duplicate key, mismatched gate name, unknown version, unrepresented field, changed mandatory structure or ambiguous conversion must stop the import. There is no automatic downgrade.

On a Python migration, reroute the two incoming wireframe dependencies through a new requirements gate. Keep g1 and g2 as design and delivery. Preserve coordinates, instructions, annotations (including distinct notes on the same target), locks, required modules, donor checks, advisory decisions and extra legal edges. Mark requirements for explicit owner confirmation. The editor retains the original input and a conversion report alongside the new workflow. Evidence is external and version-specific. No approval, executable code, evidence or verdict can enter the new authority state. A non-empty approvals claim is an error. Preserve rejected source bytes unchanged.

## Current document

- schema, id, profile, revision and title identify the draft. The profile fixes the workflow's minimum policy. A blank draft has the three owner gates and no template steps. It cannot be exported as a usable Skill without a task.
- graph.nodes defines the stage, board and instructions of each step. graph.edges contains directed ID pairs. Only the three semantic gate nodes change stages. Requirements precede design, design precedes implementation, and delivery precedes handoff. No route may skip a gate. Every ordinary step must be connected, every protected baseline dependency must survive, and all edges stay within their board. Reject cycles, unknown IDs, duplicate pairs, orphan steps and cross-stage shortcuts.
- subflows records each child board's owner. Navigation back to a parent is not an execution edge. Group membership is stored separately. Encapsulation contracts a set of compatible steps for display while preserving internal edges and all boundary ports in the graph. Nested scopes must share their parent's single budget. Never create a cycle by contracting a group.
- layout is a map from node IDs to finite canvas coordinates. Position has no execution meaning. annotations have stable IDs, a target, text and a lock. An existing locked annotation cannot change, disappear, move, or be unlocked in a later save.
- modules preserves the eight base checks of UI Design independently. Rules carry a source label, revision, target, condition and user choice. conditions.scope controls applicability. An explicit omission remains omitted even when its trigger is absent. Count a check once. Narrow layout and accessible names are mandatory in UI Design. Example labels do not imply an external installation or upstream certification.
- resources are inert references with pinned versions and reuse terms. dependencies record proposals and alternatives. An unavailable or unapproved dependency must not be installed by import, simulation or export.
- budget is one root object. Defaults are 8 rounds, 2 stalls, 2 repeated errors, 2 strategy changes. A zero time or token field means no allocation has been specified. It grants no spending authority. An iteration decision can request a bounded retry. No graph back edge can reset the budget.
- approvalPolicy fixes three pending owner decisions. Approval and evidence live outside the document. Reject injected authority or an unrecognized policy version. A new revision invalidates all older evidence.

A `request-changes` edit records a [review request](cli.md#request-changes) as a locked annotation at the selected gate. The annotation names the base revision. The next revision carries the same workflow ID, graph, budget and pending gates. Repeat the affected work under the original limits and retain prior evidence separately. Old manifests cannot verify a new revision. A review note neither authenticates its author nor grants approval.

## Interchange and failure semantics

Produce UTF-8 JSON with sorted object keys, preserved array order, LF and a terminal newline. Use the same deterministic ZIP encoder in both clients. Full exports include the editable document and reference instructions. Light exports must be independently readable without the editor. Both explain the limits of local checks.

The client supplies the observed revision, verifies the exact current document and publishes the next revision atomically. One writer wins a concurrent save. A stale writer must read the newer document and reconcile its changes. Existing history, imported source and failed proposals are distinct. Explicit recovery is subject to the same locks as an edit.

Use PASS only for a completed operation. FAIL covers invalid data, including stale writes and mismatched evidence. ERROR covers execution and input access failures. UNKNOWN covers unavailable evidence. BLOCKED identifies an unmet prerequisite. None of these authorizes delivery. Keep the legacy CLI's exit conventions unchanged.

## Review fixtures

The original two-gate source is pinned to ff1610dbd3b7714b9eada63513d80634ee8efbdd. The independently published English canvas data comes from b8424a02822d3bd453a32edcf8a69a8571f54c08. Tests exercise these formats separately, then reopen serialized documents with the same IDs. The two-gate trial alone is insufficient evidence for this protocol.
