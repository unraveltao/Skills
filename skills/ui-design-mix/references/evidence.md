# Evidence contract

Keep the manifest next to its evidence. Give the script the manifest path. Use Python 3.10+ with the standard library. Supply one JSON object containing:

- gate: 1 for design or 2 for delivery.
- revision: the precise design revision or build under review.
- checks: a map from each selected check ID in workflow.json to a record with status (pass, fail, pending), revision, file (relative, under the manifest directory), and sha256 (lowercase digest of those exact bytes). A real pass requires a nonempty evidence file. Nested dependencies must also pass.
- For gate 2, also include designRevision and designApproval with revision matching designRevision, file and sha256 for an existing design approval record. Check the approval's identity, scope, authenticity and baseline yourself. Never generate a replacement approval.

Store design source and the owner-approved baseline separately. Save captures and a visual comparison under artifacts/visual, input traces and data assertions under artifacts/interaction. Record the independent reviewer's identity and build. Preserve negative results. Unavailable checks stay pending. Never invent attestations or submit sample data as real.

The checker verifies structure, dependencies, revision strings and file integrity only. It cannot establish who created the records or whether an image matches. It never approves, authorizes delivery, or changes a remote system. Exit 0 means ready for owner review, 1 means blocked, and 2 means invalid input. Owner decisions happen outside this tool.
