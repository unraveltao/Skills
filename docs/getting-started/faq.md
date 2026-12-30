# FAQ

## Where did my saved entries go?

Check the browser profile and the exact site address, including the port. Each Vercel deployment may have a different hostname. Open the original address in the same profile before clearing any data. See [what travels with you](../guides/library.md#what-travels-with-you).

## Did saving a Skill install it?

Saving a GitHub match keeps a link to its source. [Installation](installation.md) requires the complete Skill folder in a compatible client. If there is no README, inspect `SKILL.md` and its references.

## Can I edit a light ZIP?

Use a workflow JSON or a full ZIP to reopen the editor. A light ZIP only carries readable instructions and identifying information. See [export options](../guides/compose.md#choose-a-file).

## Does the website run my workflow?

Compose edits, simulates and exports instructions. Your agent client supplies execution, tools and permissions. Even a successful [CLI verification](../compose/cli.md) cannot approve work or prove a particular agent will follow the instructions.

## Is every Skill tested?

Check the evidence for the specific Skill and client. A repository listing, a source review and an execution test establish different things. The [readiness audit](../development/skill-readiness.md) covers only its recorded scope and date.

## Is the installer the same as uskill?

The `uskill` CLI works with workflow files. The separate `npx skills add` installation command is [unverified for this repository](installation.md#unverified-candidate-cli).

## How can I contribute?

See [Contributing](../development/contributing.md) for the files to edit, how to check your changes and when to discuss a new Skill with the owner.
