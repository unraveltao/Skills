# Workflow CLI

Use `uskill` to check a saved workflow, apply a revision or verify a Skill ZIP. To work in the browser first, see [Build and export a workflow](../guides/compose.md).

## Run from source

From a repository checkout, open `web/` with Node 22.23.5 and npm. The CLI uses Node's standard library. The site build and independent tests also use project dependencies. Some independent tests require Python 3.10 or later.

```sh
node cli/uskill.ts --help
node cli/uskill.ts new --template ui-design --out A.json
node cli/uskill.ts validate A.json
```

Use an unused output path and keep personal drafts outside version control. For the examples below, substitute `node cli/uskill.ts` for `.\uskill.cmd` when working from source.

## Windows preview package

If you have a portable Windows x64 preview package, keep its files together. From its extracted folder run `.\uskill.cmd --help` in PowerShell. The package includes the Node runtime and license. It does not register a service, change PATH or install a Skill globally.

## Round trip

Use the `A.json` created above or create it once with `.\uskill.cmd new --template ui-design --out A.json`. Save the following UTF-8 array as `title.json`.

```json
[{"op":"title","value":"Review copy B"}]
```

```powershell
.\uskill.cmd validate "A.json"
.\uskill.cmd read "A.json" --out "B.json"
$base = (.\uskill.cmd validate "B.json" | ConvertFrom-Json).revision
.\uskill.cmd apply "B.json" --base $base --patch "title.json"
.\uskill.cmd export "B.json" --mode full --out "full.zip"
.\uskill.cmd export "B.json" --mode light --out "light.zip"
.\uskill.cmd verify "full.zip" --workflow "B.json"
.\uskill.cmd verify "light.zip" --workflow "B.json" --mode light
.\uskill.cmd plan "B.json" --stage 1
```

The title of B should be `Review copy B` and its revision should advance by one. Both verification commands should return `PASS`. Keep A as your original. All new output paths must be unused. Read the new revision before each write. A patch is an ordered array. The entire proposal is checked before publication. Edits include title, add, rename, remove, move, connect, disconnect, group, ungroup, note, remove-note, resource, remove-resource, dependency, rules and budget. The example tests in `web/tests/pack.test.mjs` show the fields of common edits.

`restore B.json --base N --from A.json` restores the old content as a new revision of B, subject to current locks. It cannot discard protected notes or alter the template policy. The CLI serializes updates from cooperating writers using an exclusive sibling lock, rechecks the current file, flushes a new file and replaces the working copy. It cannot control a program that bypasses this protocol. A crash may leave a lock. Confirm no process is writing and recover into a fresh path with `read --out`. Keep the interrupted copy for inspection.

## Request changes

In a current source checkout, save this patch as `request.json`. Use a fresh note ID for each request. The target is `requirements`, `design` or `delivery`.

```json
[{"op":"request-changes","id":"review-1","target":"delivery","text":"Fix the missing link in the installation example."}]
```

From `web/`, create a personal copy in an unused location. This example starts at revision 0.

```sh
node cli/uskill.ts read ../templates/readme-review/workflow.json --out review.json
node cli/uskill.ts apply review.json --base 0 --patch request.json
node cli/uskill.ts plan review.json --stage 1
```

