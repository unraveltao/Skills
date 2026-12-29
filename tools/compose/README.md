# Headless Skill composition trial

Python 3.10+ with standard library only. The CLI accepts an externally prepared plan.
This version supports pinned, explicit modules for the two-gates-A UI Design schema.
It does not infer general Markdown boundaries, call a model, or run imported scripts.
Read [the independent cases](ACCEPTANCE.md) before changing the [profile](profile.json).

## Replay the offline review kit

Extract the Actions artifact into a new directory. Keep ui-design.zip intact.
In its cli directory, with a fresh history.sqlite, run these commands.
The trial records a proposed plan, an edited plan with a locked keyboard note,
then one of two competing writes of the same edited plan. The third command
below replays that winning write. No owner approvals are created.

```sh
python3 compose.py --root inputs inspect
python3 compose.py --root inputs validate plan.json
python3 compose.py --root inputs apply plan.json --base 0
python3 compose.py --root inputs apply manual.json --base 1
python3 compose.py --root inputs apply manual.json --base 2
python3 compose.py --root inputs show
python3 compose.py --root inputs verify ../ui-design.zip --base 3
python3 compose.py --root inputs evidence ../design.json --base 3
python3 compose.py --root inputs export rebuilt.zip --base 3
```

To try the portable Skill alone, extract the inner ui-design.zip into
a clean project's .agents/skills directory. Use the resulting ui-design/SKILL.md
entry point. Its scripts/check.py takes a manifest path, such as the absolute
path to design.json. It needs neither the CLI nor the composer history.
The checker verifies evidence records. Use the CLI for package binding.

## Work from source

Use a separate checkout of unraveltao/Skills at the exact commit in profile.json
as the input directory. Replace inputs with that path in the commands above.
The repository contains the initial plan. The cloud trial creates manual.json,
evidence, original captures and the offline replay files in temporary storage.
To create a new revision, use show to obtain the current plan, edit that plan,
then validate and apply it with the observed revision. Use --db before the
subcommand to put history outside the repository. Never commit a working database.

- select contains eligible donor IDs. The two trial additions check narrow layout
  and accessible names. Optional mix9 can add a motion advisory.
- edges is a list of directed ID pairs. Baseline dependencies are fixed. Additional
  dependencies must preserve acyclicity and both approval gates on every path.
- notes maps stable node IDs to decisions. locks protects selected notes on
  subsequent writes. The CLI serializes writes and returns changed fields on conflict.
- The trusted profile author controls permitted blobs, case IDs, required rules
  and dependencies. The profile must be reviewed before first use. An existing
  history rejects a different profile. It does not protect against a writer
  with direct access to the database, code or trust policy.

The CLI emits one JSON object. PASS (0) covers the requested check only.
FAIL (1) indicates a rejected proposal or bad evidence. ERROR (2) includes
unreadable input. UNKNOWN (3) indicates missing evidence. For evidence, use
the exported references/evidence.md and include packageSHA256 from export.
Use the entire archive digest, distinct from per-record file digests.
Both FAIL and UNKNOWN block review. No command grants owner approval.

The CI job exercises an existing offline page in Chrome and checks discovery
in a fresh Codex project. It has no model credentials. Browser observations
are about simulated app data. A file digest cannot authenticate a person,
prove the contents are true, or stop other tools from acting independently.
The deployment and delivery gate remain outside this trial.
