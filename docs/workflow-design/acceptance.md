# Acceptance baseline for workflow composition

**Draft for owner review · no test results claimed.** Design [proposal](README.md) and [example](readme-review.json) are separate inputs. Use isolated samples that permit reuse. No external account, production repository or local user directory is required.

## Cases

| ID | Requirement | Trial | Required observation |
| --- | --- | --- | --- |
| A01 | WF-01 | Supply two small packages, including an ambiguous passage and an unused script. Disconnect model access. | The proposed plan identifies both origins and the ambiguity. The CLI reads structured input without invoking a model or the script. |
| A02 | WF-02 | Open revision 17 in two clients. Save a locked manual review as revision 18. Submit an edit based on 17. | Return a conflict and a diff. Version 18 stays intact. A fresh proposal cannot silently remove the lock. |
| A03 | WF-02 | Add a direct path from Draft README to Export Skill while leaving the original approval path intact. | Reject the bypass. Requiring that one valid path exists is insufficient. |
| A04 | WF-03 | Render the example and then submit invalid graph data. Repeat headless checks with Archify absent. | Show the six nodes, both checks, the approval and the return path. On failure, identify a stale preview. Core checks remain available without the renderer. |
| A05 | WF-04 | Move the review node, reload, then propose a change to the rejection target. | Persist layout separately. No rule changes until the owner accepts the displayed diff. Verify keyboard access and a readable locked state. |
| A06 | WF-05 | Check valid input, a missing referenced file, unavailable evidence and an unreadable input in separate trials. | Distinguish PASS, FAIL, UNKNOWN and ERROR respectively. L0 instructions alone cannot yield a verified execution claim. |
| A07 | WF-06 | Change a requirement, then have the agent propose dropping a failing case. | Mark affected cases for review. Keep the old result and baseline. Show which failure would become a pass. No automatic replacement. |
| A08 | WF-07 | Export a reviewed, self-contained example and reopen in a clean supported agent environment. Repeat with an asset lacking reuse permission. | Verify an actual task with the first package independently of the designer. Exclude or block the unapproved asset with an explicit diagnostic. |

## Visual review

For [#99](https://github.com/unraveltao/Skills/issues/99), record the selected concept revision and any explicit corrections before interface implementation. The diagram data governs node count and routing even if a concept image contains errors.

Capture Preview and Edit on the same example at a proposed 1440 × 900 viewport, 100% zoom and fixed theme per pair. Include a compact-width check. Compare the approved reference with the running build, followed by a marked difference view. Check split and join geometry, feedback arrow, lock affordance, text clipping, focus and saved/conflict indicators. Report every material difference and its disposition.

## Phase evidence

For each case, report the commit, fixture revision, acceptance revision, environment, observed outcome, evidence link and remaining limits on the PR. Keep screenshots and run logs outside source control. Separate documentation checks, product behavior, independent review and publication. A missing run remains unverified.
