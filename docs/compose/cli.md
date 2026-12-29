# uskill preview

Use the Windows x64 review package from its own directory. Run `uskill.cmd --help` from Command Prompt or `.\uskill.cmd --help` from PowerShell. The portable layout includes the Node runtime and its license. It does not register a service, edit PATH, install a global Skill or require administrator privileges. Keep the folder together. Paths below are relative to your current directory.

For source work, use Node 22.23.5 (x64 on Windows), npm and Python 3.10 or later for the independent tests. In `web/` run `npm install --ignore-scripts --no-fund --no-audit`, `npm exec -- tsc --noEmit`, `node --test tests/*.test.mjs`, and `npm exec -- tsc -p tsconfig.cli.json`. Use `node cli/uskill.ts` or `node .cli-build/cli/uskill.js` in place of the packaged launcher. The CLI uses Node's standard library. The separate two-gate trial in `tools/compose` retains its own commands and exit codes.

## Round trip

Start with a saved workflow, or make one with `uskill.cmd new --template ui-design --out A.json`. Save the following UTF-8 array as `title.json`.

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

All new output paths must be unused. Read the new revision before each write. A patch is an ordered array. The entire proposal is checked before publication. Edits include title, add, rename, remove, move, connect, disconnect, group, ungroup, note, remove-note, resource, remove-resource, dependency, rules and budget. The example tests in `web/tests/pack.test.mjs` show the fields of common edits.

`restore B.json --base N --from A.json` restores the old content as a new revision of B, subject to current locks. It cannot discard protected notes or alter the template policy. The CLI serializes updates from cooperating writers using an exclusive sibling lock, rechecks the current file, flushes a new file and replaces the working copy. It cannot control a program that bypasses this protocol. A crash may leave a lock. Confirm no process is writing and recover into a fresh path with `read --out`. Keep the interrupted copy for inspection.

## Local preview

In the portable review build, `uskill.cmd open --home` serves the home page and `uskill.cmd open` opens the canvas. Use `--no-browser` to print a loopback URL without opening a browser and `--port 0` for a free port. Stop the server with Ctrl+C. Only the built site is served. Import the JSON or full package explicitly. Do not expect a local service to keep running after exit. A source checkout needs the associated static build beside the CLI. The public protocol branch deliberately excludes private review artwork. It does not by itself provide the private browser candidate.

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

The full ZIP includes an editable workflow. The light copy is readable independently and excludes editable JSON. Neither can install third-party packages, authenticate reviewers or enforce approvals. Standalone verification of a full ZIP tests internal consistency. Add `--workflow` to match exact expected bytes. Re-extract the package in an isolated project for discovery. Discovery, model execution and owner acceptance are separate events.

To review local records, run `evidence B.json --manifest records.json`. The manifest has schema `unravel-evidence/1`, workflowId, revision, policyVersion, packageSHA256 (full ZIP), gate and checks. The checks object maps required check IDs to records with status, revision, file and sha256. Use distinct regular files directly alongside the manifest. The requirements gate needs requirements-record. A stage without named checks needs design-record or delivery-record. Keep files, credentials and personal data out of source control. Do not reuse evidence across workflows, packages or revisions.

Use `pass`, `fail` or `blocked` for the status of a record. A blocked record needs a file describing the unmet prerequisite. Missing evidence remains unknown. A renamed copy of another record cannot count as a separate check. The verifier checks local consistency only. It cannot authenticate a reviewer or determine whether the recorded observation is true.

Results are JSON except for help. PASS (0) covers the operation only. FAIL (1) includes conflicts, invalid inputs and mismatches. ERROR (2) indicates an execution or usage problem. UNKNOWN (3) means evidence is missing. BLOCKED (4) indicates a missing prerequisite. The output always carries `authorized: false`. No command calls a model, grants human approval or publishes anything.
