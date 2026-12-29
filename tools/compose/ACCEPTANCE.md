# Headless composition acceptance v1

Review separately from the implementation. This is a trial profile for #100.
The branch retains the source commit and exact Git blobs in profile.json.
Changing inputs, selected required checks or case IDs requires a new review.
An exported trial carries no authority to implement or deliver.

| Case | Expected result |
| --- | --- |
| A01 | Extract only structured candidate modules. Mark unassigned prose for review. Never invoke imported code during composition. Keep the original license, dependencies, source revision and upstream attribution. |
| A02 | Reject stale and competing writes with a conflict. Return the current revision and changed fields. Keep locked notes and existing revisions. |
| A03 | Reject direct shortcuts around either owner gate even if every normal edge remains. Reject cycles, invented approvals and missing edges. |
| A06 | Distinguish PASS, FAIL, UNKNOWN and ERROR. Reject missing references, invalid plans and packages whose bytes differ. |
| A07 | Preserve the separate required cases, advisory hierarchy and review locks. Reject a changed policy on an existing history, lost requirements and weakening proposals. |
| A08 | Export a deterministic portable archive. Reopen in an isolated project without the composer or renderer. Confirm discovery using the pinned Codex CLI. Block unapproved inputs. |
| D1-spec / D1-prototype | Use Split D1 and its pre-existing specification. Swap models and versions without moving tools. Timeout blocks Start, retry restores eligibility, swap invalidates pending responses. |
| D1-keyboard | Reach Swap, both seats, Check, Start and Back via visible keyboard focus. Force a skipped Swap in a disposable document, observe failure, reload unchanged source and repeat. |
| D1-narrow / D1-names | At 390 CSS px perform a swap without horizontal scrolling. Check computed names for visible controls against expected labels. |
| D1-hierarchy / D1-motion | Advisory only. Do not invent a review. |
| D2-interaction / D2-comparison / D2-review / D2-recovery | On real work hold delivery without the approved baseline and independent evidence. Exercise positive and negative branches only with clearly synthetic fixtures. |

A04 and A05 concern rendering and browser editing and are outside this trial.
Real approvals, model execution, runtime enforcement and publication are excluded.