The edit creates revision 1. The plan includes the locked review request, Evidence and Reader path. Follow the [review steps](../guides/compose.md#request-changes) and regenerate the full package and evidence for the revised copy. A stale base or a restore that removes the lock fails. Older CLI builds can read this ordinary locked note but may not support the new patch operation.

## Local preview

In the portable review build, `uskill.cmd open --home` serves the home page and `uskill.cmd open` opens the canvas. Use `--no-browser` to print a loopback URL without opening a browser and `--port 0` for a free port. Stop the server with Ctrl+C. Only the built site is served. Import the JSON or full package explicitly. Do not expect a local service to keep running after exit. From a source checkout, [build the site](preview.md#reproduce) before running `node cli/uskill.ts open --home` in `web/`.

## Stages, temporary components and pinned references

```powershell
.\uskill.cmd modules A.json --out checks
.\uskill.cmd stage A.json --stage 1 --modules checks --out design.json
.\uskill.cmd stage A.json --stage 2 --out build.json
```

Stage numbers follow the owner gates. 0 prepares requirements, 1 prepares design, 2 prepares build and test, and 3 prepares handoff. These stages differ from the four canvas boards. All stages inherit one budget, pending owner reviews, required check IDs and locked notes and references. An export of context is never permission to proceed.

`plan` lists configuration. `modules` writes one canonical JSON file per available check. A reusable file stores the ID, title, source, version and body. Targets, conditions, scope and level remain in the workflow. `stage` validates the complete workflow, evaluates conditions and assembles only the selected bodies. With `--modules` it opens only matching module files, checks each against the exact pinned bytes and records their SHA-256 values. A missing selected file blocks output. A mismatch fails. Use a new directory after an interrupted module export. Without that option, the selected bodies come from the already parsed workflow. No file or network lookup is inferred from a label.

Each context records per-check decisions, read origins and hashes, pending proposals, workflow revision and digest, and separate tool and model call arrays. No tools or models are invoked on behalf of the workflow. A host must independently validate evidence and approvals before it executes anything. Never rely on a context file to unlock a gate.

Use a `dependency` edit with id, target, source, version, license, permissions, alternative and state `proposed`. Continue independent work and ask the owner before taking any external action. To decline, resubmit the same proposal with state `declined`. Only declined proposals may be detached using `remove-dependency` and the ID. An approval cannot be imported. A trusted host is responsible for the owner's affirmative decision and any authorized installation.

A resource may use `sha256:` followed by 64 lowercase hexadecimal digits for its version. Run `verify-resource A.json --resource REF_ID --file selected.png` with an explicitly chosen file up to 8 MiB. The CLI verifies bytes, never opens the locator or establishes license rights. The ZIP records metadata only. Keep the source file separately.

## Migration and verification

Use [read-only Skill review](review.md) to preserve a Markdown source, compare external suggestions and track unmapped passages. Review files have their own schema. They cannot activate a dependency or grant approval.

Use `migrate input.json --out new-folder` for a recognized source schema. Keep original.json, report.json and workflow.json together. The legacy CLI plan is not itself a workflow. See [the protocol](protocol.md).

The full ZIP includes an editable workflow. The light copy contains the workflow ID, revision, expected outputs and readable instructions. It omits the editor layout and editable JSON. Neither can install third-party packages, authenticate reviewers or enforce approvals. Standalone verification of a full ZIP tests internal consistency. Add `--workflow` to match exact expected bytes. For a light ZIP, supply `--mode light --workflow B.json` to compare the rendered instructions and their identity. This cannot verify layout or other data omitted from the light copy. Re-export earlier trial light packages without an ID from their saved JSON or full ZIP. The older light instructions remain readable.

Re-extract the package in an isolated project for discovery. Discovery, model execution and owner acceptance are separate events.

To review local records, run `evidence B.json --manifest records.json`. The manifest has schema `unravel-evidence/1`, workflowId, revision, policyVersion, packageSHA256 (full ZIP), gate and checks. The checks object maps required check IDs to records with status, revision, file and sha256. Use distinct regular files directly alongside the manifest. The requirements gate needs requirements-record. A stage without named checks needs design-record or delivery-record. Keep files, credentials and personal data out of source control. Do not reuse evidence across workflows, packages or revisions.

Use `pass`, `fail` or `blocked` for the status of a record. A blocked record needs a file describing the unmet prerequisite. Missing evidence remains unknown. A renamed copy of another record cannot count as a separate check. The verifier checks local consistency only. It cannot authenticate a reviewer or determine whether the recorded observation is true.

Results are JSON except for help. PASS (0) covers the operation only. FAIL (1) includes conflicts, invalid inputs and mismatches. ERROR (2) indicates an execution or usage problem. UNKNOWN (3) means evidence is missing. BLOCKED (4) indicates a missing prerequisite. The output always carries `authorized: false`. No command calls a model, grants human approval or publishes anything.

## Replay and recovery

Use `history ROOT.json --journal history.json --head EXPECTED_SHA256` to replay the reported outcomes for one issue from the saved root. The head is optional. Store it independently after each observation and supply it on restart to detect a shorter or substituted history. A run uses one set of counters even when the node changes boards. Keep the root, snapshots, independent observations and failed attempts. Never replace a failed attempt or start a fresh history to reset a budget.

The journal contains `schema` set to `unravel-history/1`, a lowercase `issue` ID, `baseSHA256` for the canonical root workflow and an ordered `events` array. The first `previous` value is the digest of the canonical journal object without events. Each later one is the digest of the previous canonical event. Canonical JSON recursively sorts keys, indents with two spaces and ends with one LF, encoded in UTF-8. Each event records all of these fields.

- `round` counts from 1. `node` identifies a step in the original graph. `elapsedMs` and `tokens` are cumulative, never decreasing. A root with zero allocated tokens accepts only zero usage.
- `type` is `better`, `regress`, `lost`, `stale`, `same`, `missing`, `blocked`, `cost` or `ok`. For `same`, use a stable error ID in `error`. Otherwise set it to null. Errors accumulate per strategy until a pivot.
- `snapshotSHA256` locates the tested snapshot. `proofSHA256` is a distinct observation digest, null only for missing evidence. Digests are lowercase hexadecimal. See `web/tests/history.test.mjs` for a complete example.

The result routes progress to another round, a pivot, isolation and rollback, evidence collection, a stop or a request for owner review. An unresolved record can return UNKNOWN, FAIL or BLOCKED. PASS covers a consistent report of success only. The CLI does not fetch, validate or authenticate a proof by its digest. A trusted operator must check the actual evidence, limits and snapshot bytes. An unsigned journal can be rewritten. Store the head and owner decisions outside the journal.

On rollback, retain the failed working file, match the suggested digest to a known good snapshot and verify that snapshot against its own evidence. Use `restore` on a working copy at its current revision, then rerun the affected checks. If a lock or compatibility constraint prevents recovery, keep the original intact, make a fresh copy from the last verified snapshot and report the conflict. Never transfer approvals or evidence to the new revision.
